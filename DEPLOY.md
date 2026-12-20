# Voxora — free, on-device multilingual voice cloning

Unzip the Streamlit download and push all files (including `studio/index.html`) to GitHub. On https://share.streamlit.io choose Create app, select the repository and `streamlit_app.py`, then Deploy. No secrets, external inference service, Node installation, or database are required. For local use install `python -m pip install -r requirements.txt` and run `streamlit run streamlit_app.py`.

## Supported speech languages (11)

The interface stays in English while cloned voices can preview and download speech in all 11 languages using a hybrid on-device engine:

- **Pocket TTS (ONNX / WebAssembly, 24 kHz):**
  - English (`en`) — `vlapky/pocket-tts-onnx` (~170 MB)
  - Hindi (`hi`), Tamil (`ta`), Telugu (`te`), Malayalam (`ml`, experimental) — `btxev3/pocket-tts-onnx` shared `indic-thanushttk` bundle (~146 MB total, shared across all four)
  - Japanese (`ja`), Spanish (`es`), French (`fr`) — `btxev3/pocket-tts-onnx` (~145 MB each)
- **ZONOS3-Mini (WebGPU, 44.1 kHz):**
  - All 11 languages — adds **Bengali (`bn`)**, **Odia (`or`)**, **Vietnamese (`vi`)**, and higher-quality **Malayalam (`ml`)**
  - Downloads `backbone`, `zac`, and `spk` (~970 MB total, Apache 2.0) once and shares them across all 11 languages
  - Requires a WebGPU-capable browser (Chrome, Edge, or Safari 26+)

## Browser requirements & storage

Use a current desktop browser. Allow microphone access or upload 5–10 seconds of clean speech you have permission to clone. The first run downloads ONNX Runtime Web (jsDelivr) and/or model weights from Hugging Face and caches them in browser Cache Storage. Browser storage (IndexedDB) holds up to ten seconds of audio per voice; deleting a voice removes that reference, and **Settings → Clear model cache** clears both Pocket TTS and ZONOS3-Mini caches.

## Attribution & licenses

- **Kyutai Pocket TTS** (https://huggingface.co/kyutai/pocket-tts), converted and quantized by **vlapky** (https://huggingface.co/vlapky/pocket-tts-onnx) and **btxev3** (https://huggingface.co/btxev3/pocket-tts-onnx) — weights licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
- **pocket-tts-js** runtime by vlapky — MIT License.
- **Zyphra ZONOS3-Mini** (https://huggingface.co/Zyphra/ZONOS3-Mini) — weights licensed under Apache 2.0; `zonos3-web` browser runtime licensed under MIT (Copyright 2026 Zyphra, Inc.).

## Rebuilding (full source project)

Run `node bundle-engine.mjs` (set `ZONOS3_SRC=/path/to/ZONOS3-Mini` when regenerating `src/app/zonos3.js`), then `node bundle-studio.mjs` to refresh `studio/index.html`, `studio/NOTICES.txt`, and `public/voxora-streamlit.zip`.
