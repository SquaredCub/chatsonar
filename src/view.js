// The overlay: the latest guess, every guess so far (closest first, scrolling), the round's end, and the streamer's
// setup card (!sonar setup). Everything that comes from chat goes in as text (textContent), never as HTML. The look
// is a theme: style.css, by data-theme.
import { channelLogin } from "./chat.js";

export const THEMES = ["focus", "blocks", "classic", "glass"];
export const PREVIEWS = ["dark", "light", "checker"]; // the test page's background (the game's page is transparent)
// the looks, as the welcome page tells them
const LOOKS = {
  focus: "The default: the latest guess big, on a thick meter, and the list compact below it.",
  blocks: "Every guess on a meter of ten blocks.",
  classic: "A thin bar under each guess.",
  glass: "No panel: each guess on its own dark strip, so your scene shows around them.",
};
const SETUP_OPEN_MS = 60000;
const BOARD_OPEN_MS = 30000; // !sonar top's card
const BOARD_BANNER = 5; // the leaderboard's rows between rounds; its card shows BOARD_CARD
const BOARD_CARD = 10;
const MAX_ROWS = 150;
const NOTE_MS = 3000; // how long a word that didn't land is told under the latest guess (game.note)
const CHANGELOG = "https://github.com/SquaredCub/chatsonar/blob/release/CHANGELOG.md"; // the version streamers run

const BANDS = [[50, "kin"], [300, "close"], [1500, "near"], [Infinity, "far"]];
const bandOf = (place) => (place === 1 ? "found" : BANDS.find(([max]) => place <= max)[1]);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function row(entry, size, latest) {
  const li = el("li", `row band-${bandOf(entry.place)}${latest ? " latest" : ""}${entry.hint ? " hint" : ""}`);
  li.append(el("span", "place", String(entry.place)), el("span", "word", entry.word), el("span", "who", entry.hint ? "hint ✦" : entry.name)); // ✦: no Twitch name has one
  // closeness on a log scale: 1 for the secret word, 0 for the last place
  const closeness = entry.place === 1 ? 1 : Math.max(0, 1 - Math.log(entry.place) / Math.log(size));
  li.style.setProperty("--fill", closeness.toFixed(3));
  li.style.setProperty("--fill10", (Math.max(1, Math.round(closeness * 10)) / 10).toFixed(1));
  li.append(el("i", "bar"));
  return li;
}

// what became of a word that didn't land on the board (game.note): who typed it, then what. An unknown or blocked word
// isn't repeated: chat could put anything on the stream that way.
function noteLine(n, cooldown) {
  const what = el("span", "what");
  if (n.status === "repeat") what.append(el("b", null, `“${n.word}”`), " was already guessed: ", el("b", `band-${bandOf(n.entry.place)} place`, String(n.entry.place)));
  else if (n.status === "unknown") what.append("not in the word list");
  else if (n.status === "blocked") what.append("that word isn't allowed");
  else what.append(cooldown === 1 ? "too fast, one word a second" : `too fast, one word every ${cooldown} s`);
  return [el("span", "who", `${n.name}:`), what];
}

// the leaderboard (scores.js): the top k, then whoever just found the word if they're further down, so they always see
// where they stand. Names are text, as everything from chat.
function boardList(scores, k, finder) {
  const all = scores.ranked(), list = el("ol", "board");
  const line = (e, i) => {
    const li = el("li", e.user === finder ? "me" : null);
    li.append(el("span", "rank", String(i + 1)), el("span", "name", e.name), el("span", "finds", String(e.finds)));
    return li;
  };
  list.append(...all.slice(0, k).map(line));
  const mine = finder ? all.findIndex((e) => e.user === finder) : -1;
  if (mine > k) { const gap = el("li", "gap"); gap.append(el("span", "rank", "⋯")); list.append(gap); }
  if (mine >= k) list.append(line(all[mine], mine));
  return list;
}
// its column heads: "Leaderboard" on the left in the banner; the card has it as its title
const boardHead = (left = "Leaderboard") => { const h = el("div", "board-head"); h.append(el("span", null, left), el("span", null, "words found")); return h; };

// !sonar top: the leaderboard on its own card
function boardContent(scores) {
  const since = scores.since ? new Date(scores.since).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" }) : "";
  if (!scores.size) return [el("h2", null, "Leaderboard"), el("p", "card-note", "Nobody has found a word yet. Find one to be the first!")];
  return [el("h2", null, "Leaderboard"), el("p", "card-note", `Who found the most secret words, since ${since}.`), boardHead(""), boardList(scores, BOARD_CARD)];
}

// the setup card's content: every command, with the settings' current values
function setupContent(s) {
  const line = (cmd, what) => { const r = el("div", "cmd-row"); r.append(el("code", "cmd", cmd), el("span", "what", what)); return r; };
  return [
    el("h2", null, "Setup"),
    el("p", "card-note", "Type these in your chat. Only you can change the settings."),
    el("h3", null, s.mods ? "Run the game: you and your moderators" : "Run the game: only you"),
    line("!sonar start", "A new word, also mid-round"),
    line("!sonar hint", "A free word, halfway to the best guess"),
    line("!sonar reveal", "Show the word and end the round"),
    line("!sonar top", "Show or hide the leaderboard: who found the most words"),
    el("h3", null, "Settings"),
    line("!sonar mods on|off", `Let your moderators run the game. Now: ${s.mods ? "on" : "off"}`),
    line("!sonar cooldown <seconds>", `Time between one viewer's guesses. Now: ${s.cooldown} s`),
    line("!sonar delay <seconds>", `Time before the next word after a find; 0 waits for !sonar start. Now: ${s.delay} s`),
    line("!sonar theme <name>", `The look: ${THEMES.join(", ")}. Now: ${s.theme}`),
    line("!sonar size <percent>", `The panel's size. Now: ${Math.round(s.zoom * 100)}%`),
    line("!sonar reset", "All settings back to their defaults"),
    line("!sonar top reset", "Clear the leaderboard (type it twice: it can't be undone)"),
    line("!sonar setup", "Hide this list (it also closes by itself after a minute)"),
  ];
}

export function createView(root, { top }) {
  root.replaceChildren();
  const panel = el("section", "panel");
  const title = el("h1");
  title.append("ChatSonar", el("sup", null, "2"));
  const meta = el("span", "meta");
  const header = el("header");
  header.append(title, meta);
  const flash = el("p", "flash"), card = el("section", "setup-card");
  flash.hidden = card.hidden = true;
  const last = el("div", "last"), list = el("ol", "list"), banner = el("div", "banner"), state = el("div", "status");
  const foot = el("footer", "foot");
  // the credits close the footer, small and dim under the instructions: in the panel, they stay with it however a
  // streamer moves, scales or crops the source (the data's licences want them shown where the game is)
  foot.append(el("p", "how", "Type one word in chat to guess."), el("p", "how", "Lower numbers are closer. The secret word is number 1."),
    el("p", "credit", "ChatSonar² by SquaredCub. Word data: ConceptNet Numberbatch and others, CC BY-SA 4.0."));
  panel.append(header, flash, card, banner, last, list, foot, state);
  root.append(panel);
  const zoomBadge = el("div", "zoom-badge");
  zoomBadge.hidden = true;
  document.body.append(zoomBadge);
  let zoomTimer = 0, flashTimer = 0, cardTimer = 0, lastRender = null;
  // the card open in the list's place: null, or { kind: "setup" | "board", fill: () => its content }
  let open = null;
  const rerender = () => { if (lastRender) view.render(...lastRender); };
  const closeCard = () => { clearTimeout(cardTimer); open = null; rerender(); };
  const showCard = (kind, fill, ms) => {
    clearTimeout(cardTimer);
    open = { kind, fill };
    card.replaceChildren(...fill());
    cardTimer = setTimeout(closeCard, ms);
  };
  // whether the list has more below than shows: its bottom edge fades
  const edges = () => {
    list.classList.toggle("scrolls", list.scrollHeight > list.clientHeight + 1);
    list.classList.toggle("at-end", list.scrollTop + list.clientHeight >= list.scrollHeight - 1);
  };
  list.addEventListener("scroll", edges, { passive: true });
  window.addEventListener("resize", edges);

  const view = {
    loading() { meta.textContent = "loading words…"; },

    render(game, opts = {}) {
      lastRender = [game, opts];
      const { nextIn = 0, scores = null } = opts;
      meta.textContent = game.round ? `round ${game.round} · ${game.count} ${game.count === 1 ? "guess" : "guesses"}` : "";
      const size = game.ranking?.size ?? 2;
      banner.replaceChildren();
      banner.hidden = !game.found && !!game.ranking;
      if (!game.ranking) banner.append(el("div", "note", "Waiting for a word: !sonar start"));
      else if (game.found) {
        banner.append(el("div", "note", game.found.revealed ? "The word was" : `${game.found.name} found it in ${game.found.n} ${game.found.n === 1 ? "guess" : "guesses"}!`));
        banner.append(el("div", "big", game.secretWord));
        // guesses typed now are dropped: say when the next word comes
        banner.append(el("div", "note small", nextIn ? `Next word in ${nextIn} s` : "Waiting for the next word"));
        // between rounds, the leaderboard: the finder's line marked
        if (scores?.size) banner.append(boardHead(), boardList(scores, BOARD_BANNER, game.found.user));
      }
      last.replaceChildren();
      last.hidden = !!game.found;
      const l = game.last;
      if (l) last.append(row(l.entry, size, true));
      else last.append(el("div", "note", game.ranking && !game.found ? "Guess the secret word: one word in chat" : ""));
      // under it, the latest word that didn't land, for NOTE_MS: a line of its own, so it never hides a guess's place.
      // Always there (empty when there's no note) so the list doesn't jump; its fade picks up where it was at each redraw.
      const n = game.note, age = n ? game.now() - n.at : Infinity;
      const aside = el("div", "aside");
      if (age < NOTE_MS) {
        aside.append(...noteLine(n, game.cooldown));
        aside.style.animation = `note-life ${NOTE_MS}ms linear ${-age}ms forwards`;
      }
      last.append(aside);
      // at most MAX_ROWS rows: on stream only the first dozen show, and thousands of rows would slow every redraw
      const scroll = list.scrollTop;
      const shown = game.closest(Math.min(top, MAX_ROWS));
      list.replaceChildren(...shown.map((g) => row(g, size, l?.status === "new" && l.entry === g)));
      const more = Math.min(top, game.sorted.length) - shown.length;
      if (more > 0) list.append(el("li", "more", `and ${more.toLocaleString("en")} more`));
      list.scrollTop = scroll;
      // a card (the setup, the leaderboard) takes the panel's place while it's open; the game goes on underneath. The
      // leaderboard's is drawn again with the rest, so a find shows on it.
      if (open?.kind === "board") card.replaceChildren(...open.fill());
      card.hidden = !open;
      list.hidden = foot.hidden = !!open;
      if (open) banner.hidden = last.hidden = true;
      edges();
    },

    status(s, channel) {
      state.textContent = s === "joined" ? "" : s === "connecting" ? `Connecting to ${channel}'s chat…`
        : s === "missing" ? `No chat found for ${channel}: check the channel name in the address` : `Chat disconnected, retrying…`;
    },

    // a setting changed: say so for a moment
    flash(text, ms = 4000) {
      flash.textContent = text;
      flash.hidden = false;
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => (flash.hidden = true), ms);
    },

    // !sonar setup: the commands and settings, until it's typed again or a minute passes
    toggleSetup(settings) {
      if (open?.kind === "setup") return closeCard();
      showCard("setup", () => setupContent(settings), SETUP_OPEN_MS);
      rerender();
    },
    refreshSetup(settings) {
      if (open?.kind === "setup") showCard("setup", () => setupContent(settings), SETUP_OPEN_MS);
    },

    // !sonar top: the leaderboard, until it's typed again or BOARD_OPEN_MS pass
    toggleBoard(scores) {
      if (open?.kind === "board") return closeCard();
      showCard("board", () => boardContent(scores), BOARD_OPEN_MS);
      rerender();
    },

    // the panel's size changed (Ctrl+scroll, !sonar size): show it for a moment
    zoomed(z) {
      zoomBadge.textContent = `Size ${Math.round(z * 100)}%  (Ctrl+0 resets)`;
      zoomBadge.hidden = false;
      clearTimeout(zoomTimer);
      zoomTimer = setTimeout(() => (zoomBadge.hidden = true), 1400);
    },

    // ?test=1: a box that types as chat would, the themes to try, and the background to preview them on.
    // Returns { setTheme(name) } to keep its buttons in step when chat changes the theme.
    testInput(send, { theme, onTheme, preview, onPreview }) {
      document.body.classList.add("testing");
      const tools = el("div", "test");
      const form = el("form");
      const input = el("input");
      input.placeholder = "word (you)   name: word (a viewer)   mod name: !sonar hint";
      form.append(input);
      form.addEventListener("submit", (e) => { e.preventDefault(); if (input.value.trim()) send(input.value.trim()); input.value = ""; });
      const themes = el("div", "themes");
      const tip = el("p", "theme-tip");
      const setTheme = (name) => {
        for (const b of themes.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.theme === name));
        tip.textContent = `On stream: !sonar theme ${name} in your chat, or &theme=${name} in the address.`;
      };
      for (const name of THEMES) {
        const b = el("button", null, name[0].toUpperCase() + name.slice(1));
        b.type = "button";
        b.dataset.theme = name;
        b.addEventListener("click", () => { onTheme(name); setTheme(name); input.focus(); });
        themes.append(b);
      }
      tools.append(form, themes, tip);
      if (onPreview) {
        const backs = el("div", "themes backs");
        backs.append(el("span", "backs-label", "Preview on"));
        const pickBack = (name) => {
          for (const b of backs.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.preview === name));
          onPreview(name);
        };
        for (const name of PREVIEWS) {
          const b = el("button", null, name[0].toUpperCase() + name.slice(1));
          b.type = "button";
          b.dataset.preview = name;
          b.addEventListener("click", () => { pickBack(name); input.focus(); });
          backs.append(b);
        }
        tools.append(backs);
        pickBack(preview);
      }
      document.body.append(tools);
      setTheme(theme);
      input.focus();
      return { setTheme };
    },
  };
  return view;
}

// The welcome page's preview of a look (?demo=1&theme=): a round of the real game drawn by the real view, staged: the
// secret word "lantern", each guess's real place for it in the word data, made-up handles. No chat, no word data
// loaded, nothing saved. The welcome page changes its look with window.chatsonarDemo.setTheme.
const DEMO_SIZE = 16083; // the ranking's size for "lantern": the bars' scale
const DEMO = [["music", 2485, "BrightPebble"], ["ocean", 5638, "pixel_otter"], ["garden", 826, "QuietKettle"], ["winter", 1347, "DuneBuggy"],
  ["street", 357, "TinyCactus"], ["night", 130, "MossyFern"], ["ghost", 143, "pixel_otter"], ["smoke", 287, "QuietKettle"], ["fire", 65, "BrightPebble"],
  ["tent", 85, "DuneBuggy"], ["shadow", 68, "TinyCactus"], ["dark", 49, "MossyFern"], ["flame", 25, "QuietKettle"], ["glow", 13, "pixel_otter"]];
export function demoView(root) {
  const entries = DEMO.map(([word, place, name], n) => ({ word, place, name, user: name.toLowerCase(), n: n + 1, hint: false }));
  const sorted = [...entries].sort((a, b) => a.place - b.place || a.n - b.n), latest = entries.at(-1);
  const game = {
    round: 3, count: entries.length, ranking: { size: DEMO_SIZE }, found: null, secretWord: null, note: null, cooldown: 1,
    last: { status: "new", word: latest.word, entry: latest, name: latest.name }, now: () => Date.now(),
    sorted, closest: (k) => sorted.slice(0, k),
  };
  createView(root, { top: Infinity }).render(game);
  globalThis.chatsonarDemo = { setTheme: (name) => { if (THEMES.includes(name)) document.documentElement.dataset.theme = name; } };
}

// an address to copy, and its Copy button. Copying refused (OBS's Interact window): the address is selected, for Ctrl+C
function addressLine() {
  const line = el("div", "address"), address = el("code"), copy = el("button", null, "Copy");
  copy.type = "button";
  let timer = 0;
  copy.addEventListener("click", () => {
    const pick = () => getSelection().selectAllChildren(address);
    if (!navigator.clipboard) return pick();
    navigator.clipboard.writeText(address.textContent).then(() => {
      copy.textContent = "Copied";
      clearTimeout(timer);
      timer = setTimeout(() => (copy.textContent = "Copy"), 2000);
    }, pick);
  });
  line.append(address, copy);
  return { line, set(text, enabled = true) { address.textContent = text; copy.disabled = !enabled; } };
}

// no channel in the address, or one that can't be a Twitch login (asked): a welcome, the steps to add the game to a
// stream, and a link to try it. The game's link is built from the channel typed here, so nobody edits it by hand.
// Written for streamers, not developers: the address's other options are in the README.
export function setupView(root, { asked = "" } = {}) {
  const here = `${location.origin}${location.pathname}`;
  const box = el("section", "panel setup");
  const title = el("h1");
  title.append("ChatSonar", el("sup", null, "2"));
  const intro = el("div", "intro");
  intro.append(title, el("p", "lead", "A word-guessing game for your Twitch chat."),
    el("p", null, "There's a secret word. Your viewers guess it by typing one word in chat, and each guess gets a number for how close it is in meaning: the lower, the closer. Number 1 is the secret word. Chat narrows in on it together until someone finds it."));
  box.append(intro);
  if (asked) box.append(el("p", "warn", `The link you used has “${asked}” as its channel, which isn't a Twitch channel name. Type your channel below to get the right link.`));

  const field = el("label", "channel-field"), input = el("input");
  Object.assign(input, { value: asked, placeholder: "yourchannel", spellcheck: false, autocomplete: "off" });
  field.append(el("span", "say", "Type your Twitch channel name"), input);
  const hint = el("p", "warn small"), link = addressLine();
  let look = "focus"; // the default goes without &theme=
  const show = () => {
    const login = channelLogin(input.value);
    link.set(`${here}?channel=${login || "yourchannel"}${look === "focus" ? "" : `&theme=${look}`}`, !!login);
    hint.textContent = input.value.trim() && !login ? "That can't be a Twitch channel: names only use letters, numbers and _." : "";
  };
  input.addEventListener("input", show);
  // the looks: the real game, staged, in a frame over a sample scene (the demo page above); the pick goes in the link
  const looks = el("div", "themes"), about = el("p", "muted look-about"), frame = el("iframe", "look-frame");
  const demoAt = (name) => `${here}?demo=1&theme=${name}`;
  Object.assign(frame, { title: "The game in this look, mid-round", src: demoAt(look) });
  const pickLook = (name) => {
    look = name;
    for (const b of looks.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.theme === name));
    about.replaceChildren(`${LOOKS[name]} You can change it any time: `, el("span", "cmd", `!sonar theme ${name}`), " in your chat.");
    // the demo switches at once when it runs; not yet, it loads again in the new look
    const demo = frame.contentWindow?.chatsonarDemo;
    if (demo) demo.setTheme(name);
    else frame.src = demoAt(name);
    show();
  };
  for (const name of THEMES) {
    const b = el("button", null, name[0].toUpperCase() + name.slice(1));
    b.type = "button";
    b.dataset.theme = name;
    b.addEventListener("click", () => pickLook(name));
    looks.append(b);
  }
  const scene = el("div", "look-scene");
  scene.append(frame);
  pickLook(look);
  const step = (...parts) => { const li = el("li"); li.append(...parts); return li; };
  const steps = el("ol", "steps");
  steps.append(
    step(field, hint),
    step(el("span", "say", "Pick a look"), looks, about, scene),
    step(el("span", "say", "Copy your game's link"), link.line),
    step("In OBS, or whichever app you stream with, add a ", el("b", null, "Browser"), " source. Paste the link in its URL box, and set its width to 1920 and its height to 1080. ",
      el("span", "muted", "Tested with OBS 33.0.3. "),
      el("span", "muted", "Want it in more than one scene? Add this same source to each of them (in OBS: Add Existing, or copy and paste it). A second Browser source would start a second game, with a different word.")),
    step("Type ", el("span", "cmd", "!sonar setup"), " in your chat to see every command: a new word, a hint, the look, the size. ",
      el("span", "muted", "Only you can change the settings, and they're remembered.")),
  );
  const add = el("div", "part");
  add.append(el("h2", null, "Add it to your stream"), steps);

  const tryIt = addressLine();
  tryIt.set(`${here}?test=1`);
  const first = el("div", "part");
  first.append(el("h2", null, "Try it first"), el("p", null, "Play a round on your own, without chat: open this link in your browser and type the guesses yourself."), tryIt.line);
  // what changed in each version: a link, so the changelog stays one file (CHANGELOG.md, what the address runs)
  const news = el("p", "news"), log = el("a", null, "the changelog");
  Object.assign(log, { href: CHANGELOG, target: "_blank", rel: "noopener" });
  news.append("What's new in each version: ", log, ".");
  box.append(add, first, news);
  root.replaceChildren(box);
}
