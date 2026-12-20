// Minimal gapless streaming player for mono Float32 PCM chunks.
// Based on pocket-tts-js by vlapky (MIT).

export class StreamingPlayer {
    constructor(opts = {}) {
        this.sampleRate = opts.sampleRate || 24000;
        this.audioContext = opts.audioContext || null;
        this._ownsContext = !opts.audioContext;
        this._primeSeconds = opts.primeSeconds != null ? opts.primeSeconds : 0.4;
        this._leadSeconds = opts.leadSeconds != null ? opts.leadSeconds : 0.05;
        this._onUnderrun = opts.onUnderrun || null;

        this._nextStartTime = 0;
        this._sources = new Set();
        this._gain = null;
        this.analyser = null;

        this._pending = [];
        this._pendingDuration = 0;
        this._primed = false;
        this.underruns = 0;
    }

    _ensureContext() {
        if (!this.audioContext) {
            const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
            this.audioContext = new Ctx({ sampleRate: this.sampleRate });
        }
        if (!this._gain) {
            this._gain = this.audioContext.createGain();
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 2048;
            this._gain.connect(this.analyser);
            this.analyser.connect(this.audioContext.destination);
        }
    }

    async resume() {
        this._ensureContext();
        if (this.audioContext.state === "suspended") await this.audioContext.resume();
    }

    reset() {
        this.stop();
        this._nextStartTime = 0;
        this._pending = [];
        this._pendingDuration = 0;
        this._primed = false;
        this.underruns = 0;
    }

    play(float32, meta) {
        this._ensureContext();
        if (!float32 || float32.length === 0) return;

        if (!this._primed) {
            this._pending.push(float32);
            this._pendingDuration += float32.length / this.sampleRate;
            if (this._pendingDuration >= this._primeSeconds || (meta && meta.isLast)) {
                this._flushPending();
            }
            return;
        }
        this._schedule(float32);
    }

    flush() {
        if (!this._primed) this._flushPending();
    }

    _flushPending() {
        this._primed = true;
        this._ensureContext();
        this._nextStartTime = this.audioContext.currentTime + this._leadSeconds;
        const pending = this._pending;
        this._pending = [];
        this._pendingDuration = 0;
        for (const chunk of pending) this._schedule(chunk);
    }

    _schedule(float32) {
        const ctx = this.audioContext;
        const buffer = ctx.createBuffer(1, float32.length, this.sampleRate);
        buffer.copyToChannel(float32, 0);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this._gain);

        const now = ctx.currentTime;
        if (this._nextStartTime < now) {
            this.underruns++;
            if (this._onUnderrun) this._onUnderrun({ gapSeconds: now - this._nextStartTime, count: this.underruns });
        }
        const startAt = Math.max(now, this._nextStartTime);
        source.start(startAt);
        this._nextStartTime = startAt + buffer.duration;

        this._sources.add(source);
        source.onended = () => this._sources.delete(source);
    }

    stop() {
        for (const source of this._sources) {
            try {
                source.stop();
            } catch {
                /* already stopped */
            }
        }
        this._sources.clear();
        this._pending = [];
        this._pendingDuration = 0;
        this._primed = false;
        if (this.audioContext) this._nextStartTime = this.audioContext.currentTime;
    }

    async destroy() {
        this.stop();
        if (this._ownsContext && this.audioContext) {
            await this.audioContext.close();
            this.audioContext = null;
        }
    }
}

export function chunksToWavBlob(chunks, sampleRate) {
    const total = chunks.reduce((sum, c) => sum + c.length, 0);
    const pcm = new Float32Array(total);
    let offset = 0;
    for (const c of chunks) {
        pcm.set(c, offset);
        offset += c.length;
    }

    const dataSize = pcm.length * 2;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const writeString = (o, s) => {
        for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
    };
    writeString(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, dataSize, true);

    let o = 44;
    for (let i = 0; i < pcm.length; i++, o += 2) {
        const s = Math.max(-1, Math.min(1, pcm[i]));
        view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buffer], { type: "audio/wav" });
}
