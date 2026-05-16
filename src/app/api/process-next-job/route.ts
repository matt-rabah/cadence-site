import { NextRequest, NextResponse } from "next/server";
import { parseBuffer } from "music-metadata";
import { supabaseAdmin as supabase } from "@/lib/supabaseAdmin";
import { AnalysisChordDraft } from "@/lib/analysisTypes";

type ProcessJobRequest = {
  jobId?: string;
};

type AudioTechnicalMetadata = {
  duration_seconds: number | null;
  sample_rate_hz: number | null;
  bits_per_sample: number | null;
  number_of_channels: number | null;
  bitrate_bps: number | null;
  codec: string | null;
  container: string | null;
};

function bytesToMegabytes(bytes: number | null) {
  if (bytes === null) {
    return null;
  }

  return Number((bytes / 1024 / 1024).toFixed(2));
}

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

async function getAudioTechnicalMetadata(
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

export async function POST(request: NextRequest) {
  let requestedJobId = "";

  try {
    const body = (await request.json()) as ProcessJobRequest;
    requestedJobId = body.jobId ?? "";
  } catch {
    requestedJobId = "";
  }

  let jobQuery = supabase
    .from("analysis_jobs")
    .select("id, audio_upload_id, status")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(1);

  if (requestedJobId) {
    jobQuery = supabase
      .from("analysis_jobs")
      .select("id, audio_upload_id, status")
      .eq("id", requestedJobId)
      .eq("status", "queued")
      .limit(1);
  }

  const { data: jobs, error: jobFetchError } = await jobQuery;
  const job = jobs?.[0];

  if (jobFetchError || !job) {
    return NextResponse.json(
      {
        ok: false,
        message: requestedJobId
          ? "No queued analysis job found for this upload."
          : "No queued analysis jobs found.",
      },
      { status: 404 },
    );
  }

  const { data: uploadRecord, error: uploadFetchError } = await supabase
    .from("audio_uploads")
    .select("file_name, file_path, file_type, file_size_bytes, source")
    .eq("id", job.audio_upload_id)
    .single();

  if (uploadFetchError || !uploadRecord) {
    return NextResponse.json(
      {
        ok: false,
        message:
          uploadFetchError?.message ??
          "Could not find the audio upload connected to this job.",
      },
      { status: 500 },
    );
  }

  const { error: processingError } = await supabase
    .from("analysis_jobs")
    .update({ status: "processing" })
    .eq("id", job.id);

  if (processingError) {
    return NextResponse.json(
      {
        ok: false,
        message: processingError.message,
      },
      { status: 500 },
    );
  }

  const audioMetadata = await getAudioTechnicalMetadata(uploadRecord.file_path);

  const placeholderChordDraft: AnalysisChordDraft = {
    version: "0.1",
    summary:
      "Placeholder analysis result. File metadata and technical audio metadata have been read from the uploaded audio record. Real chord interpretation has not been implemented yet.",
    file_metadata: {
      file_name: uploadRecord.file_name,
      file_type: uploadRecord.file_type,
      codec: audioMetadata.codec,
      container: audioMetadata.container,
      file_size_bytes: uploadRecord.file_size_bytes,
      file_size_mb: bytesToMegabytes(uploadRecord.file_size_bytes),
      duration_seconds: audioMetadata.duration_seconds,
      sample_rate_hz: audioMetadata.sample_rate_hz,
      bits_per_sample: audioMetadata.bits_per_sample,
      number_of_channels: audioMetadata.number_of_channels,
      bitrate_bps: audioMetadata.bitrate_bps,
      source: uploadRecord.source,
    },
    detected_key: null,
    likely_capo: null,
    likely_tuning: null,
    confidence_score: null,
    setup_notes: [
      "No real capo, tuning, voicing, or timing analysis has been run yet.",
    ],
    sections: [
      {
        name: "Demo",
        bars: [
          {
            bar: 1,
            start_time_seconds: null,
            end_time_seconds: null,
            played_shape: "G",
            sounding_chord: "G",
            bass_note: "G",
            confidence: 0,
          },
          {
            bar: 2,
            start_time_seconds: null,
            end_time_seconds: null,
            played_shape: "D",
            sounding_chord: "D",
            bass_note: "D",
            confidence: 0,
          },
          {
            bar: 3,
            start_time_seconds: null,
            end_time_seconds: null,
            played_shape: "Em",
            sounding_chord: "Em",
            bass_note: "E",
            confidence: 0,
          },
          {
            bar: 4,
            start_time_seconds: null,
            end_time_seconds: null,
            played_shape: "C",
            sounding_chord: "C",
            bass_note: "C",
            confidence: 0,
          },
        ],
      },
    ],
    timing_notes:
      audioMetadata.duration_seconds === null
        ? ["Duration could not be extracted from this file yet."]
        : [
            `Duration extracted from uploaded file: ${audioMetadata.duration_seconds} seconds.`,
          ],
    warnings: [
      {
        code: "PLACEHOLDER_RESULT",
        message:
          "This is a placeholder result used to validate the application flow.",
        severity: "info",
      },
    ],
  };

  const { data: resultRecord, error: resultError } = await supabase
    .from("analysis_results")
    .insert({
      analysis_job_id: job.id,
      summary: placeholderChordDraft.summary,
      detected_key: placeholderChordDraft.detected_key,
      likely_capo: placeholderChordDraft.likely_capo,
      likely_tuning: placeholderChordDraft.likely_tuning,
      chord_draft: placeholderChordDraft,
    })
    .select("id, summary, detected_key, likely_capo, likely_tuning, chord_draft")
    .single();

  if (resultError || !resultRecord) {
    await supabase
      .from("analysis_jobs")
      .update({
        status: "error",
        error_message: resultError?.message ?? "Analysis result was not created.",
      })
      .eq("id", job.id);

    return NextResponse.json(
      {
        ok: false,
        message: resultError?.message ?? "Analysis result was not created.",
      },
      { status: 500 },
    );
  }

  const { error: completeError } = await supabase
    .from("analysis_jobs")
    .update({ status: "completed" })
    .eq("id", job.id);

  if (completeError) {
    return NextResponse.json(
      {
        ok: false,
        message: completeError.message,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    message: "Queued job processed with placeholder result.",
    jobId: job.id,
    result: resultRecord,
  });
}