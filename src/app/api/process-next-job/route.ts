import { NextRequest, NextResponse } from "next/server";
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

  const { data: resultRecord, error: resultError } = await supabase
    .from("analysis_results")
    .insert({
      analysis_job_id: job.id,
      summary:
        "Placeholder analysis result. Real chord interpretation has not been implemented yet.",
      detected_key: "Pending",
      likely_capo: "Pending",
      likely_tuning: "Pending",
      chord_draft: [
        {
          section: "Demo",
          chords: ["G", "D", "Em", "C"],
          note: "Placeholder progression only.",
        },
      ],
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