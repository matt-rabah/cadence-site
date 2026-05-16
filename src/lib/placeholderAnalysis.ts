import { AnalysisChordDraft } from "@/lib/analysisTypes";
import { AudioTechnicalMetadata } from "@/lib/audioAnalyzer";
import { BarMarker } from "@/lib/analysisFeatures";

type UploadRecordForPlaceholderAnalysis = {
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size_bytes: number | null;
  source: string | null;
};

type BuildPlaceholderChordDraftInput = {
  uploadRecord: UploadRecordForPlaceholderAnalysis;
  audioMetadata: AudioTechnicalMetadata;
  bars?: BarMarker[];
};

const placeholderProgression = [
  {
    played_shape: "G",
    sounding_chord: "G",
    bass_note: "G",
  },
  {
    played_shape: "D",
    sounding_chord: "D",
    bass_note: "D",
  },
  {
    played_shape: "Em",
    sounding_chord: "Em",
    bass_note: "E",
  },
  {
    played_shape: "C",
    sounding_chord: "C",
    bass_note: "C",
  },
];

function formatFileSizeMb(fileSizeBytes: number | null) {
  if (typeof fileSizeBytes !== "number" || Number.isNaN(fileSizeBytes)) {
    return null;
  }

  return Number((fileSizeBytes / 1024 / 1024).toFixed(2));
}

function buildFallbackDemoBars() {
  return placeholderProgression.map((chord, index) => ({
    bar: index + 1,
    start_time_seconds: null,
    end_time_seconds: null,
    played_shape: chord.played_shape,
    sounding_chord: chord.sounding_chord,
    bass_note: chord.bass_note,
    confidence: 0,
  }));
}

function buildChordBarsFromGeneratedBars(bars: BarMarker[]) {
  if (bars.length === 0) {
    return buildFallbackDemoBars();
  }

  return bars.map((bar, index) => {
    const chord = placeholderProgression[index % placeholderProgression.length];

    return {
      bar: bar.index,
      start_time_seconds: bar.start_time_seconds,
      end_time_seconds: bar.end_time_seconds,
      played_shape: chord.played_shape,
      sounding_chord: chord.sounding_chord,
      bass_note: chord.bass_note,
      confidence: 0,
    };
  });
}

export function buildPlaceholderChordDraft({
  uploadRecord,
  audioMetadata,
  bars = [],
}: BuildPlaceholderChordDraftInput): AnalysisChordDraft {
  const chordBars = buildChordBarsFromGeneratedBars(bars);
  const isGeneratedFromBarGrid = bars.length > 0;

  return {
    version: "0.1",
    summary:
      "Placeholder analysis result. File metadata and technical audio metadata have been read from the uploaded audio record. Real chord interpretation has not been implemented yet.",
    file_metadata: {
      file_name: uploadRecord.file_name,
      file_type: uploadRecord.file_type,
      codec: audioMetadata.codec,
      container: audioMetadata.container,
      file_size_bytes: uploadRecord.file_size_bytes,
      file_size_mb: formatFileSizeMb(uploadRecord.file_size_bytes),
      duration_seconds: audioMetadata.duration_seconds,
      sample_rate_hz: audioMetadata.sample_rate_hz,
      bits_per_sample: audioMetadata.bits_per_sample,
      number_of_channels: audioMetadata.number_of_channels,
      bitrate_bps: audioMetadata.bitrate_bps,
      source: uploadRecord.source,
    },
    detected_key: null,
    likely_capo: null,
    likely_tuning: null,
    confidence_score: null,
    setup_notes: [
      "No real capo, tuning, voicing, or timing analysis has been run yet.",
    ],
    sections: [
      {
        name: isGeneratedFromBarGrid ? "Full song" : "Demo",
        bars: chordBars,
      },
    ],
    timing_notes: isGeneratedFromBarGrid
      ? [
          "Chord timing is currently inherited from the generated tempo-derived bar grid.",
        ]
      : ["Timing values are null until audio analysis is implemented."],
    warnings: [
      {
        code: "PLACEHOLDER_RESULT",
        message:
          "This is a placeholder result used to validate the application flow.",
        severity: "info",
      },
      {
        code: isGeneratedFromBarGrid
          ? "PLACEHOLDER_CHORDS_REPEATED_ACROSS_BAR_GRID"
          : "PLACEHOLDER_DEMO_PROGRESSION",
        message: isGeneratedFromBarGrid
          ? "The placeholder G · D · Em · C progression has been repeated across the generated bar grid. Real chord extraction has not been implemented yet."
          : "The placeholder G · D · Em · C progression is being shown as a fixed demo. Real chord extraction has not been implemented yet.",
        severity: "info",
      },
    ],
  };
}