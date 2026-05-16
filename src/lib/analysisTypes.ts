export type AnalysisWarning = {
  code: string;
  message: string;
  severity: "info" | "warning" | "error";
};

export type FileMetadata = {
  file_name: string;
  file_type: string | null;
  codec: string | null;
  container: string | null;
  file_size_bytes: number | null;
  file_size_mb: number | null;
  duration_seconds: number | null;
  sample_rate_hz: number | null;
  bits_per_sample: number | null;
  number_of_channels: number | null;
  bitrate_bps: number | null;
  source: string | null;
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
  file_metadata: FileMetadata;
  detected_key: string | null;
  likely_capo: string | null;
  likely_tuning: string | null;
  confidence_score: number | null;
  setup_notes: string[];
  sections: ChordSection[];
  timing_notes: string[];
  warnings: AnalysisWarning[];
};

export type ChartExportPayload = {
  export_version: "0.1";
  export_type: "cadence_placeholder_chart";
  generated_at: string;
  analysis_result_id: string;
  export_notes: string[];
  chord_draft: AnalysisChordDraft;
  analysis_features: unknown;
};