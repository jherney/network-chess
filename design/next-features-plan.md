# Network Chess: next features plan

> Status (2026-11-25): F1, F5, F6 and F7 are shipped (PRs #11 to #14). F2, F3, F4 and F8 are not started and wait for the owner's answers in section 4. The test suite now runs in about 19 s.

Basis: README.md and design/game-brief.md (read). Agent types are chosen from the
list the owner gave; I did not scan agent definition files, so fit is by name only.
Constraints kept: no accounts, no database, no bundler, ws + chess.js only,
trusted LAN, in-memory rooms. Sizes are my estimates, not measurements.
Note: the brief's "Out of scope" lists "saved or replayable games, PGN export".
Items 4 and 8 reverse that; see open questions.

## 1. Candidate features

### F1. Close the known test gaps (S/M)
- Value: turns the five listed unknowns into tested behaviour before more is built.
- Files: test.js, public/index.html (small fixes only), maybe a new tests/ note.
- Risks: a manual screen-reader and phone pass cannot be fully automated; fixes may
  expose layout bugs. Keep fixes minimal.
- Acceptance:
  - Esc closes the promotion dialog without moving; the pawn stays selected, and a test proves it.
  - Chat plus board plus clocks fit a 360 px wide viewport with no horizontal scroll (screenshot kept).
  - Computer retry path (engine error or timeout) has a test; the game does not hang.
  - Short written screen-reader checklist run once in Orca/Firefox, results recorded.

### F2. Engine worker pool (M)
- Value: several hard games at once no longer queue behind one worker.
- Files: engine.js, engine-worker.js, server.js (worker spawn/dispatch only), test.js.
- Risks: CPU oversubscription on a small home server; worker crash handling; must
  interact correctly with F1's retry path. Pool size must be capped.
- Acceptance:
  - Pool of N workers (default min(cpus-1, 4), env override); requests go to a free worker, else queue FIFO.
  - Test: 3 simultaneous hard games finish moves in about the time of ceil(3/N) searches.
  - A crashed worker is replaced and the pending move is retried once.
  - Idle rooms deleted still cancel their pending searches.

### F3. Player names and lobby polish (M)
- Value: "Alice vs Bob" instead of White/Black; a lobby that is easier to scan.
- Files: server.js (join message, room list, chat labels), public/index.html, test.js, README.md.
- Risks: name spoofing (acceptable on a trusted LAN, but escape output to avoid HTML
  injection); room list payload grows; chat labels change.
- Acceptance:
  - Optional name, max 20 chars, stored in localStorage, escaped on render; default stays White/Black.
  - Lobby shows names, seat state and time control; sorts waiting rooms first.
  - Chat lines show the name plus seat colour; spectators show as "Name (watching)".
  - Server trims and length-limits names; tests cover empty, long and markup names.

### F4. PGN export (and optional import to view) (S for export, M with import)
- Value: save or share a finished game and open it in any chess tool, without a server store.
- Files: public/index.html (export built client-side from the move list); server.js only
  if SAN history or headers (names, result, time control) are not already sent; test.js.
- Risks: reverses a brief "out of scope" line; import parsing is where bugs live, so
  keep import view-only and use chess.js loadPgn on the client... but the client has
  no chess.js (ws + chess.js are server-side). Import therefore needs a server round
  trip or a vendored file; defer import unless the owner wants it.
- Acceptance:
  - "Copy PGN" and "Download .pgn" buttons work during and after a game, for players and spectators.
  - Output has Seven Tag Roster headers, correct Result, SAN movetext; chess.js can re-load it (test).
  - Computer games name the opponent "Computer (hard)".

### F5. Takebacks by agreement (M)
- Value: friendly games between family and friends tolerate a mis-click.
- Files: server.js (Game class: undo stack, request/accept/decline), public/index.html, test.js.
- Risks: clock handling (restore the time at the undone move, no increment games);
  interaction with draw offers and repetition counts; abuse by spamming requests.
  Computer games: auto-accept or disallow (owner decides).
- Acceptance:
  - Player requests a takeback of their last move; the opponent accepts or declines; one pending request at a time.
  - Accepted: position, side to move, captured list and move counter revert; clock returns to its value before that move.
  - Not offered when the game is over or no move has been made; limit of 3 declined requests per game.
  - Tests cover timed and untimed games, and takeback just after a check.

### F6. Reconnect UX (S/M)
- Value: a flaky Wi-Fi drop or phone sleep is visible and recovers by itself.
- Files: public/index.html (auto-reconnect with backoff, banners), server.js (opponent
  connection state broadcast), test.js.
- Risks: duplicate-connection replacement races; clock keeps running while someone is
  away (existing behaviour, keep and say so in the UI).
- Acceptance:
  - Client shows "Reconnecting..." and retries with backoff (1s to 10s) without a page reload.
  - Other seats see "Opponent disconnected" and "Opponent is back".
  - After reconnect the board, clocks and chat match the server state exactly (test with a forced socket close).

### F7. Board themes and piece styles (S)
- Value: comfort and readability: higher-contrast and colour-blind-safe boards, bigger glyphs.
- Files: public/index.html only (CSS variables, localStorage), README.md.
- Risks: keeping contrast ratios passing in every theme; the brief says Unicode glyphs
  only, so "piece sets" means font and outline choices, not art.
- Acceptance:
  - At least 4 themes (classic, green, blue-grey, high contrast); selection saved per browser, local only.
  - Check, last-move, selection and legal-target markers stay distinguishable in each theme (screenshots kept).
  - Text and marker contrast at least 4.5:1 or 3:1 for non-text, noted per theme.

### F8. Finished-game replay (step-through) (M)
- Value: review the game you just played, move by move, at the table.
- Files: public/index.html (client-only, from the move list already received); test.js if the server must send FEN history.
- Risks: reverses a brief "out of scope" line; must not let a viewer move pieces
  while stepping; live games must stay interruptible (jump to live).
- Acceptance:
  - Controls and keys (Left/Right/Home/End) step through the move list; clicking a move jumps there.
  - Board, last-move highlight and captured pieces reflect the viewed position; move input disabled while reviewing.
  - During a live game, "Back to live" is always visible; screen reader announces the move being viewed.
  - No server persistence: replay works only while the page holds the game (or the room exists).

## 2. Recommended order

1. F1 first: it fixes the baseline and its computer-retry test is needed by F2.
2. Then two lanes in parallel, because they touch different files:
   - Lane A (server engine files): F2 (engine.js, engine-worker.js, small server.js hook).
   - Lane B (client-only): F7, then F4 export, then F8, all index.html, so run them one after another.
   Lane A and B overlap only if F4 needs server.js changes; check that first and keep any
   server edit tiny and merged before Lane C.
3. Lane C (touch both server.js and index.html, run strictly one at a time): F6, then F3, then F5.
   Reasons: F6 touches connection state that F3 and F5 build on; F3 changes message
   shapes before F5 adds new ones; F5 is the riskiest (clock and rules) so it goes last
   with the most stable base.
4. F4 import is deferred unless the owner asks (see open questions).
Do not run two items on index.html or server.js at the same time; the single-file client
makes merge conflicts likely.

## 3. Builders and reviewers

| Item | Builder | Reviewer |
|---|---|---|
| F1 test gaps | qa-expert (plan, manual passes), test-automator (tests) | code-reviewer |
| F2 worker pool | node-specialist | surgeon-reviewer (small diff check), code-reviewer |
| F3 names, lobby | frontend-developer | security-engineer (escaping, limits), ui-designer |
| F4 PGN export | frontend-developer | code-reviewer, technical-writer (README) |
| F5 takebacks | websocket-engineer | surgeon-reviewer (clock/rules diff), test-automator |
| F6 reconnect UX | websocket-engineer | qa-expert, code-reviewer |
| F7 themes | ui-designer | frontend-developer (contrast and CSS check) |
| F8 replay | frontend-developer | qa-expert (keyboard and screen reader), ui-designer |
Also: technical-writer updates README.md and design/game-brief.md after each item ships;
security-engineer does one final pass over message validation after F3 and F5.

## 4. Open questions for the owner

1. May PGN export (F4) and replay (F8) go ahead, given the brief lists both as out of scope?
2. Should PGN import exist? It needs a server round trip or a vendored chess.js in public/ (breaks "ws + chess.js only"?).
3. Takebacks in computer games: auto-accept, or not offered?
4. Names: free text, or must they be unique in a room? Is a duplicate name a problem?
5. Should a disconnect give a grace period or stay as now (clock keeps running)?
6. Worker pool default size, and a cap on concurrent computer games per server?
7. Who does the real screen-reader pass (which reader and browser), and is a phone available to test on?
8. Is a short-term goal "polish only" (F1, F6, F7) or "new play features" (F3, F5)? That sets the order.
