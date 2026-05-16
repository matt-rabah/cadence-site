import { supabaseAdmin as supabase } from "@/lib/supabaseAdmin";

export type TempoEstimate = {
  tempo_bpm: number | null;
  raw_tempo_bpm: number | null;
  tempo_confidence: number | null;
  tempo_note: string | null;
  warnings: {
    code: string;
    message: string;
    severity: "info" | "warning" | "error";
  }[];
};

type WavAudioData = {
  sampleRate: number;
  samples: Float32Array;
};

function readAscii(view: DataView, offset: number, length: number) {
  let value = "";

  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(view.getUint8(offset + index));
  }

  return value;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function normalizeLikelyDoubleTimeTempo(rawTempoBpm: number | null) {
  if (rawTempoBpm === null) {
    return {
      tempo_bpm: null,
      raw_tempo_bpm: null,
      tempo_note: null,
    };
  }

  if (rawTempoBpm > 170) {
    return {
      tempo_bpm: Math.round(rawTempoBpm / 2),
      raw_tempo_bpm: rawTempoBpm,
      tempo_note: "Normalized from likely double-time estimate.",
    };
  }

  return {
    tempo_bpm: rawTempoBpm,
    raw_tempo_bpm: rawTempoBpm,
    tempo_note: null,
  };
}

function decodePcmWav(buffer: Buffer): WavAudioData | null {
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  );

  const view = new DataView(arrayBuffer);

  if (readAscii(view, 0, 4) !== "RIFF" || readAscii(view, 8, 4) !== "WAVE") {
    return null;
  }

  let offset = 12;
  let audioFormat: number | null = null;
  let numberOfChannels: number | null = null;
  let sampleRate: number | null = null;
  let bitsPerSample: number | null = null;
  let dataOffset: number | null = null;
  let dataSize: number | null = null;

  while (offset + 8 <= view.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataOffset = offset + 8;

    if (chunkId === "fmt ") {
      audioFormat = view.getUint16(chunkDataOffset, true);
      numberOfChannels = view.getUint16(chunkDataOffset + 2, true);
      sampleRate = view.getUint32(chunkDataOffset + 4, true);
      bitsPerSample = view.getUint16(chunkDataOffset + 14, true);
    }

    if (chunkId === "data") {
      dataOffset = chunkDataOffset;
      dataSize = chunkSize;
      break;
    }

    offset = chunkDataOffset + chunkSize + (chunkSize % 2);
  }

  if (
    audioFormat !== 1 ||
    !numberOfChannels ||
    !sampleRate ||
    !bitsPerSample ||
    dataOffset === null ||
    dataSize === null
  ) {
    return null;
  }

  if (![16, 24, 32].includes(bitsPerSample)) {
    return null;
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameCount = Math.floor(dataSize / bytesPerSample / numberOfChannels);
  const samples = new Float32Array(frameCount);

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    let mixedSample = 0;

    for (
      let channelIndex = 0;
      channelIndex < numberOfChannels;
      channelIndex += 1
    ) {
      const sampleOffset =
        dataOffset +
        (frameIndex * numberOfChannels + channelIndex) * bytesPerSample;

      let sample = 0;

      if (bitsPerSample === 16) {
        sample = view.getInt16(sampleOffset, true) / 32768;
      }

      if (bitsPerSample === 24) {
        const byte0 = view.getUint8(sampleOffset);
        const byte1 = view.getUint8(sampleOffset + 1);
        const byte2 = view.getUint8(sampleOffset + 2);

        let int24 = byte0 | (byte1 << 8) | (byte2 << 16);

        if (int24 & 0x800000) {
          int24 |= 0xff000000;
        }

        sample = int24 / 8388608;
      }

      if (bitsPerSample === 32) {
        sample = view.getInt32(sampleOffset, true) / 2147483648;
      }

      mixedSample += sample;
    }

    samples[frameIndex] = mixedSample / numberOfChannels;
  }

  return {
    sampleRate,
    samples,
  };
}

function estimateTempoFromSamples(samples: Float32Array, sampleRate: number) {
  const frameSize = 1024;
  const hopSize = 512;
  const frameCount = Math.floor((samples.length - frameSize) / hopSize);

  if (frameCount < 32) {
    return {
      tempo_bpm: null,
      tempo_confidence: null,
    };
  }

  const energy = new Float32Array(frameCount);

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const start = frameIndex * hopSize;
    let sum = 0;

    for (let index = 0; index < frameSize; index += 1) {
      const sample = samples[start + index] ?? 0;
      sum += sample * sample;
    }

    energy[frameIndex] = Math.sqrt(sum / frameSize);
  }

  const onsetEnvelope = new Float32Array(frameCount);

  for (let index = 1; index < frameCount; index += 1) {
    onsetEnvelope[index] = Math.max(0, energy[index] - energy[index - 1]);
  }

  const minBpm = 60;
  const maxBpm = 200;
  const framesPerSecond = sampleRate / hopSize;

  const minLag = Math.floor((60 / maxBpm) * framesPerSecond);
  const maxLag = Math.ceil((60 / minBpm) * framesPerSecond);

  let bestLag = 0;
  let bestScore = 0;
  let scoreTotal = 0;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let score = 0;

    for (let index = lag; index < onsetEnvelope.length; index += 1) {
      score += onsetEnvelope[index] * onsetEnvelope[index - lag];
    }

    scoreTotal += score;

    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  if (!bestLag || bestScore <= 0 || scoreTotal <= 0) {
    return {
      tempo_bpm: null,
      tempo_confidence: null,
    };
  }

  const rawBpm = 60 / (bestLag / framesPerSecond);
  const tempoBpm = Math.round(clamp(rawBpm, minBpm, maxBpm));
  const confidence = Number(clamp(bestScore / scoreTotal, 0, 1).toFixed(3));

  return {
    tempo_bpm: tempoBpm,
    tempo_confidence: confidence,
  };
}

export async function estimateTempoFromStoredAudio(
  filePath: string,
): Promise<TempoEstimate> {
  const { data: fileBlob, error: downloadError } = await supabase.storage
    .from("audio-uploads")
    .download(filePath);

  if (downloadError || !fileBlob) {
    return {
      tempo_bpm: null,
      raw_tempo_bpm: null,
      tempo_confidence: null,
      tempo_note: null,
      warnings: [
        {
          code: "TEMPO_AUDIO_DOWNLOAD_FAILED",
          message: "Audio file could not be downloaded for tempo estimation.",
          severity: "warning",
        },
      ],
    };
  }

  const arrayBuffer = await fileBlob.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const wavData = decodePcmWav(buffer);

  if (!wavData) {
    return {
      tempo_bpm: null,
      raw_tempo_bpm: null,
      tempo_confidence: null,
      tempo_note: null,
      warnings: [
        {
          code: "TEMPO_FORMAT_NOT_SUPPORTED",
          message:
            "Tempo estimation currently supports uncompressed PCM WAV files only.",
          severity: "info",
        },
      ],
    };
  }

  const tempoEstimate = estimateTempoFromSamples(
    wavData.samples,
    wavData.sampleRate,
  );

  if (tempoEstimate.tempo_bpm === null) {
    return {
      tempo_bpm: null,
      raw_tempo_bpm: null,
      tempo_confidence: tempoEstimate.tempo_confidence,
      tempo_note: null,
      warnings: [
        {
          code: "TEMPO_ESTIMATE_FAILED",
          message: "Tempo could not be estimated from this audio file.",
          severity: "warning",
        },
      ],
    };
  }

  const normalizedTempo = normalizeLikelyDoubleTimeTempo(
    tempoEstimate.tempo_bpm,
  );

  return {
    ...normalizedTempo,
    tempo_confidence: tempoEstimate.tempo_confidence,
    warnings: [
      {
        code:
          normalizedTempo.tempo_note === null
            ? "TEMPO_ESTIMATE_EXPERIMENTAL"
            : "TEMPO_NORMALIZED_FROM_DOUBLE_TIME",
        message:
          normalizedTempo.tempo_note === null
            ? "Tempo is an early server-side estimate and may need user confirmation."
            : "Tempo was normalized from a likely double-time pulse estimate and may need user confirmation.",
        severity: "info",
      },
    ],
  };
}