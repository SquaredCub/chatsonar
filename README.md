# ChatSonar²

A word-guessing game for Twitch streams. There is a secret word; chat guesses, and each guess gets a number for how
close it is in meaning to the secret word (1 is the secret word itself). The closest guesses show on stream, so chat
narrows in together.

![ChatSonar² in the middle of a round](preview.png)

## Add it to your stream

1. Open **https://squaredcub.github.io/chatsonar/**, type your Twitch channel name and copy your game's link.
2. In OBS, add a **Browser** source (Streamlabs: Browser Source; Meld: Browser layer; vMix: Web Browser input). Paste
   the link in its URL box, set its width to 730 and its height to 1080, and move it where you want it on your screen:
   that's the most room the game takes on a 1080p screen. For a smaller game, give the source a smaller width and
   height (500 by 700, say): the game fits in that box. Don't stretch the source by its corners, which blurs it.
   Tested with OBS 33.0.3.
3. To show the game in several scenes, add that same source to each: in OBS, **Add Existing**, or copy and paste it.
   A second browser source would run a second game, with another secret word.
4. Type `!sonar setup` in your chat: the panel lists every command and setting.

Nothing to install, no server, no account: the page reads your chat itself, inside your streaming app.

## Playing

Chat guesses with any one-word message. Longer messages, Twitch emotes, channel point rewards' text and the common
chat bots (Nightbot, StreamElements, Streamlabs, Moobot, Fossabot, WizeBot, Sery_Bot, SoundAlerts) are left alone.
Each viewer can guess once a second (you can change it); words typed faster wait their turn.

The leaderboard counts the secret words each viewer found: it shows between rounds, under the word, with the finder's
line marked, and on its own card with `!sonar top`. A word revealed, a hint or a skipped round counts for nobody.

| Command | What it does | Who |
|---|---|---|
| `!sonar start` | a new word, also mid-round | you, and your moderators with `!sonar mods on` |
| `!sonar hint` | a free word, halfway between the best guess and the secret | same |
| `!sonar reveal` | shows the word and ends the round | same |
| `!sonar top` | shows or hides the leaderboard: who found the most words | same |
| `!sonar setup` | shows or hides every command and setting on the panel | you |
| `!sonar mods on` / `off` | lets your moderators run the game | you |
| `!sonar cooldown <seconds>` | the time between one viewer's guesses (1 by default) | you |
| `!sonar delay <seconds>` | the time before the next word after a find (30 by default; 0 waits for `!sonar start`) | you |
| `!sonar theme <name>` | the look: `focus` (the default), `blocks`, `classic`, `glass` | you |
| `!sonar size <percent>` | the panel's size, up to the most your source fits (50% at the least) | you |
| `!sonar reset` | all settings back to their defaults | you |
| `!sonar top reset` | clears the leaderboard (type it twice within 15 seconds: it can't be undone) | you |

Settings are remembered by your streaming app. In OBS, the panel's size also follows Ctrl+scroll in the source's
Interact window (it stays sharp; Ctrl+0 resets). A size bigger than the source fits shows at the most it fits, and the
size you asked for comes back if the source gets bigger. The footer keeps its 100% size.

Starting values can also go in the link: `&theme=glass`, `&zoom=1.5`, `&cooldown=2`, `&next=30` (seconds before the
next word), `&mods=1`, `&top=20` (only the closest 20 guesses show), `&bg=101318` (a background colour instead of
transparent). Add `?test=1` instead of a channel to play without chat, typing into a box.

## Good to know

- **Updates** reach your game the next time its source loads (when OBS starts). To get one right away: the source's
  Properties, **Refresh cache of current page**. What changed in each: [CHANGELOG.md](CHANGELOG.md).
- **English only**, letters a to z: "café" or "naïve" are ignored.
- **Shared chat:** viewers of the other channels in a shared chat session can guess too; only your own chat's
  commands count.
- **Words fit for a stream:** every word was reviewed. Slurs, explicit words and strong profanity are never shown;
  names of specific people, events and groups aren't game words; grim words (death, disease, violence) can be guessed,
  but the game never offers them as a hint or picks them as the secret word.
- **Privacy:** the page only connects to Twitch's chat, to read it; it never posts and needs no login. Your settings,
  the round in progress (with the guessers' names) and the leaderboard (the finders' names and counts) are kept in
  your streaming app, so a reload picks them up again; nothing is sent anywhere else.
- **The credits line** at the bottom of the panel is required by the word data's licence: please keep it visible.

## How the ranking works

- Closeness in meaning comes from ConceptNet Numberbatch word vectors.
- Only words most people know are ranked; place names and little grammar words are left out. A word outside the
  ranking can still be guessed: it gets the place it would take.
- Rarer words are nudged down, so everyday words come first.
- A secret word's own family (hero, heroic, heroism) counts as one word.
- The secret word leans gently toward its common dictionary meanings.

## Problems and ideas

Open an issue: https://github.com/SquaredCub/chatsonar/issues

To try the page on your own machine: `node serve.mjs` in this folder (Node 18 or newer, no dependencies), then
http://127.0.0.1:8140/?test=1. Any static web server works too; a plain file doesn't (the page loads its word data
with `fetch`). `node test/check.mjs` plays a scripted round on the word data and checks every step.

## Credits and licences

[CREDITS.md](CREDITS.md). Two licences, one for each part:

- **The code** (everything outside `data/`): the MIT License, [LICENSE](LICENSE).
- **The word data** (the files in `data/`): CC BY-SA 4.0, not MIT, [LICENSE-DATA](LICENSE-DATA). It's built from
  ConceptNet Numberbatch, which is CC BY-SA; what each file holds: [data/README.md](data/README.md).

Neither licence covers the name ChatSonar² or its logo.

A game by SquaredCub.
