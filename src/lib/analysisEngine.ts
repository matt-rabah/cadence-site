import { getAudioTechnicalMetadata } from "@/lib/audioAnalyzer";
import { buildPlaceholderChordDraft } from "@/lib/placeholderAnalysis";
import { AnalysisChordDraft } from "@/lib/analysisTypes";

type UploadRecordForAnalysis = {
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size_bytes: number | null;
  source: string | null;
};

export async function runAnalysis({
  uploadRecord,
}: {
  uploadRecord: UploadRecordForAnalysis;
}): Promise<AnalysisChordDraft> {
  const audioMetadata = await getAudioTechnicalMetadata(uploadRecord.file_path);

  return buildPlaceholderChordDraft({
    uploadRecord,
    audioMetadata,
  });
}