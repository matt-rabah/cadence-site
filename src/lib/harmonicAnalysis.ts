import type {
  AnalysisFeatureWarning,
  HarmonicAnalysis,
  HarmonicKeyCandidate,
} from "@/lib/analysisTypes";

type ParsedWavAudio = {
  sampleRateHz: number;
  numberOfChannels: number;
  bitsPerSample: number;
  samples: Float32Array;
};

const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];

const MAJOR_PROFILE = [
  6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];

const MINOR_PROFILE = [
  6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
];

function buildUnavailableHarmonicAnalysis(
  message: string,
  code = "HARMONIC_ANALYSIS_NOT_AVAILABLE",
): HarmonicAnalysis {
  return {
    version: "0.1",
    source: "not_available",
    estimated_key: null,
    estimated_mode: null,
    key_confidence: null,
    chroma: Array(12).fill(0),
    candidates: [],
    note: message,
    warnings: [
      {
        code,
        message,
        severity: "info",
      },
    ],
  };
}

function readAscii(buffer: Buffer, start: number, length: number) {
  return buffer.toString("ascii", start, start + length);
}

function parseWavPcm(buffer: Buffer): ParsedWavAudio | null {
  if (buffer.length < 44) {
    return null;
  }

  const riff = readAscii(buffer, 0, 4);
  const wave = readAscii(buffer, 8, 4);

  if (riff !== "RIFF" || wave !== "WAVE") {
    return null;
  }

  let offset = 12;
  let audioFormat: number | null = null;
  let numberOfChannels: number | null = null;
  let sampleRateHz: number | null = null;
  let bitsPerSample: number | null = null;
  let dataStart: number | null = null;
  let dataSize: number | null = null;

  while (offset + 8 <= buffer.length) {
    const chunkId = readAscii(buffer, offset, 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkDataStart = offset + 8;

    if (chunkId === "fmt ") {
      audioFormat = buffer.readUInt16LE(chunkDataStart);
      numberOfChannels = buffer.readUInt16LE(chunkDataStart + 2);
      sampleRateHz = buffer.readUInt32LE(chunkDataStart + 4);
      bitsPerSample = buffer.readUInt16LE(chunkDataStart + 14);
    }

    if (chunkId === "data") {
      dataStart = chunkDataStart;
      dataSize = chunkSize;
      break;
    }

    offset = chunkDataStart + chunkSize + (chunkSize % 2);
  }

  if (
    audioFormat === null ||
    numberOfChannels === null ||
    sampleRateHz === null ||
    bitsPerSample === null ||
    dataStart === null ||
    dataSize === null
  ) {
    return null;
  }

  const isPcmInteger = audioFormat === 1;
  const isFloat = audioFormat === 3;

  if (!isPcmInteger && !isFloat) {
    return null;
  }

  if (![16, 24, 32].includes(bitsPerSample)) {
    return null;
  }

  const bytesPerSample = bitsPerSample / 8;
  const frameCount = Math.floor(dataSize / (bytesPerSample * numberOfChannels));
  const samples = new Float32Array(frameCount);

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    let monoSum = 0;

    for (let channelIndex = 0; channelIndex < numberOfChannels; channelIndex += 1) {
      const sampleOffset =
        dataStart +
        frameIndex * bytesPerSample * numberOfChannels +
        channelIndex * bytesPerSample;

      let sampleValue = 0;

      if (isFloat && bitsPerSample === 32) {
        sampleValue = buffer.readFloatLE(sampleOffset);
      } else if (bitsPerSample === 16) {
        sampleValue = buffer.readInt16LE(sampleOffset) / 32768;
      } else if (bitsPerSample === 24) {
        const raw =
          buffer[sampleOffset] |
          (buffer[sampleOffset + 1] << 8) |
          (buffer[sampleOffset + 2] << 16);

        const signed = raw & 0x800000 ? raw | 0xff000000 : raw;
        sampleValue = signed / 8388608;
      } else if (bitsPerSample === 32) {
        sampleValue = buffer.readInt32LE(sampleOffset) / 2147483648;
      }

      monoSum += sampleValue;
    }

    samples[frameIndex] = monoSum / numberOfChannels;
  }

  return {
    sampleRateHz,
    numberOfChannels,
    bitsPerSample,
    samples,
  };
}

function frequencyToMidi(frequency: number) {
  return 69 + 12 * Math.log2(frequency / 440);
}

function midiToPitchClass(midi: number) {
  const rounded = Math.round(midi);
  return ((rounded % 12) + 12) % 12;
}

function goertzelPower(
  samples: Float32Array,
  sampleRateHz: number,
  frequency: number,
  startIndex: number,
  windowSize: number,
) {
  const normalizedFrequency = frequency / sampleRateHz;
  const coefficient = 2 * Math.cos(2 * Math.PI * normalizedFrequency);

  let q0 = 0;
  let q1 = 0;
  let q2 = 0;

  const endIndex = Math.min(samples.length, startIndex + windowSize);

  for (let index = startIndex; index < endIndex; index += 1) {
    q0 = coefficient * q1 - q2 + samples[index];
    q2 = q1;
    q1 = q0;
  }

  return q1 * q1 + q2 * q2 - coefficient * q1 * q2;
}

function normalizeVector(values: number[]) {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);

  if (total <= 0) {
    return values.map(() => 0);
  }

  return values.map((value) => Math.max(0, value) / total);
}

function rotateProfile(profile: number[], semitones: number) {
  return profile.map((_, index) => profile[(index - semitones + 12) % 12]);
}

function cosineSimilarity(left: number[], right: number[]) {
  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;

  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftMagnitude += left[index] * left[index];
    rightMagnitude += right[index] * right[index];
  }

  if (leftMagnitude === 0 || rightMagnitude === 0) {
    return 0;
  }

  return dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

function estimateKeyFromChroma(chroma: number[]): {
  estimatedKey: string | null;
  estimatedMode: "major" | "minor" | null;
  confidence: number | null;
  candidates: HarmonicKeyCandidate[];
} {
  const normalizedChroma = normalizeVector(chroma);
  const normalizedMajorProfile = normalizeVector(MAJOR_PROFILE);
  const normalizedMinorProfile = normalizeVector(MINOR_PROFILE);

  const candidates: HarmonicKeyCandidate[] = [];

  for (let tonicIndex = 0; tonicIndex < 12; tonicIndex += 1) {
    const tonic = NOTE_NAMES[tonicIndex];

    const majorScore = cosineSimilarity(
      normalizedChroma,
      rotateProfile(normalizedMajorProfile, tonicIndex),
    );

    const minorScore = cosineSimilarity(
      normalizedChroma,
      rotateProfile(normalizedMinorProfile, tonicIndex),
    );

    candidates.push({
      key: `${tonic} major`,
      mode: "major",
      tonic,
      score: Number(majorScore.toFixed(4)),
    });

    candidates.push({
      key: `${tonic} minor`,
      mode: "minor",
      tonic,
      score: Number(minorScore.toFixed(4)),
    });
  }

  candidates.sort((left, right) => right.score - left.score);

  const best = candidates[0];
  const second = candidates[1];

  if (!best) {
    return {
      estimatedKey: null,
      estimatedMode: null,
      confidence: null,
      candidates: [],
    };
  }

  const margin = second ? best.score - second.score : best.score;
  const confidence = Math.max(0, Math.min(1, margin * 5));

  return {
    estimatedKey: best.key,
    estimatedMode: best.mode,
    confidence: Number(confidence.toFixed(4)),
    candidates: candidates.slice(0, 8),
  };
}

function extractGlobalChroma(samples: Float32Array, sampleRateHz: number) {
  const chroma = Array(12).fill(0) as number[];

  const minFrequency = 82.41;
  const maxFrequency = 987.77;
  const binsPerOctave = 12;
  const windowSeconds = 1.5;
  const hopSeconds = 0.75;

  const windowSize = Math.max(1024, Math.floor(sampleRateHz * windowSeconds));
  const hopSize = Math.max(512, Math.floor(sampleRateHz * hopSeconds));

  const frequencies: number[] = [];

  for (
    let frequency = minFrequency;
    frequency <= maxFrequency;
    frequency *= Math.pow(2, 1 / binsPerOctave)
  ) {
    frequencies.push(frequency);
  }

  for (
    let startIndex = 0;
    startIndex + windowSize <= samples.length;
    startIndex += hopSize
  ) {
    for (const frequency of frequencies) {
      const midi = frequencyToMidi(frequency);
      const pitchClass = midiToPitchClass(midi);
      const power = goertzelPower(
        samples,
        sampleRateHz,
        frequency,
        startIndex,
        windowSize,
      );

      chroma[pitchClass] += Math.log1p(power);
    }
  }

  const normalized = normalizeVector(chroma);

  return normalized.map((value) => Number(value.toFixed(6)));
}

export function analyzeHarmonicContentFromBuffer(buffer: Buffer): HarmonicAnalysis {
  const warnings: AnalysisFeatureWarning[] = [];

  const parsedAudio = parseWavPcm(buffer);

  if (!parsedAudio) {
    return buildUnavailableHarmonicAnalysis(
      "Harmonic analysis currently supports uncompressed PCM WAV files only.",
      "HARMONIC_ANALYSIS_WAV_PCM_ONLY",
    );
  }

  if (parsedAudio.samples.length === 0) {
    return buildUnavailableHarmonicAnalysis(
      "No audio samples were available for harmonic analysis.",
      "HARMONIC_ANALYSIS_EMPTY_AUDIO",
    );
  }

  const maxAnalysisSeconds = 180;
  const maxSamples = parsedAudio.sampleRateHz * maxAnalysisSeconds;
  const samples =
    parsedAudio.samples.length > maxSamples
      ? parsedAudio.samples.slice(0, maxSamples)
      : parsedAudio.samples;

  if (parsedAudio.samples.length > maxSamples) {
    warnings.push({
      code: "HARMONIC_ANALYSIS_TRUNCATED",
      message:
        "Harmonic analysis used the first 180 seconds of audio to keep processing bounded.",
      severity: "info",
    });
  }

  const chroma = extractGlobalChroma(samples, parsedAudio.sampleRateHz);
  const keyEstimate = estimateKeyFromChroma(chroma);

  const keyConfidence = keyEstimate.confidence;

  if (typeof keyConfidence === "number" && keyConfidence < 0.08) {
    warnings.push({
      code: "KEY_CONFIDENCE_LOW",
      message:
        "Estimated key confidence is low. Treat this as early harmonic evidence, not a final key decision.",
      severity: "info",
    });
  }

  return {
    version: "0.1",
    source: "wav_pcm_chroma_v1",
    estimated_key: keyEstimate.estimatedKey,
    estimated_mode: keyEstimate.estimatedMode,
    key_confidence: keyConfidence,
    chroma,
    candidates: keyEstimate.candidates,
    note:
      "Estimated key is derived from rough global chroma energy. Chord extraction is still placeholder-only.",
    warnings,
  };
}