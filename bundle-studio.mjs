import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const code = (
  await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: `import {createRoot} from 'react-dom/client';import Home from './src/app/page';window.voxoraStreamlit=true;
const post=(type,more={})=>window.parent.postMessage({isStreamlitMessage:true,type:'streamlit:'+type,...more},'*');
if(window.parent!==window){post('componentReady',{apiVersion:1});new ResizeObserver(()=>post('setFrameHeight',{height:Math.max(620,document.body.offsetHeight+55)})).observe(document.body)}
createRoot(document.getElementById('root')).render(<Home/>);`,
    },
    jsx: "automatic",
    bundle: true,
    minify: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  })
).outputFiles[0].text;

const base64 = (p) => fs.readFileSync(p).toString("base64");

const fontFaces = [
  {
    file: "node_modules/@fontsource-variable/inter/files/inter-vietnamese-wght-normal.woff2",
    range: "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB",
  },
  {
    file: "node_modules/@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2",
    range:
      "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  },
  {
    file: "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
    range:
      "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  },
]
  .map(
    ({ file, range }) =>
      `@font-face{font-family:'Inter Variable';font-style:normal;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,${base64(file)}) format('woff2-variations');unicode-range:${range}}`,
  )
  .join("");

fs.mkdirSync("studio", { recursive: true });
fs.writeFileSync(
  "studio/index.html",
  `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Voxora</title><style>${fontFaces}${fs.readFileSync("src/app/globals.css", "utf8")}</style><body><div id="root"></div><script>${code.replaceAll("/mic.webp", () => "data:image/webp;base64," + base64("public/mic.webp")).replaceAll("</script", "<\\/script")}</script></body></html>`,
);

const licenses = [
  "pocket-tts-js",
  "react",
  "react-dom",
  "idb-keyval",
  "lucide-react",
  "@fontsource-variable/inter",
].map((n) => {
  const dir = "node_modules/" + n + "/";
  return (
    n +
    "\n" +
    fs.readFileSync(
      dir + fs.readdirSync(dir).find((x) => /^licen[cs]e/i.test(x)),
      "utf8",
    )
  );
});

const zonosLicensePath = path.join(process.env.ZONOS3_SRC || "/tmp/zonos3-mini", "LICENSE");
if (fs.existsSync(zonosLicensePath)) {
  licenses.push(
    "Zyphra/ZONOS3-Mini (zonos3-web)\n" + fs.readFileSync(zonosLicensePath, "utf8"),
  );
} else {
  licenses.push(
    "Zyphra/ZONOS3-Mini (zonos3-web)\nMIT License - Copyright (c) 2026 Zyphra, Inc.\nModel weights: Apache License 2.0 (https://huggingface.co/Zyphra/ZONOS3-Mini)",
  );
}

licenses.push(
  "Model weights\n" +
    "- Kyutai Pocket TTS English ONNX (vlapky/pocket-tts-onnx): CC BY 4.0\n" +
    "- Multilingual Pocket TTS ONNX (btxev3/pocket-tts-onnx): CC BY 4.0\n" +
    "- Zyphra ZONOS3-Mini (Zyphra/ZONOS3-Mini): Apache License 2.0\n",
);

fs.writeFileSync("studio/NOTICES.txt", licenses.join("\n\n"));

const htmlSize = fs.statSync("studio/index.html").size;
console.log(`Built studio/index.html (${(htmlSize / 1024).toFixed(1)} kB)`);

execFileSync("python", [
  "-m",
  "zipfile",
  "-c",
  "public/voxora-streamlit.zip",
  "studio",
  "requirements.txt",
  "DEPLOY.md",
  "streamlit_app.py",
]);
execFileSync("python", [
  "-c",
  `import zipfile
with zipfile.ZipFile('public/voxora-streamlit.zip','a') as z: z.write('.streamlit/config.toml')`,
]);
console.log(
  `Built public/voxora-streamlit.zip (${(fs.statSync("public/voxora-streamlit.zip").size / 1024).toFixed(1)} kB)`,
);
