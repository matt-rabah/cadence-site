import { parseBuffer } from "music-metadata";
import { supabaseAdmin as supabase } from "@/lib/supabaseAdmin";

export type AudioTechnicalMetadata = {
  duration_seconds: number | null;
  sample_rate_hz: number | null;
  bits_per_sample: number | null;
  number_of_channels: number | null;
  bitrate_bps: number | null;
  codec: string | null;
  container: string | null;
};

function normalizeContainer(container: string | undefined) {
  if (!container) {
    return null;
  }

  const normalized = container.toLowerCase();

  if (normalized.includes("wave") || normalized.includes("wav")) {
    return "WAV";
  }

  if (normalized.includes("flac")) {
    return "FLAC";
  }

  if (normalized.includes("mpeg")) {
    return "MP3";
  }

  if (normalized.includes("mp4") || normalized.includes("m4a")) {
    return "M4A";
  }

  if (normalized.includes("ogg")) {
    return "OGG";
  }

  return container;
}

function normalizeCodec(codec: string | undefined) {
  if (!codec) {
    return null;
  }

  const normalized = codec.toLowerCase();

  if (normalized.includes("pcm")) {
    return "PCM";
  }

  if (normalized.includes("flac")) {
    return "FLAC";
  }

  if (normalized.includes("mpeg") || normalized.includes("mp3")) {
    return "MP3";
  }

  if (normalized.includes("aac")) {
    return "AAC";
  }

  if (normalized.includes("alac")) {
    return "ALAC";
  }

  return codec;
}

export async function getAudioTechnicalMetadata(
  filePath: string,
): Promise<AudioTechnicalMetadata> {
  const fallback: AudioTechnicalMetadata = {
    duration_seconds: null,
    sample_rate_hz: null,
    bits_per_sample: null,
    number_of_channels: null,
    bitrate_bps: null,
    codec: null,
    container: null,
  };

  const { data: fileBlob, error: downloadError } = await supabase.storage
    .from("audio-uploads")
    .download(filePath);

  if (downloadError || !fileBlob) {
    return fallback;
  }

  const arrayBuffer = await fileBlob.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  try {
    const metadata = await parseBuffer(buffer);

    return {
      duration_seconds:
        typeof metadata.format.duration === "number"
          ? Number(metadata.format.duration.toFixed(2))
          : null,
      sample_rate_hz:
        typeof metadata.format.sampleRate === "number"
          ? metadata.format.sampleRate
          : null,
      bits_per_sample:
        typeof metadata.format.bitsPerSample === "number"
          ? metadata.format.bitsPerSample
          : null,
      number_of_channels:
        typeof metadata.format.numberOfChannels === "number"
          ? metadata.format.numberOfChannels
          : null,
      bitrate_bps:
        typeof metadata.format.bitrate === "number"
          ? Math.round(metadata.format.bitrate)
          : null,
      codec: normalizeCodec(metadata.format.codec),
      container: normalizeContainer(metadata.format.container),
    };
  } catch {
    return fallback;
  }
}