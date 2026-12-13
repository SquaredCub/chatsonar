// The leaderboard: how many secret words each viewer found, kept per channel in the streamer's browser (main.js gives
// the store), like the settings. Only a find counts: a revealed word, a skipped round or a hint counts for nobody.
// Pure logic, no page: view.js draws it, in the banner between rounds and on its own card (!sonar top).
const V = 1; // the saved shape

export class Scores {
  // store: { load() -> saved or null, save(saved) }
  constructor({ store = null } = {}) {
    this.store = store;
    this.finds = new Map(); // user (login) -> { user, name, finds, at }: at, when they reached their count (ms)
    this.since = 0; // when the board started counting (its first find since the last clear)
    this.restore();
  }

  get size() { return this.finds.size; }

  // someone found the word: one more for them
  add(user, name, at = Date.now()) {
    const e = this.finds.get(user) ?? { user, name, finds: 0, at: 0 };
    Object.assign(e, { name, finds: e.finds + 1, at });
    this.finds.set(user, e);
    this.since ||= at;
    this.save();
    return e;
  }

  // everyone, most finds first; a tie goes to whoever got there first
  ranked() {
    return [...this.finds.values()].sort((a, b) => b.finds - a.finds || a.at - b.at);
  }

  clear() {
    this.finds.clear();
    this.since = 0;
    this.save();
  }

  save() {
    this.store?.save({ v: V, since: this.since, finds: this.ranked().map((e) => [e.user, e.name, e.finds, e.at]) });
  }

  restore() {
    const s = this.store?.load();
    if (!s) return;
    // saved by a newer version (after a rollback): left as it is rather than misread or overwritten; this version
    // counts in memory only, and the newer one finds its board intact when it comes back
    if ((s.v ?? 1) > V) { this.store = null; return; }
    for (const [user, name, finds, at] of Array.isArray(s.finds) ? s.finds : []) {
      if (typeof user === "string" && user && Number.isInteger(finds) && finds > 0) this.finds.set(user, { user, name: String(name || user), finds, at: Number(at) || 0 });
    }
    this.since = this.finds.size ? Number(s.since) || 0 : 0;
  }
}
