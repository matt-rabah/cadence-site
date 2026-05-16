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

export type AnalysisFeatures = {
  version: "0.1";
  tempo_bpm: number | null;
  raw_tempo_bpm: number | null;
  tempo_confidence: number | null;
  tempo_note: string | null;
  meter: MeterEstimate;
  estimated_key: string | null;
  key_confidence: number | null;
  beats: BeatMarker[];
  bars: BarMarker[];
  sections: SectionMarker[];
  warnings: AnalysisFeatureWarning[];
};

const assumedMeter: MeterEstimate = {
  beats_per_bar: 4,
  beat_unit: 4,
  source: "assumed",
  note: "Meter is currently assumed as 4/4. Real meter and downbeat detection have not been implemented yet.",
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

function buildTempoDerivedBarGrid({
  beats,
  durationSeconds,
  confidence,
  meter,
}: {
  beats: BeatMarker[];
  durationSeconds: number | null | undefined;
  confidence: number | null;
  meter: MeterEstimate;
}): BarMarker[] {
  const beatsPerBar = meter.beats_per_bar;

  if (
    beats.length < beatsPerBar ||
    typeof durationSeconds !== "number" ||
    Number.isNaN(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return [];
  }

  const bars: BarMarker[] = [];

  for (
    let beatStartIndex = 0;
    beatStartIndex + beatsPerBar - 1 < beats.length;
    beatStartIndex += beatsPerBar
  ) {
    const startBeat = beats[beatStartIndex];
    const endBeat = beats[beatStartIndex + beatsPerBar - 1];
    const nextBarStartBeat = beats[beatStartIndex + beatsPerBar];

    if (!startBeat || !endBeat) {
      continue;
    }

    bars.push({
      index: bars.length + 1,
      start_time_seconds: startBeat.time_seconds,
      end_time_seconds: nextBarStartBeat
        ? nextBarStartBeat.time_seconds
        : Number(durationSeconds.toFixed(3)),
      start_beat_index: startBeat.index,
      end_beat_index: endBeat.index,
      beats_per_bar: beatsPerBar,
      confidence,
    });
  }

  return bars;
}

function buildGeneratedSections({
  bars,
  confidence,
}: {
  bars: BarMarker[];
  confidence: number | null;
}): SectionMarker[] {
  const firstBar = bars[0];
  const lastBar = bars[bars.length - 1];

  if (!firstBar || !lastBar) {
    return [];
  }

  return [
    {
      name: "Full song",
      start_bar: firstBar.index,
      end_bar: lastBar.index,
      start_time_seconds: firstBar.start_time_seconds,
      end_time_seconds: lastBar.end_time_seconds,
      source: "generated",
      confidence,
    },
  ];
}

export function buildAnalysisFeatures({
  tempoEstimate,
  durationSeconds,
}: {
  tempoEstimate: TempoEstimate;
  durationSeconds: number | null | undefined;
}): AnalysisFeatures {
  const meter = assumedMeter;

  const beats = buildTempoDerivedBeatGrid({
    tempoBpm: tempoEstimate.tempo_bpm,
    durationSeconds,
    confidence: tempoEstimate.tempo_confidence,
  });

  const bars = buildTempoDerivedBarGrid({
    beats,
    durationSeconds,
    confidence: tempoEstimate.tempo_confidence,
    meter,
  });

  const sections = buildGeneratedSections({
    bars,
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

  const barWarnings: AnalysisFeatureWarning[] =
    bars.length > 0
      ? [
          {
            code: "BAR_GRID_DERIVED_FROM_BEATS",
            message:
              "Bar markers are currently generated from an assumed 4/4 grid, not from downbeat detection.",
            severity: "info",
          },
        ]
      : [
          {
            code: "BAR_GRID_NOT_AVAILABLE",
            message:
              "Bar markers could not be generated because beat markers were unavailable.",
            severity: "info",
          },
        ];

  const sectionWarnings: AnalysisFeatureWarning[] =
    sections.length > 0
      ? [
          {
            code: "SECTION_SCAFFOLD_GENERATED",
            message:
              "A single full-song section has been generated from the bar grid. Real section detection has not been implemented yet.",
            severity: "info",
          },
        ]
      : [
          {
            code: "SECTION_SCAFFOLD_NOT_AVAILABLE",
            message:
              "Section scaffolding could not be generated because bar markers were unavailable.",
            severity: "info",
          },
        ];

  return {
    version: "0.1",
    tempo_bpm: tempoEstimate.tempo_bpm,
    raw_tempo_bpm: tempoEstimate.raw_tempo_bpm,
    tempo_confidence: tempoEstimate.tempo_confidence,
    tempo_note: tempoEstimate.tempo_note,
    meter,
    estimated_key: null,
    key_confidence: null,
    beats,
    bars,
    sections,
    warnings: [
      ...tempoEstimate.warnings,
      {
        code: "METER_ASSUMED",
        message:
          "Meter is currently assumed as 4/4. Real meter and downbeat detection have not been implemented yet.",
        severity: "info",
      },
      ...beatWarnings,
      ...barWarnings,
      ...sectionWarnings,
      {
        code: "KEY_EXTRACTION_NOT_IMPLEMENTED",
        message: "Key extraction has not been implemented yet.",
        severity: "info",
      },
    ],
  };
}