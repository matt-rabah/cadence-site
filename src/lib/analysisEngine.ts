import { analyzeAudioMetadata } from "@/lib/audioAnalyzer";
import { analyzeHarmonicContentFromBuffer } from "@/lib/harmonicAnalysis";
import { buildPlaceholderAnalysis } from "@/lib/placeholderAnalysis";
import {
  formatCapoLabel,
  getPlayedShapeKeyFromCapo,
  normalizeCapoFret,
} from "@/lib/musicTheory";
import type {
  AnalysisFeatureWarning,
  AnalysisFeatures,
  AnalysisResultPayload,
  BarMarker,
  BeatMarker,
  FileMetadata,
  KnownSetup,
  KeyInterpretation,
  MeterEstimate,
  SectionMarker,
} from "@/lib/analysisTypes";

type AnalysisEngineInput = {
  fileBuffer: Buffer;
  fileName: string;
  fileType: string | null;
  fileSizeBytes: number | null;
  source: string | null;
  knownCapoFret?: number | string | null;
  knownTuning?: string | null;
};

function normalizeTempo(rawTempoBpm: number | null) {
  if (typeof rawTempoBpm !== "number" || Number.isNaN(rawTempoBpm)) {
    return {
      tempoBpm: null,
      tempoNote: "Tempo detection did not return a usable value.",
    };
  }

  if (rawTempoBpm >= 160) {
    return {
      tempoBpm: rawTempoBpm / 2,
      tempoNote: "Normalized from likely double-time estimate.",
    };
  }

  if (rawTempoBpm < 60) {
    return {
      tempoBpm: rawTempoBpm * 2,
      tempoNote: "Normalized from likely half-time estimate.",
    };
  }

  return {
    tempoBpm: rawTempoBpm,
    tempoNote: "Tempo estimate used as detected.",
  };
}

function buildKnownSetup({
  knownCapoFret,
  knownTuning,
}: {
  knownCapoFret?: number | string | null;
  knownTuning?: string | null;
}): KnownSetup {
  const capoFret = normalizeCapoFret(knownCapoFret);
  const tuning = knownTuning?.trim() || null;

  return {
    capo_fret: capoFret,
    tuning,
    source: capoFret !== null || tuning !== null ? "user_provided" : "not_provided",
  };
}

function buildKeyInterpretation({
  soundingKey,
  knownSetup,
}: {
  soundingKey: string | null;
  knownSetup: KnownSetup;
}): KeyInterpretation {
  const playedShapeKey = getPlayedShapeKeyFromCapo({
    soundingKey,
    capoFret: knownSetup.capo_fret,
  });

  const note =
    knownSetup.capo_fret !== null
      ? "Played-shape key is derived by transposing the sounding key down by the known capo position."
      : "No capo was provided, so played-shape key has not been derived.";

  return {
    sounding_key: soundingKey,
    played_shape_key: playedShapeKey,
    capo_fret: knownSetup.capo_fret,
    tuning: knownSetup.tuning,
    note,
  };
}

function buildGeneratedTimingGrid({
  durationSeconds,
  tempoBpm,
}: {
  durationSeconds: number | null;
  tempoBpm: number | null;
}): {
  meter: MeterEstimate;
  beats: BeatMarker[];
  bars: BarMarker[];
  sections: SectionMarker[];
  warnings: AnalysisFeatureWarning[];
} {
  const meter: MeterEstimate = {
    beats_per_bar: 4,
    beat_unit: 4,
    source: "assumed",
    note:
      "Meter is currently assumed as 4/4. Real meter and downbeat detection have not been implemented yet.",
  };

  const baseWarnings: AnalysisFeatureWarning[] = [
    {
      code: "METER_ASSUMED",
      message:
        "Meter is currently assumed as 4/4. Real meter and downbeat detection have not been implemented yet.",
      severity: "info",
    },
  ];

  if (
    typeof durationSeconds !== "number" ||
    Number.isNaN(durationSeconds) ||
    durationSeconds <= 0 ||
    typeof tempoBpm !== "number" ||
    Number.isNaN(tempoBpm) ||
    tempoBpm <= 0
  ) {
    return {
      meter,
      beats: [],
      bars: [],
      sections: [],
      warnings: [
        ...baseWarnings,
        {
          code: "TIMING_GRID_NOT_GENERATED",
          message:
            "Beat and bar grid could not be generated because duration or tempo was unavailable.",
          severity: "info",
        },
      ],
    };
  }

  const beatDurationSeconds = 60 / tempoBpm;
  const beats: BeatMarker[] = [];

  for (
    let timeSeconds = 0, index = 1;
    timeSeconds < durationSeconds;
    timeSeconds += beatDurationSeconds, index += 1
  ) {
    beats.push({
      index,
      time_seconds: Number(timeSeconds.toFixed(3)),
      confidence: null,
    });
  }

  const bars: BarMarker[] = [];

  for (
    let beatIndex = 0, barIndex = 1;
    beatIndex < beats.length;
    beatIndex += meter.beats_per_bar, barIndex += 1
  ) {
    const startBeat = beats[beatIndex];

    if (!startBeat) {
      continue;
    }

    const nextBarStartBeat = beats[beatIndex + meter.beats_per_bar];

    const lastBeatInBar =
      beats[Math.min(beatIndex + meter.beats_per_bar - 1, beats.length - 1)] ??
      startBeat;

    bars.push({
      index: barIndex,
      start_time_seconds: startBeat.time_seconds,
      end_time_seconds: nextBarStartBeat?.time_seconds ?? durationSeconds,
      start_beat_index: startBeat.index,
      end_beat_index: lastBeatInBar.index,
      beats_per_bar: meter.beats_per_bar,
      confidence: null,
    });
  }

  const sections: SectionMarker[] =
    bars.length > 0
      ? [
          {
            name: "Full song",
            start_bar: 1,
            end_bar: bars[bars.length - 1].index,
            start_time_seconds: 0,
            end_time_seconds: durationSeconds,
            source: "generated",
            confidence: null,
          },
        ]
      : [];

  return {
    meter,
    beats,
    bars,
    sections,
    warnings: baseWarnings,
  };
}

function buildAnalysisFeatures({
  fileBuffer,
  fileMetadata,
  rawTempoBpm,
  tempoConfidence,
  knownSetup,
}: {
  fileBuffer: Buffer;
  fileMetadata: FileMetadata;
  rawTempoBpm: number | null;
  tempoConfidence: number | null;
  knownSetup: KnownSetup;
}): AnalysisFeatures {
  const normalizedTempo = normalizeTempo(rawTempoBpm);

  const timingGrid = buildGeneratedTimingGrid({
    durationSeconds: fileMetadata.duration_seconds,
    tempoBpm: normalizedTempo.tempoBpm,
  });

  const harmonicAnalysis = analyzeHarmonicContentFromBuffer(fileBuffer);

  const keyInterpretation = buildKeyInterpretation({
    soundingKey: harmonicAnalysis.estimated_key,
    knownSetup,
  });

  return {
    version: "0.1",
    tempo_bpm:
      typeof normalizedTempo.tempoBpm === "number"
        ? Number(normalizedTempo.tempoBpm.toFixed(3))
        : null,
    raw_tempo_bpm:
      typeof rawTempoBpm === "number" ? Number(rawTempoBpm.toFixed(3)) : null,
    tempo_confidence: tempoConfidence,
    tempo_note: normalizedTempo.tempoNote,
    meter: timingGrid.meter,
    estimated_key: harmonicAnalysis.estimated_key,
    key_confidence: harmonicAnalysis.key_confidence,
    known_setup: knownSetup,
    key_interpretation: keyInterpretation,
    harmonic_analysis: harmonicAnalysis,
    beats: timingGrid.beats,
    bars: timingGrid.bars,
    sections: timingGrid.sections,
    warnings: [
      ...timingGrid.warnings,
      ...harmonicAnalysis.warnings,
      {
        code: "FEATURE_EXTRACTION_PARTIAL",
        message:
          "Tempo, key, beat, and section extraction are early-stage. Chord extraction remains placeholder-only.",
        severity: "info",
      },
    ],
  };
}

export async function runAnalysisEngine({
  fileBuffer,
  fileName,
  fileType,
  fileSizeBytes,
  source,
  knownCapoFret,
  knownTuning,
}: AnalysisEngineInput): Promise<AnalysisResultPayload> {
  const knownSetup = buildKnownSetup({
    knownCapoFret,
    knownTuning,
  });

  const audioMetadata = await analyzeAudioMetadata({
    fileBuffer,
    fileName,
    fileType,
    fileSizeBytes,
    source,
  });

  const analysisFeatures = buildAnalysisFeatures({
    fileBuffer,
    fileMetadata: audioMetadata.file_metadata,
    rawTempoBpm: audioMetadata.raw_tempo_bpm,
    tempoConfidence: audioMetadata.tempo_confidence,
    knownSetup,
  });

  const chordDraft = buildPlaceholderAnalysis({
    fileMetadata: audioMetadata.file_metadata,
    analysisFeatures,
  });

  return {
    summary:
      "Placeholder analysis result. File metadata and early MIR evidence have been read from the uploaded audio record. Real chord interpretation has not been implemented yet.",
    detected_key: analysisFeatures.estimated_key,
    likely_capo: formatCapoLabel(knownSetup.capo_fret),
    likely_tuning: knownSetup.tuning,
    chord_draft: chordDraft,
    analysis_features: analysisFeatures,
  };
}