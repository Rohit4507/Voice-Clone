# Voxora — free, on-device English voice cloning

Unzip the Streamlit download and push all files (including studio/index.html) to GitHub. On https://share.streamlit.io choose Create app, select the repository and `streamlit_app.py`, then Deploy. No secrets, external inference service, Node installation or database are required. For local use install `python -m pip install -r requirements.txt` and run `streamlit run streamlit_app.py`.

Use a current desktop browser. Allow microphone access or upload 5–10 seconds of clean speech you have permission to clone. The first run needs an internet connection for ONNX Runtime Web (jsDelivr) and quantized Pocket TTS model files (Hugging Face, roughly 170 MB total). Inference uses WebAssembly and may be slow or run out of memory on smaller devices. Browser storage holds up to ten seconds of audio per voice; deleting a voice removes that reference. Restrict access to your browser profile. Use the English preview to download a WAV.

Model: Kyutai Pocket TTS https://huggingface.co/kyutai/pocket-tts converted and quantized by vlapky https://huggingface.co/vlapky/pocket-tts-onnx (CC BY 4.0 https://creativecommons.org/licenses/by/4.0/). Runtime uses pocket-tts-js by vlapky (MIT).

Full source project only: run `node bundle-engine.mjs` then `node bundle-studio.mjs` to refresh the Streamlit frontend and archive after edits.
