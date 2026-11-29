# Kindred²

A word-guessing game for Twitch streams. There is a secret word; chat guesses, and each guess gets a rank by how
close it is in meaning to the secret word (1 is the secret word itself). The closest guesses show on stream, so chat
narrows in together.

**Status: in development, not playable yet.**

## How it will work

Add one page to OBS as a Browser Source, with your channel name in its address. The page reads your chat itself,
inside your own OBS: nothing to install, no server, no account to start with. You and your moderators run the
rounds from chat.

## How the ranking works

- Closeness in meaning comes from ConceptNet Numberbatch word vectors.
- Only words most people know are ranked; people's and places' names and little grammar words are left out. A word
  outside the ranking can still be guessed: it gets the place it would take.
- Rarer words are nudged down, so everyday words come first.
- A secret word's own family (hero, heroic, heroism) counts as one word.
- The secret word leans gently toward its common dictionary meanings.

Credits and licences: [CREDITS.md](CREDITS.md).

A game by SquaredCub.
