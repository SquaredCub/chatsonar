// Twitch chat, read by the page itself. Every way of reading it goes through one interface:
//   connectChat({ channel, onMessage, onStatus }) -> { close() }
//   onMessage({ id, user, name, text, badges: Set<string>, mod: boolean, shared: boolean, emotes: boolean, action: boolean })
//   (shared: the message comes from another channel's chat in a shared chat session)
//   onStatus("connecting" | "joined" | "disconnected")
// Today: anonymous, Twitch's IRC over a secure WebSocket, read-only, no login. Twitch no longer documents anonymous
// access and recommends EventSub; "Connect with Twitch" (EventSub over WebSocket) is the planned second way.

export function connectChat(options) {
  return connectAnonymous(options);
}

const IRC = "wss://irc-ws.chat.twitch.tv:443";

function connectAnonymous({ channel, onMessage, onStatus = () => {} }) {
  let ws = null, closed = false, retry = 1000;
  const open = () => {
    onStatus("connecting");
    ws = new WebSocket(IRC);
    ws.onopen = () => {
      ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
      ws.send("PASS SCHMOOPIIE");
      ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 89999)}`);
      ws.send(`JOIN #${channel}`);
    };
    ws.onmessage = (e) => { for (const line of String(e.data).split("\r\n")) if (line) handle(parse(line)); };
    ws.onclose = () => {
      onStatus("disconnected");
      if (!closed) setTimeout(open, retry);
      retry = Math.min(retry * 2, 30000);
    };
  };
  const handle = (m) => {
    if (m.command === "PING") ws.send(`PONG :${m.trailing ?? "tmi.twitch.tv"}`);
    else if (m.command === "RECONNECT") ws.close();
    else if (m.command === "ROOMSTATE" || (m.command === "JOIN" && m.prefix.startsWith("justinfan"))) { retry = 1000; onStatus("joined"); }
    else if (m.command === "PRIVMSG" && m.trailing !== null) {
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
