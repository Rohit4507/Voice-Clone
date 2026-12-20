# Voxora (Voice-Clone)

Free, on-device voice cloning in the browser across 11 speech languages with zero API keys or backend inference servers.

## Languages & Engines

The UI is in English and supports speech generation/preview in **11 languages**:

| Language | Code | Default Engine | Optional Engine |
| --- | --- | --- | --- |
| English | `en` | Pocket TTS (WASM, ~170 MB, 24 kHz) | ZONOS3-Mini (WebGPU, 44.1 kHz) |
| Hindi | `hi` | Pocket TTS (WASM, shared ~146 MB Indic) | ZONOS3-Mini (WebGPU) |
| Tamil | `ta` | Pocket TTS (WASM, shared ~146 MB Indic) | ZONOS3-Mini (WebGPU) |
| Telugu | `te` | Pocket TTS (WASM, shared ~146 MB Indic) | ZONOS3-Mini (WebGPU) |
| Malayalam | `ml` | ZONOS3-Mini (when WebGPU available) / Pocket TTS (experimental) | Both |
| Bengali | `bn` | ZONOS3-Mini (WebGPU, ~970 MB shared, 44.1 kHz) | — |
| Odia | `or` | ZONOS3-Mini (WebGPU, ~970 MB shared, 44.1 kHz) | — |
| Japanese | `ja` | Pocket TTS (WASM, ~145 MB, 24 kHz) | ZONOS3-Mini (WebGPU) |
| Spanish | `es` | Pocket TTS (WASM, ~145 MB, 24 kHz) | ZONOS3-Mini (WebGPU) |
| French | `fr` | Pocket TTS (WASM, ~145 MB, 24 kHz) | ZONOS3-Mini (WebGPU) |
| Vietnamese | `vi` | ZONOS3-Mini (WebGPU, ~970 MB shared, 44.1 kHz) | — |

All cloned voices are stored locally in IndexedDB and can preview in any of the 11 languages.

## Development

```bash
npm install
npm run dev
```

To rebuild the bundled browser engines (`src/app/pocket.js` and `src/app/zonos3.js`) and the standalone Streamlit bundle (`studio/index.html`, `public/voxora-streamlit.zip`):

```bash
# Optionally point ZONOS3_SRC at a checkout of https://github.com/Zyphra/ZONOS3-Mini
node bundle-engine.mjs
node bundle-studio.mjs
```

For Streamlit deployment details, see [DEPLOY.md](DEPLOY.md).
