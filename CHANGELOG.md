# What's new in ChatSonar²

What changed for streamers, newest first. Your game updates the next time its source loads (when OBS starts); to get
an update right away: the source's Properties, **Refresh cache of current page**.

## 2026-12-13

- **A leaderboard.** It counts the secret words each viewer found in your chat's games. Between rounds it shows under
  the word, with the finder's line marked; `!sonar top` shows the top 10 on its own card (you, and your moderators
  with `!sonar mods on`). A word revealed, a hint or a skipped round counts for nobody. `!sonar top reset` clears it:
  type it twice, it can't be undone.
- **The game fits its source.** It's never bigger than its Browser source: `!sonar size` and Ctrl+scroll give the size
  you ask for or the largest that fits, and say which (400% used to spill off the screen). For a smaller game, give
  the source a smaller width and height (500 by 700, say): the game fits in that box. The footer stops growing at
  150%, so a big panel is mostly guesses.
- **The welcome page** no longer takes on the look or the size last used on the test page.
- **The glass theme:** the setup card and the leaderboard now sit on a dark strip, so they read over a bright scene.

## 2026-12-02

- The first public version.
