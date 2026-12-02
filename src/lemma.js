// A guess's base form, as the word list holds it: geese -> goose, running -> run, foxes -> fox.
// WordNet's morphy, simplified: the word itself, its irregular form's base, or the first suffix rule that gives a
// listed word.

// WordNet's suffix rules by part of speech ([suffix, what replaces it]). The data build uses them as they are, against
// WordNet's own lists; a guess has no part of speech, so here they are tried one after the other, each once.
export const RULES = {
  noun: [["s", ""], ["ses", "s"], ["xes", "x"], ["zes", "z"], ["ches", "ch"], ["shes", "sh"], ["men", "man"], ["ies", "y"]],
  verb: [["s", ""], ["ies", "y"], ["es", "e"], ["es", ""], ["ed", "e"], ["ed", ""], ["ing", "e"], ["ing", ""]],
  adj: [["er", ""], ["est", ""], ["er", "e"], ["est", "e"]],
  adv: [],
};
const ALL = [...new Map(Object.values(RULES).flat().map((r) => [r.join(">"), r])).values()];

// has(word) -> whether the word list holds it; exceptions: { inflected: base }
export function lemmatize(word, has, exceptions) {
  const w = word.toLowerCase();
  if (has(w)) return w;
  const e = exceptions[w];
  if (e && has(e)) return e;
  for (const [suffix, base] of ALL) {
    if (w.length > suffix.length && w.endsWith(suffix)) {
      const b = w.slice(0, -suffix.length) + base;
      if (has(b)) return b;
    }
  }
  return null;
}
