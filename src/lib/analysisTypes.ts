export type AnalysisWarning = {
  code: string;
  message: string;
  severity: "info" | "warning" | "error";
};

export type AnalysisFeatureWarning = {
  code: string;
  message: string;
  severity: "info" | "warning" | "error";
};

export type KnownSetup = {
  capo_fret: number | null;
  tuning: string | null;
  source: "user_provided" | "not_provided";
};

export type KeyInterpretation = {
  sounding_key: string | null;
  played_shape_key: string | null;
  capo_fret: number | null;
  tuning: string | null;
  note: string;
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

export type BeatMarker = {
  index: number;
  time_seconds: number;
  confidence: number | null;
};

export type BarMarker = {
  index: number;
  start_time_seconds: number;
  end_time_seconds: number | null;
  start_beat_index: number;
  end_beat_index: number;
  beats_per_bar: number;
  confidence: number | null;
};

export type SectionMarker = {
  name: string;
  start_bar: number;
  end_bar: number;
  start_time_seconds: number;
  end_time_seconds: number | null;
  source: "generated";
  confidence: number | null;
};

export type MeterEstimate = {
  beats_per_bar: number;
  beat_unit: number;
  source: "assumed";
  note: string;
};

export type HarmonicKeyCandidate = {
  key: string;
  mode: "major" | "minor";
  tonic: string;
  score: number;
};

export type HarmonicAnalysis = {
  version: "0.1";
  source: "wav_pcm_chroma_v1" | "not_available";
  estimated_key: string | null;
  estimated_mode: "major" | "minor" | null;
  key_confidence: number | null;
  chroma: number[];
  candidates: HarmonicKeyCandidate[];
  note: string;
  warnings: AnalysisFeatureWarning[];
};

export type AnalysisFeatures = {
  version: "0.1";
  tempo_bpm: number | null;
  raw_tempo_bpm: number | null;
  tempo_confidence: number | null;
  tempo_note: string | null;
  meter: MeterEstimate;
  estimated_key: string | null;
  key_confidence: number | null;
  known_setup: KnownSetup;
  key_interpretation: KeyInterpretation;
  harmonic_analysis: HarmonicAnalysis;
  beats: BeatMarker[];
  bars: BarMarker[];
  sections: SectionMarker[];
  warnings: AnalysisFeatureWarning[];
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

export type AnalysisResultPayload = {
  summary: string;
  detected_key: string | null;
  likely_capo: string | null;
  likely_tuning: string | null;
  chord_draft: AnalysisChordDraft;
  analysis_features: AnalysisFeatures;
};

export type ChartExportPayload = {
  export_version: "0.1";
  export_type: "cadence_placeholder_chart";
  generated_at: string;
  analysis_result_id: string;
  export_notes: string[];
  chord_draft: AnalysisChordDraft;
  analysis_features: AnalysisFeatures | null;
};