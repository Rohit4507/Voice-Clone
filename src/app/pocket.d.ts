export interface PocketProgress {
  type: "status" | "progress";
  status?: string;
  label?: string;
  loaded?: number;
  total?: number;
  fromCache?: boolean;
}

export interface PocketOptions {
  language?: string;
  quantized?: boolean;
  quantizedAll?: boolean;
  voiceCloning?: boolean;
  modelBaseUrl?: string;
  ortBaseUrl?: string;
  voicesUrl?: string | null;
  maxThreads?: number;
  cache?: boolean;
  cacheName?: string;
  temperature?: number | null;
  lsdSteps?: number | null;
}

export interface PocketBundle {
  language: string;
  sampleRate: number;
  samplesPerFrame: number;
  predefinedVoices: string[];
}

export interface PocketMetrics {
  rtfx: number;
  genTime: number;
  audioDuration: number;
  stopped: boolean;
}

export interface PocketChunkMeta {
  chunkDuration: number;
  genTimeSec?: number;
  isFirst: boolean;
  isLast: boolean;
  chunkStart?: boolean;
  isSilence: boolean;
}

export declare const LANGUAGES: string[];

export declare class PocketTTS {
  constructor(options?: PocketOptions);
  readonly sampleRate: number;
  readonly predefinedVoices: string[];
  ready: boolean;
  load(onProgress?: (p: PocketProgress) => void): Promise<PocketBundle>;
  cloneVoice(audio: Float32Array, opts?: { name?: string; inputSampleRate?: number }): Promise<string>;
  loadVoice(name: string): Promise<string>;
  generate(
    text: string,
    opts: { voice: string; onChunk?: (audio: Float32Array, meta: PocketChunkMeta) => void },
  ): Promise<PocketMetrics>;
  stop(): Promise<void>;
  destroy(): void;
  static clearCache(cacheName?: string): Promise<boolean>;
  static storageEstimate(): Promise<{ usage?: number; quota?: number } | null>;
}

export declare function resampleLinear(
  data: Float32Array,
  sourceRate: number,
  targetRate: number,
): Float32Array;
