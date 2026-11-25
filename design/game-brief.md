# Game Brief: LAN Chess

## In your words
"LAN chess: two-player web chess over websockets" (the first commit's message; nothing else was said). Written from the built game, not from a description.

**Pitch:** Two people on the same network open one web page, enter a shared room code, and play a complete, rules-correct game of chess with a clock. *(inferred (strong))*

**Genre:** two-player abstract strategy (chess) *(inferred (strong))*

**Controls:** Click or Tab to a piece, then click or press Enter on a highlighted square to move; a dialog picks the promotion piece. Buttons for offer draw, accept, decline, claim draw, resign and rematch. *(inferred (strong))*

**Question:** Can two people on one network start and finish a real game in under a minute, with no accounts or install? *(guessed)*

**Hooks:** Zero setup: one `npm run start`, share a room code, play. The server is the referee: legal moves, draw rules and the clock are all enforced on it, and a refresh drops you back into your seat. *(inferred (strong))*

**Intent:** none.

## Look and references
- Look: plain and legible on a dark page: a classic tan-and-brown board, Unicode piece glyphs with a white-piece outline, yellow selection, dots on legal targets, a red king when in check, coordinates in the corners; clocks above the board, the running one in green and red under ten seconds. *(inferred (strong))*
- References: Lichess and Chess.com (the rules, draw handling and clock); neither copied. *(guessed)*
- View: 2D · Camera: fixed top-down board, flipped so you always play from the bottom.

## First minute
You open the page, type a room code, pick a time control (or leave the default) and press Join. The status line says you are White and are waiting for an opponent. The friend opens the same address, types the same code and joins; the status turns to "Your move". You click a pawn, see the legal squares marked, click one, and the move shows on both screens with the move list updating.

## Challenge
There is no AI: the challenge is the other person. The pressure comes from the clock, which starts after White's first move, with flag fall ending the game on the server. A loss is a loss by checkmate, resignation or timeout; draws come by stalemate, dead position, agreement, or a claimed or automatic repetition and 50 or 75 move draw.

## Core loop
- Take turns moving; the server accepts only legal moves for the side to move.
- Watch the board, the move list and your clock.
- When the game ends, rematch with colours swapped and play again.

## Goal & fail state
- Checkmate the opponent, or win when their time runs out or they resign. A game also ends in a draw by the FIDE rules the server enforces.
- A dropped connection does not end the game: the player can reload and take their seat back.

## Features
- [x] Full legal chess (castling, en passant, promotion with underpromotion, check, mate, stalemate, insufficient material)
- [x] Draw offers, claimable threefold repetition and 50-move draw, automatic fivefold and 75-move draw
- [x] Resign, and rematch with colours swapped
- [x] Rooms by code, two seats, reconnect to your seat after a reload
- [x] Server-authoritative chess clock with 0/1/3/5/10/15 minutes and a 0/2/3/5/10 second increment
- [x] Keyboard and screen-reader friendly board
- [ ] Spectators and a list of open rooms

## Your systems
-

## Keep
-

## Avoid
-

## Out of scope
- Accounts, ratings, matchmaking or play over the internet: it is for a trusted local network
- A computer opponent or hints
- Saved or replayable games, PGN export
- Persistence: games live in server memory and end when the server restarts
- Pieces drawn as art: Unicode glyphs only

## Build order
1. Done: rules, rooms and reconnect over websockets, draw handling, resign and rematch, the clock with increment.
2. Next, if wanted: spectators and an open-rooms list; then move highlights, captured pieces and sound.

---
**Kill condition:** none: the game is built and working; further work is optional.

**Who it's for / what they feel:** two people in the same room or on the same Wi-Fi who want a quick, fair game of chess without signing up for anything.

**Games you love / don't:** none said.
