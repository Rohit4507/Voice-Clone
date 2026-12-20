// Pure-JS SentencePiece tokenizer supporting both Unigram (model_type = 1)
// and BPE (model_type = 2) with UTF-8 byte fallback and USER_DEFINED symbols.
// Extended from pocket-tts-js by vlapky (MIT) to handle multilingual BPE
// models such as Thanushttk/pocket-tts-multilingual (Hindi, Tamil, Telugu, Malayalam).

const SPACE = "\u2581"; // ▁ meta-space
const UNK_PENALTY = 10.0;
const BYTE_RE = /^<0x([0-9A-Fa-f]{2})>$/;

const MODEL_TYPE_UNIGRAM = 1;
const MODEL_TYPE_BPE = 2;

const PIECE_NORMAL = 1;
const PIECE_UNKNOWN = 2;
const PIECE_CONTROL = 3;
const PIECE_USER_DEFINED = 4;
const PIECE_UNUSED = 5;
const PIECE_BYTE = 6;

const utf8Decoder = new TextDecoder("utf-8", { fatal: false });
const utf8Encoder = new TextEncoder();

function readVarint(bytes, pos) {
    let shift = 0;
    let result = 0;
    let i = pos;
    for (;;) {
        const b = bytes[i++];
        result += (b & 0x7f) * Math.pow(2, shift);
        if ((b & 0x80) === 0) break;
        shift += 7;
    }
    return [result, i];
}

function skipField(bytes, wire, pos) {
    if (wire === 0) return readVarint(bytes, pos)[1];
    if (wire === 1) return pos + 8;
    if (wire === 2) {
        const [len, next] = readVarint(bytes, pos);
        return next + len;
    }
    if (wire === 5) return pos + 4;
    return bytes.length;
}

// Parse SentencePiece ModelProto: pieces (field 1), trainer_spec (field 2),
// and normalizer_spec (field 3). Field numbers match google/sentencepiece.
function parseModelProto(bytes) {
    const pieces = [];
    let modelType = MODEL_TYPE_UNIGRAM;
    let treatWhitespaceAsSuffix = false;
    let addDummyPrefix = true;
    let removeExtraWhitespaces = true;
    let escapeWhitespaces = true;

    let i = 0;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    while (i < bytes.length) {
        let tag;
        [tag, i] = readVarint(bytes, i);
        const field = tag >>> 3;
        const wire = tag & 7;

        if (wire === 2) {
            let len;
            [len, i] = readVarint(bytes, i);
            const end = i + len;
            if (field === 1) {
                let j = i;
                let piece = null;
                let score = 0;
                let type = PIECE_NORMAL;
                while (j < end) {
                    let ptag;
                    [ptag, j] = readVarint(bytes, j);
                    const pf = ptag >>> 3;
                    const pw = ptag & 7;
                    if (pw === 2 && pf === 1) {
                        let plen;
                        [plen, j] = readVarint(bytes, j);
                        piece = bytes.subarray(j, j + plen);
                        j += plen;
                    } else if (pw === 5 && pf === 2) {
                        score = view.getFloat32(j, true);
                        j += 4;
                    } else if (pw === 0 && pf === 3) {
                        [type, j] = readVarint(bytes, j);
                    } else {
                        j = skipField(bytes, pw, j);
                    }
                }
                pieces.push({ piece: piece || new Uint8Array(0), score, type });
            } else if (field === 2) {
                let j = i;
                while (j < end) {
                    let ttag;
                    [ttag, j] = readVarint(bytes, j);
                    const tf = ttag >>> 3;
                    const tw = ttag & 7;
                    if (tw === 0 && tf === 3) {
                        [modelType, j] = readVarint(bytes, j);
                    } else if (tw === 0 && tf === 24) {
                        let val;
                        [val, j] = readVarint(bytes, j);
                        treatWhitespaceAsSuffix = val !== 0;
                    } else {
                        j = skipField(bytes, tw, j);
                    }
                }
            } else if (field === 3) {
                let j = i;
                while (j < end) {
                    let ntag;
                    [ntag, j] = readVarint(bytes, j);
                    const nf = ntag >>> 3;
                    const nw = ntag & 7;
                    if (nw === 0 && nf === 3) {
                        let val;
                        [val, j] = readVarint(bytes, j);
                        addDummyPrefix = val !== 0;
                    } else if (nw === 0 && nf === 4) {
                        let val;
                        [val, j] = readVarint(bytes, j);
                        removeExtraWhitespaces = val !== 0;
                    } else if (nw === 0 && nf === 5) {
                        let val;
                        [val, j] = readVarint(bytes, j);
                        escapeWhitespaces = val !== 0;
                    } else {
                        j = skipField(bytes, nw, j);
                    }
                }
            }
            i = end;
        } else {
            i = skipField(bytes, wire, i);
        }
    }
    return {
        pieces,
        modelType,
        treatWhitespaceAsSuffix,
        addDummyPrefix,
        removeExtraWhitespaces,
        escapeWhitespaces,
    };
}

class MaxHeap {
    constructor(compare) {
        this.items = [];
        this.compare = compare;
    }
    get size() {
        return this.items.length;
    }
    push(val) {
        this.items.push(val);
        let idx = this.items.length - 1;
        while (idx > 0) {
            const parent = (idx - 1) >>> 1;
            if (this.compare(this.items[idx], this.items[parent]) <= 0) break;
            [this.items[idx], this.items[parent]] = [this.items[parent], this.items[idx]];
            idx = parent;
        }
    }
    pop() {
        const top = this.items[0];
        const last = this.items.pop();
        if (this.items.length > 0) {
            this.items[0] = last;
            let idx = 0;
            const n = this.items.length;
            for (;;) {
                const left = (idx << 1) + 1;
                const right = left + 1;
                let best = idx;
                if (left < n && this.compare(this.items[left], this.items[best]) > 0) best = left;
                if (right < n && this.compare(this.items[right], this.items[best]) > 0) best = right;
                if (best === idx) break;
                [this.items[idx], this.items[best]] = [this.items[best], this.items[idx]];
                idx = best;
            }
        }
        return top;
    }
}

export class SentencePieceTokenizer {
    constructor() {
        this.modelType = MODEL_TYPE_UNIGRAM;
        this.treatWhitespaceAsSuffix = false;
        this.addDummyPrefix = true;
        this.removeExtraWhitespaces = true;
        this.escapeWhitespaces = true;
        this.pieceToId = new Map();
        this.idToPiece = [];
        this.scores = [];
        this.types = [];
        this.userDefinedPieces = [];
        this.byteTokenId = new Int32Array(256).fill(-1);
        this.unkId = 0;
        this.minScore = 0;
        this.maxPieceChars = 1;
        this.maxUserDefinedChars = 0;
    }

    static async fromUrl(url, fetchImpl = fetch) {
        const res = await fetchImpl(url);
        if (!res.ok) throw new Error(`Failed to fetch tokenizer: ${res.status}`);
        const buf = new Uint8Array(await res.arrayBuffer());
        return SentencePieceTokenizer.fromBytes(buf);
    }

    static fromBytes(bytes) {
        const tok = new SentencePieceTokenizer();
        tok.load(bytes);
        return tok;
    }

    load(modelBytes) {
        const parsed = parseModelProto(modelBytes);
        this.modelType = parsed.modelType;
        this.treatWhitespaceAsSuffix = parsed.treatWhitespaceAsSuffix;
        this.addDummyPrefix = parsed.addDummyPrefix;
        this.removeExtraWhitespaces = parsed.removeExtraWhitespaces;
        this.escapeWhitespaces = parsed.escapeWhitespaces;

        for (let id = 0; id < parsed.pieces.length; id++) {
            const { piece, score, type } = parsed.pieces[id];
            const text = utf8Decoder.decode(piece);
            this.idToPiece.push(text);
            this.scores.push(score);
            this.types.push(type);
            if (!this.pieceToId.has(text)) {
                this.pieceToId.set(text, id);
            }
            if (type === PIECE_UNKNOWN) {
                this.unkId = id;
            } else if (type === PIECE_USER_DEFINED && text.length > 0) {
                this.userDefinedPieces.push(text);
                const udLen = Array.from(text).length;
                if (udLen > this.maxUserDefinedChars) this.maxUserDefinedChars = udLen;
            }
            if (score < this.minScore) this.minScore = score;
            const m = BYTE_RE.exec(text);
            if (m && (type === PIECE_BYTE || type === PIECE_NORMAL)) {
                this.byteTokenId[parseInt(m[1], 16)] = id;
            }
            const codepoints = Array.from(text).length;
            if (codepoints > this.maxPieceChars) this.maxPieceChars = codepoints;
        }
    }

    _normalize(text) {
        let s = text;
        if (this.removeExtraWhitespaces) {
            s = s.replace(/\s+/g, " ").trim();
        }
        if (!s) return "";
        if (this.escapeWhitespaces) {
            s = s.replace(/ /g, SPACE);
            if (this.addDummyPrefix) {
                s = this.treatWhitespaceAsSuffix ? s + SPACE : SPACE + s;
            }
        }
        return s;
    }

    _emitUnknown(chunk, ids) {
        const bytes = utf8Encoder.encode(chunk);
        const byteIds = [];
        for (const b of bytes) {
            const bid = this.byteTokenId[b];
            if (bid < 0) {
                ids.push(this.unkId);
                return;
            }
            byteIds.push(bid);
        }
        if (byteIds.length > 0) {
            for (const bid of byteIds) ids.push(bid);
        } else {
            ids.push(this.unkId);
        }
    }

    encodeIds(text) {
        if (!text) return [];
        const normalized = this._normalize(text);
        if (!normalized) return [];
        if (this.modelType === MODEL_TYPE_BPE) {
            return this._encodeBpe(normalized);
        }
        return this._encodeUnigram(normalized);
    }

    _encodeUnigram(normalized) {
        const chars = Array.from(normalized);
        const n = chars.length;
        const unkScore = this.minScore - UNK_PENALTY;

        const best = new Float64Array(n + 1).fill(-Infinity);
        const backId = new Int32Array(n + 1).fill(-1);
        const backStart = new Int32Array(n + 1).fill(-1);
        best[0] = 0;

        for (let i = 0; i < n; i++) {
            if (best[i] === -Infinity) continue;
            const maxLen = Math.min(this.maxPieceChars, n - i);
            let acc = "";
            for (let len = 1; len <= maxLen; len++) {
                acc += chars[i + len - 1];
                const id = this.pieceToId.get(acc);
                if (id === undefined) continue;
                const type = this.types[id];
                if (type === PIECE_UNUSED || type === PIECE_CONTROL || type === PIECE_UNKNOWN) continue;
                const score = best[i] + this.scores[id];
                if (score > best[i + len]) {
                    best[i + len] = score;
                    backId[i + len] = id;
                    backStart[i + len] = i;
                }
            }
            const uScore = best[i] + unkScore;
            if (uScore > best[i + 1]) {
                best[i + 1] = uScore;
                backId[i + 1] = -1;
                backStart[i + 1] = i;
            }
        }

        const segments = [];
        let pos = n;
        while (pos > 0) {
            const start = backStart[pos];
            segments.push({ id: backId[pos], start, end: pos });
            pos = start;
        }
        segments.reverse();

        const ids = [];
        for (const seg of segments) {
            if (seg.id >= 0) {
                ids.push(seg.id);
            } else {
                this._emitUnknown(chars.slice(seg.start, seg.end).join(""), ids);
            }
        }
        return ids;
    }

    _encodeBpe(normalized) {
        const chars = Array.from(normalized);
        const symbols = [];

        // Split into initial symbols, keeping longest USER_DEFINED tokens atomic.
        let pos = 0;
        while (pos < chars.length) {
            let matchedLen = 0;
            if (this.maxUserDefinedChars > 0) {
                const maxLen = Math.min(this.maxUserDefinedChars, chars.length - pos);
                let probe = "";
                for (let len = 1; len <= maxLen; len++) {
                    probe += chars[pos + len - 1];
                    const id = this.pieceToId.get(probe);
                    if (id !== undefined && this.types[id] === PIECE_USER_DEFINED) {
                        matchedLen = len;
                    }
                }
            }
            if (matchedLen > 0) {
                symbols.push({
                    text: chars.slice(pos, pos + matchedLen).join(""),
                    freeze: true,
                    prev: symbols.length - 1,
                    next: -1,
                    alive: true,
                });
                pos += matchedLen;
            } else {
                symbols.push({
                    text: chars[pos],
                    freeze: false,
                    prev: symbols.length - 1,
                    next: -1,
                    alive: true,
                });
                pos += 1;
            }
            if (symbols.length > 1) {
                symbols[symbols.length - 2].next = symbols.length - 1;
            }
        }

        const canMerge = (leftIdx, rightIdx) => {
            if (leftIdx < 0 || rightIdx < 0) return null;
            const left = symbols[leftIdx];
            const right = symbols[rightIdx];
            if (!left.alive || !right.alive || left.freeze || right.freeze) return null;
            const merged = left.text + right.text;
            const id = this.pieceToId.get(merged);
            if (id === undefined) return null;
            if (this.types[id] !== PIECE_NORMAL) return null;
            return { left: leftIdx, right: rightIdx, score: this.scores[id], text: merged };
        };

        const heap = new MaxHeap((a, b) => {
            if (a.score !== b.score) return a.score - b.score;
            return b.left - a.left;
        });

        for (let i = 0; i + 1 < symbols.length; i++) {
            const pair = canMerge(i, i + 1);
            if (pair) heap.push(pair);
        }

        while (heap.size > 0) {
            const best = heap.pop();
            const left = symbols[best.left];
            const right = symbols[best.right];
            if (!left.alive || !right.alive || left.next !== best.right) continue;
            if (left.text + right.text !== best.text) continue;

            left.text = best.text;
            left.next = right.next;
            right.alive = false;
            if (right.next >= 0) {
                symbols[right.next].prev = best.left;
            }

            const prevPair = canMerge(left.prev, best.left);
            if (prevPair) heap.push(prevPair);
            const nextPair = canMerge(best.left, left.next);
            if (nextPair) heap.push(nextPair);
        }

        const ids = [];
        for (let idx = 0; idx >= 0 && idx < symbols.length; ) {
            const sym = symbols[idx];
            if (!sym.alive) {
                idx++;
                continue;
            }
            const id = this.pieceToId.get(sym.text);
            if (
                id !== undefined &&
                this.types[id] !== PIECE_UNUSED &&
                this.types[id] !== PIECE_CONTROL &&
                this.types[id] !== PIECE_UNKNOWN
            ) {
                ids.push(id);
            } else {
                this._emitUnknown(sym.text, ids);
            }
            idx = sym.next;
        }
        return ids;
    }

    decodeIds(ids) {
        const out = [];
        for (const id of ids) {
            const piece = this.idToPiece[id];
            if (piece === undefined) continue;
            const m = BYTE_RE.exec(piece);
            if (m) {
                out.push(parseInt(m[1], 16));
            } else {
                for (const x of utf8Encoder.encode(piece)) out.push(x);
            }
        }
        let text = utf8Decoder.decode(new Uint8Array(out));
        if (this.escapeWhitespaces) {
            text = text.split(SPACE).join(" ");
            if (this.addDummyPrefix && !this.treatWhitespaceAsSuffix && text.startsWith(" ")) {
                text = text.slice(1);
            }
            if (this.addDummyPrefix && this.treatWhitespaceAsSuffix && text.endsWith(" ")) {
                text = text.slice(0, -1);
            }
        }
        return text;
    }
}
