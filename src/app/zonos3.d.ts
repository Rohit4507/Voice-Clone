export interface Zonos3Progress {
  models: string[];
  loaded: number;
  total: number;
  fetched: number;
}

export interface Zonos3InitOptions {
  base?: string;
  cache?: boolean;
  skipVoices?: boolean;
  minimal?: boolean;
}

export declare const ZONOS3_MODELS_BASE_URL: string;
export declare const ZONOS3_CACHE_NAME: string;

export declare const engine: {
  init(progress: (p: Zonos3Progress) => void, opts?: Zonos3InitOptions): Promise<void>;
  onFatal(cb: (message: string) => void): void;
  onEncoderProgress(cb: (p: Zonos3Progress) => void): void;
};

export declare function localFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
export declare function decodeTo44k(
  bytes: ArrayBuffer,
  maxSeconds?: number,
): Promise<{ pcm: Float32Array; seconds: number }>;
export declare function isWebGpuAvailable(): boolean;
export declare function clearZonos3Cache(): Promise<boolean>;
