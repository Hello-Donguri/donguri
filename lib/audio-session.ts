// How the app's sounds sit alongside whatever else is playing — Apple Music,
// a podcast — through the Audio Session API (Safari 16.4+; elsewhere it's
// missing and this does nothing). Without it, iOS treats any page audio as
// "playback" and pauses the learner's music for good on the first chime.
//
// - "ambient": the answer chimes and Charles's quack — mixed in over the
//   music, like a game's sound effects (and quiet when the phone's on
//   silent, as those are).
// - "transient": a word's recording — the music dips while it plays and
//   carries on afterwards, rather than stopping.
export type AudioSessionType = "ambient" | "transient";

type AudioSession = { type: string };

export function setAudioSession(type: AudioSessionType) {
  if (typeof navigator === "undefined") return;
  const session = (navigator as Navigator & { audioSession?: AudioSession }).audioSession;
  if (!session || session.type === type) return;
  try {
    session.type = type;
  } catch {
    // An older implementation that doesn't know this type — leave it.
  }
}
