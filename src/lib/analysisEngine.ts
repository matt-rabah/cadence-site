import { getAudioTechnicalMetadata } from "@/lib/audioAnalyzer";
import { buildPlaceholderAnalysisFeatures } from "@/lib/analysisFeatures";
import { buildPlaceholderChordDraft } from "@/lib/placeholderAnalysis";
import { AnalysisChordDraft } from "@/lib/analysisTypes";
import { AnalysisFeatures } from "@/lib/analysisFeatures";

type UploadRecordForAnalysis = {
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size_bytes: number | null;
  source: string | null;
};

export type AnalysisEngineResult = {
  chordDraft: AnalysisChordDraft;
  analysisFeatures: AnalysisFeatures;
};

export async function runAnalysis({
  uploadRecord,
}: {
  uploadRecord: UploadRecordForAnalysis;
}): Promise<AnalysisEngineResult> {
  const audioMetadata = await getAudioTechnicalMetadata(uploadRecord.file_path);

  const chordDraft = buildPlaceholderChordDraft({
    uploadRecord,
    audioMetadata,
  });

  const analysisFeatures = buildPlaceholderAnalysisFeatures();

  return {
    chordDraft,
    analysisFeatures,
  };
}