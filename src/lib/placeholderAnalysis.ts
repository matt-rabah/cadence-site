import type {
  AnalysisChordDraft,
  AnalysisFeatures,
  AnalysisWarning,
  ChordBar,
  FileMetadata,
} from "@/lib/analysisTypes";

type BuildPlaceholderAnalysisInput = {
  fileMetadata: FileMetadata;
  analysisFeatures: AnalysisFeatures;
};

const PLACEHOLDER_PROGRESSION = ["G", "D", "Em", "C"];

function buildWarnings(): AnalysisWarning[] {
  return [
    {
      code: "PLACEHOLDER_CHORDS",
      message:
        "The placeholder G · D · Em · C progression has been repeated across the generated bar grid. Real chord extraction has not been implemented yet.",
      severity: "info",
    },
    {
      code: "GENERATED_TIMING",
      message:
        "Chord timing is generated from estimated tempo and assumed meter, not real beat/downbeat detection.",
      severity: "info",
    },
  ];
}

function inferBassNote(chord: string) {
  if (chord.startsWith("Em")) {
    return "E";
  }

  const rootMatch = chord.match(/^[A-G](#|b)?/);

  return rootMatch?.[0] ?? null;
}

function buildChordBars(analysisFeatures: AnalysisFeatures): ChordBar[] {
  const generatedBars = analysisFeatures.bars ?? [];

  if (generatedBars.length === 0) {
    return [];
  }

  return generatedBars.map((bar, index) => {
    const soundingChord =
      PLACEHOLDER_PROGRESSION[index % PLACEHOLDER_PROGRESSION.length];

    return {
      bar: bar.index,
      start_time_seconds: bar.start_time_seconds,
      end_time_seconds: bar.end_time_seconds,
      played_shape: soundingChord,
      sounding_chord: soundingChord,
      bass_note: inferBassNote(soundingChord),
      confidence: 0,
    };
  });
}

export function buildPlaceholderAnalysis({
  fileMetadata,
  analysisFeatures,
}: BuildPlaceholderAnalysisInput): AnalysisChordDraft {
  const chordBars = buildChordBars(analysisFeatures);
  const warnings = buildWarnings();

  return {
    version: "0.1",
    summary:
      "Placeholder chord draft. Real chord extraction has not been implemented yet.",
    file_metadata: fileMetadata,
    detected_key: analysisFeatures.estimated_key,
    likely_capo: null,
    likely_tuning: null,
    confidence_score: null,
    setup_notes: [
      "No real capo, tuning, voicing, or timing analysis has been run yet.",
    ],
    sections:
      chordBars.length > 0
        ? [
            {
              name: "Full song",
              bars: chordBars,
            },
          ]
        : [],
    timing_notes: [
      "Timing values are generated from estimated tempo and assumed 4/4 meter.",
    ],
    warnings,
  };
}

export default buildPlaceholderAnalysis;