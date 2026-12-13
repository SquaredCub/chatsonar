// ChatSonar²'s page: the settings, the word data, the game, chat and the view, wired together.
//   ?channel=<name>   play with that channel's chat
//   ?test=1           a box that types as chat would, without Twitch (see testLine below)
//   &bg=101318        a background colour instead of transparent
//   &top=20           only the closest 20 guesses show (all of them by default, scrolling)
// Settings: the streamer changes them from chat (!sonar setup lists the commands), remembered in this browser per
// channel (OBS's source keeps its storage). The address gives their starting values; !sonar reset goes back to
// those: &theme=focus  &zoom=1.5  &cooldown=2  &next=30 (the delay before the next word)  &mods=1
// In OBS: a Browser Source of 730 x 1080 (the most room the game takes on a 1080p screen, placed anywhere; 1920 x 1080,
// the canvas, puts it in the middle), shown at its own size so the page renders at the stream's own resolution; the
// panel's size comes from the zoom, which lays it out again rather than stretching it, so it stays sharp. A smaller
// source is a smaller box for the game: the zoom shown is the one asked, or the most that fits the source if less.
import { loadData, fetchFrom } from "./data.js";
import { Game } from "./game.js";
import { Scores } from "./scores.js";
import { connectChat, channelLogin } from "./chat.js";
import { createView, setupView, maxZoom, THEMES, PREVIEWS } from "./view.js";

const q = new URLSearchParams(location.search);
const asked = (q.get("channel") || "").trim();
const channel = channelLogin(asked) || ""; // a name that can't be a Twitch login: the instructions page says so
const test = q.has("test");
const num = (k, d) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : d);
const html = document.documentElement;
const stored = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const remember = (k, v) => { try { localStorage.setItem(k, v); } catch { /* not remembered */ } };
const storedJSON = (k) => { try { return JSON.parse(stored(k)); } catch { return null; } };
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// published, the loader says which version runs (loader.js): a version to try (/next/) keeps its own settings and
// round, so it never touches what the streamers' version saved
const PUBLISHED = globalThis.chatsonar ?? {};
const STORE = PUBLISHED.channel === "next" ? "chatsonar-next:" : "chatsonar:";
// what's saved carries a version (v, 1 when missing): code reads the older ones, and sets aside a newer one (after a
// rollback) rather than misread it
const SAVED_V = 1;
// the game was Kindred² until 2026-12-02: what it saved (settings, the round, the preview) carries over once
try {
  for (const k of Object.keys(localStorage).filter((k) => k.startsWith("kindred:"))) {
    const to = `chatsonar:${k.slice(8)}`;
    if (localStorage.getItem(to) === null) localStorage.setItem(to, localStorage.getItem(k));
    localStorage.removeItem(k);
  }
} catch { /* storage off */ }

// ---- settings: defaults, then the address's, then what the streamer changed (chat, Ctrl+scroll, test buttons)
const DEFAULTS = { theme: "focus", zoom: 1, cooldown: test ? 0 : 1, delay: 30, mods: false };
const LIMITS = { zoom: [0.5, 4], cooldown: [0, 60], delay: [0, 600] };
const fromAddress = {};
if (THEMES.includes(q.get("theme"))) fromAddress.theme = q.get("theme");
if (num("zoom", 0) > 0) fromAddress.zoom = num("zoom", 1);
if (q.has("cooldown")) fromAddress.cooldown = num("cooldown", DEFAULTS.cooldown);
if (q.has("next")) fromAddress.delay = num("next", DEFAULTS.delay);
if (q.has("mods")) fromAddress.mods = q.get("mods") === "1";
const SETTINGS_KEY = `${STORE}settings:${channel || "test"}`;
let changed = storedJSON(SETTINGS_KEY) || {};
if ((changed.v ?? 1) > SAVED_V) changed = {};
delete changed.v;
const settings = {};
const tidy = (key, v) => {
  if (key === "theme") return THEMES.includes(v) ? v : null;
  if (key === "mods") return typeof v === "boolean" ? v : null;
  if (!Number.isFinite(Number(v))) return null;
  const x = clamp(Number(v), ...LIMITS[key]);
  return key === "zoom" ? Math.round(x * 100) / 100 : Math.round(x);
};
const resolve = () => { for (const k of Object.keys(DEFAULTS)) settings[k] = [changed[k], fromAddress[k], DEFAULTS[k]].map((v) => (v === undefined ? null : tidy(k, v))).find((v) => v !== null); };
resolve();

let view = null, game = null, testTools = null, onSettings = null;
// the footer grows with the panel up to this size and no further, so a big panel is all guesses (its own zoom): its
// text never bigger than at 100%
const FOOT_CAP = 1;
// the size on screen: the one asked (settings.zoom), or the most that fits the source if less (maxZoom); asked is kept,
// so a source made bigger gets it back. The welcome page has no panel to size: always 1 (it would read the test page's
// saved size, the same storage name).
let shown = 1;
const fit = () => {
  shown = view ? Math.min(settings.zoom, Math.floor(maxZoom(FOOT_CAP) * 100) / 100) : !channel && !test ? 1 : settings.zoom;
  settings.shown = shown;
  html.style.setProperty("--zoom", String(shown));
  html.style.setProperty("--foot-zoom", String(Math.min(1, FOOT_CAP / shown)));
};
const apply = () => {
  // the welcome page is no game: the test page's saved look (the same storage name) isn't its own
  if (channel || test) html.dataset.theme = settings.theme;
  fit(); // after the theme: each theme has its own heights
  if (game) game.cooldown = settings.cooldown;
  testTools?.setTheme(settings.theme);
  view?.refreshSetup(settings);
  onSettings?.(); // the game's side, once it runs (run())
};
const change = (key, value, note = true) => {
  const v = tidy(key, value);
  if (v === null) return;
  changed[key] = v;
  remember(SETTINGS_KEY, JSON.stringify({ ...changed, v: SAVED_V }));
  resolve();
  apply();
  if (key === "zoom") {
    const [lo, hi] = LIMITS.zoom;
    view?.zoomed({ asked: settings.zoom, shown, limit: Number(value) > hi ? "largest" : Number(value) < lo ? "smallest" : null });
  }
  else if (note) view?.flash(NOTES[key](settings[key]));
};
const NOTES = {
  mods: (on) => (on ? "Moderators can now run the game" : "Only you can run the game now"),
  cooldown: (s) => (s ? `${s} s between one viewer's guesses` : "No wait between one viewer's guesses"),
  delay: (s) => (s ? `The next word comes ${s} s after a find` : "After a find, the next word waits for !sonar start"),
  theme: (t) => `Look: ${t}`,
};
apply();

// the page's background: the game's page is always transparent, whichever streaming app shows it (it used to check
// for OBS's window.obsstudio, which XSplit, Meld or vMix don't have: the ground covered their scene). The test page and
// the welcome page, opened in a browser, get a ground to see them on (the test page's buttons pick it).
const PREVIEW_KEY = `${STORE}preview`;
let preview = PREVIEWS.includes(stored(PREVIEW_KEY)) ? stored(PREVIEW_KEY) : "dark";
if (/^[0-9a-f]{6}$/i.test(q.get("bg") || "")) html.style.setProperty("--page", `#${q.get("bg")}`);
else if (test || !channel) html.dataset.preview = preview;

// the panel's size: Ctrl+scroll, Ctrl +/-, Ctrl+0 (in OBS, in the source's Interact window)
addEventListener("wheel", (e) => {
  if (!e.ctrlKey || !view) return; // nothing to size before the panel, or on the welcome page
  e.preventDefault(); // the page's own zoom, not the browser's
  change("zoom", shown * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); // from the size on screen, so each step shows
}, { passive: false });
addEventListener("keydown", (e) => {
  if (!e.ctrlKey || !view) return;
  if (e.key === "+" || e.key === "=") { e.preventDefault(); change("zoom", shown * 1.1); }
  else if (e.key === "-") { e.preventDefault(); change("zoom", shown / 1.1); }
  else if (e.key === "0") { e.preventDefault(); change("zoom", 1); }
});

const root = document.getElementById("app");
if (!channel && !test) setupView(root, { asked });
else run().catch((e) => { if (!PUBLISHED.retry?.()) root.textContent = `ChatSonar² couldn't start: ${e.message}`; });

async function run() {
  view = createView(root, { top: num("top", Infinity) });
  fit();
  // the source's size changed (its Properties in OBS): the size that fits changes with it
  addEventListener("resize", () => {
    const was = shown;
    fit();
    if (shown !== was) view.refreshSetup(settings);
  });
  view.loading();
  const data = await loadData(PUBLISHED.data ? fetchFrom(PUBLISHED.data) : undefined);
  PUBLISHED.started?.();
  const key = `${STORE}${channel || "test"}`;
  // the round, saved for a reload at most once a second (a busy chat sends hundreds of guesses a second), and when
  // the page goes away
  let pending = null, saveTimer = 0;
  const write = () => {
    saveTimer = 0;
    if (!pending) return;
    remember(key, JSON.stringify(pending())); // storage off: the round just won't survive a reload
    pending = null;
  };
  const store = {
    load: () => storedJSON(key),
    save(take) { pending = take; saveTimer ||= setTimeout(write, 1000); },
  };
  addEventListener("pagehide", write);
  const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  // the leaderboard, per channel, saved at each find (one a round at most)
  const SCORES_KEY = `${STORE}scores:${channel || "test"}`;
  const scores = new Scores({ store: { load: () => storedJSON(SCORES_KEY), save: (s) => remember(SCORES_KEY, JSON.stringify(s)) } });
  game = new Game(data, { cooldown: settings.cooldown, store, random, onFind: (e) => scores.add(e.user, e.name) });
  if (!game.restore()) game.start();

  // drawn at most once a frame, however many guesses came in since
  let nextAt = 0, frame = 0;
  const draw = () => {
    frame = 0;
    if (game.found && settings.delay > 0) nextAt ||= Date.now() + settings.delay * 1000;
    else nextAt = 0;
    view.render(game, { nextIn: nextAt ? Math.max(0, Math.ceil((nextAt - Date.now()) / 1000)) : 0, scores });
  };
  const update = () => { frame ||= requestAnimationFrame(draw); };
  // a new delay (!sonar delay, !sonar reset) starts the countdown again with it, or cancels it (0); draw() alone
  // wouldn't see it: between rounds nothing redraws, and a running countdown keeps its end
  let delay = settings.delay;
  onSettings = () => {
    if (settings.delay === delay) return;
    delay = settings.delay;
    nextAt = 0;
    update();
  };
  setInterval(() => {
    if (game.tick()) update(); // words held during a viewer's cooldown
    if (!nextAt) return;
    if (Date.now() >= nextAt) { nextAt = 0; game.start(); }
    update();
  }, 250);

  // ---- commands. The game's: the streamer, and moderators when allowed (!sonar mods on). The settings: the
  // streamer only, the account whose login is the channel's. Never from another channel's chat in a shared session
  // (its badges would be that channel's).
  const GAME = { start: "start", new: "start", next: "start", skip: "start", hint: "hint", reveal: "reveal" };
  // chat bots: a one-word reply of theirs (a !hype command answering "HYPE") isn't a guess. Their !sonar commands
  // still run with the usual rights: a bot that's a moderator, with !sonar mods on, can give a hint on a timer
  const BOTS = new Set(["nightbot", "streamelements", "streamlabs", "moobot", "fossabot", "wizebot", "sery_bot", "soundalerts"]);
  // the leaderboard: shown like a game command; cleared by the streamer alone, typed twice within CLEAR_MS (it can't
  // be undone)
  const BOARD = new Set(["top", "leaderboard", "scores", "board"]);
  const CLEAR_MS = 15000;
  let clearAsked = 0;
  const command = (m, word, arg) => {
    if (m.shared) return;
    const streamer = !!m.streamer || (!!channel && m.user === channel);
    if (BOARD.has(word) && (arg === "reset" || arg === "clear")) {
      if (!streamer) return;
      if (Date.now() - clearAsked < CLEAR_MS) {
        clearAsked = 0;
        scores.clear();
        view.flash("Leaderboard cleared");
        update();
      } else {
        clearAsked = Date.now();
        view.flash(`Clear the leaderboard? Type !sonar ${word} ${arg} again within ${CLEAR_MS / 1000} s`, CLEAR_MS);
      }
      return;
    }
    if (BOARD.has(word)) {
      if (!streamer && !(settings.mods && m.mod)) return;
      view.toggleBoard(scores);
      return;
    }
    if (GAME[word]) {
      if (!streamer && !(settings.mods && m.mod)) return;
      if (GAME[word] === "start") game.start();
      else if (GAME[word] === "hint") game.hint();
      else game.reveal();
      update();
      return;
    }
    if (!streamer) return;
    // "" would be 0 ("!sonar delay" alone); a size can come with its % ("!sonar size 150%")
    const number = word === "size" ? arg.replace(/%$/, "") : arg;
    const n = number !== "" && Number.isFinite(Number(number)) ? Number(number) : null;
    if (word === "setup" || word === "") view.toggleSetup(settings);
    else if (word === "mods" && /^(on|off)$/.test(arg)) change("mods", arg === "on");
    else if (word === "cooldown" && n !== null) change("cooldown", n);
    else if (word === "delay" && n !== null) change("delay", n);
    else if (word === "theme") change("theme", arg);
    else if (word === "size" && n !== null) change("zoom", n / 100);
    else if (word === "reset") {
      changed = {};
      remember(SETTINGS_KEY, "{}");
      resolve();
      apply();
      view.flash("Settings back to their defaults");
    }
  };
  const onMessage = (m) => {
    if (m.action) return;
    const text = m.text.trim();
    const cmd = text.match(/^!sonar(?=\s|$)(?:\s+(\w+))?(?:\s+(\S+))?/i); // not !sonarx, !sonar-setup
    if (cmd) { command(m, (cmd[1] || "").toLowerCase(), (cmd[2] || "").toLowerCase()); return; }
    if (m.emotes) return; // a Twitch emote is a word too (Kappa): not a guess
    if (m.reward || BOTS.has(m.user)) return; // a channel point reward's text, a chat bot's reply: not a guess either
    const one = text.match(/^["'(]*([A-Za-z]{2,24})[.!?"')]*$/);
    if (!one) return;
    const r = game.guess(m.user, m.name, one[1]);
    if (r !== "inactive" && r !== "held") update();
  };

  if (channel) connectChat({ channel, onMessage, onStatus: (s) => view.status(s, channel) });
  if (test) {
    // a line as chat would send it: "word" (from the streamer), "name: word" (a viewer), "mod name: word" (a moderator)
    const testLine = (line) => {
      const m = line.match(/^(mod\s+)?([\w]{1,25}):\s*(.+)$/i);
      const name = m ? m[2] : "you", text = m ? m[3] : line;
      onMessage({ id: "", user: name.toLowerCase(), name, text, badges: new Set(), mod: !!m?.[1], shared: false, emotes: false, action: false, streamer: !m });
    };
    const onPreview = q.get("bg") ? null :(name) => { preview = name; html.dataset.preview = name; remember(PREVIEW_KEY, name); };
    testTools = view.testInput(testLine, { theme: settings.theme, onTheme: (name) => change("theme", name, false), preview, onPreview });
  }
  apply();
  update();
}
