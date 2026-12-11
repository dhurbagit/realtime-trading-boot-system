const ALERT_SOUND_URL = "/sounds/alert-sound.mp3";

let audioCtx = null;
let decodedBuffer = null;
let rawArrayBufferPromise = null;
let lastPlayedAt = 0;
let unlockListenersAttached = false;

function getAudioContext() {
  if (!audioCtx && typeof window !== "undefined") {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  return audioCtx;
}

async function fetchSoundBytes() {
  if (!rawArrayBufferPromise) {
    rawArrayBufferPromise = fetch(ALERT_SOUND_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .catch((err) => {
        rawArrayBufferPromise = null;
        throw err;
      });
  }
  return rawArrayBufferPromise;
}

async function ensureDecodedBuffer() {
  if (decodedBuffer) return decodedBuffer;
  const ctx = getAudioContext();
  if (!ctx) return null;
  const bytes = await fetchSoundBytes();
  // Slice creates an independent copy because decodeAudioData detaches the buffer
  decodedBuffer = await ctx.decodeAudioData(bytes.slice(0));
  return decodedBuffer;
}

export async function unlockAlertAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      await ctx.resume();
    }
    await ensureDecodedBuffer().catch(() => null);
    return true;
  } catch {
    return false;
  }
}

export function initAlertAudioUnlock() {
  if (unlockListenersAttached || typeof window === "undefined") return;
  unlockListenersAttached = true;

  // Pre-fetch the MP3 bytes immediately so playback has zero network delay
  fetchSoundBytes().catch(() => null);

  const handleFirstGesture = () => {
    unlockAlertAudio().then((ok) => {
      if (ok) {
        window.removeEventListener("pointerdown", handleFirstGesture, true);
        window.removeEventListener("keydown", handleFirstGesture, true);
        window.removeEventListener("touchstart", handleFirstGesture, true);
      }
    });
  };

  window.addEventListener("pointerdown", handleFirstGesture, true);
  window.addEventListener("keydown", handleFirstGesture, true);
  window.addEventListener("touchstart", handleFirstGesture, true);
}

export async function playSystemAlertSound({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastPlayedAt < 600) {
    return { played: true, skippedDebounce: true };
  }
  lastPlayedAt = now;

  // 1. Primary: Web Audio API playing the exact decoded uploaded MP3 buffer
  try {
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      const buffer = await ensureDecodedBuffer();
      if (buffer && ctx.state === "running") {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = 1.0;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(0);
        return { played: true, engine: "webaudio-mp3" };
      }
    }
  } catch {
    // Fall through to HTML5 Audio element with the same MP3 file
  }

  // 2. Fallback: Direct HTML5 <audio> playing the exact same uploaded MP3 file
  try {
    const audio = new Audio(ALERT_SOUND_URL);
    audio.volume = 1.0;
    audio.currentTime = 0;
    await audio.play();
    return { played: true, engine: "html5-mp3" };
  } catch (err) {
    return { played: false, reason: err?.name || "autoplay-blocked" };
  }
}
