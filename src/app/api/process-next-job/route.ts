import { NextRequest, NextResponse } from "next/server";
import { getAudioTechnicalMetadata } from "@/lib/audioAnalyzer";
import { buildPlaceholderChordDraft } from "@/lib/placeholderAnalysis";
import { supabaseAdmin as supabase } from "@/lib/supabaseAdmin";

type ProcessJobRequest = {
  jobId?: string;
};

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

  const placeholderChordDraft = buildPlaceholderChordDraft({
    uploadRecord,
    audioMetadata,
  });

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