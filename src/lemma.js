// A guess's base form, as the word list holds it: geese -> goose, running -> run, foxes -> fox.
// WordNet's morphy, simplified: the word itself, its irregular form's base, or the first suffix rule that gives a
// listed word.

const RULES = [
  ["s", ""], ["ses", "s"], ["xes", "x"], ["zes", "z"], ["ches", "ch"], ["shes", "sh"], ["men", "man"], ["ies", "y"],
  ["es", "e"], ["es", ""], ["ed", "e"], ["ed", ""], ["ing", "e"], ["ing", ""],
  ["er", ""], ["est", ""], ["er", "e"], ["est", "e"],
];

// has(word) -> whether the word list holds it; exceptions: { inflected: base }
export function lemmatize(word, has, exceptions) {
  const w = word.toLowerCase();
  if (has(w)) return w;
  const e = exceptions[w];
  if (e && has(e)) return e;
  for (const [suffix, base] of RULES) {
    if (w.length > suffix.length && w.endsWith(suffix)) {
      const b = w.slice(0, -suffix.length) + base;
      if (has(b)) return b;
    }
  }
  return null;
}
