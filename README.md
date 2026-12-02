# ChatSonar²

A word-guessing game for Twitch streams. There is a secret word; chat guesses, and each guess gets a rank by how
close it is in meaning to the secret word (1 is the secret word itself). The closest guesses show on stream, so chat
narrows in together.

**Status: an early version, in testing.**

## How it works

Add one page to your streaming app as a browser source of 1920 × 1080 (a Browser Source in OBS or Streamlabs, a
Browser layer in Meld, a Web Browser input in vMix), with your channel name in its address (`?channel=yourchannel`;
the page opened with nothing after its address builds it for you). To show it in several scenes, add that same source
to each (in OBS: Add Existing, or copy and paste it): a second browser source would run a second game, with another
secret word. Then type `!sonar setup` in your chat: the panel lists every command and setting (the cooldown, letting
your moderators run the game, the delay before the next word, the look, the size). Only you can change the settings,
and they're remembered. In OBS, the panel's size also follows Ctrl+scroll in the source's Interact window (it stays
sharp; Ctrl+0 resets). The page reads your chat itself, inside your own streaming app: nothing to install, no server,
no account. Chat guesses with any
one-word message; Twitch emotes, longer messages, channel point rewards' text and chat bots (Nightbot,
StreamElements, Streamlabs, Moobot, Fossabot, WizeBot, Sery_Bot, SoundAlerts) are left alone. `!sonar start` (a new word), `!sonar hint`
and `!sonar reveal` run the rounds: you, and your moderators if you allow them (`!sonar mods on`). `?test=1`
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
- Every word was reviewed for streams: slurs, explicit words and strong profanity are never shown; names of specific
  people, events and groups aren't game words; grim words (death, disease, violence) can be guessed but the game
  never offers them as a hint or picks them as the secret word.
- A secret word's own family (hero, heroic, heroism) counts as one word.
- The secret word leans gently toward its common dictionary meanings.

Credits and licences: [CREDITS.md](CREDITS.md). The code is under the MIT License ([LICENSE](LICENSE)); the word
data in `data/` under CC BY-SA 4.0.

A game by SquaredCub.
