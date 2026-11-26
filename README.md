# Network Chess

Two-player chess over your local network. One small Node server hosts the games and serves the web page; both players open it in a browser.

## Run

```bash
npm install
npm run start
```

The server prints its LAN addresses (for example `http://192.168.1.20:3000`). Both players open one of them, enter the **same room code**, and pick a seat automatically: the first to join is White, the second is Black. A third player gets "room is full".

Set `PORT` to change the port (default `3000`):

```bash
PORT=4000 npm run start
```

Developed and tested on Node 24.

## Features

- Full rules via [chess.js](https://github.com/jhlywa/chess.js): castling, en passant, promotion (with underpromotion), check, checkmate, stalemate, insufficient material.
- FIDE draw rules: automatic at fivefold repetition and the 75-move rule; claimable at threefold repetition and the 50-move rule. Players can also offer, accept and decline draws, and resign.
- **Chess clock**: the player who creates a room picks the time per side (untimed, 1, 3, 5, 10 or 15 minutes) and an increment (+0, 2, 3, 5 or 10 seconds). The clock starts after White's first move, and White's first move earns no increment. The server is authoritative: a player who runs out of time loses even if they send nothing more. If the winner on time has only a bare king, the game is a draw.
- **Play the computer**: choose easy, medium or hard and your colour (or random) in the lobby. The computer is a seat on the server, so it follows the same rules, clock and draw handling, and a reload returns you to your game. It always declines draws and accepts rematches. Hard may think for about a second per move, during which the server is busy.
- **Open rooms and spectators**: the lobby lists every room with its time control, state and number of watchers. Join a room with a free seat, or Watch any room: spectators see the live board and clocks but cannot play (up to 20 per room). Rooms are not private, so anyone on the network can see and watch them.
- Rematch with colours swapped, once both players agree.
- **Player names**: an optional "Your name" field in the lobby (up to 20 characters, remembered in this browser) replaces White/Black in the clock bars, status line, chat labels and the room list. Names stay with the seat through a rematch swap, a duplicate name in the same room is shown as "Alex (2)", and an empty name keeps the White/Black wording.
- Reconnecting: a seat is tied to a token kept in the browser, so reloading the page returns you to your seat. A newer connection for the same seat replaces the old one.
- **Chat** in every room, for both players and spectators: lines are labelled White, Black or Spectator, limited to 200 characters, and the last 50 are kept for people who join late. A short tone plays when someone else writes (the Sound button mutes it). Chat is not saved when the room is deleted, and there is no moderation.
- Move counter under the board (full-move number and half-moves played), above the move list.
- Move sounds (synthesized, no audio files) for moves, captures, check, castling and game end; a Sound button mutes them.
- Board themes: a "Board theme" menu next to Sound switches between Classic, Green, Blue-grey and High contrast; the choice is saved in this browser. Last-move, check, selected-square and legal-move markers keep their shapes in every theme.
- Last-move highlight, and each side's captured pieces shown beside its clock.
- **PGN export**: once a move exists, "Copy PGN" and "Download PGN" (players and spectators) give the game as standard PGN with Seven Tag Roster, TimeControl and Termination; unnamed seats are "?". Copy falls back to a selectable text box on plain http. Export only, no import.
- **Replay**: once a move exists, First / Previous / Next / Last buttons and the clickable move list (players and spectators) step through the game; Left, Right, Home and End work while focus is in the replay controls or move list. The server supplies the positions, the board, captured pieces and check marker show the viewed move, clicks on the board are off, live play and the clocks carry on, and "Back to live" returns. Works only while the room exists.
- Keyboard and screen-reader friendly board (each square is a labelled button).

Idle rooms are deleted after 10 minutes with nobody connected. The server also limits abuse: 200 rooms, 30 connections per address, and a browser page from another site cannot open a game connection (the Origin must match).

## Test

```bash
npm test
```

Covers the rules and clock logic directly, plus end-to-end games over WebSockets (seating, illegal moves, rematch, disconnects, flag fall).

## Layout

| Path | What |
|---|---|
| `server.js` | HTTP file server and room list (`GET /rooms`), WebSocket rooms and spectators, the `Game` class (rules, draws, clock) |
| `engine.js` | The computer opponent: alpha-beta search over chess.js |
| `public/index.html` | The whole client: lobby, board, controls, clocks |
| `test.js` | Tests |

The server keeps all state in memory, so restarting it ends every game. There are no accounts and no authentication: anyone who can reach the server can see every room and join or watch it, so run it on a network you trust.
