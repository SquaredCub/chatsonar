// Loads the word data (data/, built by ChatSonar²'s data build; CC BY-SA 4.0, see CREDITS.md).
export async function loadData(base = new URL("../data/", import.meta.url)) {
  const get = async (file, as) => {
    const r = await fetch(new URL(file, base));
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return as === "json" ? r.json() : r.arrayBuffer();
  };
  const [w, vec, scale, pool, poolVec, exceptions, blocked] = await Promise.all([
    get("words.json", "json"), get("vectors.bin"), get("scales.bin"),
    get("secrets.json", "json"), get("secrets.bin"), get("lemma.json", "json"), get("blocked.json", "json"),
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
