"use client";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import {
  AudioLines,
  Library,
  CircleHelp,
  Settings,
  Mic,
  CloudUpload,
  SlidersHorizontal,
  Sparkles,
  Check,
  X,
  Trash2,
  Square,
  LoaderCircle,
  FileAudio,
  Download,
  Plus,
} from "lucide-react";

import {
  LANGUAGES,
  ZONOS3_APPROX_MB,
  type EngineId,
  type LanguageId,
  formatLanguageLabel,
  getLanguage,
  resolveDefaultEngine,
} from "./languages";
import {
  type Voice,
  type SpeakResult,
  library as readLibrary,
  persist,
  decode,
  prepare,
  speak,
  clear,
  remove,
  detectWebGpu,
} from "./local";

function Waves() {
  return (
    <svg
      className="waves"
      viewBox="0 0 540 240"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="wave">
          <stop stopColor="#7961fe" />
          <stop offset=".32" stopColor="#ba84ff" />
          <stop offset=".65" stopColor="#9582ff" />
          <stop offset="1" stopColor="#713aff" />
        </linearGradient>
      </defs>
      <g stroke="url(#wave)" fill="none" strokeWidth=".85">
        {Array.from({ length: 55 }, (_, i) => {
          const t = i / 54;
          return (
            <path
              key={i}
              opacity={0.24 + t * 0.26}
              d={`M-20 ${94 + t * 140} C 72 ${65 + t * 216} 115 ${280 - t * 132} 236 ${203 + t * 19} S 422 ${85 + t * 194} 560 ${170 - t * 83}`}
            />
          );
        })}
      </g>
    </svg>
  );
}

function Tips() {
  return (
    <aside>
      <div className="art">
        <img src="/mic.webp" alt="" />
        <span>✦</span>
        <span>✦</span>
      </div>
      <div>
        <h3>Tips for a great clone</h3>
        <div className="tips">
          {[
            "Use 5–10 seconds of clear audio",
            "Record in a quiet space",
            "Speak naturally and consistently",
          ].map((t) => (
            <div key={t}>
              <Check />
              {t}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}

function Player({
  audio,
  download = false,
  filename = "preview.wav",
}: {
  audio: Blob;
  download?: boolean;
  filename?: string;
}) {
  const [src, set] = useState("");
  useEffect(() => {
    let active = true;
    const u = URL.createObjectURL(audio);
    Promise.resolve().then(() => {
      if (active) set(u);
    });
    return () => {
      active = false;
      URL.revokeObjectURL(u);
    };
  }, [audio]);
  return (
    <>
      {src && <audio controls src={src} />}
      {download && src && (
        <a download={filename} href={src}>
          <Download />
          Download WAV
        </a>
      )}
    </>
  );
}

export default function Home() {
  const [library, setLibrary] = useState(false),
    [modal, open] = useState(""),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [drag, hover] = useState(false);
  const [status, progress] = useState(""),
    [temporary, temp] = useState(false),
    [voices, list] = useState<Voice[]>([]),
    [selected, select] = useState<Voice>(),
    [result, setResult] = useState<SpeakResult>();
  const hasWebGpu = useSyncExternalStore(
    () => () => {},
    detectWebGpu,
    () => false,
  );
  const [file, setFile] = useState<File>(),
    [recording, record] = useState(false),
    [seconds, tick] = useState(0),
    [name, setName] = useState(""),
    [desc, describe] = useState(""),
    [voiceLang, setVoiceLang] = useState<LanguageId>("en"),
    [consent, agree] = useState(false);

  const [previewLang, setPreviewLang] = useState<LanguageId>("en"),
    [previewEngine, setPreviewEngine] = useState<EngineId>("pocket"),
    [previewText, setPreviewText] = useState(LANGUAGES[0].sampleText),
    [previewEdited, setPreviewEdited] = useState(false);

  const input = useRef<HTMLInputElement>(null),
    rec = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    readLibrary()
      .then(list)
      .catch(() => temp(true));
    return () => {
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => tick((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    if (seconds >= 10 && rec.current?.state === "recording") rec.current.stop();
  }, [seconds]);

  function initPreviewFor(voice?: Voice) {
    const langId: LanguageId = voice?.language || "en";
    const meta = getLanguage(langId);
    setPreviewLang(langId);
    setPreviewEngine(resolveDefaultEngine(langId, hasWebGpu));
    setPreviewText(meta.sampleText);
    setPreviewEdited(false);
    setResult(undefined);
  }

  function handlePreviewLangChange(nextLang: LanguageId) {
    const meta = getLanguage(nextLang);
    setPreviewLang(nextLang);
    setPreviewEngine(resolveDefaultEngine(nextLang, hasWebGpu));
    if (!previewEdited) setPreviewText(meta.sampleText);
    setResult(undefined);
    err("");
  }

  function show(s = "") {
    err("");
    open(s);
  }

  function accept(f?: File) {
    err("");
    if (!f) return;
    if (
      !f.size ||
      f.size > 25000000 ||
      !/\.(mp3|m4a|wav|webm|ogg|mp4)$/i.test(f.name)
    )
      return err("Choose a non-empty MP3, WAV or M4A file up to 25 MB.");
    setFile(f);
  }

  async function capture() {
    if (recording) {
      if (rec.current?.state === "recording") rec.current.stop();
      return;
    }
    err("");
    let stream: MediaStream | undefined;
    try {
      wait(true);
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      rec.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        record(false);
        accept(
          new File(
            chunks,
            "Recording." +
              (r.mimeType.includes("mp4")
                ? "mp4"
                : r.mimeType.includes("ogg")
                  ? "ogg"
                  : "webm"),
            { type: r.mimeType },
          ),
        );
      };
      r.start();
      tick(0);
      record(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      err(
        "Microphone unavailable. Allow access in your browser or upload a recording.",
      );
    } finally {
      progress("");
      wait(false);
    }
  }

  async function send(form: FormData, preview = false) {
    wait(true);
    err("");
    progress("Reading audio…");
    try {
      if (preview) {
        setResult(undefined);
        const generated = await speak(selected!, previewText, progress, {
          language: previewLang,
          engine: previewEngine,
        });
        setResult(generated);
        return;
      }
      const voice: Voice = {
        id: crypto.randomUUID(),
        created: Date.now(),
        name: name.trim(),
        description: desc,
        language: voiceLang,
        pcm: await decode(form.get("file") as File),
      };
      await prepare(voice, progress);
      try {
        await persist(voice);
      } catch {
        temp(true);
      }
      list([voice, ...voices]);
      select(voice);
      initPreviewFor(voice);
      setFile(undefined);
      setName("");
      describe("");
      agree(false);
      setLibrary(true);
      show("Voice created");
    } catch (e) {
      err(e instanceof Error ? e.message : "Request failed. Please try again.");
    } finally {
      progress("");
      wait(false);
    }
  }

  function navigate(v: boolean) {
    setLibrary(v);
    show();
  }

  const cloneLangMeta = getLanguage(voiceLang);
  const activePreviewLang = getLanguage(previewLang);
  const effectiveEngine: EngineId = activePreviewLang.pocket
    ? previewEngine
    : "zonos3";
  const zonosBlocked = effectiveEngine === "zonos3" && !hasWebGpu;
  const message = error && <div role="alert">{error}</div>;

  return (
    <>
      <header>
        <div className="bar">
          <button
            className="brand"
            disabled={recording || busy}
            onClick={() => navigate(false)}
          >
            <span className="mark">
              {[14, 26, 34, 22, 12].map((n) => (
                <i key={n} style={{ height: n }} />
              ))}
            </span>
            Voxora
          </button>
          <nav>
            <button
              className={!library ? "active" : ""}
              onClick={() => navigate(false)}
              disabled={busy}
            >
              <AudioLines />
              Voice cloning
            </button>
            <button
              className={library ? "active" : ""}
              disabled={recording || busy}
              onClick={() => navigate(true)}
            >
              <Library />
              My voices
            </button>
          </nav>
          <div className="tools">
            <button onClick={() => show("Help")} disabled={busy || recording}>
              <CircleHelp />
              <span>Help</span>
            </button>
            <button
              aria-label="Settings"
              title="Settings"
              disabled={busy || recording}
              onClick={() => show("Settings")}
            >
              <Settings />
            </button>
          </div>
        </div>
      </header>
      <main>
        {library ? (
          <>
            <div className="row">
              <h1>My voices</h1>
              <button className="primary" onClick={() => navigate(false)}>
                <Plus />
                Clone voice
              </button>
            </div>
            <p>
              {temporary
                ? "Browser storage unavailable. New voices are temporary."
                : "Voices saved locally in this browser. Preview any voice in all 11 supported languages."}
            </p>
            <section>
              {!voices.length ? (
                <div className="empty">
                  <AudioLines size={42} />
                  <h2>No voices yet</h2>
                  <p>Clone a voice to hear it here.</p>
                </div>
              ) : (
                voices.map((v) => {
                  const meta = getLanguage(v.language);
                  return (
                    <div className="row voice" key={v.id}>
                      <div>
                        <strong>
                          {v.name}
                          <span className="lang-badge">{meta.name}</span>
                        </strong>
                        <p>
                          {v.description ||
                            `Local voice · ${formatLanguageLabel(v.language)}`}
                        </p>
                      </div>
                      <button
                        className="secondary"
                        onClick={() => {
                          select(v);
                          initPreviewFor(v);
                          show("Preview voice");
                        }}
                      >
                        Preview
                      </button>
                      <button
                        aria-label="Remove from browser"
                        onClick={() => {
                          select(v);
                          show("Remove voice?");
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  );
                })
              )}
            </section>
          </>
        ) : (
          <>
            <h1>Voice cloning</h1>
            <p>
              Clone your voice for free in 11 languages with a short audio
              sample. No API key required.
            </p>
            <form
              className="workspace"
              inert={busy}
              onSubmit={(e) => {
                e.preventDefault();
                if (!file) return err("Upload or record a voice sample first.");
                if (!name.trim()) return err("Enter a voice name.");
                if (!consent)
                  return err(
                    "Confirm you have permission to clone this voice.",
                  );
                const f = new FormData();
                f.set("file", file);
                f.set("name", name);
                f.set("description", desc);
                f.set("language", voiceLang);
                f.set("consent", "yes");
                send(f);
              }}
            >
              <section>
                <h2>
                  <AudioLines />
                  Voice sample
                </h2>
                <input
                  hidden
                  type="file"
                  accept=".wav,.mp3,.m4a,.ogg,.webm,.mp4"
                  ref={input}
                  onChange={(e) => {
                    accept(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <div
                  className={"drop " + (drag ? "hover" : "")}
                  onDragOver={(e) => {
                    e.preventDefault();
                    hover(true);
                  }}
                  onDragLeave={() => hover(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    hover(false);
                    if (!recording && !busy) accept(e.dataTransfer.files[0]);
                  }}
                >
                  <Waves />
                  {recording ? (
                    <>
                      <Mic color="#ef4052" size={36} />
                      <strong>
                        Recording • {Math.floor(seconds / 60)}:
                        {String(seconds % 60).padStart(2, "0")}
                      </strong>
                      <small>Up to 10 seconds</small>
                    </>
                  ) : file ? (
                    <>
                      <FileAudio color="#7040ed" size={32} />
                      <strong>{file.name}</strong>
                      <Player audio={file} />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setFile(undefined)}
                      >
                        <Trash2 />
                        Remove sample
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="cloud">
                        <CloudUpload />
                      </div>
                      <strong>Drag and drop audio here</strong>
                      <small>MP3, WAV, M4A • Up to 25 MB</small>
                      <button
                        type="button"
                        disabled={busy}
                        className="secondary browse"
                        onClick={() => input.current?.click()}
                      >
                        Browse files
                      </button>
                    </>
                  )}
                </div>
                <div className="or">or</div>
                <button
                  className="secondary record"
                  disabled={busy}
                  type="button"
                  onClick={capture}
                >
                  {recording ? (
                    <>
                      <Square fill="currentColor" />
                      Stop recording
                    </>
                  ) : (
                    <>
                      <Mic />
                      {file ? "Record new audio" : "Record audio"}
                    </>
                  )}
                </button>
              </section>
              <section className="details">
                <h2>
                  <SlidersHorizontal />
                  Voice details
                </h2>
                <label>
                  Voice name
                  <input
                    placeholder="e.g. Alex's voice"
                    value={name}
                    maxLength={80}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  Primary language
                  <select
                    value={voiceLang}
                    onChange={(e) => setVoiceLang(e.target.value as LanguageId)}
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {formatLanguageLabel(lang.id)}
                        {lang.pocket ? "" : " · WebGPU"}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="field-hint">
                  {cloneLangMeta.pocket
                    ? `Uses Pocket TTS (~${cloneLangMeta.pocket.approxMb} MB) or ZONOS3-Mini WebGPU. You can preview in any of the 11 languages later.`
                    : `Saved immediately. Generating ${cloneLangMeta.name} speech loads ZONOS3-Mini (~${ZONOS3_APPROX_MB} MB shared, WebGPU) on first preview.`}
                </span>
                <label>
                  Description <span>(optional)</span>
                  <textarea
                    placeholder="Describe the tone, accent, or style..."
                    value={desc}
                    maxLength={300}
                    onChange={(e) => describe(e.target.value)}
                  />
                </label>
                <label className="consent">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => agree(e.target.checked)}
                  />
                  I confirm that I own this voice or have explicit permission to
                  clone it.
                </label>
                {!modal && message}
                <button className="primary clone" disabled={busy || recording}>
                  {busy ? (
                    <>
                      <LoaderCircle className="spin" />
                      {status || "Please wait…"}
                    </>
                  ) : (
                    <>
                      <Sparkles />
                      Clone voice
                    </>
                  )}
                </button>
              </section>
            </form>
            <Tips />
            <p style={{ fontSize: 13, textAlign: "center", marginTop: 20 }}>
              11 speech languages · On-device Pocket TTS (~145–170 MB) &amp;
              ZONOS3-Mini WebGPU (~970 MB shared) · Audio stays in your browser
            </p>
          </>
        )}
      </main>
      {modal && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            if (!busy) show();
          }}
        >
          <div className="row">
            <h2>{modal}</h2>
            <button disabled={busy} aria-label="Close" onClick={() => show()}>
              <X />
            </button>
          </div>
          {modal === "Settings" ? (
            <>
              <span className={`engine-pill ${hasWebGpu ? "ok" : "off"}`}>
                {hasWebGpu
                  ? "WebGPU available · All 11 languages supported"
                  : "WebGPU unavailable · 8 Pocket TTS languages supported"}
              </span>
              <p>
                Voice cloning runs entirely on your device. Pocket TTS ONNX
                bundles download about 145–170 MB each on first use (Hindi,
                Tamil, Telugu, and Malayalam share one ~146 MB bundle).
              </p>
              <p>
                ZONOS3-Mini (WebGPU) downloads about {ZONOS3_APPROX_MB} MB once
                and shares it across all 11 languages, including Bengali, Odia,
                Vietnamese, and higher-quality Malayalam.
              </p>
              <p>
                {temporary
                  ? "Local storage unavailable. Voices may disappear on reload."
                  : "Up to 10 seconds of audio per voice are stored in this browser. Delete references in My voices."}
              </p>
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    await clear();
                    show("Cache cleared");
                  } catch {
                    err("Could not clear browser cache.");
                  }
                }}
              >
                Clear model cache
              </button>
            </>
          ) : modal === "Cache cleared" ? (
            <p>
              Pocket TTS and ZONOS3-Mini caches cleared. Your saved voices are
              unchanged.
            </p>
          ) : modal === "Help" ? (
            <>
              <p>
                Upload or record 5–10 seconds of clear speech from one person.
                Avoid music, echo and background noise. Your audio stays in this
                browser.
              </p>
              <p>
                In My voices, pick any of the 11 speech languages to preview and
                download a WAV. The interface stays in English while speech
                output adapts to your chosen language.
              </p>
              <div className="lang-list">
                <strong>Pocket TTS (WASM, 24 kHz):</strong> English, Hindi,
                Tamil, Telugu, Malayalam (experimental), Japanese, Spanish,
                French.
                <br />
                <strong>ZONOS3-Mini (WebGPU, 44.1 kHz):</strong> All 11
                languages, adding Bengali, Odia, Vietnamese, and higher-quality
                Malayalam.
              </div>
              <div className="help-links">
                <a
                  href="https://huggingface.co/vlapky/pocket-tts-onnx"
                  target="_blank"
                  rel="noreferrer"
                >
                  Kyutai Pocket TTS · English ONNX by vlapky
                </a>
                <a
                  href="https://huggingface.co/btxev3/pocket-tts-onnx"
                  target="_blank"
                  rel="noreferrer"
                >
                  Multilingual Pocket TTS · ONNX by btxev3
                </a>
                <a
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Pocket TTS model license · CC BY 4.0
                </a>
                <a
                  href="https://huggingface.co/Zyphra/ZONOS3-Mini"
                  target="_blank"
                  rel="noreferrer"
                >
                  Zyphra ZONOS3-Mini · WebGPU (11 languages)
                </a>
                <a
                  href="https://www.apache.org/licenses/LICENSE-2.0"
                  target="_blank"
                  rel="noreferrer"
                >
                  ZONOS3-Mini model license · Apache 2.0
                </a>
                {typeof window !== "undefined" &&
                  !("voxoraStreamlit" in window) && (
                    <a href="/voxora-streamlit.zip" download>
                      <Download />
                      Download Streamlit app
                    </a>
                  )}
              </div>
              <button className="primary" onClick={() => show("Settings")}>
                <Settings />
                Storage settings
              </button>
            </>
          ) : modal === "Remove voice?" ? (
            <>
              <p>
                Remove {selected?.name} from this browser? This deletes the
                local reference audio.
              </p>
              <button
                className="primary"
                onClick={() => {
                  remove(selected!.id)
                    .then(() => {
                      list(voices.filter((v) => v.id !== selected?.id));
                      select(undefined);
                      setResult(undefined);
                      show();
                    })
                    .catch(() => {
                      if (temporary) {
                        list(voices.filter((v) => v.id !== selected?.id));
                        show();
                      } else err("Could not remove voice.");
                    });
                }}
              >
                Remove from browser
              </button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(new FormData(e.currentTarget), true);
              }}
            >
              <p>
                {selected?.name}
                {temporary ? " · Session only" : ""}
              </p>
              <label>
                Speech language
                <select
                  disabled={busy}
                  value={previewLang}
                  onChange={(e) =>
                    handlePreviewLangChange(e.target.value as LanguageId)
                  }
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.id}>
                      {formatLanguageLabel(lang.id)}
                      {lang.pocket ? "" : " · WebGPU only"}
                    </option>
                  ))}
                </select>
              </label>

              {activePreviewLang.pocket ? (
                <label>
                  Engine
                  <select
                    disabled={busy}
                    value={effectiveEngine}
                    onChange={(e) => {
                      setPreviewEngine(e.target.value as EngineId);
                      setResult(undefined);
                      err("");
                    }}
                  >
                    <option value="pocket">
                      Pocket TTS · WASM · ~{activePreviewLang.pocket.approxMb}{" "}
                      MB · 24 kHz
                    </option>
                    <option value="zonos3">
                      ZONOS3-Mini · WebGPU · ~{ZONOS3_APPROX_MB} MB shared ·
                      44.1 kHz
                    </option>
                  </select>
                </label>
              ) : (
                <div className="engine-card">
                  <strong>
                    ZONOS3-Mini · WebGPU · ~{ZONOS3_APPROX_MB} MB shared · 44.1
                    kHz
                  </strong>
                  <br />
                  Downloaded once and shared across all 11 languages.
                </div>
              )}

              {effectiveEngine === "pocket" &&
                activePreviewLang.pocket?.qualityNote && (
                  <div className="engine-note warn">
                    <span>{activePreviewLang.pocket.qualityNote}</span>
                    {hasWebGpu && (
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => {
                          setPreviewEngine("zonos3");
                          setResult(undefined);
                        }}
                      >
                        Switch
                      </button>
                    )}
                  </div>
                )}

              {effectiveEngine === "pocket" &&
                activePreviewLang.pocket?.sharedGroup && (
                  <div className="engine-note info">
                    <span>{activePreviewLang.pocket.sharedGroup}</span>
                  </div>
                )}

              {zonosBlocked && (
                <div className="engine-note warn">
                  <span>
                    WebGPU is unavailable in this browser.{" "}
                    {activePreviewLang.pocket
                      ? "Switch to Pocket TTS to run on CPU/WASM, or open Voxora in Chrome, Edge, or Safari 26+."
                      : `${activePreviewLang.name} requires a WebGPU-capable browser (Chrome, Edge, or Safari 26+).`}
                  </span>
                  {activePreviewLang.pocket && (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => {
                        setPreviewEngine("pocket");
                        setResult(undefined);
                      }}
                    >
                      Use Pocket
                    </button>
                  )}
                </div>
              )}

              <label>
                <span className="label-row">
                  <span>Preview text ({activePreviewLang.name})</span>
                  {previewText !== activePreviewLang.sampleText && (
                    <button
                      type="button"
                      className="text-link"
                      disabled={busy}
                      onClick={() => {
                        setPreviewText(activePreviewLang.sampleText);
                        setPreviewEdited(false);
                      }}
                    >
                      Use sample phrase
                    </button>
                  )}
                </span>
                <textarea
                  name="text"
                  lang={activePreviewLang.htmlLang}
                  required
                  maxLength={500}
                  disabled={busy}
                  placeholder={activePreviewLang.placeholder}
                  value={previewText}
                  onChange={(e) => {
                    setPreviewText(e.target.value);
                    setPreviewEdited(true);
                  }}
                />
              </label>
              <button disabled={busy || zonosBlocked} className="primary">
                {busy ? (
                  <LoaderCircle className="spin" />
                ) : (
                  <AudioLines />
                )}
                {busy ? status || "Generating…" : "Generate preview"}
              </button>
              {result && (
                <>
                  <Player
                    audio={result.blob}
                    download
                    filename={`preview-${result.language}.wav`}
                  />
                  <span className="preview-meta">
                    {getLanguage(result.language).name} ·{" "}
                    {(result.sampleRate / 1000).toFixed(1).replace(/\.0$/, "")}{" "}
                    kHz WAV ·{" "}
                    {result.engine === "zonos3" ? "ZONOS3-Mini" : "Pocket TTS"}
                  </span>
                </>
              )}
            </form>
          )}
          {message}
        </dialog>
      )}
    </>
  );
}
