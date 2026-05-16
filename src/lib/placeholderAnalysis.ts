import { AnalysisChordDraft } from "@/lib/analysisTypes";
import { AudioTechnicalMetadata } from "@/lib/audioAnalyzer";

type UploadRecordForPlaceholder = {
  file_name: string;
  file_type: string | null;
  file_size_bytes: number | null;
  source: string | null;
};

function bytesToMegabytes(bytes: number | null) {
  if (bytes === null) {
    return null;
  }

  return Number((bytes / 1024 / 1024).toFixed(2));
}

export function buildPlaceholderChordDraft({
  uploadRecord,
  audioMetadata,
}: {
  uploadRecord: UploadRecordForPlaceholder;
  audioMetadata: AudioTechnicalMetadata;
}): AnalysisChordDraft {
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
      file_size_mb: bytesToMegabytes(uploadRecord.file_size_bytes),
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
        name: "Demo",
        bars: [
          {
            bar: 1,
            start_time_seconds: null,
            end_time_seconds: null,
            played_shape: "G",
            sounding_chord: "G",
            bass_note: "G",
            confidence: 0,
          },
          {
            bar: 2,
            start_time_seconds: null,
            end_time_seconds: null,
            played_shape: "D",
            sounding_chord: "D",
            bass_note: "D",
            confidence: 0,
          },
          {
            bar: 3,
            start_time_seconds: null,
            end_time_seconds: null,
            played_shape: "Em",
            sounding_chord: "Em",
            bass_note: "E",
            confidence: 0,
          },
          {
            bar: 4,
            start_time_seconds: null,
            end_time_seconds: null,
            played_shape: "C",
            sounding_chord: "C",
            bass_note: "C",
            confidence: 0,
          },
        ],
      },
    ],
    timing_notes:
      audioMetadata.duration_seconds === null
        ? ["Duration could not be extracted from this file yet."]
        : [
            `Duration extracted from uploaded file: ${audioMetadata.duration_seconds} seconds.`,
          ],
    warnings: [
      {
        code: "PLACEHOLDER_RESULT",
        message:
          "This is a placeholder result used to validate the application flow.",
        severity: "info",
      },
    ],
  };
}