import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

// ---------- 1. Pocket TTS (multilingual ONNX/WASM engine) ----------
async function buildPocket() {
  const pocketDir = "src/engine/pocket";
  const pocketWorker = (
    await build({
      entryPoints: [path.join(pocketDir, "worker.js")],
      bundle: true,
      format: "esm",
      minify: true,
      write: false,
    })
  ).outputFiles[0].text;

  const pocketEntry = fs
    .readFileSync(path.join(pocketDir, "index.js"), "utf8")
    .replace(
      'new URL("./worker.js", import.meta.url)',
      () => `URL.createObjectURL(new Blob([${JSON.stringify(pocketWorker)}],{type:'text/javascript'}))`,
    );

  const pocketLicensePath = "node_modules/pocket-tts-js/LICENSE";
  const pocketLicense = fs.existsSync(pocketLicensePath)
    ? fs.readFileSync(pocketLicensePath, "utf8").trim()
    : "MIT License - pocket-tts-js";

  await build({
    stdin: { contents: pocketEntry, resolveDir: pocketDir },
    bundle: true,
    minify: true,
    format: "esm",
    outfile: "src/app/pocket.js",
    banner: { js: `/* ${pocketLicense} */` },
  });
  const size = fs.statSync("src/app/pocket.js").size;
  console.log(`Built src/app/pocket.js (${(size / 1024).toFixed(1)} kB)`);
}

// ---------- 2. ZONOS3-Mini (zonos3-web WebGPU engine) ----------
const INLINE_WAV_MODULE = `
export function wavBytes(pcm, sampleRate) {
  const length = pcm.length;
  const buf = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buf);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buf);
}
`;

function createZonosPlugins(webSrc) {
  const kernelsDir = path.join(webSrc, "gpu", "kernels");
  const devicePath = path.resolve(path.join(webSrc, "gpu", "device.ts"));
  const workerPath = path.resolve(path.join(webSrc, "worker.ts"));

  return [
    {
      name: "zonos3-wgsl-raw",
      setup(b) {
        b.onResolve({ filter: /\.wgsl\?raw$/ }, (args) => {
          const clean = args.path.slice(0, -4);
          return {
            path: path.resolve(args.resolveDir, clean),
            namespace: "wgsl-raw",
          };
        });
        b.onLoad({ filter: /.*/, namespace: "wgsl-raw" }, (args) => {
          const src = fs.readFileSync(args.path, "utf8");
          return {
            contents: `export default ${JSON.stringify(src)};`,
            loader: "js",
          };
        });
      },
    },
    {
      name: "zonos3-inline-wav",
      setup(b) {
        b.onResolve({ filter: /studio\/src\/lib\/wav(\.ts)?$/ }, () => ({
          path: "inline-wav",
          namespace: "inline-wav",
        }));
        b.onLoad({ filter: /.*/, namespace: "inline-wav" }, () => ({
          contents: INLINE_WAV_MODULE,
          loader: "js",
        }));
      },
    },
    {
      name: "zonos3-patch-device-glob",
      setup(b) {
        b.onLoad({ filter: /gpu[\\/]device\.ts$/ }, (args) => {
          if (path.resolve(args.path) !== devicePath) return null;
          let src = fs.readFileSync(args.path, "utf8");
          const files = fs
            .readdirSync(kernelsDir)
            .filter((f) => f.endsWith(".wgsl"))
            .sort();
          const map = {};
          for (const f of files) {
            map[`./kernels/${f}`] = fs.readFileSync(path.join(kernelsDir, f), "utf8");
          }
          const needle =
            "const kernelSources = import.meta.glob('./kernels/*.wgsl', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;";
          if (!src.includes(needle)) {
            throw new Error("Could not locate import.meta.glob in gpu/device.ts");
          }
          src = src.replace(
            needle,
            () => `const kernelSources: Record<string, string> = ${JSON.stringify(map)};`,
          );
          return {
            contents: src,
            loader: "ts",
            resolveDir: path.dirname(args.path),
          };
        });
      },
    },
    {
      name: "zonos3-patch-worker-opts",
      setup(b) {
        b.onLoad({ filter: /worker\.ts$/ }, (args) => {
          if (path.resolve(args.path) !== workerPath) return null;
          let src = fs.readFileSync(args.path, "utf8");
          const replacements = [
            [
              "| { type: 'init'; base: string; cache: boolean; voicesPcm: Record<string, Float32Array>; codecPort: MessagePort }",
              "| { type: 'init'; base: string; cache: boolean; voicesPcm: Record<string, Float32Array>; codecPort: MessagePort; skipVoices?: boolean; minimal?: boolean }",
            ],
            [
              "async function init(base: string, cache: boolean, voicesPcm: Record<string, Float32Array>, codecPort: MessagePort): Promise<void> {",
              "async function init(base: string, cache: boolean, voicesPcm: Record<string, Float32Array>, codecPort: MessagePort, skipVoices = false, minimal = false): Promise<void> {",
            ],
            [
              `  const voicesBase = new URL('voices/', base).href;
  const voicesRaw = await fetchJson<{ id: string; label: string; file: string; codes: string; embedding: string }[]>(
    voicesBase + 'voices.json');
  const fetchBytes = async (rel: string) => {
    const url = new URL(rel, voicesBase).href;
    const r = await fetch(url);
    if (!r.ok) throw new Error(\`failed to fetch \${url}: \${r.status}\`);
    return r.arrayBuffer();
  };
  const voiceFiles = Promise.all(voicesRaw.map(v => Promise.all([fetchBytes(v.codes), fetchBytes(v.embedding)])));`,
              `  const voicesBase = new URL('voices/', base).href;
  const voicesRaw = skipVoices
    ? []
    : await fetchJson<{ id: string; label: string; file: string; codes: string; embedding: string }[]>(
        voicesBase + 'voices.json');
  const fetchBytes = async (rel: string) => {
    const url = new URL(rel, voicesBase).href;
    const r = await fetch(url);
    if (!r.ok) throw new Error(\`failed to fetch \${url}: \${r.status}\`);
    return r.arrayBuffer();
  };
  const voiceFiles = skipVoices
    ? Promise.resolve([] as [ArrayBuffer, ArrayBuffer][])
    : Promise.all(voicesRaw.map(v => Promise.all([fetchBytes(v.codes), fetchBytes(v.embedding)])));`,
            ],
            [
              "const edit = await editModels(gpu, base, cache, backbone, progress);",
              "const edit = minimal ? null : await editModels(gpu, base, cache, backbone, progress);",
            ],
            [
              "const decoders = await decoderList(gpu, base, cache, zac, zacw.meta, codecPort, progress);",
              `const decoders: Decoder[] = minimal
    ? [{ id: decoderId(zacw.meta, 'zac'), checkpoint: DEFAULT_DECODER_CHECKPOINT, headroomDb: Number(zacw.meta.headroom_db ?? 3), codec: async () => zac }]
    : await decoderList(gpu, base, cache, zac, zacw.meta, codecPort, progress);`,
            ],
            [
              "init(m.base, m.cache, m.voicesPcm, m.codecPort).then(",
              "init(m.base, m.cache, m.voicesPcm, m.codecPort, m.skipVoices, m.minimal).then(",
            ],
          ];
          for (const [from, to] of replacements) {
            if (!src.includes(from)) {
              throw new Error(`Could not patch worker.ts snippet: ${from.slice(0, 60)}...`);
            }
            src = src.replace(from, to);
          }
          return {
            contents: src,
            loader: "ts",
            resolveDir: path.dirname(args.path),
          };
        });
      },
    },
  ];
}

async function buildZonos3() {
  const zonosSrc = process.env.ZONOS3_SRC || "/tmp/zonos3-mini";
  const webSrc = path.join(zonosSrc, "servers", "web", "src");
  if (!fs.existsSync(webSrc)) {
    if (process.env.ZONOS3_SRC) {
      throw new Error(`ZONOS3_SRC not found at ${webSrc}`);
    }
    if (fs.existsSync("src/app/zonos3.js")) {
      console.warn(
        `Skipping src/app/zonos3.js rebuild (${webSrc} not present; keeping existing bundle).`,
      );
      return;
    }
    throw new Error(
      `ZONOS3-Mini source not found at ${webSrc}. Clone Zyphra/ZONOS3-Mini or set ZONOS3_SRC.`,
    );
  }

  const plugins = createZonosPlugins(webSrc);

  const engineWorkerCode = (
    await build({
      entryPoints: [path.join(webSrc, "worker.ts")],
      bundle: true,
      format: "esm",
      minify: true,
      write: false,
      plugins,
      logLevel: "warning",
    })
  ).outputFiles[0].text;

  const codecWorkerCode = (
    await build({
      entryPoints: [path.join(webSrc, "codec-worker.ts")],
      bundle: true,
      format: "esm",
      minify: true,
      write: false,
      plugins,
      logLevel: "warning",
    })
  ).outputFiles[0].text;

  let clientSrc = fs.readFileSync(path.join(webSrc, "client.ts"), "utf8");

  const clientReplacements = [
    [
      "const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });",
      `let worker: Worker | null = null;
let codecWorker: Worker | null = null;
const ENGINE_WORKER_SRC = ${JSON.stringify(engineWorkerCode)};
const CODEC_WORKER_SRC = ${JSON.stringify(codecWorkerCode)};
function ensureWorkers(): { worker: Worker; codecWorker: Worker } {
  if (!worker || !codecWorker) {
    const engineUrl = URL.createObjectURL(new Blob([ENGINE_WORKER_SRC], { type: 'text/javascript' }));
    const codecUrl = URL.createObjectURL(new Blob([CODEC_WORKER_SRC], { type: 'text/javascript' }));
    worker = new Worker(engineUrl, { type: 'module' });
    codecWorker = new Worker(codecUrl, { type: 'module' });
    worker.onmessage = onEngineMessage;
    worker.onerror = onEngineError;
    codecWorker.onerror = onCodecError;
  }
  return { worker, codecWorker };
}`,
    ],
    [
      "const codecWorker = new Worker(new URL('./codec-worker.ts', import.meta.url), { type: 'module' });",
      "",
    ],
    [
      "const send = (m: InMsg, transfer: Transferable[] = []) => worker.postMessage(m, transfer);",
      "const send = (m: InMsg, transfer: Transferable[] = []) => ensureWorkers().worker.postMessage(m, transfer);",
    ],
    ["worker.onmessage = (ev: MessageEvent<OutMsg>) => {", "const onEngineMessage = (ev: MessageEvent<OutMsg>) => {"],
    ["worker.onerror = ev => {", "const onEngineError = (ev: ErrorEvent) => {"],
    ["codecWorker.onerror = ev => {", "const onCodecError = (ev: ErrorEvent) => {"],
    [
      `export interface InitOptions {
  /** Models directory URL (default: \`?models=\` or \`/models/\`). */
  base?: string;
  /** Keep downloaded shards in Cache Storage (default true). */
  cache?: boolean;
}`,
      `export interface InitOptions {
  /** Models directory URL (default: \`?models=\` or \`/models/\`). */
  base?: string;
  /** Keep downloaded shards in Cache Storage (default true). */
  cache?: boolean;
  /** Skip loading default voices.json and preset WAV clips (when cloning only). */
  skipVoices?: boolean;
  /** Skip probing optional speech-edit/aligner/extra-decoder manifests. */
  minimal?: boolean;
}`,
    ],
    [
      "const voicesPcm = await defaultVoicesPcm(base);",
      "const voicesPcm = opts.skipVoices ? {} : await defaultVoicesPcm(base);",
    ],
    [
      "codecWorker.postMessage({ type: 'port' }, [ch.port2]);",
      "ensureWorkers().codecWorker.postMessage({ type: 'port' }, [ch.port2]);",
    ],
    [
      "send({ type: 'init', base, cache: opts.cache ?? true, voicesPcm, codecPort: ch.port1 },",
      "send({ type: 'init', base, cache: opts.cache ?? true, voicesPcm, codecPort: ch.port1, skipVoices: Boolean(opts.skipVoices), minimal: Boolean(opts.minimal) },",
    ],
  ];

  for (const [from, to] of clientReplacements) {
    if (!clientSrc.includes(from)) {
      throw new Error(`Could not patch client.ts snippet: ${from.slice(0, 60)}...`);
    }
    clientSrc = clientSrc.replace(from, () => to);
  }

  clientSrc += `
export const ZONOS3_MODELS_BASE_URL = "https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/main/web/";
export const ZONOS3_CACHE_NAME = "zonos3-web-models-v6";
export function isWebGpuAvailable(): boolean {
  return typeof navigator !== "undefined" && Boolean((navigator as Navigator & { gpu?: unknown }).gpu);
}
export async function clearZonos3Cache(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  const keys = await caches.keys();
  let deleted = false;
  for (const k of keys) {
    if (k.startsWith("zonos3-web-models-") || k.startsWith("zonos3-models-")) {
      deleted = (await caches.delete(k)) || deleted;
    }
  }
  return deleted;
}
`;

  const licensePath = path.join(zonosSrc, "LICENSE");
  const zonosLicense = fs.existsSync(licensePath)
    ? fs.readFileSync(licensePath, "utf8").trim()
    : "MIT License - Copyright (c) 2026 Zyphra, Inc.";

  await build({
    stdin: {
      contents: clientSrc,
      resolveDir: webSrc,
      loader: "ts",
    },
    bundle: true,
    minify: true,
    format: "esm",
    outfile: "src/app/zonos3.js",
    plugins,
    logLevel: "warning",
    banner: { js: `/* Zyphra ZONOS3-Mini zonos3-web\n${zonosLicense}\n*/` },
  });

  const size = fs.statSync("src/app/zonos3.js").size;
  console.log(`Built src/app/zonos3.js (${(size / 1024).toFixed(1)} kB)`);
}

await buildPocket();
await buildZonos3();
