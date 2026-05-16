export type AnalysisWarning = {
  code: string;
  message: string;
  severity: "info" | "warning" | "error";
};

export type ChordBar = {
  bar: number;
  start_time_seconds: number | null;
  end_time_seconds: number | null;
  played_shape: string | null;
  sounding_chord: string;
  bass_note: string | null;
  confidence: number;
};

export type ChordSection = {
  name: string;
  bars: ChordBar[];
};

export type AnalysisChordDraft = {
  version: "0.1";
  summary: string;
  detected_key: string | null;
  likely_capo: string | null;
  likely_tuning: string | null;
  confidence_score: number | null;
  setup_notes: string[];
  sections: ChordSection[];
  timing_notes: string[];
  warnings: AnalysisWarning[];
};