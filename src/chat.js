// Twitch chat, read by the page itself. Every way of reading it goes through one interface:
//   connectChat({ channel, onMessage, onStatus }) -> { close() }
//   onMessage({ id, user, name, text, badges: Set<string>, mod: boolean, shared: boolean, emotes: boolean, reward: boolean, action: boolean })
//   (shared: the message comes from another channel's chat in a shared chat session; reward: the text typed when
//   redeeming a custom channel point reward)
//   onStatus("connecting" | "joined" | "missing" | "disconnected")   (missing: no answer from that channel)
// Today: anonymous, Twitch's IRC over a secure WebSocket, read-only, no login. Twitch no longer documents anonymous
// access and recommends EventSub; "Connect with Twitch" (EventSub over WebSocket) is the planned second way.

export function connectChat(options) {
  return connectAnonymous(options);
}

// a channel as people write it (Name, #name, @name, twitch.tv/name) -> its login, or null when it can't be one.
// Lenient on length (old accounts can be shorter than today's 4): a wrong name that passes gets "missing" instead.
export function channelLogin(text) {
  const t = String(text ?? "").trim().toLowerCase()
    .replace(/^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\//, "").replace(/^[#@]/, "").replace(/[/?#].*$/, "");
  return /^[a-z0-9_]{1,25}$/.test(t) ? t : null;
}

const IRC = "wss://irc-ws.chat.twitch.tv:443";
// Twitch doesn't answer a JOIN to a channel that doesn't exist: no error, no JOIN, no ROOMSTATE (checked 2026-12-01;
// a real channel answers within a second). A suspended one may get a NOTICE (Twitch's docs; not seen).
const MISSING_MS = 10000;

function connectAnonymous({ channel, onMessage, onStatus = () => {} }) {
  let ws = null, closed = false, retry = 1000, waiting = 0;
  const open = () => {
    onStatus("connecting");
    ws = new WebSocket(IRC);
    ws.onopen = () => {
      ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
      ws.send("PASS SCHMOOPIIE");
      ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 89999)}`);
      ws.send(`JOIN #${channel}`);
      waiting = setTimeout(() => onStatus("missing"), MISSING_MS); // stays connected: a late answer still joins
    };
    ws.onmessage = (e) => { for (const line of String(e.data).split("\r\n")) if (line) handle(parse(line)); };
    ws.onclose = () => {
      clearTimeout(waiting);
      onStatus("disconnected");
      if (!closed) setTimeout(open, retry);
      retry = Math.min(retry * 2, 30000);
    };
  };
  const handle = (m) => {
    if (m.command === "PING") ws.send(`PONG :${m.trailing ?? "tmi.twitch.tv"}`);
    else if (m.command === "RECONNECT") ws.close();
    else if (m.command === "ROOMSTATE" || (m.command === "JOIN" && m.prefix.startsWith("justinfan"))) { clearTimeout(waiting); retry = 1000; onStatus("joined"); }
    else if (m.command === "NOTICE" && m.tags["msg-id"] === "msg_channel_suspended") { clearTimeout(waiting); onStatus("missing"); }
    else if (m.command === "PRIVMSG" && m.trailing !== null && m.params[0] === `#${channel}`) {
      let text = m.trailing, action = false;
      if (text.startsWith("\u0001ACTION ")) { action = true; text = text.slice(8, -1); }
      const badges = new Set((m.tags.badges || "").split(",").filter(Boolean).map((b) => b.split("/")[0]));
      onMessage({
        id: m.tags.id || "",
        user: m.prefix.split("!")[0],
        name: m.tags["display-name"] || m.prefix.split("!")[0],
        text,
        badges,
        mod: m.tags.mod === "1" || badges.has("moderator"),
        shared: !!m.tags["source-room-id"] && m.tags["source-room-id"] !== m.tags["room-id"],
        emotes: !!m.tags.emotes,
        reward: !!m.tags["custom-reward-id"],
        action,
      });
    }
  };
  open();
  return { close() { closed = true; ws?.close(); } };
}

const UNESCAPE = { s: " ", ":": ";", "\\": "\\", r: "\r", n: "\n" };

// one IRC line: @tags :prefix COMMAND params :trailing
export function parse(line) {
  const tags = {};
  let rest = line;
  if (rest[0] === "@") {
    const sp = rest.indexOf(" ");
    for (const kv of rest.slice(1, sp).split(";")) {
      const eq = kv.indexOf("=");
      tags[kv.slice(0, eq)] = kv.slice(eq + 1).replace(/\\(.)/g, (_, c) => UNESCAPE[c] ?? c);
    }
    rest = rest.slice(sp + 1);
  }
  let prefix = "";
  if (rest[0] === ":") {
    const sp = rest.indexOf(" ");
    prefix = rest.slice(1, sp);
    rest = rest.slice(sp + 1);
  }
  const c = rest.indexOf(" :");
  const trailing = c >= 0 ? rest.slice(c + 2) : null;
  const parts = (c >= 0 ? rest.slice(0, c) : rest).split(" ");
  return { tags, prefix, command: parts[0], params: parts.slice(1), trailing };
}
