// Loads the word data (data/, built by ChatSonar²'s data build; CC BY-SA 4.0, see CREDITS.md).
// read(file, as): a data file's content, parsed when as is "json", else an ArrayBuffer. The page fetches them next to
// its scripts; a check that plays a round in Node reads them from disk.
export async function loadData(read = fetchFrom(new URL("../data/", import.meta.url))) {
  const [w, vec, scale, pool, poolVec, exceptions, blocked] = await Promise.all([
    read("words.json", "json"), read("vectors.bin"), read("scales.bin"),
    read("secrets.json", "json"), read("secrets.bin"), read("lemma.json", "json"), read("blocked.json", "json"),
  ]);
  const listed = new Uint8Array(w.words.length).fill(1);
  for (const i of w.unlisted) listed[i] = 0;
  return {
    dim: w.dim,
    words: w.words,
    index: new Map(w.words.map((x, i) => [x, i])),
    vec: new Int8Array(vec),
    scale: new Float32Array(scale),
    listed,
    nudge: Float32Array.from(w.nudge),
    pool,
    poolVec: new Int8Array(poolVec),
    exceptions,
    blocked: new Set(blocked),
  };
}

// a reader that fetches the files from a folder (published, the loader names the version's own: loader.js)
export function fetchFrom(base) {
  return async (file, as) => {
    const r = await fetch(new URL(file, base));
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return as === "json" ? r.json() : r.arrayBuffer();
  };
}
