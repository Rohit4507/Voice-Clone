// Browser API for Pocket TTS ONNX models (vlapky & btxev3 bundles).
// Derived from pocket-tts-js by vlapky (MIT).

const DEFAULT_MODEL_BASE_URL = "https://huggingface.co/vlapky/pocket-tts-onnx/resolve/main/onnx";
const DEFAULT_ORT_BASE_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.0/dist/";
const CACHE_NAME = "pocket-tts-js-v1";

export const LANGUAGES = [
    "english_2026-04",
    "french_24l",
    "french",
    "german",
    "german_24l",
    "italian",
    "italian_24l",
    "portuguese",
    "portuguese_24l",
    "spanish",
    "spanish_24l",
    "hindi-saryps",
    "indic-thanushttk",
    "japanese-takuma104",
];

export class PocketTTS {
    constructor(options = {}) {
        this.options = {
            language: options.language || "english_2026-04",
            quantized: options.quantized !== false,
            quantizedAll: Boolean(options.quantizedAll),
            voiceCloning: options.voiceCloning !== false,
            modelBaseUrl: (options.modelBaseUrl || DEFAULT_MODEL_BASE_URL).replace(/\/$/, ""),
            ortBaseUrl: options.ortBaseUrl || DEFAULT_ORT_BASE_URL,
            voicesUrl: options.voicesUrl || null,
            maxThreads: options.maxThreads || 8,
            cache: options.cache !== false,
            cacheName: options.cacheName || CACHE_NAME,
            temperature: options.temperature != null ? options.temperature : null,
            lsdSteps: options.lsdSteps != null ? options.lsdSteps : null,
        };

        this.worker = null;
        this.bundle = null;
        this.ready = false;
        this._nextId = 1;
        this._pending = new Map();
        this._onChunk = null;
        this._onProgress = null;
        this._cloneCounter = 0;
    }

    get sampleRate() {
        return this.bundle ? this.bundle.sampleRate : 24000;
    }

    get predefinedVoices() {
        return this.bundle ? this.bundle.predefinedVoices : [];
    }

    _ensureWorker() {
        if (this.worker) return;
        this.worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
        this.worker.onmessage = (e) => this._handleMessage(e.data);
        this.worker.onerror = (e) => {
            const err = new Error(e.message || "Worker error");
            for (const { reject } of this._pending.values()) reject(err);
            this._pending.clear();
        };
    }

    _handleMessage(msg) {
        switch (msg.type) {
            case "ready":
                this.bundle = msg.bundle;
                return;
            case "chunk":
                if (this._onChunk) this._onChunk(msg.audio, msg.meta);
                return;
            case "progress":
            case "status":
                if (this._onProgress) this._onProgress(msg);
                return;
            case "result": {
                const p = this._pending.get(msg.id);
                if (p) {
                    this._pending.delete(msg.id);
                    p.resolve(msg.result);
                }
                return;
            }
            case "error": {
                const p = this._pending.get(msg.id);
                if (p) {
                    this._pending.delete(msg.id);
                    p.reject(new Error(msg.error));
                } else if (this._onChunk || this._onProgress) {
                    const err = new Error(msg.error);
                    for (const { reject } of this._pending.values()) reject(err);
                    this._pending.clear();
                }
                return;
            }
            default:
                return;
        }
    }

    _request(type, payload, transfer) {
        this._ensureWorker();
        const id = this._nextId++;
        return new Promise((resolve, reject) => {
            this._pending.set(id, { resolve, reject });
            this.worker.postMessage({ id, type, payload }, transfer || []);
        });
    }

    async load(onProgress) {
        this._onProgress = onProgress || null;
        await this._request("init", this.options);
        this.ready = true;
        return this.bundle;
    }

    async cloneVoice(audio, opts = {}) {
        if (!this.options.voiceCloning) throw new Error("voiceCloning is disabled in options.");
        let pcm = audio;
        const target = this.sampleRate;
        if (opts.inputSampleRate && opts.inputSampleRate !== target) {
            pcm = resampleLinear(audio, opts.inputSampleRate, target);
        }
        const maxSamples = target * 10;
        if (pcm.length > maxSamples) pcm = pcm.slice(0, maxSamples);

        const ref = opts.name || `clone:${++this._cloneCounter}`;
        const buf = pcm.buffer === audio.buffer ? pcm.slice() : pcm;
        const { ref: out } = await this._request("cloneVoice", { audio: buf, ref }, [buf.buffer]);
        return out;
    }

    async loadVoice(name) {
        const { ref } = await this._request("loadBuiltinVoice", { name });
        return ref;
    }

    async generate(text, opts = {}) {
        if (!opts.voice) throw new Error("generate() requires a `voice` reference.");
        this._onChunk = opts.onChunk || null;
        try {
            const { metrics } = await this._request("generate", { text, voiceRef: opts.voice });
            return metrics;
        } finally {
            this._onChunk = null;
        }
    }

    async stop() {
        if (!this.worker) return;
        await this._request("stop", {});
    }

    destroy() {
        if (this.worker) {
            this.worker.terminate();
            this.worker = null;
        }
        this._pending.clear();
        this.ready = false;
        this.bundle = null;
    }

    static async clearCache(cacheName = CACHE_NAME) {
        if (typeof caches === "undefined") return false;
        return caches.delete(cacheName);
    }

    static async storageEstimate() {
        if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
        const { usage, quota } = await navigator.storage.estimate();
        return { usage, quota };
    }
}

export function resampleLinear(data, sourceRate, targetRate) {
    if (sourceRate === targetRate) return data;
    const ratio = sourceRate / targetRate;
    const outLength = Math.floor(data.length / ratio);
    const out = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
        const srcIndex = i * ratio;
        const floor = Math.floor(srcIndex);
        const ceil = Math.min(floor + 1, data.length - 1);
        const t = srcIndex - floor;
        out[i] = data[floor] * (1 - t) + data[ceil] * t;
    }
    return out;
}

export { SentencePieceTokenizer } from "./tokenizer.js";
export { StreamingPlayer, chunksToWavBlob } from "./player.js";
