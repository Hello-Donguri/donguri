// Cleans up and encodes recordings off the main thread (see
// processRecording and RecordDeckAudio), so the recording window never
// stalls while a take is processed and the next one can start at once.
import { processRecording, type ProcessedRecording } from "@/lib/recording-audio";

export type RecordingJob = { id: number; raw: Float32Array; sampleRate: number };
export type RecordingResult = { id: number; result: ProcessedRecording | null; error?: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<RecordingJob>) => void) | null;
  postMessage: (message: RecordingResult) => void;
};

scope.onmessage = (event) => {
  const { id, raw, sampleRate } = event.data;
  try {
    scope.postMessage({ id, result: processRecording(raw, sampleRate) });
  } catch (error) {
    scope.postMessage({ id, result: null, error: error instanceof Error ? error.message : String(error) });
  }
};
