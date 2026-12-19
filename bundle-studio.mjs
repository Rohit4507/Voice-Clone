import { build } from "esbuild";
import fs from "node:fs";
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
fs.mkdirSync("studio", { recursive: true });
fs.writeFileSync(
  "studio/index.html",
  `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Voxora</title><style>@font-face{font-family:'Inter Variable';font-weight:100 900;src:url(data:font/woff2;base64,${base64("node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2")})}${fs.readFileSync("src/app/globals.css", "utf8")}</style><body><div id="root"></div><script>${code.replaceAll("/mic.webp", "data:image/webp;base64," + base64("public/mic.webp")).replaceAll("</script", "<\\/script")}</script></body></html>`,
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
fs.writeFileSync("studio/NOTICES.txt", licenses.join("\n\n"));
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
