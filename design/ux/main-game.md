# UX Spec: LAN Chess — Lobby & Game

> **Status**: Implemented
> **Author**: user + ux-designer
> **Last Updated**: 2026-12-29
> **Journey Phase(s)**: Lobby → Playing → Review/Replay
> **Platform Target**: Desktop and mobile web (pointer, keyboard, touch; 320px+ viewport)
> **Template**: UX Spec

---

## Purpose & Player Need

One page does two jobs: get two people on the LAN (or one person vs the computer) into a game in seconds, then keep the game itself clear and playable on phone and desktop. The player arrives wanting to start a game with as few decisions as possible and, once playing, to always know whose turn it is, what just happened, and how to leave.

If the lobby is hard to parse (unlabelled selects, unclear "join or create" path), players stall before the game. If the game screen is cluttered (controls, replay, PGN, chat all flat in one column), players lose the board and the status line in the noise.

---

## Player Context on Arrival

- **Lobby**: calm, curious, possibly on a phone on the same Wi-Fi. First visit or returning; name and theme are pre-filled from localStorage. The other player may already be waiting in a listed room.
- **Game**: focused, time-pressured when clocks run. Board is the priority; status and clocks second; actions third; chat/PGN/replay are auxiliary.

Voluntary entry in both cases (URL opened directly).

---

## Navigation Position

`LAN Chess (single page)` → `Lobby` ⇄ `Game`.
No nested routes. Entry paths: direct URL, "Back to lobby" after a dropped connection, "Leave" from the game.

---

## Entry & Exit Points

| Entry Source | Trigger | Player carries this context |
|---|---|---|
| Direct URL | Open `http://<host>:<port>/` | Saved name, saved theme |
| Room list | "Join" / "Watch" button | Selected room code, spectator flag |
| Lobby form | Submit "Join or create room" or "Play the computer" | Name, room code, time, increment, opponent |

| Exit Destination | Trigger | Notes |
|---|---|---|
| Game | Successful join/game creation | Room code persisted as title; token stored for reconnect |
| Lobby | "Leave" (confirm if a game is live) / "Back to lobby" when disconnected | Live rooms are abandoned; computer room ends |
| Reconnect overlay | Connection drop | Automatic retry with backoff, clock keeps running server-side |

---

## Layout Specification

### ASCII Wireframe

Lobby (desktop):

```
LAN Chess
Chess for your local network — share a room code or play the computer.
┌─ form ──────────────────────────────────────────────┐
│ Your name (optional)     Room code                  │
│ [ Alex              ]    [ FAMILY             ]      │
│ Time per side   Increment    Opponent   [Colour]    │
│ [10 min  v]     [+0 s v]     [vs person v]           │
│ Both players enter the same code. …                  │
│ [ Join or create room / Play the computer ]          │
└──────────────────────────────────────────────────────┘
┌─ Open rooms (updates automatically) ────────────────┐
│ FAMILY  [Open seat]  Two players · 10 min · …        │
│                                    [Join] [Watch]   │
│ (empty state: "No open rooms yet …")                 │
└──────────────────────────────────────────────────────┘
```

Game (desktop two columns; ≤860px single column, board first):

```
┌ status bar (colour-coded left edge) ────────────────┐
┌ board column (max 560px) ──┐ ┌ side panel ────────┐
│ captured  ·  clock (top)   │ │ [controls…]        │
│ [ 8×8 board ]              │ │ Sound  Board theme │
│ captured  ·  clock (bot)   │ │ move count         │
└────────────────────────────┘ │ replay controls    │
                               │ move list          │
                               │ PGN actions        │
                               │ chat log + input   │
                               └────────────────────┘
```

### Layout Zones

- **Lobby**: form card (identity → settings → help → error → primary action), then open rooms card (always visible with empty state).
- **Game**: status bar full-width; board column (capture bar, board, capture bar) and side panel (controls, preferences, move/replay, PGN, chat). Mobile stacks board first, then side panel, max-width 560px centered.
- **Dialogs**: promote, resign confirm, leave confirm — native `<dialog>` with backdrop.

### Component Inventory

| Component | Zone | Content | Interactive | Pattern |
|---|---|---|---|---|
| Lobby form fields | Lobby | named inputs/selects with visible labels | yes | form |
| Primary CTA `#join-btn` | Lobby | "Join or create room" / "Play the computer" | yes | primary action |
| Colour select `#play` | Lobby | appears only vs computer | yes | conditional field |
| Error alert `#lobby-err` | Lobby | validation text, role=alert | no | inline alert |
| Room row | Rooms | code, status badge, players, clock, state, watchers, Join/Watch | yes | card/list |
| Status `#status` | Game | turn/check/offer/reconnect/result text with tone | no | status banner |
| Board `.sq` | Game | Unicode piece, coords, last/sel/target/check marks | yes | grid |
| Clocks | Game | running/low states | no | timer |
| Controls | Side | draw/takeback/resign/rematch/leave | yes | action bar |
| Prefs | Side | Sound toggle (`aria-pressed` + text), theme select | yes | preferences |
| Replay / moves | Side | step buttons, current-move highlight | yes | replay |
| Record | Side | Copy/Download PGN, status, textarea | yes | toolbar |
| Chat | Side | log with empty placeholder, input + Send | yes | log form |

### Information Hierarchy

1. Board + last move / selection / check.
2. Status banner (whose turn, check, offers, result, connection loss).
3. Clocks and running/low state.
4. Primary game actions (offer draw, takeback, resign, rematch, leave).
5. Move list / replay, PGN, chat, preferences.

---

## States & Variants

- **Lobby**: empty room list ("No open rooms yet…"), populated list with Open seat/In progress/vs computer/Finished badges, validation error, computer-opponent mode (colour field shown, CTA relabelled, room code optional → auto `SOLO…`).
- **Game**: playing (your turn = green left edge; opponent turn neutral), check (red), draw/takeback offers (attention), replay (blue), result (accent), opponent gone (warn), reconnecting (warn + "Back to lobby").
- **Spectator**: controls hidden; preferences/replay/PGN/chat remain.
- **Clocks**: normal, running (green), low (red); untimed hides clocks.
- **Theme**: classic (default), green, blue-grey, high contrast via `html[data-theme]`; persisted.
- **Viewport**: desktop 2-column > 860px; stacked ≤ 860px; compact padding and full-width identity fields ≤ 480px; no horizontal overflow at 320px.

---

## Interaction Map

- Lobby submit: validate room code (required unless vs computer), uppercase/alphanumeric, save name, connect/join.
- Selecting an opponent toggles the colour field, CTA label, and help text; inputs clear the error.
- Room list polls every 3 s; rebuild only when data changes; focus restored to the same Join/Watch button.
- Board click: select own piece → highlight legal targets → move; promotion opens `#promo`; keyboard focusable squares.
- Leave: confirm dialog mid-game; immediate return otherwise (or after game over).
- Sound toggle: updates `aria-pressed` and visible "Sound on/off" text.

---

## Data Requirements

Server-provided room summaries (`/rooms`): room, names, seats, moves, over, minutes, increment, vs, spectators. Game state over WebSocket: view (FEN, turn, clocks, captured, last move, check, result), chat, replay plies, PGN. Client persistence: `chess-name`, `chess-theme`, `chess-muted`, `chess-token-<room>`.

---

## Events Fired

No analytics. UI emits existing WebSocket actions (join/spectate/move/draw/takeback/resign/rematch/leave/chat) unchanged.

---

## Transitions & Animations

200 ms `main` max-width change between lobby and game; 150 ms button hover/border transitions; 60 ms press offset. All disabled under `prefers-reduced-motion`.

---

## Input Method Completeness Checklist

- [x] Pointer/touch: 44px+ targets for game controls, 40px+ lobby fields (44px ≤ 480px), board squares scale with viewport.
- [x] Keyboard: all controls are native buttons/inputs/selects; visible `:focus-visible` outlines; dialogs trap focus natively; board squares tabbable.
- [x] Screen reader: labels on every field, `role=status`/`alert` for status and errors, labelled board/dialog/groups, empty-state text for rooms and chat.
- [x] Gamepad: N/A (web page).

---

## Accessibility

- Contrast: themes other than classic pass contrast QA; classic marker contrast known/intentional (`production/qa/evidence/f7-themes/contrast.txt`).
- Status changes announce via `aria-live="polite"`; clocks `aria-live="off"`.
- Colour never sole signal: status text states the condition; status bar tones reinforce; sound toggle has text; room badges have text.
- Motion respects reduced-motion.

---

## Localization Considerations

All copy is English-only for the LAN hobby scope; labels are short and plain, no concatenated sentences in JS except status lines, which already use template strings. Keep number/time formats simple ("10 min", "+2 s").

---

## Acceptance Criteria

- [x] Lobby inputs have visible labels; computer mode reveals colour select, relabels CTA, allows empty room code.
- [x] Open rooms section always visible with empty state and readable Join/Watch rows; focus survives polling refresh.
- [x] Game board is the dominant element; status banner has distinct tones for turn/check/attention/review/warn/over.
- [x] Sound toggle states read "Sound on/off" with `aria-pressed`.
- [x] Leave asks for confirmation during a live game; returns to lobby otherwise.
- [x] No horizontal overflow at 320px and 360px; no console errors.
- [x] `npm test` passes.

---

## Open Questions

- Should spectators get a visible "Watching" indicator outside the status line? Deferred.
- Classic-theme marker contrast is intentionally unchanged; revisit only if the theme contract changes.
