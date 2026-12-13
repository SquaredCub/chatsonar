// One round at a time: a secret word picked at random, chat's guesses and their places, the closest so far.
// Pure logic, no page: main.js wires chat, the view and storage to it.
import { makeRanking } from "./rank.js";
import { lemmatize } from "./lemma.js";

const RECENT_SECRETS = 300; // a secret word isn't picked again before this many others
const HELD = 3; // words one viewer can have waiting for their cooldown; one more is dropped, with a note

export class Game {
  // data: from data.js. options: cooldown (seconds between one viewer's guesses), store ({ load, save }),
  // random (() => [0, 1)), now (() => ms), onFind ((entry) => ..., when a viewer finds the word: the leaderboard)
  constructor(data, { cooldown = 1, store = null, random = Math.random, now = () => Date.now(), onFind = null } = {}) {
    Object.assign(this, { data, cooldown, store, random, now, onFind });
    this.round = 0;
    this.used = [];
    this.clear();
  }

  clear() {
    this.secret = -1; // index in the pool
    this.ranking = null;
    this.guesses = new Map(); // word index -> { i, word, place, user, name, n, hint }
    this.sorted = []; // the same entries, closest first, kept in order as guesses arrive (a busy chat sends hundreds a second)
    this.count = 0;
    this.last = null; // the latest guess that landed on the board: { status: "new", word, entry, name }
    // what became of the latest word that didn't land, shown on a line of its own so it never hides a guess's place:
    // { status: "repeat" | "unknown" | "blocked" | "slow", name, at (ms), word and entry for a repeat }. An unknown or
    // blocked word is never kept, so it never shows: chat could put anything on the stream that way.
    this.note = null;
    this.found = null; // { user, name, n } when someone found it, { revealed: true } when the streamer revealed it
    this.lastByUser = new Map(); // when each viewer's last word landed on the board
    this.held = new Map(); // user -> [{ name, text, i }]: words typed during their cooldown, played in turn by tick()
  }

  get active() { return !!this.ranking && !this.found; }
  get secretWord() { return this.secret < 0 ? null : this.data.words[this.data.pool.words[this.secret]]; }

  secretOf(k) {
    const { pool, poolVec, dim } = this.data, s = pool.scales[k];
    return { word: pool.words[k], anchor: Float32Array.from(poolVec.subarray(k * dim, (k + 1) * dim), (x) => x * s), family: pool.family[k] };
  }

  // a new round with a secret word not used lately
  start() {
    const n = this.data.pool.words.length, recent = new Set(this.used);
    let k;
    do k = Math.floor(this.random() * n); while (recent.has(k) && recent.size < n);
    this.begin(k);
    this.used = [...this.used, k].slice(-RECENT_SECRETS);
    this.save();
  }

  begin(k) {
    this.clear();
    this.round++;
    this.secret = k;
    this.ranking = makeRanking(this.data, this.secretOf(k));
  }

  // a word typed in chat; returns what became of it: "new" and "found" (kept in this.last), "repeat", "unknown",
  // "blocked", "slow" (HELD words already wait: dropped; these four in this.note), "held" (the viewer's cooldown
  // runs: played when it ends), "inactive"
  guess(user, name, text, { hint = false } = {}) {
    if (!this.active) return "inactive";
    const { index, exceptions, blocked, words } = this.data;
    const lemma = lemmatize(text, (w) => index.has(w), exceptions);
    const i = lemma === null ? -1 : index.get(lemma);
    if (i >= 0 && blocked.has(i)) {
      this.note = { status: "blocked", name, at: this.now() };
      return "blocked";
    }
    if (i < 0) {
      this.note = { status: "unknown", name, at: this.now() };
      return "unknown";
    }
    const seen = this.guesses.get(i);
    if (seen) {
      this.note = { status: "repeat", word: words[i], entry: seen, name, at: this.now() };
      return "repeat";
    }
    // only a word that lands on the board starts the viewer's cooldown (a typo, a repeat, "lol" don't); a word typed
    // during it waits its turn behind theirs
    const t = this.now();
    if (!hint && (this.held.has(user) || t - (this.lastByUser.get(user) ?? -Infinity) < this.cooldown * 1000)) {
      const queue = this.held.get(user) ?? [];
      if (queue.some((q) => q.i === i)) return "held";
      if (queue.length >= HELD) {
        this.note = { status: "slow", name, at: t };
        return "slow";
      }
      queue.push({ name, text, i });
      this.held.set(user, queue);
      return "held";
    }
    if (!hint) this.lastByUser.set(user, t);
    const entry = { i, word: words[i], place: this.ranking.place(i), user, name, n: ++this.count, hint };
    this.add(entry);
    this.last = { word: entry.word, status: "new", entry, name };
    if (entry.place === 1) {
      this.found = { user, name, n: entry.n };
      if (!hint) this.onFind?.(entry); // a reload restores the round without guessing again: a find counts once
    }
    this.save();
    return entry.place === 1 ? "found" : "new";
  }

  // plays the held words of viewers whose cooldown has ended (main.js calls it four times a second): each one's
  // first word lands and starts their cooldown again, the rest wait. True when the panel should redraw.
  tick() {
    if (!this.held.size) return false;
    if (!this.active) {
      this.held.clear();
      return false;
    }
    const t = this.now();
    let played = false;
    for (const [user, queue] of [...this.held]) {
      if (t - (this.lastByUser.get(user) ?? -Infinity) < this.cooldown * 1000) continue;
      this.held.delete(user);
      for (const { name, text } of queue) this.guess(user, name, text);
      played = true;
    }
    return played;
  }

  // a word from the ranking as a free guess: halfway between the best guess so far and the secret word
  hint() {
    if (!this.active) return null;
    const best = this.sorted[0]?.place ?? Infinity; // hints included: they land on the board too
    const target = best === Infinity ? 300 : Math.max(2, Math.floor(best / 2));
    const taken = (p) => { const i = this.ranking.wordAt(p); return i === undefined || this.guesses.has(i) || this.data.blocked.has(i); };
    let p = target;
    while (p > 2 && taken(p)) p--;
    if (taken(p)) { p = target; while (p < this.ranking.size && taken(p)) p++; }
    if (taken(p)) return null;
    const word = this.data.words[this.ranking.wordAt(p)];
    this.guess("", "hint", word, { hint: true });
    return word;
  }

  reveal() {
    if (!this.active) return;
    this.found = { revealed: true };
    this.save();
  }

  // a new guess, into the map and, by binary search, its place in the sorted list (a family shares a place: by order)
  add(entry) {
    this.guesses.set(entry.i, entry);
    const s = this.sorted;
    let lo = 0, hi = s.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s[m].place < entry.place || (s[m].place === entry.place && s[m].n < entry.n)) lo = m + 1; else hi = m; }
    s.splice(lo, 0, entry);
  }

  // the closest guesses, best first
  closest(k) {
    return this.sorted.slice(0, k);
  }

  // what a reload needs; the store takes it when it writes (main.js writes at most once a second)
  snapshot() {
    return {
      v: 1, // the snapshot's shape; restore() sets a newer one aside
      round: this.round, used: this.used, secret: this.secretWord,
      guesses: [...this.guesses.values()].sort((a, b) => a.n - b.n).map((g) => [g.word, g.user, g.name, g.hint ? 1 : 0]),
      found: this.found,
    };
  }

  save() {
    this.store?.save(() => this.snapshot());
  }

  // the round saved before a reload (OBS reloads its sources): true when there was one to pick up
  restore() {
    const s = this.store?.load();
    if (!s || (s.v ?? 1) > 1) return false; // none, or saved by a newer version (after a rollback): a new round
    this.used = (s.used || []).filter((k) => k < this.data.pool.words.length);
    const k = this.data.pool.words.indexOf(this.data.index.get(s.secret));
    if (k < 0) return false;
    this.round = (s.round || 1) - 1;
    this.begin(k);
    for (const [word, user, name, hint] of s.guesses || []) {
      const i = this.data.index.get(word);
      // a word blocked since it was saved (a data update) stays off the board, as it would if typed now
      if (i === undefined || this.guesses.has(i) || this.data.blocked.has(i)) continue;
      const entry = { i, word, place: this.ranking.place(i), user, name, n: ++this.count, hint: !!hint };
      this.add(entry);
    }
    this.found = s.found || null;
    this.last = this.note = null;
    return true;
  }
}
