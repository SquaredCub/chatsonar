# ChatSonar²'s word data

**Licence: these files are under the Creative Commons Attribution-ShareAlike 4.0 license (CC BY-SA 4.0),
https://creativecommons.org/licenses/by-sa/4.0/, not under the MIT License that covers the game's code.** They are
built from ConceptNet Numberbatch, which is CC BY-SA 4.0: if you share these files or data made from them, credit the
sources ([CREDITS.md](../CREDITS.md)) and share it under the same license.

## The files

Every list of words uses the positions in `words.json` (0 is its first word).

| File | What it holds |
|---|---|
| `words.json` | `words`: the game's 28,506 words, lowercase base forms (goose, run, fox). `unlisted`: the words outside the ranking (they can be guessed and get the place they would take, but are never a hint or the secret word). `nudge`: how much each word is moved down for being rare. `dim`: 300. |
| `vectors.bin` | Each word's Numberbatch vector, unit length, as 300 signed bytes (int8), in the order of `words`. |
| `scales.bin` | One 32-bit float per word: a word's bytes times its scale give back its vector. |
| `secrets.json` | The secret words: `words` (positions), `scales` (as above), `family` (each one's own family: hero, heroic, heroism, which share one place). |
| `secrets.bin` | Each secret word's anchored vector (its own vector leaned gently toward its common dictionary meanings), 300 bytes each, in the order of `secrets.json`. |
| `lemma.json` | Irregular forms and their base form (geese: goose, mice: mouse), from WordNet. |
| `blocked.json` | The words never shown, hinted or picked (positions). |

## How they're made

The vocabulary is GloVe's English words in order of frequency, kept when WordNet 3.1 knows them as base forms and
Numberbatch has a vector for them. Words most people know (by AI-generated familiarity estimates) make up the ranking;
the secret words are nouns most people know. Each secret word leans gently toward its WordNet meanings, and its
family is drawn from WordNet. Every word was then reviewed for streams: slurs, explicit words, strong profanity and
names of specific atrocities are blocked (along with LDNOOBW's list); names of specific people, events and groups
aren't game words; grim words stay guessable but out of the ranking.

The script that builds them isn't published here: it reads several gigabytes of source data and the research behind
the ranking.
