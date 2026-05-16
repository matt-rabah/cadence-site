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

function buildTempoDerivedBeatGrid({
  tempoBpm,
  durationSeconds,
  confidence,
}: {
  tempoBpm: number | null;
  durationSeconds: number | null | undefined;
  confidence: number | null;
}): BeatMarker[] {
  if (
    typeof tempoBpm !== "number" ||
    Number.isNaN(tempoBpm) ||
    tempoBpm <= 0 ||
    typeof durationSeconds !== "number" ||
    Number.isNaN(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return [];
  }

  const secondsPerBeat = 60 / tempoBpm;
  const beats: BeatMarker[] = [];

  let currentTimeSeconds = 0;
  let beatIndex = 1;

  while (currentTimeSeconds <= durationSeconds) {
    beats.push({
      index: beatIndex,
      time_seconds: Number(currentTimeSeconds.toFixed(3)),
      confidence,
    });

    currentTimeSeconds += secondsPerBeat;
    beatIndex += 1;
  }

  return beats;
}

export function buildAnalysisFeatures({
  tempoEstimate,
  durationSeconds,
}: {
  tempoEstimate: TempoEstimate;
  durationSeconds: number | null | undefined;
}): AnalysisFeatures {
  const beats = buildTempoDerivedBeatGrid({
    tempoBpm: tempoEstimate.tempo_bpm,
    durationSeconds,
    confidence: tempoEstimate.tempo_confidence,
  });

  const beatWarnings: AnalysisFeatureWarning[] =
    beats.length > 0
      ? [
          {
            code: "BEAT_GRID_DERIVED_FROM_TEMPO",
            message:
              "Beat markers are currently generated from the estimated tempo grid, not from full beat tracking.",
            severity: "info",
          },
        ]
      : [
          {
            code: "BEAT_GRID_NOT_AVAILABLE",
            message:
              "Beat markers could not be generated because tempo or duration was unavailable.",
            severity: "info",
          },
        ];

  return {
    version: "0.1",
    tempo_bpm: tempoEstimate.tempo_bpm,
    raw_tempo_bpm: tempoEstimate.raw_tempo_bpm,
    tempo_confidence: tempoEstimate.tempo_confidence,
    tempo_note: tempoEstimate.tempo_note,
    estimated_key: null,
    key_confidence: null,
    beats,
    sections: [],
    warnings: [
      ...tempoEstimate.warnings,
      ...beatWarnings,
      {
        code: "KEY_SECTION_EXTRACTION_NOT_IMPLEMENTED",
        message: "Key and section extraction have not been implemented yet.",
        severity: "info",
      },
    ],
  };
}