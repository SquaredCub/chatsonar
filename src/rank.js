// Every word's place for one secret word (1 = the secret word itself).
// The score is the cosine between a word and the secret word's anchored vector, minus a nudge for rarer words.
// The listed words, sorted by score, take places 2, 3, ...; the secret's own family takes one place, its best
// member's. A word that isn't listed gets the place it would take among them, pushing none of them down.
//
// data:   { dim, vec: Int8Array (words x dim), scale: Float32Array, listed: Uint8Array, nudge: Float32Array }
// secret: { word: index, anchor: Float32Array (dim, unit length), family: index[] }

export function makeRanking(data, secret) {
  const { dim, vec, scale, listed, nudge } = data;
  const n = scale.length, a = secret.anchor;
  const score = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let d = 0, o = i * dim; d < dim; d++) s += vec[o + d] * a[d];
    score[i] = s * scale[i] - nudge[i];
  }
  const family = new Set(secret.family);
  const candidates = [];
  for (let i = 0; i < n; i++) if (listed[i] && i !== secret.word) candidates.push(i);
  candidates.sort((x, y) => score[y] - score[x]);
  const order = [];
  let familyBest = -1;
  for (const i of candidates) {
    if (family.has(i)) {
      if (familyBest >= 0) continue;
      familyBest = i;
    }
    order.push(i);
  }
  const placeOf = new Int32Array(n);
  order.forEach((i, k) => (placeOf[i] = k + 2));
  placeOf[secret.word] = 1;
  const sorted = Float32Array.from(order, (i) => score[i]);
  const place = (i) => {
    if (placeOf[i]) return placeOf[i];
    if (family.has(i) && familyBest >= 0) return placeOf[familyBest];
    let lo = 0, hi = sorted.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m] > score[i]) lo = m + 1;
      else hi = m;
    }
    return lo + 2;
  };
  return { place, wordAt: (p) => (p === 1 ? secret.word : order[p - 2]), size: order.length + 1 };
}
