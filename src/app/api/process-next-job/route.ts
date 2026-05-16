import { NextRequest, NextResponse } from "next/server";
import { runAnalysisEngine } from "@/lib/analysisEngine";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ProcessNextJobRequestBody = {
  jobId?: string;
};

type AnalysisJobRecord = {
  id: string;
  audio_upload_id: string;
  status: string;
};

type AudioUploadRecord = {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size_bytes: number | null;
  source: string | null;
};

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

async function readRequestBody(request: NextRequest) {
  try {
    return (await request.json()) as ProcessNextJobRequestBody;
  } catch {
    return {} as ProcessNextJobRequestBody;
  }
}

async function getTargetJob(jobId?: string) {
  if (jobId) {
    const { data, error } = await supabaseAdmin
      .from("analysis_jobs")
      .select("id, audio_upload_id, status")
      .eq("id", jobId)
      .single();

    if (error || !data) {
      return {
        job: null,
        errorMessage: error?.message ?? "Requested analysis job was not found.",
      };
    }

    return {
      job: data as AnalysisJobRecord,
      errorMessage: null,
    };
  }

  const { data, error } = await supabaseAdmin
    .from("analysis_jobs")
    .select("id, audio_upload_id, status")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    return {
      job: null,
      errorMessage: error.message,
    };
  }

  return {
    job: data as AnalysisJobRecord | null,
    errorMessage: null,
  };
}

async function getAudioUpload(audioUploadId: string) {
  const { data, error } = await supabaseAdmin
    .from("audio_uploads")
    .select("id, file_name, file_path, file_type, file_size_bytes, source")
    .eq("id", audioUploadId)
    .single();

  if (error || !data) {
    return {
      audioUpload: null,
      errorMessage: error?.message ?? "Audio upload record was not found.",
    };
  }

  return {
    audioUpload: data as AudioUploadRecord,
    errorMessage: null,
  };
}

async function downloadAudioFile(filePath: string) {
  const { data, error } = await supabaseAdmin.storage
    .from("audio-uploads")
    .download(filePath);

  if (error || !data) {
    return {
      fileBuffer: null,
      errorMessage: error?.message ?? "Audio file could not be downloaded.",
    };
  }

  const arrayBuffer = await data.arrayBuffer();

  return {
    fileBuffer: Buffer.from(arrayBuffer),
    errorMessage: null,
  };
}

async function markJobStatus(jobId: string, status: string, errorMessage?: string) {
  const updatePayload: Record<string, string> = {
    status,
  };

  if (errorMessage) {
    updatePayload.error_message = errorMessage;
  }

  await supabaseAdmin
    .from("analysis_jobs")
    .update(updatePayload)
    .eq("id", jobId);
}

export async function POST(request: NextRequest) {
  const body = await readRequestBody(request);

  const { job, errorMessage: jobErrorMessage } = await getTargetJob(body.jobId);

  if (jobErrorMessage) {
    return jsonResponse(
      {
        ok: false,
        message: jobErrorMessage,
      },
      404,
    );
  }

  if (!job) {
    return jsonResponse(
      {
        ok: false,
        message: "No queued analysis job found.",
      },
      404,
    );
  }

  if (!["queued", "processing", "completed"].includes(job.status)) {
    return jsonResponse(
      {
        ok: false,
        message: `Analysis job is not processable from status: ${job.status}`,
      },
      409,
    );
  }

  await markJobStatus(job.id, "processing");

  const { audioUpload, errorMessage: uploadErrorMessage } =
    await getAudioUpload(job.audio_upload_id);

  if (uploadErrorMessage || !audioUpload) {
    await markJobStatus(
      job.id,
      "failed",
      uploadErrorMessage ?? "Audio upload was not found.",
    );

    return jsonResponse(
      {
        ok: false,
        message: uploadErrorMessage ?? "Audio upload was not found.",
      },
      404,
    );
  }

  const { fileBuffer, errorMessage: downloadErrorMessage } =
    await downloadAudioFile(audioUpload.file_path);

  if (downloadErrorMessage || !fileBuffer) {
    await markJobStatus(
      job.id,
      "failed",
      downloadErrorMessage ?? "Audio file could not be downloaded.",
    );

    return jsonResponse(
      {
        ok: false,
        message: downloadErrorMessage ?? "Audio file could not be downloaded.",
      },
      500,
    );
  }

  try {
    const analysisPayload = await runAnalysisEngine({
      fileBuffer,
      fileName: audioUpload.file_name,
      fileType: audioUpload.file_type,
      fileSizeBytes: audioUpload.file_size_bytes,
      source: audioUpload.source,
    });

    const { data: analysisResult, error: resultError } = await supabaseAdmin
      .from("analysis_results")
      .insert({
        analysis_job_id: job.id,
        summary: analysisPayload.summary,
        detected_key: analysisPayload.detected_key,
        likely_capo: analysisPayload.likely_capo,
        likely_tuning: analysisPayload.likely_tuning,
        chord_draft: analysisPayload.chord_draft,
        analysis_features: analysisPayload.analysis_features,
      })
      .select(
        "id, summary, detected_key, likely_capo, likely_tuning, chord_draft, analysis_features",
      )
      .single();

    if (resultError || !analysisResult) {
      await markJobStatus(
        job.id,
        "failed",
        resultError?.message ?? "Analysis result was not saved.",
      );

      return jsonResponse(
        {
          ok: false,
          message: resultError?.message ?? "Analysis result was not saved.",
        },
        500,
      );
    }

    await markJobStatus(job.id, "completed");

    return jsonResponse({
      ok: true,
      message: "Analysis job processed.",
      result: analysisResult,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unexpected analysis processing error.";

    await markJobStatus(job.id, "failed", message);

    return jsonResponse(
      {
        ok: false,
        message,
      },
      500,
    );
  }
}