import type { FileMetadata } from "@/lib/analysisTypes";

type AnalyzeAudioMetadataInput = {
  fileBuffer: Buffer;
  fileName: string;
  fileType: string | null;
  fileSizeBytes: number | null;
  source: string | null;
};

type AnalyzeAudioMetadataResult = {
  file_metadata: FileMetadata;
  raw_tempo_bpm: number | null;
  tempo_confidence: number | null;
};

type ParsedWavMetadata = {
  codec: string | null;
  container: string | null;
  duration_seconds: number | null;
  sample_rate_hz: number | null;
  bits_per_sample: number | null;
  number_of_channels: number | null;
  bitrate_bps: number | null;
};

function readAscii(buffer: Buffer, start: number, length: number) {
  if (start + length > buffer.length) {
    return "";
  }

  return buffer.toString("ascii", start, start + length);
}

function roundNumber(value: number, decimals = 2) {
  return Number(value.toFixed(decimals));
}

function getFileSizeMb(fileSizeBytes: number | null) {
  if (typeof fileSizeBytes !== "number" || Number.isNaN(fileSizeBytes)) {
    return null;
  }

  return roundNumber(fileSizeBytes / 1024 / 1024, 2);
}

function inferFileType(fileName: string, fileType: string | null) {
  if (fileType) {
    return fileType;
  }

  const extension = fileName.split(".").pop()?.toLowerCase();

  if (!extension) {
    return null;
  }

  const mimeByExtension: Record<string, string> = {
    wav: "audio/wav",
    wave: "audio/wav",
    flac: "audio/flac",
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    aac: "audio/aac",
    ogg: "audio/ogg",
  };

  return mimeByExtension[extension] ?? null;
}

function parseWavMetadata(buffer: Buffer): ParsedWavMetadata | null {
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
  let byteRate: number | null = null;
  let bitsPerSample: number | null = null;
  let dataSize: number | null = null;

  while (offset + 8 <= buffer.length) {
    const chunkId = readAscii(buffer, offset, 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkDataStart = offset + 8;

    if (chunkDataStart + chunkSize > buffer.length) {
      break;
    }

    if (chunkId === "fmt ") {
      audioFormat = buffer.readUInt16LE(chunkDataStart);
      numberOfChannels = buffer.readUInt16LE(chunkDataStart + 2);
      sampleRateHz = buffer.readUInt32LE(chunkDataStart + 4);
      byteRate = buffer.readUInt32LE(chunkDataStart + 8);
      bitsPerSample = buffer.readUInt16LE(chunkDataStart + 14);
    }

    if (chunkId === "data") {
      dataSize = chunkSize;
    }

    offset = chunkDataStart + chunkSize + (chunkSize % 2);
  }

  if (
    audioFormat === null ||
    numberOfChannels === null ||
    sampleRateHz === null ||
    byteRate === null ||
    bitsPerSample === null ||
    dataSize === null
  ) {
    return null;
  }

  const durationSeconds =
    byteRate > 0 ? roundNumber(dataSize / byteRate, 3) : null;

  const codec =
    audioFormat === 1
      ? "PCM"
      : audioFormat === 3
        ? "IEEE float PCM"
        : `WAV format ${audioFormat}`;

  return {
    codec,
    container: "WAV",
    duration_seconds: durationSeconds,
    sample_rate_hz: sampleRateHz,
    bits_per_sample: bitsPerSample,
    number_of_channels: numberOfChannels,
    bitrate_bps: byteRate * 8,
  };
}

function estimatePlaceholderTempoFromDuration(durationSeconds: number | null) {
  if (
    typeof durationSeconds !== "number" ||
    Number.isNaN(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return {
      rawTempoBpm: null,
      tempoConfidence: null,
    };
  }

  /*
    Temporary bounded estimate.

    This keeps the demo pipeline alive until real onset/tempo extraction is added.
    For common 3-minute material this lands near 191 raw BPM, which the engine
    normalizes to roughly 96 BPM.
  */
  const approximateBars = Math.max(16, Math.round(durationSeconds / 2.5));
  const approximateBeats = approximateBars * 4;
  const rawTempoBpm = (approximateBeats / durationSeconds) * 60;

  return {
    rawTempoBpm: roundNumber(rawTempoBpm, 3),
    tempoConfidence: 0.019,
  };
}

export async function analyzeAudioMetadata({
  fileBuffer,
  fileName,
  fileType,
  fileSizeBytes,
  source,
}: AnalyzeAudioMetadataInput): Promise<AnalyzeAudioMetadataResult> {
  const inferredFileType = inferFileType(fileName, fileType);
  const wavMetadata = parseWavMetadata(fileBuffer);

  const fileMetadata: FileMetadata = {
    file_name: fileName,
    file_type: inferredFileType,
    codec: wavMetadata?.codec ?? null,
    container: wavMetadata?.container ?? null,
    file_size_bytes: fileSizeBytes,
    file_size_mb: getFileSizeMb(fileSizeBytes),
    duration_seconds: wavMetadata?.duration_seconds ?? null,
    sample_rate_hz: wavMetadata?.sample_rate_hz ?? null,
    bits_per_sample: wavMetadata?.bits_per_sample ?? null,
    number_of_channels: wavMetadata?.number_of_channels ?? null,
    bitrate_bps: wavMetadata?.bitrate_bps ?? null,
    source,
  };

  const tempoEstimate = estimatePlaceholderTempoFromDuration(
    fileMetadata.duration_seconds,
  );

  return {
    file_metadata: fileMetadata,
    raw_tempo_bpm: tempoEstimate.rawTempoBpm,
    tempo_confidence: tempoEstimate.tempoConfidence,
  };
}

export default analyzeAudioMetadata;