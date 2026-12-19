"use client";
import { useState, useEffect, useRef } from "react";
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
  type Voice,
  library as readLibrary,
  persist,
  decode,
  prepare,
  speak,
  clear,
  remove,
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
}: {
  audio: Blob;
  download?: boolean;
}) {
  const [src, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(audio);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [audio]);
  return (
    <>
      <audio controls src={src} />
      {download && (
        <a download="preview.wav" href={src}>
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
    [result, setResult] = useState<Blob>();
  const [file, setFile] = useState<File>(),
    [recording, record] = useState(false),
    [seconds, tick] = useState(0),
    [name, setName] = useState(""),
    [desc, describe] = useState(""),
    [consent, agree] = useState(false);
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
        setResult(
          await speak(selected!, String(form.get("text") || ""), progress),
        );
        return;
      }
      const voice = {
        id: crypto.randomUUID(),
        created: Date.now(),
        name: name.trim(),
        description: desc,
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
      setResult(undefined);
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
                : "Voices saved locally in this browser."}
            </p>
            <section>
              {!voices.length ? (
                <div className="empty">
                  <AudioLines size={42} />
                  <h2>No voices yet</h2>
                  <p>Clone a voice to hear it here.</p>
                </div>
              ) : (
                voices.map((v) => (
                  <div className="row voice" key={v.id}>
                    <div>
                      <strong>{v.name}</strong>
                      <p>{v.description || "Local voice · English"}</p>
                    </div>
                    <button
                      className="secondary"
                      onClick={() => {
                        select(v);
                        setResult(undefined);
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
                ))
              )}
            </section>
          </>
        ) : (
          <>
            <h1>Voice cloning</h1>
            <p>
              Clone your voice for free with a short audio sample. No API key
              required.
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
              On-device English model · ~170 MB initial download · Audio stays
              in your browser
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
              <p>
                Voice cloning runs on your device. Pocket TTS downloads about
                170 MB on first use and caches model files where supported.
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
            <p>Model cache cleared. Your voices are unchanged.</p>
          ) : modal === "Help" ? (
            <>
              <p>
                Upload or record 5–10 seconds of clear speech from one person.
                Avoid music, echo and background noise.
              </p>
              <p>
                Name the voice and confirm permission. The first 10 seconds are
                used. Your audio stays on this device. The first run downloads
                about 170 MB.
              </p>
              <p>
                In My voices, enter English text to generate a WAV. Results
                depend on your sample and device.
              </p>
              <a
                href="https://huggingface.co/vlapky/pocket-tts-onnx"
                target="_blank"
                rel="noreferrer"
              >
                Kyutai Pocket TTS · ONNX by vlapky
              </a>
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noreferrer"
              >
                Model license · CC BY 4.0
              </a>
              {typeof window !== "undefined" &&
                !("voxoraStreamlit" in window) && (
                  <a href="/voxora-streamlit.zip" download>
                    <Download />
                    Download Streamlit app
                  </a>
                )}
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
                const f = new FormData(e.currentTarget);
                f.set("id", selected!.id);
                send(f, true);
              }}
            >
              <p>
                {selected?.name} {temporary ? " · Session only" : ""}
              </p>
              <label>
                Preview text (English)
                <textarea
                  name="text"
                  required
                  maxLength={500}
                  defaultValue="Hello! This is how my cloned voice sounds."
                />
              </label>
              <button disabled={busy} className="primary">
                <AudioLines />
                {busy ? status || "Generating…" : "Generate preview"}
              </button>
              {result && <Player audio={result} download />}
            </form>
          )}
          {message}
        </dialog>
      )}
    </>
  );
}
