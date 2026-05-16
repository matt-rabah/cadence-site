const CHROMATIC_SHARP = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

const ENHARMONIC_TO_SHARP: Record<string, string> = {
  C: "C",
  "C#": "C#",
  Db: "C#",
  D: "D",
  "D#": "D#",
  Eb: "D#",
  E: "E",
  Fb: "E",
  "E#": "F",
  F: "F",
  "F#": "F#",
  Gb: "F#",
  G: "G",
  "G#": "G#",
  Ab: "G#",
  A: "A",
  "A#": "A#",
  Bb: "A#",
  B: "B",
  Cb: "B",
  "B#": "C",
};

const SHARP_TO_READABLE_FLAT_CONTEXT: Record<string, string> = {
  "D#": "Eb",
  "G#": "Ab",
  "A#": "Bb",
};

export type ParsedKey = {
  tonic: string;
  mode: "major" | "minor";
};

function normalizeTonic(tonic: string) {
  return ENHARMONIC_TO_SHARP[tonic] ?? null;
}

function toReadableTonic(tonic: string) {
  return SHARP_TO_READABLE_FLAT_CONTEXT[tonic] ?? tonic;
}

export function parseKeyName(keyName: string | null | undefined): ParsedKey | null {
  if (!keyName) {
    return null;
  }

  const trimmed = keyName.trim();
  const match = trimmed.match(/^([A-G](?:#|b)?)[\s-]*(major|minor)$/i);

  if (!match) {
    return null;
  }

  const normalizedTonic = normalizeTonic(match[1]);

  if (!normalizedTonic) {
    return null;
  }

  const mode = match[2].toLowerCase() === "minor" ? "minor" : "major";

  return {
    tonic: normalizedTonic,
    mode,
  };
}

export function transposeKeyBySemitones(
  keyName: string | null | undefined,
  semitones: number,
) {
  const parsed = parseKeyName(keyName);

  if (!parsed) {
    return null;
  }

  const tonicIndex = CHROMATIC_SHARP.indexOf(parsed.tonic);

  if (tonicIndex < 0) {
    return null;
  }

  const normalizedSemitones = ((semitones % 12) + 12) % 12;
  const transposedIndex = (tonicIndex + normalizedSemitones) % 12;
  const transposedTonic = CHROMATIC_SHARP[transposedIndex];

  return `${toReadableTonic(transposedTonic)} ${parsed.mode}`;
}

export function getPlayedShapeKeyFromCapo({
  soundingKey,
  capoFret,
}: {
  soundingKey: string | null | undefined;
  capoFret: number | null | undefined;
}) {
  if (
    typeof capoFret !== "number" ||
    Number.isNaN(capoFret) ||
    capoFret < 0
  ) {
    return null;
  }

  return transposeKeyBySemitones(soundingKey, -capoFret);
}

export function normalizeCapoFret(value: unknown) {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value >= 0 && value <= 12 ? value : null;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);

    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 12) {
      return parsed;
    }
  }

  return null;
}

export function formatCapoLabel(capoFret: number | null | undefined) {
  if (typeof capoFret !== "number") {
    return null;
  }

  if (capoFret === 0) {
    return "No capo";
  }

  return `Capo ${capoFret}`;
}