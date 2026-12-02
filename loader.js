// Starts ChatSonar² from the version this site says is current. Published, each version's code lives in a folder of
// its own (v/<hash of the code>/) and its word data in another (d/<hash of the data>/), and current.json, always asked
// for fresh, names both: GitHub Pages lets browsers keep every file for 10 minutes, but a browser can never mix two
// versions' files, which live at different addresses (tools/pages.mjs builds this). Without current.json (this folder
// served as it is, on your own machine), it starts the files next to it.
const here = new URL(".", import.meta.url);
let code = here, current = null;
try {
  const r = await fetch(new URL("current.json", here), { cache: "no-cache" });
  if (r.ok) current = await r.json();
} catch { /* not published: the files next to this one */ }
if (current) code = new URL(`v/${current.code}/`, here);

// a version switched while this page was loading it (its files are gone): start once more, from the new one
const RETRIED = "chatsonar:retried";
const retry = () => {
  try { if (!current || sessionStorage.getItem(RETRIED)) return false; sessionStorage.setItem(RETRIED, "1"); } catch { return false; }
  location.reload();
  return true;
};
globalThis.chatsonar = {
  data: current ? new URL(`d/${current.data}/`, here).href : null, // null: data.js's own folder
  channel: current?.channel ?? "release", // "next": a version to try, kept apart from the one streamers run
  started() { try { sessionStorage.removeItem(RETRIED); } catch { /* storage off */ } },
  retry,
};

const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: new URL("src/style.css", code).href });
await new Promise((done) => { css.onload = css.onerror = done; document.head.append(css); });
try {
  await import(new URL("src/main.js", code).href);
} catch (e) {
  if (!retry()) document.getElementById("app").textContent = `ChatSonar² couldn't start: ${e.message}`;
}
