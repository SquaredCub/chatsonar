// Plays a scripted round of ChatSonar² in Node on the word data (data/) and checks what each guess becomes: families,
// plural forms, unknown words, repeats, the cooldown, hints, the find, a reload, the words kept off streams, and the
// leaderboard.
// node test/check.mjs (from this folder; Node 18 or newer). It prints one line per check and exits 1 if one fails.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Game } from "../src/game.js";
import { Scores } from "../src/scores.js";
import { loadData } from "../src/data.js";

// the page's own loader, reading from disk (Node's fetch can't read file: addresses)
const DIR = fileURLToPath(new URL("../data/", import.meta.url));
const data = await loadData((f, as) => {
  const b = readFileSync(DIR + f);
  return as === "json" ? JSON.parse(b.toString("utf8")) : b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
});

let saved = null, clock = 0, failures = 0;
const store = { load: () => saved, save: (take) => (saved = JSON.parse(JSON.stringify(take()))) };
const game = new Game(data, { cooldown: 2, store, now: () => clock });
const k = data.pool.words.indexOf(data.index.get("hero"));
if (k < 0) throw new Error("hero isn't in the pool");
game.begin(k);
const expect = (what, got, want) => { const ok = want(got); if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}: ${JSON.stringify(got)}`); };
const say = (user, text) => { clock += 5000; return game.guess(user, user, text); };

expect("villain", say("ana", "villain"), (r) => r === "new");
const villain = game.last.entry.place;
expect("heroic and heroism share a place", [say("bo", "heroic"), game.last.entry.place, say("cy", "heroism"), game.last.entry.place], ([, a, , b]) => a === b);
expect("plural 'heroes' is the secret word", say("di", "heroes"), (r) => r === "found");
game.begin(k);
expect("a repeat", [say("ana", "villain"), say("bo", "Villain")], ([a, b]) => a === "new" && b === "repeat");
expect("unknown word", say("cy", "xqzvk"), (r) => r === "unknown");
clock += 500;
expect("an unknown word doesn't start the cooldown", game.guess("cy", "cy", "cape"), (r) => r === "new");
clock += 500;
expect("a repeat doesn't wait for the cooldown", game.guess("cy", "cy", "villain"), (r) => r === "repeat");
const blockedWord = data.words[[...data.blocked][0]];
expect("an unknown word: a note, never the word", [game.guess("cy", "cy", "zzyzx"), game.note], ([r, n]) => r === "unknown" && n.status === "unknown" && !("word" in n));
expect("a blocked word: a note, never the word", [game.guess("cy", "cy", blockedWord), game.note], ([r, n]) => r === "blocked" && n.status === "blocked" && !("word" in n));
expect("a note doesn't replace the latest guess", game.last.word, (w) => w === "cape");
expect("during the cooldown, words are held", ["mask", "mask", "sword", "shield"].map((w) => game.guess("cy", "cy", w)), (rs) => rs.every((r) => r === "held"));
expect("past three held: dropped, with a note", [game.guess("cy", "cy", "cloak"), game.note.status], ([r, s]) => r === "slow" && s === "slow");
expect("nothing played before the cooldown ends", [game.tick(), game.guesses.has(data.index.get("mask"))], ([t, has]) => !t && !has);
clock += 1500; // cy's "cape" landed 2 s ago
expect("the first held word plays when it ends", [game.tick(), game.guesses.has(data.index.get("mask")), game.held.get("cy")?.length], ([t, has, n]) => t && has && n === 2);
expect("another viewer guessing a held word gets it", game.guess("ed", "ed", "sword"), (r) => r === "new");
clock += 2000;
expect("then the held one is a repeat and the next plays", [game.tick(), game.guesses.get(data.index.get("shield"))?.user, game.held.has("cy")], ([t, u, h]) => t && u === "cy" && !h);
expect("place of villain stays", game.guesses.get(data.index.get("villain")).place, (p) => p === villain);
const hint = game.hint();
expect("hint", [hint, game.last.entry.place], ([w, p]) => typeof w === "string" && p < villain);
const before = game.closest(3).map((g) => `${g.word} ${g.place}`);
const again = new Game(data, { cooldown: 2, store });
expect("reload restores the round", again.restore() && again.closest(3).map((g) => `${g.word} ${g.place}`), (c) => JSON.stringify(c) === JSON.stringify(before));
const older = { ...saved, guesses: [...saved.guesses, [blockedWord, "gu", "gu", 0]] }; // saved before a data update blocked it
const reloaded = new Game(data, { store: { load: () => older } });
expect("a word blocked since the round was saved isn't restored", reloaded.restore() && reloaded.guesses.has(data.index.get(blockedWord)), (has) => has === false);
expect("found by guessing it", say("di", "hero"), (r) => r === "found");
expect("after the find, guesses are ignored", say("ed", "sword"), (r) => r === "inactive");
game.begin(k);
clock += 5000;
game.guess("fy", "fy", "lance");
game.guess("fy", "fy", "armor");
game.reveal();
clock += 5000;
expect("held words are dropped when the round ends", [game.tick(), game.held.size, game.guesses.has(data.index.get("armor"))], ([t, n, has]) => !t && n === 0 && !has);

// the words kept off streams (every word was reviewed): blocked words, words the game never says, names left out
game.begin(k);
const at = (w) => data.index.get(w);
expect("a word the review blocked is a note, never shown", ["swastika", "gestapo", "holocaust"].map((w) => (clock += 5000, game.guess("gu", "gu", w))), (rs) => rs.every((r) => r === "blocked"));
expect("a name left out is unknown", ["hitler", "obama", "jesus"].map((w) => (clock += 5000, game.guess("gu", "gu", w))), (rs) => rs.every((r) => r === "unknown"));
expect("a word the game never says can still be guessed", (clock += 5000, game.guess("gu", "gu", "cancer")), (r) => r === "new");
expect("but it's out of the ranking: never a hint", ["cancer", "kill", "genocide"].map((w) => data.listed[at(w)]), (l) => l.every((x) => x === 0));
expect("an everyday word LDNOOBW blocked is unblocked", (clock += 5000, game.guess("gu", "gu", "shrimp")), (r) => r === "new");
const badSecrets = data.pool.words.filter((i) => data.blocked.has(i) || !data.listed[i]).map((i) => data.words[i]);
expect("no secret word is blocked or kept out of the ranking", badSecrets, (b) => b.length === 0);
const hints = []; game.begin(k);
for (let n = 0; n < 40 && game.active; n++) { const h = game.hint(); if (!h) break; hints.push(h); }
expect("40 hints in a row: none blocked or out of the ranking", hints.filter((w) => data.blocked.has(at(w)) || !data.listed[at(w)]), (b) => b.length === 0);
// the leaderboard: a find counts once, for its finder; a reveal, a hint, a reload count for nobody
let board = null;
const boardStore = { load: () => board, save: (s) => (board = JSON.parse(JSON.stringify(s))) };
const scores = new Scores({ store: boardStore });
const onFind = (e) => scores.add(e.user, e.name, clock);
const counted = new Game(data, { cooldown: 0, store, now: () => clock, onFind });
const ranked = () => scores.ranked().map((e) => `${e.name} ${e.finds}`);
const play = (user, word) => { clock += 1000; return counted.guess(user, user[0].toUpperCase() + user.slice(1), word); };
counted.begin(k);
expect("a find counts for its finder", [play("ana", "villain"), play("bo", "hero"), counted.found.user, ranked()], ([, f, u, r]) => f === "found" && u === "bo" && r.join() === "Bo 1");
counted.begin(k);
play("ana", "heroes");
expect("a tie goes to whoever got there first", ranked(), (r) => r.join() === "Bo 1,Ana 1");
counted.begin(k);
play("ana", "hero");
expect("most finds first", ranked(), (r) => r.join() === "Ana 2,Bo 1");
counted.begin(k);
for (let n = 0; n < 40 && counted.hint(); n++);
counted.reveal();
expect("hints and a reveal count for nobody", ranked(), (r) => r.join() === "Ana 2,Bo 1");
counted.begin(k);
play("cy", "hero");
const after = new Game(data, { store, onFind });
expect("a reload doesn't count the find again", [after.restore(), after.found?.user, ranked()], ([ok, u, r]) => ok && u === "cy" && r.join() === "Ana 2,Bo 1,Cy 1");
expect("the board is saved", new Scores({ store: boardStore }).ranked().map((e) => `${e.name} ${e.finds}`), (r) => r.join() === "Ana 2,Bo 1,Cy 1");
let wrote = false;
const newer = new Scores({ store: { load: () => ({ v: 2, finds: "a newer shape" }), save: () => (wrote = true) } });
newer.add("ed", "Ed");
expect("a newer version's board is left as it is", [newer.size, wrote], ([n, w]) => n === 1 && !w);
scores.clear();
expect("clearing it empties the saved board", [scores.size, board.finds.length, board.since], (a) => a.every((x) => x === 0));
console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
