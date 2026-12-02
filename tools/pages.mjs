// Assembles what GitHub Pages publishes (.github/workflows/pages.yml): the release branch at the site's root, what
// every streamer runs, and the main branch under next/, a version to try first. In each: the page's own files, the
// code in v/<hash of the code>/, the word data in d/<hash of the data>/, and current.json naming both (loader.js reads
// it, always fresh). A version's files never change once published, so a browser can't mix two versions; a release
// that changes only the code keeps the data's folder, and browsers their copy of it.
// node tools/pages.mjs <release folder> <main folder> <out folder>     (each folder holds this site's files)
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative } from "node:path";

const [release, main, out] = process.argv.slice(2);
if (!out) { console.error("node tools/pages.mjs <release folder> <main folder> <out folder>"); process.exit(1); }
const LEFT = new Set([".git", ".github", "src", "data", "test", "tools", "serve.mjs"]); // the root keeps the rest

const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const hashOf = (dir) => {
  const h = createHash("sha256");
  for (const f of files(dir).sort()) h.update(`${relative(dir, f).replaceAll("\\", "/")}\0`).update(readFileSync(f));
  return h.digest("hex").slice(0, 12);
};

function channel(from, to, name) {
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(from)) if (!LEFT.has(f)) cpSync(join(from, f), join(to, f), { recursive: true });
  const code = hashOf(join(from, "src")), data = hashOf(join(from, "data"));
  cpSync(join(from, "src"), join(to, "v", code, "src"), { recursive: true });
  cpSync(join(from, "data"), join(to, "d", data), { recursive: true });
  writeFileSync(join(to, "current.json"), `${JSON.stringify({ code, data, channel: name })}\n`);
  console.log(`${name.padEnd(8)} code v/${code}/  data d/${data}/`);
}

rmSync(out, { recursive: true, force: true });
channel(release, out, "release");
channel(main, join(out, "next"), "next");
