# Kindred²

A word-guessing game for Twitch streams. There is a secret word; chat guesses, and each guess gets a rank by how
close it is in meaning to the secret word (1 is the secret word itself). The closest guesses show on stream, so chat
narrows in together.

**Status: an early version, in testing.**

## How it works

Add one page to OBS as a Browser Source of 1920 × 1080, with your channel name in its address
(`?channel=yourchannel`; the page opened with nothing after its address builds it for you). Then type `!kindred setup` in your chat: the panel lists every command and setting (the
cooldown, letting your moderators run the game, the delay before the next word, the look, the size). Only you can
change the settings, and they're remembered. The panel's size also follows Ctrl+scroll in the source's Interact
window (it stays sharp; Ctrl+0 resets). The page
reads your chat itself, inside your own OBS: nothing to install, no server, no account. Chat guesses with any
one-word message; Twitch emotes and longer messages are left alone. `!kindred start` (a new word), `!kindred hint`
and `!kindred reveal` run the rounds: you, and your moderators if you allow them (`!kindred mods on`). `?test=1`
plays without chat, typing into a box (`word` as you, `name: word` as a viewer, `mod name: word` as a moderator),
with buttons to try the looks (focus, blocks, classic, glass).
The page with no address options explains the rest. Starting values can also go in the address:
`&theme=focus|blocks|classic|glass`, `&zoom=1.5`, `&cooldown=2`, `&next=30` (seconds before the next word),
`&mods=1`, `&top=20` (only the closest 20 show), `&bg=101318` (a background instead of transparent).

To try it on your own machine, serve this folder with any static web server and open `index.html` through it
(the page loads its word data with `fetch`, which browsers refuse from a plain file).

## How the ranking works

- Closeness in meaning comes from ConceptNet Numberbatch word vectors.
- Only words most people know are ranked; people's and places' names and little grammar words are left out. A word
  outside the ranking can still be guessed: it gets the place it would take.
- Rarer words are nudged down, so everyday words come first.
- A secret word's own family (hero, heroic, heroism) counts as one word.
- The secret word leans gently toward its common dictionary meanings.

Credits and licences: [CREDITS.md](CREDITS.md). The code is under the MIT License ([LICENSE](LICENSE)); the word
data in `data/` under CC BY-SA 4.0.

A game by SquaredCub.
