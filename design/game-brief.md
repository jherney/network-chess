# Game Brief: LAN Chess

## In your words
"LAN chess: two-player web chess over websockets" (the first commit's message; nothing else was said). Written from the built game, not from a description.

Next chapter, picked in brainstorm: "Play alone too" (a computer opponent so one person can play without a friend).

**Pitch:** Two people on the same network open one web page, enter a shared room code, and play a complete, rules-correct game of chess with a clock, or one person plays the computer. *(inferred (strong))*

**Genre:** two-player abstract strategy (chess) *(inferred (strong))*

**Controls:** Click or Tab to a piece, then click or press Enter on a highlighted square to move; a dialog picks the promotion piece. Buttons for offer draw, accept, decline, claim draw, resign and rematch; a "Play the computer" button in the lobby. *(inferred (strong))*

**Question:** Can one person start a game against the computer in one click and get a fair, enjoyable game at a strength they pick? *(guessed)*

**Hooks:** Zero setup: one `npm run start`, share a room code, play. The server is the referee: legal moves, draw rules and the clock are all enforced on it, and a refresh drops you back into your seat. The computer is a seat on the server, so it needs no extra install and no accounts. *(inferred (strong))*

**Intent:** none.

## Look and references
- Look: plain and legible on a dark page: a classic tan-and-brown board, Unicode piece glyphs with a white-piece outline, yellow selection, dots on legal targets, a red king when in check, coordinates in the corners; clocks above the board, the running one in green and red under ten seconds. *(inferred (strong))*
- References: Lichess and Chess.com (the rules, draw handling and clock); neither copied. *(guessed)*
- View: 2D · Camera: fixed top-down board, flipped so you always play from the bottom.

## First minute
You open the page, type a room code, pick a time control (or leave the default) and press Join. The status line says you are White and are waiting for an opponent. The friend opens the same address, types the same code and joins; the status turns to "Your move". You click a pawn, see the legal squares marked, click one, and the move shows on both screens with the move list updating.

## Challenge
The challenge is the other person, or the computer at the strength you pick. The pressure comes from the clock, which starts after White's first move, with flag fall ending the game on the server. A loss is a loss by checkmate, resignation or timeout; draws come by stalemate, dead position, agreement, or a claimed or automatic repetition and 50 or 75 move draw.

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
- [x] Replay: step through the moves of the current or just-finished game (buttons, clickable move list, keys), live play continues meanwhile
- [x] Computer opponent: "Play the computer" in the lobby; you choose your colour and one of three strengths (easy, medium, hard); it uses the same board, draws, resign and clock *(guessed)*
- [x] Spectators and an open-rooms list: the lobby lists every room (settings, state, who is watching) with Join for a free seat and Watch for any room; spectators see the same live board and clocks, read-only, up to 20 a room *(guessed)*
- [x] Room chat: players and spectators can talk, labelled by seat, 200 characters a line, last 50 lines kept for late joiners *(guessed)*
- [x] Move counter: the full-move number and half-moves played, shown above the move list *(guessed)*
- [x] Move sounds: a short synthesized tone for a move, capture, check, castling and the end of a game, with a Sound on/off button (remembered in the browser) *(guessed)*
- [x] Last-move highlight and captured pieces: both squares of the last move are tinted, and each side's captures are shown beside its clock, most valuable first *(guessed)*
- [x] PGN export: a "Game record" group with Copy PGN and Download PGN for players and spectators once a move exists; the server builds the PGN (seven tag roster, TimeControl, Termination), unnamed seats are "?", and Copy works over plain http *(guessed)*

## Your systems
-

## Keep
-

## Avoid
-

## Out of scope
- Accounts, ratings, matchmaking or play over the internet: it is for a trusted local network
- Hints and move analysis
- Saving games across server restarts, and PGN import (export and replay are allowed; replay works only while the room exists)
- Persistence: games live in server memory and end when the server restarts
- Pieces drawn as art: Unicode glyphs only

## Build order
1. Done: rules, rooms and reconnect over websockets, draw handling, resign and rematch, the clock with increment.
2. Done: computer opponent, a small engine written here and played as a server-side seat, so it shares the move, clock, draw and reconnect flow; three strengths.
3. Done: spectators and an open-rooms list.
4. Done: last-move highlight and captured pieces.
5. Done: move sounds.

---
**Kill condition:** none: the game is built and working; further work is optional.

**Who it's for / what they feel:** two people in the same room or on the same Wi-Fi who want a quick, fair game of chess without signing up for anything.

**Games you love / don't:** none said.
