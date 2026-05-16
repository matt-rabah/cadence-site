"use client";

import { ChangeEvent, FormEvent, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type WaitlistStatus = "idle" | "loading" | "success" | "duplicate" | "error";
type UploadStatus = "idle" | "selected" | "uploading" | "uploaded" | "error";
type AnalysisStatus = "idle" | "queued" | "processing" | "completed" | "error";
type ExportStatus =
  | "idle"
  | "copied"
  | "downloaded-json"
  | "downloaded-csv"
  | "error";

type AnalysisWarning = {
  code: string;
  message: string;
  severity: "info" | "warning" | "error";
};

type AnalysisFeatureWarning = {
  code: string;
  message: string;
  severity: "info" | "warning" | "error";
};

type KnownSetup = {
  capo_fret: number | null;
  tuning: string | null;
  source: "user_provided" | "not_provided";
};

type KeyInterpretation = {
  sounding_key: string | null;
  played_shape_key: string | null;
  capo_fret: number | null;
  tuning: string | null;
  note: string;
};

type BeatMarker = {
  index: number;
  time_seconds: number;
  confidence: number | null;
};

type BarMarker = {
  index: number;
  start_time_seconds: number;
  end_time_seconds: number | null;
  start_beat_index: number;
  end_beat_index: number;
  beats_per_bar: number;
  confidence: number | null;
};

type SectionMarker = {
  name: string;
  start_bar: number;
  end_bar: number;
  start_time_seconds: number;
  end_time_seconds: number | null;
  source: "generated";
  confidence: number | null;
};

type MeterEstimate = {
  beats_per_bar: number;
  beat_unit: number;
  source: "assumed";
  note: string;
};

type HarmonicKeyCandidate = {
  key: string;
  mode: "major" | "minor";
  tonic: string;
  score: number;
};

type HarmonicAnalysis = {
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

type AnalysisFeatures = {
  version: "0.1";
  tempo_bpm: number | null;
  raw_tempo_bpm: number | null;
  tempo_confidence: number | null;
  tempo_note: string | null;
  meter: MeterEstimate;
  estimated_key: string | null;
  key_confidence: number | null;
  known_setup?: KnownSetup;
  key_interpretation?: KeyInterpretation;
  harmonic_analysis?: HarmonicAnalysis;
  beats: BeatMarker[];
  bars: BarMarker[];
  sections: SectionMarker[];
  warnings: AnalysisFeatureWarning[];
};

type FileMetadata = {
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

type ChordBar = {
  bar: number;
  start_time_seconds: number | null;
  end_time_seconds: number | null;
  played_shape: string | null;
  sounding_chord: string;
  bass_note: string | null;
  confidence: number;
};

type ChordSection = {
  name: string;
  bars: ChordBar[];
};

type AnalysisChordDraft = {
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

type AnalysisResult = {
  id: string;
  summary: string | null;
  detected_key: string | null;
  likely_capo: string | null;
  likely_tuning: string | null;
  chord_draft: AnalysisChordDraft | null;
  analysis_features: AnalysisFeatures | null;
};

type ChartExportPayload = {
  export_version: "0.1";
  export_type: "cadence_placeholder_chart";
  generated_at: string;
  analysis_result_id: string;
  export_notes: string[];
  chord_draft: AnalysisChordDraft;
  analysis_features: AnalysisFeatures | null;
};

const chartExportNotes = [
  "This export uses a placeholder chord progression.",
  "Timing is generated from normalized tempo, not real beat/downbeat detection.",
  "Chord extraction, section detection, and key detection are not implemented yet.",
];

const capoOptions = Array.from({ length: 13 }, (_, index) => index);

const tuningOptions = [
  "Standard",
  "Half-step down",
  "Whole-step down",
  "One and a half steps down",
  "Two steps down",
  "Drop D",
  "Drop Db / C#",
  "Drop C",
  "Drop B",
  "Drop Bb / A#",
  "Drop A",
  "DADGAD",
  "Double Drop D",
  "Open D",
  "Open E",
  "Open G",
  "Open A",
  "Open C",
  "Open C6",
  "Nashville tuning",
  "All fourths",
  "Major thirds",
  "Baritone standard",
  "Baritone drop A",
  "7-string standard",
  "7-string drop A",
  "7-string drop G#",
  "8-string standard",
  "8-string drop E",
];

function formatDuration(seconds: number | null | undefined) {
  if (typeof seconds !== "number" || Number.isNaN(seconds)) {
    return "Unknown";
  }

  const wholeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const remainingSeconds = wholeSeconds % 60;

  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

function formatSampleRate(sampleRateHz: number | null | undefined) {
  if (typeof sampleRateHz !== "number" || Number.isNaN(sampleRateHz)) {
    return "Unknown";
  }

  return `${Number((sampleRateHz / 1000).toFixed(1))} kHz`;
}

function formatBitDepth(bitsPerSample: number | null | undefined) {
  if (typeof bitsPerSample !== "number" || Number.isNaN(bitsPerSample)) {
    return "Unknown";
  }

  return `${bitsPerSample}-bit`;
}

function formatChannels(numberOfChannels: number | null | undefined) {
  if (typeof numberOfChannels !== "number" || Number.isNaN(numberOfChannels)) {
    return "Unknown";
  }

  if (numberOfChannels === 1) {
    return "Mono";
  }

  if (numberOfChannels === 2) {
    return "Stereo";
  }

  return `${numberOfChannels} channels`;
}

function formatBitrate(bitrateBps: number | null | undefined) {
  if (typeof bitrateBps !== "number" || Number.isNaN(bitrateBps)) {
    return "Unknown";
  }

  return `${Math.round(bitrateBps / 1000).toLocaleString()} kbps`;
}

function formatMeter(meter: MeterEstimate | null | undefined) {
  if (!meter) {
    return "Not implemented";
  }

  return `${meter.beats_per_bar}/${meter.beat_unit} assumed`;
}

function formatSection(section: SectionMarker | null | undefined) {
  if (!section) {
    return "Not generated";
  }

  return `${section.name} · bars ${section.start_bar}–${section.end_bar}`;
}

function formatChordTime(seconds: number | null | undefined) {
  if (typeof seconds !== "number" || Number.isNaN(seconds)) {
    return "–";
  }

  const wholeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const remainingSeconds = wholeSeconds % 60;

  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

function formatCapoValue(capoFret: number | null | undefined) {
  if (typeof capoFret !== "number") {
    return "Not provided";
  }

  if (capoFret === 0) {
    return "No capo";
  }

  return `Capo ${capoFret}`;
}

function formatConfidence(confidence: number | null | undefined) {
  if (typeof confidence !== "number" || Number.isNaN(confidence)) {
    return "Unknown";
  }

  if (confidence >= 0.08) {
    return "High";
  }

  if (confidence >= 0.035) {
    return "Medium";
  }

  return "Low";
}

function buildPlainTextChart(chordDraft: AnalysisChordDraft | null) {
  const section = chordDraft?.sections?.[0];

  if (!section || section.bars.length === 0) {
    return "";
  }

  const fileName = chordDraft.file_metadata.file_name;
  const lines: string[] = [];

  lines.push("Cadence placeholder chart");
  lines.push(`File: ${fileName}`);
  lines.push(`Section: ${section.name}`);
  lines.push("");

  for (let index = 0; index < section.bars.length; index += 4) {
    const barGroup = section.bars.slice(index, index + 4);
    const row = barGroup
      .map((bar) => `${bar.bar}. ${bar.sounding_chord}`)
      .join("    ");

    lines.push(row);
  }

  lines.push("");
  lines.push("Export notes:");
  chartExportNotes.forEach((note) => {
    lines.push(`- ${note}`);
  });

  return lines.join("\n");
}

function escapeCsvValue(value: string | number | null | undefined) {
  if (value === null || typeof value === "undefined") {
    return "";
  }

  const stringValue = String(value);

  if (
    stringValue.includes(",") ||
    stringValue.includes('"') ||
    stringValue.includes("\n")
  ) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

function buildChordCsv(chordDraft: AnalysisChordDraft | null) {
  const section = chordDraft?.sections?.[0];

  if (!section || section.bars.length === 0) {
    return "";
  }

  const headers = [
    "section",
    "bar",
    "start_time_seconds",
    "end_time_seconds",
    "played_shape",
    "sounding_chord",
    "bass_note",
    "confidence",
  ];

  const rows = section.bars.map((bar) =>
    [
      section.name,
      bar.bar,
      bar.start_time_seconds,
      bar.end_time_seconds,
      bar.played_shape,
      bar.sounding_chord,
      bar.bass_note,
      bar.confidence,
    ]
      .map(escapeCsvValue)
      .join(","),
  );

  return [headers.join(","), ...rows].join("\n");
}

function buildSafeDownloadFileName(fileName: string | null | undefined) {
  const baseName = fileName?.replace(/\.[^/.]+$/, "") || "cadence-chart";
  const safeBaseName = baseName.replace(/[^a-zA-Z0-9._-]/g, "-");

  return `${safeBaseName}-cadence-placeholder-chart`;
}

function downloadTextFile({
  content,
  fileName,
  mimeType,
}: {
  content: string;
  fileName: string;
  mimeType: string;
}) {
  const blob = new Blob([content], {
    type: mimeType,
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  URL.revokeObjectURL(url);
}

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [knownCapoFret, setKnownCapoFret] = useState("0");
  const [knownTuning, setKnownTuning] = useState("Standard");
  const [waitlistStatus, setWaitlistStatus] =
    useState<WaitlistStatus>("idle");
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle");
  const [analysisStatus, setAnalysisStatus] =
    useState<AnalysisStatus>("idle");
  const [exportStatus, setExportStatus] = useState<ExportStatus>("idle");
  const [uploadMessage, setUploadMessage] = useState("");
  const [analysisMessage, setAnalysisMessage] = useState("");
  const [analysisJobId, setAnalysisJobId] = useState("");
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(
    null,
  );

  const hasSelectedFile = Boolean(selectedFile);
  const selectedFileName = selectedFile?.name ?? "";
  const hasQueuedJob = uploadStatus === "uploaded" && Boolean(analysisJobId);
  const analysisCompleted = analysisStatus === "completed";

  const firstChordSection = analysisResult?.chord_draft?.sections?.[0];
  const fileMetadata = analysisResult?.chord_draft?.file_metadata;
  const analysisFeatures = analysisResult?.analysis_features;
  const firstGeneratedSection = analysisFeatures?.sections?.[0];
  const knownSetup = analysisFeatures?.known_setup;
  const keyInterpretation = analysisFeatures?.key_interpretation;

  const chordBars = firstChordSection?.bars ?? [];
  const chartPreviewBars = chordBars.slice(0, 16);

  const draftChords =
    chordBars
      .slice(0, 4)
      .map((bar) => bar.sounding_chord)
      .filter(Boolean)
      .join(" · ") || "Pending";

  const chordBarCount =
    chordBars.length > 0 ? `${chordBars.length} generated` : "0 generated";

  const draftNote =
    analysisResult?.chord_draft?.warnings?.[1]?.message ??
    analysisResult?.chord_draft?.warnings?.[0]?.message ??
    analysisResult?.chord_draft?.timing_notes?.[0] ??
    "";

  const fileType = fileMetadata?.file_type || "Unknown";
  const codec = fileMetadata?.codec || "Unknown";
  const container = fileMetadata?.container || "Unknown";
  const fileSize =
    typeof fileMetadata?.file_size_mb === "number"
      ? `${fileMetadata.file_size_mb} MB`
      : "Unknown";
  const duration = formatDuration(fileMetadata?.duration_seconds);
  const sampleRate = formatSampleRate(fileMetadata?.sample_rate_hz);
  const bitDepth = formatBitDepth(fileMetadata?.bits_per_sample);
  const channels = formatChannels(fileMetadata?.number_of_channels);
  const bitrate = formatBitrate(fileMetadata?.bitrate_bps);
  const fileSource = fileMetadata?.source || "Unknown";

  const tempo =
    typeof analysisFeatures?.tempo_bpm === "number"
      ? `${Math.round(analysisFeatures.tempo_bpm)} BPM`
      : "Not implemented";

  const rawTempo =
    typeof analysisFeatures?.raw_tempo_bpm === "number"
      ? `${Math.round(analysisFeatures.raw_tempo_bpm)} BPM`
      : "Not implemented";

  const tempoEvidence = formatConfidence(analysisFeatures?.tempo_confidence);

  const tempoStatus =
    analysisFeatures?.tempo_note ??
    analysisFeatures?.warnings?.find((warning) =>
      warning.code.startsWith("TEMPO"),
    )?.message ??
    "No tempo warning";

  const meter = formatMeter(analysisFeatures?.meter);

  const meterStatus =
    analysisFeatures?.meter?.note ??
    analysisFeatures?.warnings?.find((warning) =>
      warning.code.startsWith("METER"),
    )?.message ??
    "No meter note";

  const estimatedKey = analysisFeatures?.estimated_key ?? "Not implemented";
  const keyEvidence = formatConfidence(analysisFeatures?.key_confidence);
  const knownCapoLabel = formatCapoValue(knownSetup?.capo_fret);
  const knownTuningLabel = knownSetup?.tuning ?? "Not provided";
  const soundingKey =
    keyInterpretation?.sounding_key ??
    analysisFeatures?.estimated_key ??
    "Not implemented";
  const playedShapeKey = keyInterpretation?.played_shape_key ?? "Not derived";

  const beatCount = Array.isArray(analysisFeatures?.beats)
    ? `${analysisFeatures.beats.length} detected`
    : "0 detected";

  const barCount = Array.isArray(analysisFeatures?.bars)
    ? `${analysisFeatures.bars.length} generated`
    : "0 generated";

  const sectionCount = Array.isArray(analysisFeatures?.sections)
    ? `${analysisFeatures.sections.length} generated`
    : "0 generated";

  const sectionSummary = formatSection(firstGeneratedSection);

  const assumptionStatusItems = [
    [
      "Tempo",
      typeof analysisFeatures?.tempo_bpm === "number"
        ? "Estimated"
        : "Not implemented",
    ],
    ["Meter", analysisFeatures?.meter ? "Assumed" : "Not implemented"],
    ["Chords", chordBars.length > 0 ? "Placeholder" : "Not generated"],
    [
      "Capo",
      knownSetup?.capo_fret !== null && typeof knownSetup?.capo_fret === "number"
        ? "User provided"
        : "Not provided",
    ],
  ];

  async function handleWaitlistSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedEmail = email.trim().toLowerCase();

    if (website.trim()) {
      setWaitlistStatus("success");
      setEmail("");
      setWebsite("");
      return;
    }

    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setWaitlistStatus("error");
      return;
    }

    setWaitlistStatus("loading");

    const { error } = await supabase.from("waitlist").insert({
      email: normalizedEmail,
      source: "homepage",
    });

    if (!error) {
      setWaitlistStatus("success");
      setEmail("");
      setWebsite("");
      return;
    }

    if (error.code === "23505") {
      setWaitlistStatus("duplicate");
      return;
    }

    setWaitlistStatus("error");
  }

  function handleChooseAudioClick() {
    fileInputRef.current?.click();
  }

  function handleAudioFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      setSelectedFile(null);
      setUploadStatus("idle");
      setAnalysisStatus("idle");
      setExportStatus("idle");
      setUploadMessage("");
      setAnalysisMessage("");
      setAnalysisJobId("");
      setAnalysisResult(null);
      setKnownCapoFret("0");
      setKnownTuning("Standard");
      return;
    }

    setSelectedFile(file);
    setUploadStatus("selected");
    setAnalysisStatus("idle");
    setExportStatus("idle");
    setUploadMessage("");
    setAnalysisMessage("");
    setAnalysisJobId("");
    setAnalysisResult(null);
    setKnownCapoFret("0");
    setKnownTuning("Standard");
  }

  async function handleUploadAudio() {
    if (!selectedFile) {
      setUploadStatus("error");
      setUploadMessage("Choose an audio file first.");
      return;
    }

    setUploadStatus("uploading");
    setAnalysisStatus("idle");
    setExportStatus("idle");
    setUploadMessage("");
    setAnalysisMessage("");
    setAnalysisJobId("");
    setAnalysisResult(null);

    const safeFileName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const filePath = `homepage/${crypto.randomUUID()}-${safeFileName}`;

    const { error: storageError } = await supabase.storage
      .from("audio-uploads")
      .upload(filePath, selectedFile, {
        cacheControl: "3600",
        upsert: false,
      });

    if (storageError) {
      setUploadStatus("error");
      setUploadMessage(storageError.message);
      return;
    }

    const { data: uploadRecord, error: metadataError } = await supabase
      .from("audio_uploads")
      .insert({
        file_name: selectedFile.name,
        file_path: filePath,
        file_type: selectedFile.type || null,
        file_size_bytes: selectedFile.size,
        source: "homepage",
      })
      .select("id")
      .single();

    if (metadataError || !uploadRecord) {
      setUploadStatus("error");
      setUploadMessage(
        metadataError?.message ?? "Upload metadata was not saved.",
      );
      return;
    }

    const { data: jobRecord, error: jobError } = await supabase
      .from("analysis_jobs")
      .insert({
        audio_upload_id: uploadRecord.id,
        status: "queued",
      })
      .select("id")
      .single();

    if (jobError || !jobRecord) {
      setUploadStatus("error");
      setUploadMessage(jobError?.message ?? "Analysis job was not created.");
      return;
    }

    setAnalysisJobId(jobRecord.id);
    setUploadStatus("uploaded");
    setAnalysisStatus("queued");
    setUploadMessage(
      "Upload received. Your file is stored and queued for analysis.",
    );
  }

  async function handleRunPlaceholderAnalysis() {
    if (!analysisJobId) {
      setAnalysisStatus("error");
      setAnalysisMessage("No queued analysis job found.");
      return;
    }

    setAnalysisStatus("processing");
    setExportStatus("idle");
    setAnalysisMessage("Running placeholder analysis...");

    const response = await fetch("/api/process-next-job", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jobId: analysisJobId,
        knownCapoFret,
        knownTuning,
      }),
    });

    const result = (await response.json()) as {
      ok: boolean;
      message?: string;
      result?: AnalysisResult;
    };

    if (!response.ok || !result.ok || !result.result) {
      setAnalysisStatus("error");
      setAnalysisMessage(result.message ?? "Placeholder analysis failed.");
      return;
    }

    setAnalysisResult(result.result);
    setAnalysisStatus("completed");
    setAnalysisMessage("Analysis complete. Placeholder result ready.");
  }

  async function handleCopyChart() {
    const plainTextChart = buildPlainTextChart(
      analysisResult?.chord_draft ?? null,
    );

    if (!plainTextChart) {
      setExportStatus("error");
      return;
    }

    try {
      await navigator.clipboard.writeText(plainTextChart);
      setExportStatus("copied");
    } catch {
      setExportStatus("error");
    }
  }

  function handleDownloadJson() {
    if (!analysisResult?.chord_draft) {
      setExportStatus("error");
      return;
    }

    const exportPayload: ChartExportPayload = {
      export_version: "0.1",
      export_type: "cadence_placeholder_chart",
      generated_at: new Date().toISOString(),
      analysis_result_id: analysisResult.id,
      export_notes: chartExportNotes,
      chord_draft: analysisResult.chord_draft,
      analysis_features: analysisResult.analysis_features,
    };

    const fileName = `${buildSafeDownloadFileName(
      analysisResult.chord_draft.file_metadata.file_name,
    )}.json`;

    downloadTextFile({
      content: JSON.stringify(exportPayload, null, 2),
      fileName,
      mimeType: "application/json",
    });

    setExportStatus("downloaded-json");
  }

  function handleDownloadCsv() {
    if (!analysisResult?.chord_draft) {
      setExportStatus("error");
      return;
    }

    const csv = buildChordCsv(analysisResult.chord_draft);

    if (!csv) {
      setExportStatus("error");
      return;
    }

    const fileName = `${buildSafeDownloadFileName(
      analysisResult.chord_draft.file_metadata.file_name,
    )}.csv`;

    downloadTextFile({
      content: csv,
      fileName,
      mimeType: "text/csv;charset=utf-8",
    });

    setExportStatus("downloaded-csv");
  }

  return (
    <main className="min-h-screen bg-cadence text-[#F4F5F7] antialiased">
      <section className="px-5 pb-20 pt-16 sm:px-6 sm:py-20 xl:flex xl:min-h-screen xl:items-center">
        <div className="mx-auto grid w-full max-w-6xl gap-12 xl:grid-cols-[1fr_0.95fr] xl:items-center xl:gap-14">
          <div>
            <p className="mb-4 text-[11px] font-semibold uppercase leading-none tracking-[0.18em] text-[#38C172] sm:mb-5 sm:text-[12px] sm:tracking-[0.20em]">
              Playable interpretation engine
            </p>

            <h1 className="max-w-[680px] text-[42px] font-semibold leading-[1.07] tracking-[-0.018em] text-[#F4F5F7] sm:text-[54px] md:text-[60px] xl:text-[68px]">
              From detected chords to playable songs.
            </h1>

            <p className="mt-6 max-w-[640px] text-[16px] font-normal leading-[1.65] tracking-[-0.005em] text-[#F4F5F7]/68 sm:mt-7 sm:text-[18px] md:text-[20px]">
              Cadence helps musicians move from “what chord is this?” to “how do
              I actually play this?” by exposing capo, tuning, voicing, timing,
              and confidence assumptions in one workflow.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap">
              <a
                href="#waitlist"
                className="rounded-full bg-[#38C172] px-5 py-3 text-center text-sm font-bold text-[#0A0C10] transition hover:bg-[#4ED184]"
              >
                Join the waitlist
              </a>

              <a
                href="#workflow"
                className="rounded-full border border-white/12 bg-white/5 px-5 py-3 text-center text-sm font-bold text-[#F4F5F7]/85 transition hover:bg-white/10"
              >
                See the workflow
              </a>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[640px] rounded-[28px] border border-white/10 bg-[#14181D]/75 p-4 shadow-[0_40px_120px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:rounded-[32px] sm:p-6 xl:max-w-none">
            <div className="rounded-[22px] border border-white/10 bg-[#0A0C10]/70 p-4 sm:rounded-[24px] sm:p-5">
              <div className="mb-4 flex items-start justify-between gap-4 border-b border-white/10 pb-4 sm:mb-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F4F5F7]/45 sm:text-xs">
                    Input
                  </p>

                  <h2 className="mt-2 text-[22px] font-semibold tracking-[-0.035em] sm:text-2xl">
                    {analysisCompleted
                      ? "Analysis complete"
                      : hasQueuedJob
                        ? "Upload received"
                        : "Upload audio"}
                  </h2>
                </div>

                <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-bold text-[#F4F5F7]/55 sm:text-xs">
                  {analysisCompleted
                    ? "Complete"
                    : hasQueuedJob
                      ? "Queued"
                      : hasSelectedFile
                        ? "File selected"
                        : "No file"}
                </span>
              </div>

              <div className="rounded-[20px] border border-dashed border-white/15 bg-white/[0.025] p-5 text-center sm:rounded-[22px] sm:p-6">
                <p className="text-sm font-semibold leading-snug text-[#F4F5F7]/85">
                  {analysisCompleted ? (
                    <>
                      Placeholder result ready.
                      <span className="mt-1 block break-all text-[#38C172]">
                        {selectedFileName}
                      </span>
                    </>
                  ) : hasQueuedJob ? (
                    <>
                      Your file is stored and queued for analysis.
                      <span className="mt-1 block break-all text-[#38C172]">
                        {selectedFileName}
                      </span>
                    </>
                  ) : hasSelectedFile ? (
                    <>
                      Selected audio file:
                      <span className="mt-1 block break-all text-[#38C172]">
                        {selectedFileName}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="hidden sm:inline">Drop</span>
                      <span className="sm:hidden">Tap to select</span> a song,
                      stem, rehearsal clip, or reference recording.
                    </>
                  )}
                </p>

                <p className="mt-2 text-sm leading-relaxed text-[#F4F5F7]/45">
                  {analysisCompleted
                    ? "Cadence has read the stored placeholder result back from Supabase."
                    : hasQueuedJob
                      ? "Cadence has created the analysis job. Confirm setup input before running analysis."
                      : hasSelectedFile
                        ? "Ready to upload this file and create an analysis job."
                        : "Cadence analyzes setup assumptions first, then helps turn the result into a playable chart draft."}
                </p>

                {(hasQueuedJob || analysisCompleted) && (
                  <div className="mt-5 space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left">
                    {[
                      ["Upload stored", "Complete"],
                      [
                        "Analysis job",
                        analysisCompleted
                          ? "Completed"
                          : analysisStatus === "processing"
                            ? "Processing"
                            : "Queued",
                      ],
                      [
                        "Chord interpretation",
                        analysisCompleted ? "Placeholder ready" : "Not started",
                      ],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="flex items-center justify-between gap-4 text-sm"
                      >
                        <span className="text-[#F4F5F7]/50">{label}</span>
                        <span className="font-semibold text-[#F4F5F7]/85">
                          {value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {hasQueuedJob && !analysisCompleted && (
                  <div className="mt-5 rounded-2xl border border-[#38C172]/20 bg-[#38C172]/[0.04] p-4 text-left">
                    <div className="flex items-center justify-between gap-4">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#38C172]">
                        Setup input
                      </p>

                      <p className="text-xs font-semibold text-[#F4F5F7]/45">
                        Confirm before analysis
                      </p>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-2 block text-xs font-semibold text-[#F4F5F7]/50">
                          Capo
                        </span>

                        <select
                          value={knownCapoFret}
                          onChange={(event) =>
                            setKnownCapoFret(event.target.value)
                          }
                          disabled={analysisStatus === "processing"}
                          className="w-full rounded-2xl border border-white/10 bg-[#0A0C10]/60 px-4 py-3 text-sm font-semibold text-[#F4F5F7] outline-none focus:border-[#38C172]/60 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {capoOptions.map((capoFret) => (
                            <option key={capoFret} value={capoFret}>
                              {capoFret === 0 ? "No capo" : `Capo ${capoFret}`}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-xs font-semibold text-[#F4F5F7]/50">
                          Tuning
                        </span>

                        <select
                          value={knownTuning}
                          onChange={(event) =>
                            setKnownTuning(event.target.value)
                          }
                          disabled={analysisStatus === "processing"}
                          className="w-full rounded-2xl border border-white/10 bg-[#0A0C10]/60 px-4 py-3 text-sm font-semibold text-[#F4F5F7] outline-none focus:border-[#38C172]/60 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {tuningOptions.map((tuning) => (
                            <option key={tuning} value={tuning}>
                              {tuning}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[#F4F5F7]/45">
                      Defaults are no capo and standard tuning. Adjust these
                      when you already know the setup; Cadence will treat them
                      as user-provided facts.
                    </p>
                  </div>
                )}

                {analysisResult && (
                  <div className="mt-5 rounded-2xl border border-[#38C172]/20 bg-[#38C172]/[0.04] p-4 text-left">
                    <div className="mb-4 rounded-2xl border border-white/10 bg-[#0A0C10]/35 p-4">
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#38C172]">
                          Assumption status
                        </p>

                        <p className="text-xs font-semibold text-[#F4F5F7]/45">
                          Demo trust layer
                        </p>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2">
                        {assumptionStatusItems.map(([label, value]) => (
                          <div
                            key={label}
                            className="rounded-xl border border-white/8 bg-white/[0.035] px-3 py-2"
                          >
                            <p className="text-[11px] text-[#F4F5F7]/40">
                              {label}
                            </p>

                            <p className="mt-1 text-sm font-bold text-[#F4F5F7]/85">
                              {value}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mb-4 rounded-2xl border border-white/10 bg-[#0A0C10]/35 p-4">
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#38C172]">
                          Playable interpretation
                        </p>

                        <p className="text-xs font-semibold text-[#F4F5F7]/45">
                          Capo-aware
                        </p>
                      </div>

                      <div className="mt-4 grid gap-2 text-sm">
                        {[
                          ["Sounding key", soundingKey],
                          ["Known capo", knownCapoLabel],
                          ["Known tuning", knownTuningLabel],
                          ["Played-shape key", playedShapeKey],
                        ].map(([label, value]) => (
                          <div
                            key={label}
                            className="flex items-center justify-between gap-4 rounded-xl border border-white/8 bg-white/[0.035] px-3 py-2"
                          >
                            <span className="text-[#F4F5F7]/45">{label}</span>
                            <span className="text-right font-semibold text-[#F4F5F7]/85">
                              {value}
                            </span>
                          </div>
                        ))}
                      </div>

                      {keyInterpretation?.note && (
                        <p className="mt-3 text-xs leading-relaxed text-[#F4F5F7]/45">
                          {keyInterpretation.note}
                        </p>
                      )}
                    </div>

                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#38C172]">
                      Placeholder result
                    </p>

                    <p className="mt-3 text-sm leading-relaxed text-[#F4F5F7]/65">
                      {analysisResult.summary}
                    </p>

                    <div className="mt-4 grid gap-2 text-sm">
                      {[
                        ["File type", fileType],
                        ["Codec", codec],
                        ["Container", container],
                        ["File size", fileSize],
                        ["Duration", duration],
                        ["Sample rate", sampleRate],
                        ["Bit depth", bitDepth],
                        ["Channels", channels],
                        ["Bitrate", bitrate],
                        ["Source", fileSource],
                        ["Tempo", tempo],
                        ["Raw tempo", rawTempo],
                        ["Tempo evidence", tempoEvidence],
                        ["Tempo status", tempoStatus],
                        ["Meter", meter],
                        ["Meter status", meterStatus],
                        ["Estimated key", estimatedKey],
                        ["Key evidence", keyEvidence],
                        ["Sounding key", soundingKey],
                        ["Known capo", knownCapoLabel],
                        ["Known tuning", knownTuningLabel],
                        ["Played-shape key", playedShapeKey],
                        ["Beats", beatCount],
                        ["Bars", barCount],
                        ["Sections", sectionCount],
                        ["Section", sectionSummary],
                        ["Chord bars", chordBarCount],
                        [
                          "Detected key",
                          analysisResult.chord_draft?.detected_key ??
                            analysisResult.detected_key ??
                            "Pending",
                        ],
                        [
                          "Likely capo",
                          analysisResult.chord_draft?.likely_capo ??
                            analysisResult.likely_capo ??
                            "Pending",
                        ],
                        [
                          "Likely tuning",
                          analysisResult.chord_draft?.likely_tuning ??
                            analysisResult.likely_tuning ??
                            "Pending",
                        ],
                        ["Draft chords", draftChords],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="flex items-center justify-between gap-4 rounded-xl border border-white/8 bg-white/[0.035] px-3 py-2"
                        >
                          <span className="text-[#F4F5F7]/45">{label}</span>
                          <span className="text-right font-semibold text-[#F4F5F7]/85">
                            {value}
                          </span>
                        </div>
                      ))}
                    </div>

                    {chartPreviewBars.length > 0 && (
                      <div className="mt-5 rounded-2xl border border-white/10 bg-[#0A0C10]/35 p-4">
                        <div className="flex items-center justify-between gap-4">
                          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#38C172]">
                            Chart preview
                          </p>

                          <p className="text-xs font-semibold text-[#F4F5F7]/45">
                            First {chartPreviewBars.length} bars
                          </p>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {chartPreviewBars.map((bar) => (
                            <div
                              key={bar.bar}
                              className="rounded-xl border border-white/8 bg-white/[0.035] px-3 py-2"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <span className="font-mono text-[11px] text-[#F4F5F7]/40">
                                  {bar.bar}
                                </span>

                                <span className="text-sm font-bold text-[#F4F5F7]/90">
                                  {bar.sounding_chord}
                                </span>
                              </div>

                              <p className="mt-1 text-[11px] text-[#F4F5F7]/35">
                                {formatChordTime(bar.start_time_seconds)}
                              </p>
                            </div>
                          ))}
                        </div>

                        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                          <div className="flex items-center justify-between gap-4">
                            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#38C172]">
                              Export
                            </p>

                            <p className="text-xs font-semibold text-[#F4F5F7]/45">
                              Placeholder chart
                            </p>
                          </div>

                          <div className="mt-4 grid gap-2 sm:grid-cols-3">
                            <button
                              type="button"
                              onClick={handleCopyChart}
                              className="rounded-full border border-[#38C172]/35 bg-[#38C172]/10 px-4 py-2 text-sm font-bold text-[#38C172] transition hover:bg-[#38C172]/15"
                            >
                              Copy chart
                            </button>

                            <button
                              type="button"
                              onClick={handleDownloadJson}
                              className="rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-bold text-[#F4F5F7]/80 transition hover:bg-white/[0.08]"
                            >
                              Download JSON
                            </button>

                            <button
                              type="button"
                              onClick={handleDownloadCsv}
                              className="rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-bold text-[#F4F5F7]/80 transition hover:bg-white/[0.08]"
                            >
                              Download CSV
                            </button>
                          </div>

                          <p className="mt-3 text-xs leading-relaxed text-[#F4F5F7]/45">
                            Exports use placeholder chords and generated timing
                            until real chord and downbeat detection are
                            implemented.
                          </p>

                          {exportStatus !== "idle" && (
                            <p
                              className={`mt-3 text-xs font-semibold ${
                                exportStatus === "error"
                                  ? "text-[#B9782A]"
                                  : "text-[#38C172]"
                              }`}
                            >
                              {exportStatus === "copied" &&
                                "Chart copied to clipboard."}
                              {exportStatus === "downloaded-json" &&
                                "JSON export downloaded."}
                              {exportStatus === "downloaded-csv" &&
                                "CSV export downloaded."}
                              {exportStatus === "error" &&
                                "Export failed. Try again."}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {draftNote && (
                      <p className="mt-3 text-xs leading-relaxed text-[#F4F5F7]/45">
                        {draftNote}
                      </p>
                    )}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.aac,.flac,.ogg"
                  onChange={handleAudioFileChange}
                  className="hidden"
                />

                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={handleChooseAudioClick}
                    disabled={
                      uploadStatus === "uploading" ||
                      analysisStatus === "processing"
                    }
                    className="w-full rounded-full border border-[#38C172]/35 bg-[#38C172]/10 px-4 py-2 text-sm font-bold text-[#38C172] transition hover:bg-[#38C172]/15 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    {hasSelectedFile ? "Choose another file" : "Choose audio"}
                  </button>

                  {hasSelectedFile && !hasQueuedJob && (
                    <button
                      type="button"
                      onClick={handleUploadAudio}
                      disabled={uploadStatus === "uploading"}
                      className="w-full rounded-full bg-[#38C172] px-4 py-2 text-sm font-bold text-[#0A0C10] transition hover:bg-[#4ED184] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      {uploadStatus === "uploading"
                        ? "Uploading..."
                        : "Upload file"}
                    </button>
                  )}

                  {hasQueuedJob && !analysisCompleted && (
                    <button
                      type="button"
                      onClick={handleRunPlaceholderAnalysis}
                      disabled={analysisStatus === "processing"}
                      className="w-full rounded-full bg-[#38C172] px-4 py-2 text-sm font-bold text-[#0A0C10] transition hover:bg-[#4ED184] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      {analysisStatus === "processing"
                        ? "Processing..."
                        : "Run placeholder analysis"}
                    </button>
                  )}
                </div>

                {uploadMessage && (
                  <p
                    className={`mt-4 text-sm font-medium ${
                      uploadStatus === "error"
                        ? "text-[#B9782A]"
                        : "text-[#38C172]"
                    }`}
                  >
                    {uploadMessage}
                  </p>
                )}

                {analysisMessage && (
                  <p
                    className={`mt-3 text-sm font-medium ${
                      analysisStatus === "error"
                        ? "text-[#B9782A]"
                        : "text-[#38C172]"
                    }`}
                  >
                    {analysisMessage}
                  </p>
                )}

                {hasQueuedJob && (
                  <p className="mt-3 break-all text-xs text-[#F4F5F7]/35">
                    Job ID: {analysisJobId}
                  </p>
                )}
              </div>

              <div className="mt-4 space-y-2.5 sm:mt-5 sm:space-y-3">
                {[
                  [
                    "Setup detection",
                    analysisCompleted
                      ? "Placeholder complete"
                      : hasQueuedJob
                        ? "Queued"
                        : hasSelectedFile
                          ? "Ready to inspect"
                          : "Waiting for audio",
                  ],
                  [
                    "Shape family",
                    analysisCompleted
                      ? "Placeholder draft"
                      : hasSelectedFile
                        ? "Pending analysis"
                        : "Not analyzed yet",
                  ],
                  [
                    "Confidence",
                    analysisCompleted
                      ? "Demo only"
                      : hasQueuedJob
                        ? "Job created"
                        : hasSelectedFile
                          ? "Ready"
                          : "Pending",
                  ],
                  [
                    "Output",
                    analysisCompleted
                      ? "Placeholder result"
                      : "Playable chart draft",
                  ],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-white/8 bg-white/[0.035] px-4 py-3"
                  >
                    <span className="text-sm text-[#F4F5F7]/45">{label}</span>

                    <span className="text-right text-sm font-semibold text-[#F4F5F7]/85">
                      {value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-5 hidden grid-cols-4 gap-2 sm:grid">
                {["Upload", "Detect", "Review", "Export"].map((step) => (
                  <div
                    key={step}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-5 text-center text-sm font-semibold text-[#F4F5F7]/80"
                  >
                    {step}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="workflow"
        className="border-t border-white/10 px-5 py-20 sm:px-6 sm:py-24"
      >
        <div className="mx-auto max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#38C172]">
            Workflow
          </p>

          <h2 className="mt-4 max-w-3xl text-[34px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-4xl md:text-5xl">
            Built around the decisions musicians actually need to make.
          </h2>

          <div className="mt-9 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              [
                "Upload audio",
                "Start from a song, stem, rehearsal clip, or reference recording.",
              ],
              [
                "Confirm setup",
                "Review capo, tuning, likely shapes, and confidence before trusting the chart.",
              ],
              [
                "Export playable chart",
                "Move from detected chords to a practical first draft you can play.",
              ],
            ].map(([title, body]) => (
              <div
                key={title}
                className="rounded-[24px] border border-white/10 bg-[#14181D]/65 p-5 sm:rounded-[28px] sm:p-6"
              >
                <h3 className="text-lg font-semibold tracking-[-0.02em] sm:text-xl">
                  {title}
                </h3>

                <p className="mt-3 leading-relaxed text-[#F4F5F7]/62 sm:mt-4">
                  {body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        id="waitlist"
        className="border-t border-white/10 px-5 py-20 sm:px-6 sm:py-24"
      >
        <div className="mx-auto max-w-3xl rounded-[28px] border border-white/10 bg-[#14181D]/70 p-6 text-center shadow-[0_40px_120px_rgba(0,0,0,0.35)] sm:rounded-[32px] sm:p-8 md:p-12">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#38C172]">
            Early access
          </p>

          <h2 className="mt-4 text-[32px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-4xl">
            Join the Cadence waitlist.
          </h2>

          <p className="mx-auto mt-5 max-w-xl leading-relaxed text-[#F4F5F7]/65">
            The first version will focus on guitar-based playable
            interpretation, setup confirmation, and exportable chord drafts.
          </p>

          <form
            onSubmit={handleWaitlistSubmit}
            className="mx-auto mt-8 flex max-w-xl flex-col gap-3 sm:flex-row"
          >
            <label htmlFor="waitlist-email" className="sr-only">
              Email address
            </label>

            <input
              id="waitlist-email"
              type="email"
              value={email}
              disabled={waitlistStatus === "loading"}
              onChange={(event) => {
                setEmail(event.target.value);
                if (waitlistStatus !== "idle") {
                  setWaitlistStatus("idle");
                }
              }}
              placeholder="Email address"
              required
              className="min-h-12 flex-1 rounded-full border border-white/10 bg-white/5 px-5 text-sm text-[#F4F5F7] outline-none placeholder:text-[#F4F5F7]/35 focus:border-[#38C172]/60 focus:ring-1 focus:ring-[#38C172]/60 disabled:cursor-not-allowed disabled:opacity-60"
            />

            <label htmlFor="company-website" className="sr-only">
              Company website
            </label>

            <input
              id="company-website"
              type="text"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
            />

            <button
              type="submit"
              disabled={waitlistStatus === "loading"}
              className="min-h-12 rounded-full bg-[#38C172] px-6 text-sm font-bold text-[#0A0C10] transition hover:bg-[#4ED184] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {waitlistStatus === "loading" ? "Submitting..." : "Request access"}
            </button>
          </form>

          <div className="mt-4 min-h-6 text-sm font-medium">
            {waitlistStatus === "success" && (
              <p className="text-[#38C172]">
                You’re on the list. I’ll share updates as Cadence develops.
              </p>
            )}

            {waitlistStatus === "duplicate" && (
              <p className="text-[#F4F5F7]/65">
                That email is already on the waitlist.
              </p>
            )}

            {waitlistStatus === "error" && (
              <p className="text-[#B9782A]">
                Something went wrong. Check the email address and try again.
              </p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}