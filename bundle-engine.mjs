import { build } from "esbuild";
import fs from "node:fs";
const base = "node_modules/pocket-tts-js";
const worker = (
  await build({
    entryPoints: [base + "/src/worker.js"],
    bundle: true,
    format: "esm",
    minify: true,
    write: false,
  })
).outputFiles[0].text;
const contents = fs
  .readFileSync(base + "/src/index.js", "utf8")
  .replace(
    'new URL("./worker.js", import.meta.url)',
    `URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:'text/javascript'}))`,
  );
await build({
  stdin: { contents, resolveDir: base + "/src" },
  bundle: true,
  minify: true,
  format: "esm",
  outfile: "src/app/pocket.js",
  banner: { js: "/* " + fs.readFileSync(base + "/LICENSE", "utf8") + " */" },
});
