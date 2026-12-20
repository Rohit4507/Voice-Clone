import { PocketTTS } from "./pocket";
import { createStore, values, set, del } from "idb-keyval";
import {
  type EngineId,
  type LanguageId,
  getLanguage,
  resolveDefaultEngine,
  ZONOS3_APPROX_MB,
} from "./languages";

export type Voice = {
  id: string;
  name: string;
  description: string;
  pcm: Float32Array;
  created: number;
  language?: LanguageId;
};

export type SpeakResult = {
  blob: Blob;
  engine: EngineId;
  sampleRate: number;
  language: LanguageId;
};

type Progress = (s: string) => void;
type ZonosModule = typeof import("./zonos3");

const ZONOS_SESSION_ID = "voxora-local";
const POCKET_MODEL_LABELS = [
  "mimi_encoder",
  "text_conditioner",
  "flow_lm_main",
  "flow_lm_flow",
  "mimi_decoder",
];

let db: ReturnType<typeof createStore> | undefined;
const store = () => (db ??= createStore("voxora-local", "references"));

export const library = async () =>
  (await values<Voice>(store())).sort((a, b) => b.created - a.created);

export const persist = (v: Voice) => set(v.id, v, store());

// ----- WebGPU detection -----
export function detectWebGpu(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "gpu" in navigator &&
    Boolean((navigator as Navigator & { gpu?: unknown }).gpu)
  );
}

// ----- Pure audio helpers (exported for testing) -----
export function encodeWavChunks(chunks: Float32Array[], sampleRate: number): Uint8Array {
  let totalSamples = 0;
  for (const chunk of chunks) totalSamples += chunk.length;
  const buf = new ArrayBuffer(44 + 2 * totalSamples);
  const view = new DataView(buf);
  const tag = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + 2 * totalSamples, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, 2 * totalSamples, true);
  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const sample = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(buf);
}

export function encodeWav(pcm: Float32Array, sampleRate: number): Uint8Array {
  return encodeWavChunks([pcm], sampleRate);
}

export function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

// ----- Pocket TTS state (single active bundle at a time) -----
let pocket: PocketTTS | undefined;
let activePocketKey = "";
let activePocketVoice = "";

function resetPocket() {
  pocket?.destroy();
  pocket = undefined;
  activePocketKey = "";
  activePocketVoice = "";
}

// ----- ZONOS3-Mini state (lazy dynamic import so Pocket-only users skip parsing 846 kB) -----
let zonosPromise: Promise<ZonosModule> | null = null;
let zonosReady = false;
let zonosHooksRegistered = false;
let zonosFatalError = "";
let zonosProgressCb: Progress | null = null;
const zonosSpeakerIds = new Map<string, string>();

async function loadZonosModule(): Promise<ZonosModule> {
  zonosPromise ??= import("./zonos3");
  const mod = await zonosPromise;
  if (!zonosHooksRegistered) {
    zonosHooksRegistered = true;
    mod.engine.onFatal((message) => {
      zonosFatalError = message;
      zonosReady = false;
      zonosSpeakerIds.clear();
    });
    mod.engine.onEncoderProgress((p) => {
      if (!zonosProgressCb) return;
      const loadedMb = Math.round(p.loaded / 1e6);
      const totalMb = p.total ? Math.round(p.total / 1e6) : 0;
      const label = p.models.includes("spk") ? "speaker encoder" : p.models.join(", ");
      zonosProgressCb(
        `Loading ${label} · ${loadedMb} MB${totalMb ? " / " + totalMb + " MB" : ""}`,
      );
    });
  }
  return mod;
}

async function ensureZonosReady(status: Progress): Promise<ZonosModule> {
  if (!detectWebGpu()) {
    throw Error(
      "WebGPU is not available in this browser. ZONOS3-Mini requires a WebGPU-capable browser such as Chrome, Edge, or Safari 26+.",
    );
  }
  const mod = await loadZonosModule();
  if (zonosReady && !zonosFatalError) return mod;
  zonosFatalError = "";
  status(`Loading ZONOS3-Mini · ~${ZONOS3_APPROX_MB} MB shared on first use`);
  try {
    await mod.engine.init(
      (p) => {
        const loadedMb = Math.round(p.loaded / 1e6);
        const totalMb = p.total ? Math.round(p.total / 1e6) : ZONOS3_APPROX_MB;
        const pct = totalMb ? Math.min(100, Math.round((p.loaded / p.total) * 100)) : 0;
        const fromCache = p.total > 0 && p.fetched === 0;
        status(
          fromCache
            ? `Loading cached ZONOS3-Mini · ${pct}%`
            : `Downloading ZONOS3-Mini · ${loadedMb} MB / ${totalMb} MB`,
        );
      },
      {
        base: mod.ZONOS3_MODELS_BASE_URL,
        cache: true,
        skipVoices: true,
        minimal: true,
      },
    );
    zonosReady = true;
    return mod;
  } catch (e) {
    zonosReady = false;
    throw Error(
      "ZONOS3-Mini download or WebGPU startup failed. Allow access to Hugging Face and use a browser with WebGPU enabled. " +
        (e instanceof Error ? e.message : ""),
    );
  }
}

async function ensureZonosSpeaker(mod: ZonosModule, v: Voice, status: Progress): Promise<string> {
  const existing = zonosSpeakerIds.get(v.id);
  if (existing) return existing;
  status("Caching voice sample for ZONOS3-Mini…");
  const wav = encodeWav(v.pcm, 24000);
  const b64 = bytesToBase64(wav);
  const res = await mod.localFetch("/v2/speakers", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-TTS-Session-ID": ZONOS_SESSION_ID,
    },
    body: JSON.stringify({
      speaker_audio_base64: b64,
      speaker_audio_name: `${v.name.trim() || "voice"}.wav`,
      label: v.name.trim() || "Local voice",
    }),
  });
  if (!res.ok) {
    let detail = "";
    try {
      const json = (await res.json()) as { detail?: string };
      detail = json.detail || "";
    } catch {
      /* ignore non-JSON body */
    }
    throw Error(detail || `Failed to prepare voice for ZONOS3-Mini (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { id?: string };
  if (!data.id) throw Error("ZONOS3-Mini did not return a speaker ID.");
  zonosSpeakerIds.set(v.id, data.id);
  return data.id;
}

// ----- Public operations -----
export async function remove(id: string) {
  if (activePocketVoice === id) activePocketVoice = "";
  zonosSpeakerIds.delete(id);
  await del(id, store());
}

export async function clear() {
  resetPocket();
  zonosSpeakerIds.clear();
  await PocketTTS.clearCache();
  if (typeof caches !== "undefined") {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith("zonos3-web-models-") || k.startsWith("zonos3-models-"))
        .map((k) => caches.delete(k)),
    );
  }
}

export async function decode(file: File) {
  const ctx = new OfflineAudioContext(1, 1, 24000);
  const sound = await ctx.decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw Error("Cannot decode this audio. Try a WAV or MP3 recording.");
  });
  const pcm = sound.getChannelData(0);
  let first = 0;
  while (first < pcm.length && Math.abs(pcm[first]) < 0.012) first++;
  first = Math.max(0, first - 2400);
  const clip = pcm.slice(first, first + 240000);
  if (clip.length < 48000 || clip.reduce((n, x) => n + x * x, 0) / clip.length < 0.00001) {
    throw Error("Use at least two seconds of clearly audible speech.");
  }
  return clip;
}

export async function preparePocket(
  v: Voice,
  languageId: LanguageId,
  status: Progress,
): Promise<PocketTTS> {
  const lang = getLanguage(languageId);
  if (!lang.pocket) {
    throw Error(`${lang.name} uses ZONOS3-Mini (WebGPU), not Pocket TTS.`);
  }
  const bundleKey = `${lang.pocket.bundle}::${lang.pocket.modelBaseUrl}`;
  if (pocket && activePocketKey === bundleKey && activePocketVoice === v.id) {
    return pocket;
  }
  if (!pocket || activePocketKey !== bundleKey) {
    resetPocket();
    status(`Loading ${lang.name} model · ~${lang.pocket.approxMb} MB on first use`);
    pocket = new PocketTTS({
      language: lang.pocket.bundle,
      modelBaseUrl: lang.pocket.modelBaseUrl,
      voiceCloning: true,
      quantized: true,
      quantizedAll: lang.pocket.quantizedAll,
    });
    activePocketKey = bundleKey;
    try {
      await pocket.load((p) => {
        const i = POCKET_MODEL_LABELS.indexOf(p.label || "");
        if (i >= 0) {
          status(
            `Loading model ${i + 1}/5 · ${Math.round((p.loaded || 0) / 1e6)} MB${p.total ? " / " + Math.round(p.total / 1e6) + " MB" : ""}`,
          );
        }
      });
    } catch (e) {
      resetPocket();
      throw Error(
        "Model download or startup failed. Use a recent browser and allow access to Hugging Face and jsDelivr. " +
          (e instanceof Error ? e.message : ""),
      );
    }
  }
  status("Cloning locally…");
  try {
    await pocket.cloneVoice(v.pcm, { name: "local", inputSampleRate: 24000 });
    activePocketVoice = v.id;
    return pocket;
  } catch (e) {
    activePocketVoice = "";
    throw e;
  }
}

export async function prepare(v: Voice, status: Progress) {
  const langId: LanguageId = v.language || "en";
  const lang = getLanguage(langId);
  // Only eagerly download the compact Pocket TTS model during clone.
  // ZONOS3-Mini (~970 MB WebGPU) loads lazily on the first preview request.
  if (lang.pocket) {
    await preparePocket(v, langId, status);
  }
}

export async function speak(
  v: Voice,
  text: string,
  status: Progress,
  options?: { language?: LanguageId; engine?: EngineId },
): Promise<SpeakResult> {
  const langId: LanguageId = options?.language || v.language || "en";
  const lang = getLanguage(langId);
  if (!text.trim()) throw Error(`Enter ${lang.name} text to preview.`);

  const requestedEngine = options?.engine || resolveDefaultEngine(langId, detectWebGpu());
  const engine: EngineId = lang.pocket ? requestedEngine : "zonos3";

  if (engine === "pocket") {
    const model = await preparePocket(v, langId, status);
    const chunks: Float32Array[] = [];
    let n = 0;
    status("Generating…");
    await model.generate(text, {
      voice: "local",
      onChunk: (chunk) => {
        chunks.push(chunk);
        n += chunk.length;
        status(`Generated ${(n / model.sampleRate).toFixed(1)}s…`);
      },
    });
    if (!n) throw Error("No speech generated. Try a shorter sentence.");
    const wav = encodeWavChunks(chunks, model.sampleRate);
    return {
      blob: new Blob([wav.buffer as ArrayBuffer], { type: "audio/wav" }),
      engine: "pocket",
      sampleRate: model.sampleRate,
      language: langId,
    };
  }

  // ZONOS3-Mini WebGPU path (all 11 languages, 44.1 kHz mono WAV)
  const mod = await ensureZonosReady(status);
  zonosProgressCb = status;
  try {
    let speakerId = await ensureZonosSpeaker(mod, v, status);
    const requestGenerate = async (id: string) =>
      mod.localFetch("/v2/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-TTS-Session-ID": ZONOS_SESSION_ID,
        },
        body: JSON.stringify({
          text: text.trim(),
          language: lang.zonos3.code,
          speaker_mode: "embedding",
          speaker_embedding_id: id,
          stream: false,
          format: "wav",
          laci: true,
        }),
      });

    status(`Generating ${lang.name} speech (WebGPU)…`);
    let res = await requestGenerate(speakerId);
    if (res.status === 400) {
      const cloneText = await res.clone().text();
      if (cloneText.includes("Unknown cached speaker")) {
        zonosSpeakerIds.delete(v.id);
        speakerId = await ensureZonosSpeaker(mod, v, status);
        status(`Generating ${lang.name} speech (WebGPU)…`);
        res = await requestGenerate(speakerId);
      }
    }
    if (!res.ok) {
      let detail = "";
      try {
        const errBody = (await res.json()) as { detail?: string };
        detail = errBody.detail || "";
      } catch {
        detail = await res.text().catch(() => "");
      }
      throw Error(detail || `ZONOS3-Mini generation failed (HTTP ${res.status}).`);
    }
    const sampleRate = Number(res.headers.get("x-audio-sample-rate")) || lang.zonos3.sampleRate;
    const wavBytes = await res.arrayBuffer();
    if (wavBytes.byteLength <= 44) {
      throw Error("No speech generated. Try a shorter sentence.");
    }
    return {
      blob: new Blob([wavBytes], { type: "audio/wav" }),
      engine: "zonos3",
      sampleRate,
      language: langId,
    };
  } finally {
    zonosProgressCb = null;
  }
}
