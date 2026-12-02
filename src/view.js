// The overlay: the latest guess, every guess so far (closest first, scrolling), the round's end, and the streamer's
// setup card (!sonar setup). Everything that comes from chat goes in as text (textContent), never as HTML. The look
// is a theme: style.css, by data-theme.
import { channelLogin } from "./chat.js";

export const THEMES = ["focus", "blocks", "classic", "glass"];
export const PREVIEWS = ["dark", "light", "checker"]; // the test page's background (the game's page is transparent)
const SETUP_OPEN_MS = 60000;
const MAX_ROWS = 150;
const NOTE_MS = 3000; // how long a word that didn't land is told under the latest guess (game.note)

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
    el("h3", null, "Settings"),
    line("!sonar mods on|off", `Let your moderators run the game. Now: ${s.mods ? "on" : "off"}`),
    line("!sonar cooldown <seconds>", `Time between one viewer's guesses. Now: ${s.cooldown} s`),
    line("!sonar delay <seconds>", `Time before the next word after a find; 0 waits for !sonar start. Now: ${s.delay} s`),
    line("!sonar theme <name>", `The look: ${THEMES.join(", ")}. Now: ${s.theme}`),
    line("!sonar size <percent>", `The panel's size. Now: ${Math.round(s.zoom * 100)}%`),
    line("!sonar reset", "All settings back to their defaults"),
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
  let zoomTimer = 0, flashTimer = 0, setupTimer = 0, setupOpen = false, lastRender = null;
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
      const { nextIn = 0 } = opts;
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
      // the setup card takes the panel's place while it's open; the game goes on underneath
      card.hidden = !setupOpen;
      list.hidden = foot.hidden = setupOpen;
      if (setupOpen) banner.hidden = last.hidden = true;
      edges();
    },

    status(s, channel) {
      state.textContent = s === "joined" ? "" : s === "connecting" ? `Connecting to ${channel}'s chat…`
        : s === "missing" ? `No chat found for ${channel}: check the channel name in the address` : `Chat disconnected, retrying…`;
    },

    // a setting changed: say so for a moment
    flash(text) {
      flash.textContent = text;
      flash.hidden = false;
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => (flash.hidden = true), 4000);
    },

    // !sonar setup: the commands and settings, until it's typed again or a minute passes
    toggleSetup(settings) {
      setupOpen = !setupOpen;
      clearTimeout(setupTimer);
      if (setupOpen) {
        card.replaceChildren(...setupContent(settings));
        setupTimer = setTimeout(() => view.toggleSetup(settings), SETUP_OPEN_MS);
      }
      if (lastRender) view.render(...lastRender);
    },
    refreshSetup(settings) {
      if (!setupOpen) return;
      card.replaceChildren(...setupContent(settings));
      clearTimeout(setupTimer);
      setupTimer = setTimeout(() => view.toggleSetup(settings), SETUP_OPEN_MS);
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
  const show = () => {
    const login = channelLogin(input.value);
    link.set(`${here}?channel=${login || "yourchannel"}`, !!login);
    hint.textContent = input.value.trim() && !login ? "That can't be a Twitch channel: names only use letters, numbers and _." : "";
  };
  input.addEventListener("input", show);
  show();
  const step = (...parts) => { const li = el("li"); li.append(...parts); return li; };
  const steps = el("ol", "steps");
  steps.append(
    step(field, hint),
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
  box.append(add, first);
  root.replaceChildren(box);
}
