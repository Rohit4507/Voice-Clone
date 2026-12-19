import { PocketTTS } from "./pocket";
import { createStore, values, set, del } from "idb-keyval";
export type Voice = {
  id: string;
  name: string;
  description: string;
  pcm: Float32Array;
  created: number;
};
let db: ReturnType<typeof createStore> | undefined;
const store = () => (db ??= createStore("voxora-local", "references"));
export const library = async () =>
  (await values<Voice>(store())).sort((a, b) => b.created - a.created);
export const persist = (v: Voice) => set(v.id, v, store());
let tts: PocketTTS | undefined;
let active = "";
function reset() {
  tts?.destroy();
  tts = undefined;
  active = "";
}
export async function remove(id: string) {
  if (active === id) reset();
  await del(id, store());
}
export async function clear() {
  reset();
  await PocketTTS.clearCache();
}
export async function decode(file: File) {
  const ctx = new OfflineAudioContext(1, 1, 24000);
  const sound = await ctx
    .decodeAudioData(await file.arrayBuffer())
    .catch(() => {
      throw Error("Cannot decode this audio. Try a WAV or MP3 recording.");
    });
  const pcm = sound.getChannelData(0);
  let first = 0;
  while (first < pcm.length && Math.abs(pcm[first]) < 0.012) first++;
  first = Math.max(0, first - 2400);
  const clip = pcm.slice(first, first + 240000);
  if (
    clip.length < 48000 ||
    clip.reduce((n, x) => n + x * x, 0) / clip.length < 0.00001
  )
    throw Error("Use at least two seconds of clearly audible speech.");
  return clip;
}
type Progress = (s: string) => void;
export async function prepare(v: Voice, status: Progress) {
  if (active === v.id && tts) return tts;
  if (!tts) {
    status("Loading model · ~170 MB on first use");
    tts = new PocketTTS({ voiceCloning: true, quantized: true });
    try {
      await tts.load((p) => {
        const i = [
          "mimi_encoder",
          "text_conditioner",
          "flow_lm_main",
          "flow_lm_flow",
          "mimi_decoder",
        ].indexOf(p.label || "");
        if (i >= 0)
          status(
            `Loading model ${i + 1}/5 · ${Math.round((p.loaded || 0) / 1e6)} MB${p.total ? " / " + Math.round(p.total / 1e6) + " MB" : ""}`,
          );
      });
    } catch (e) {
      reset();
      throw Error(
        "Model download or startup failed. Use a recent browser and allow access to Hugging Face and jsDelivr. " +
          (e instanceof Error ? e.message : ""),
      );
    }
  }
  status("Cloning locally…");
  try {
    await tts.cloneVoice(v.pcm, { name: "local", inputSampleRate: 24000 });
    active = v.id;
    return tts;
  } catch (e) {
    reset();
    throw e;
  }
}
export async function speak(v: Voice, text: string, status: Progress) {
  if (!text.trim()) throw Error("Enter English text to preview.");
  const model = await prepare(v, status);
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
  const data = new DataView(new ArrayBuffer(44 + 2 * n));
  function tag(i: number, s: string) {
    for (const c of s) data.setUint8(i++, c.charCodeAt(0));
  }
  function num(i: number, x: number) {
    data.setUint32(i, x, true);
  }
  tag(0, "RIFF");
  num(4, 36 + 2 * n);
  tag(8, "WAVEfmt ");
  num(16, 16);
  num(20, 65537);
  num(24, model.sampleRate);
  num(28, model.sampleRate * 2);
  num(32, 1048578);
  tag(36, "data");
  num(40, 2 * n);
  let i = 44;
  for (const chunk of chunks)
    for (const x of chunk) {
      data.setInt16(i, Math.max(-1, Math.min(1, x)) * 32767, true);
      i += 2;
    }
  return new Blob([data.buffer], { type: "audio/wav" });
}
