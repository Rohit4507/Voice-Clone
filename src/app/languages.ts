export type LanguageId =
  | "en"
  | "hi"
  | "ta"
  | "te"
  | "ml"
  | "bn"
  | "or"
  | "ja"
  | "es"
  | "fr"
  | "vi";

export type EngineId = "pocket" | "zonos3";

export interface PocketLanguageConfig {
  bundle: string;
  modelBaseUrl: string;
  quantizedAll: boolean;
  approxMb: number;
  sampleRate: number;
  sourceLabel: string;
  sharedGroup?: string;
  qualityNote?: string;
}

export interface ZonosLanguageConfig {
  code: string;
  sampleRate: number;
}

export interface LanguageMeta {
  id: LanguageId;
  name: string;
  nativeName: string;
  htmlLang: string;
  sampleText: string;
  placeholder: string;
  pocket: PocketLanguageConfig | null;
  zonos3: ZonosLanguageConfig;
  defaultEngine: EngineId;
  preferZonosWhenWebGpu?: boolean;
}

export const VLAPKY_MODEL_BASE_URL =
  "https://huggingface.co/vlapky/pocket-tts-onnx/resolve/main/onnx";
export const BTXEV3_MODEL_BASE_URL =
  "https://huggingface.co/btxev3/pocket-tts-onnx/resolve/main";
export const ZONOS3_APPROX_MB = 970;

export const LANGUAGES: LanguageMeta[] = [
  {
    id: "en",
    name: "English",
    nativeName: "English",
    htmlLang: "en",
    sampleText: "Hello! This is how my cloned voice sounds.",
    placeholder: "Enter English text to preview…",
    pocket: {
      bundle: "english_2026-04",
      modelBaseUrl: VLAPKY_MODEL_BASE_URL,
      quantizedAll: false,
      approxMb: 170,
      sampleRate: 24000,
      sourceLabel: "vlapky/pocket-tts-onnx",
    },
    zonos3: { code: "en_us", sampleRate: 44100 },
    defaultEngine: "pocket",
  },
  {
    id: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    htmlLang: "hi",
    sampleText: "नमस्ते! यह मेरी क्लोन की गई आवाज़ का एक नमूना है।",
    placeholder: "यहाँ हिन्दी में टेक्स्ट लिखें…",
    pocket: {
      bundle: "indic-thanushttk",
      modelBaseUrl: BTXEV3_MODEL_BASE_URL,
      quantizedAll: true,
      approxMb: 146,
      sampleRate: 24000,
      sourceLabel: "btxev3/pocket-tts-onnx (shared Indic)",
      sharedGroup: "Hindi, Tamil, Telugu, and Malayalam share one ~146 MB Pocket TTS download.",
    },
    zonos3: { code: "hi", sampleRate: 44100 },
    defaultEngine: "pocket",
  },
  {
    id: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    htmlLang: "ta",
    sampleText: "வணக்கம்! இது எனது குளோன் செய்யப்பட்ட குரலின் மாதிரி.",
    placeholder: "இங்கே தமிழில் உரை உள்ளிடவும்…",
    pocket: {
      bundle: "indic-thanushttk",
      modelBaseUrl: BTXEV3_MODEL_BASE_URL,
      quantizedAll: true,
      approxMb: 146,
      sampleRate: 24000,
      sourceLabel: "btxev3/pocket-tts-onnx (shared Indic)",
      sharedGroup: "Hindi, Tamil, Telugu, and Malayalam share one ~146 MB Pocket TTS download.",
    },
    zonos3: { code: "ta", sampleRate: 44100 },
    defaultEngine: "pocket",
  },
  {
    id: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    htmlLang: "te",
    sampleText: "నమస్కారం! ఇది నా క్లోన్ చేసిన గొంతు నమూనా.",
    placeholder: "ఇక్కడ తెలుగులో వచనం నమోదు చేయండి…",
    pocket: {
      bundle: "indic-thanushttk",
      modelBaseUrl: BTXEV3_MODEL_BASE_URL,
      quantizedAll: true,
      approxMb: 146,
      sampleRate: 24000,
      sourceLabel: "btxev3/pocket-tts-onnx (shared Indic)",
      sharedGroup: "Hindi, Tamil, Telugu, and Malayalam share one ~146 MB Pocket TTS download.",
    },
    zonos3: { code: "te", sampleRate: 44100 },
    defaultEngine: "pocket",
  },
  {
    id: "ml",
    name: "Malayalam",
    nativeName: "മലയാളം",
    htmlLang: "ml",
    sampleText: "നമസ്കാരം! ഇത് എന്റെ ക്ലോൺ ചെയ്ത ശബ്ദത്തിന്റെ ഒരു സാമ്പിൾ ആണ്.",
    placeholder: "ഇവിടെ മലയാളത്തിൽ ടെക്സ്റ്റ് നൽകുക…",
    pocket: {
      bundle: "indic-thanushttk",
      modelBaseUrl: BTXEV3_MODEL_BASE_URL,
      quantizedAll: true,
      approxMb: 146,
      sampleRate: 24000,
      sourceLabel: "btxev3/pocket-tts-onnx (shared Indic)",
      sharedGroup: "Hindi, Tamil, Telugu, and Malayalam share one ~146 MB Pocket TTS download.",
      qualityNote:
        "Malayalam quality on Pocket TTS is experimental (high error rate). ZONOS3-Mini WebGPU is recommended for clearer speech.",
    },
    zonos3: { code: "ml", sampleRate: 44100 },
    defaultEngine: "pocket",
    preferZonosWhenWebGpu: true,
  },
  {
    id: "bn",
    name: "Bengali",
    nativeName: "বাংলা",
    htmlLang: "bn",
    sampleText: "নমস্কার! এটি আমার ক্লোন করা কণ্ঠস্বরের একটি নমুনা।",
    placeholder: "এখানে বাংলায় টেক্সট লিখুন…",
    pocket: null,
    zonos3: { code: "bn", sampleRate: 44100 },
    defaultEngine: "zonos3",
  },
  {
    id: "or",
    name: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    htmlLang: "or",
    sampleText: "ନମସ୍କାର! ଏହା ମୋର କ୍ଲୋନ୍ ହୋଇଥିବା ସ୍ୱରର ଏକ ନମୁନା।",
    placeholder: "ଏଠାରେ ଓଡ଼ିଆରେ ଟେକ୍ସ୍ଟ ଲେଖନ୍ତୁ…",
    pocket: null,
    zonos3: { code: "or", sampleRate: 44100 },
    defaultEngine: "zonos3",
  },
  {
    id: "ja",
    name: "Japanese",
    nativeName: "日本語",
    htmlLang: "ja",
    sampleText: "こんにちは！これは私のクローン音声のサンプルです。",
    placeholder: "ここに日本語のテキストを入力してください…",
    pocket: {
      bundle: "japanese-takuma104",
      modelBaseUrl: BTXEV3_MODEL_BASE_URL,
      quantizedAll: true,
      approxMb: 145,
      sampleRate: 24000,
      sourceLabel: "btxev3/pocket-tts-onnx",
    },
    zonos3: { code: "ja", sampleRate: 44100 },
    defaultEngine: "pocket",
  },
  {
    id: "es",
    name: "Spanish",
    nativeName: "Español",
    htmlLang: "es",
    sampleText: "¡Hola! Así suena mi voz clonada en español.",
    placeholder: "Escribe texto en español para probar…",
    pocket: {
      bundle: "spanish",
      modelBaseUrl: BTXEV3_MODEL_BASE_URL,
      quantizedAll: true,
      approxMb: 145,
      sampleRate: 24000,
      sourceLabel: "btxev3/pocket-tts-onnx",
    },
    zonos3: { code: "es", sampleRate: 44100 },
    defaultEngine: "pocket",
  },
  {
    id: "fr",
    name: "French",
    nativeName: "Français",
    htmlLang: "fr",
    sampleText: "Bonjour ! Voici un aperçu de ma voix clonée.",
    placeholder: "Saisissez du texte en français à écouter…",
    pocket: {
      bundle: "french",
      modelBaseUrl: BTXEV3_MODEL_BASE_URL,
      quantizedAll: true,
      approxMb: 145,
      sampleRate: 24000,
      sourceLabel: "btxev3/pocket-tts-onnx",
    },
    zonos3: { code: "fr_fr", sampleRate: 44100 },
    defaultEngine: "pocket",
  },
  {
    id: "vi",
    name: "Vietnamese",
    nativeName: "Tiếng Việt",
    htmlLang: "vi",
    sampleText: "Xin chào! Đây là mẫu giọng nói đã được nhân bản của tôi.",
    placeholder: "Nhập văn bản tiếng Việt để nghe thử…",
    pocket: null,
    zonos3: { code: "vi", sampleRate: 44100 },
    defaultEngine: "zonos3",
  },
];

export const LANGUAGE_MAP: Record<LanguageId, LanguageMeta> = Object.fromEntries(
  LANGUAGES.map((lang) => [lang.id, lang]),
) as Record<LanguageId, LanguageMeta>;

export function getLanguage(id?: string): LanguageMeta {
  if (id && id in LANGUAGE_MAP) return LANGUAGE_MAP[id as LanguageId];
  return LANGUAGE_MAP.en;
}

export function resolveDefaultEngine(id: LanguageId, hasWebGpu: boolean): EngineId {
  const lang = getLanguage(id);
  if (!lang.pocket) return "zonos3";
  if (lang.preferZonosWhenWebGpu && hasWebGpu) return "zonos3";
  return lang.defaultEngine;
}

export function formatLanguageLabel(id?: string): string {
  const lang = getLanguage(id);
  return lang.name === lang.nativeName ? lang.name : `${lang.name} (${lang.nativeName})`;
}
