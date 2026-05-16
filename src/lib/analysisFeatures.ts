import { TempoEstimate } from "@/lib/tempoAnalyzer";

export type AnalysisFeatureWarning = {
  code: string;
  message: string;
  severity: "info" | "warning" | "error";
};

export type BeatMarker = {
  index: number;
  time_seconds: number;
  confidence: number | null;
};

export type AnalysisFeatures = {
  version: "0.1";
  tempo_bpm: number | null;
  raw_tempo_bpm: number | null;
  tempo_confidence: number | null;
  tempo_note: string | null;
  estimated_key: string | null;
  key_confidence: number | null;
  beats: BeatMarker[];
  sections: [];
  warnings: AnalysisFeatureWarning[];
};

export function buildAnalysisFeatures({
  tempoEstimate,
}: {
  tempoEstimate: TempoEstimate;
}): AnalysisFeatures {
  return {
    version: "0.1",
    tempo_bpm: tempoEstimate.tempo_bpm,
    raw_tempo_bpm: tempoEstimate.raw_tempo_bpm,
    tempo_confidence: tempoEstimate.tempo_confidence,
    tempo_note: tempoEstimate.tempo_note,
    estimated_key: null,
    key_confidence: null,
    beats: [],
    sections: [],
    warnings: [
      ...tempoEstimate.warnings,
      {
        code: "KEY_BEAT_SECTION_EXTRACTION_NOT_IMPLEMENTED",
        message:
          "Key, beat, and section extraction have not been implemented yet.",
        severity: "info",
      },
    ],
  };
}