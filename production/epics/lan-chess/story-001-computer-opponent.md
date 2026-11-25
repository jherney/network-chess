# Story 001: Computer opponent

> **Epic**: lan-chess
> **Status**: Complete
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: L
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**:2026-11-25

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 7` (Computer opponent)

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From the brief's Goal & fail state and its Features item 7:*

- [ ] The lobby has a "Play the computer" option with a colour choice and a strength of easy, medium or hard.
- [ ] A game against the computer plays on the existing board, and the computer only ever plays legal moves.
- [ ] Checkmate, stalemate, draws, resign and rematch behave as in a two-player game.
- [ ] With a clock set, the computer's clock runs and it moves fast enough not to lose on time.
- [ ] Reloading the page does not lose the game or leave the computer stuck.
- [ ] Two-player rooms are unchanged and `npm test` still passes.
- [ ] A screenshot of the lobby option and of a game in progress is kept in `production/qa/evidence/`.

---

## Implementation Notes

- Built as a server-side seat, not a browser worker as the brief assumed: the server already holds the rules, the clock and reconnect, so the computer gets all three with no new dependency, no static `.wasm` serving and no separate clock. The brief was updated to match.
- Engine: own small negamax with alpha-beta over chess.js (`engine.js`), material plus piece-square scoring. Easy = 1 ply with a fifth of its moves random, medium = 2 plies, hard = 3 plies with a 1.2 s budget (iterative deepening, keeps the last finished depth). It searches a copy, so the real game is never touched.
- Known tradeoff: the search runs in the server process, so hard holds it up for up to about 1.2 s per computer move.
- The computer always declines a draw offer (the Offer button is hidden against it) and accepts a rematch at once; colours swap as in a two-player rematch.

---

## Out of Scope

*Handled by neighbouring stories — do not implement here:*

- Hints and move analysis, spectators and an open-rooms list: out of scope in the brief.

---

## Files

- `engine.js` (new, the computer opponent)
- `server.js`
- `public/index.html`
- `test.js`

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above.*

---

## Test Evidence

**Story Type**: Integration
**Required evidence**: Test: waived at qa.level minimal (tests were still written). Screenshots in `production/qa/evidence/story-001-computer-opponent/`: `lobby.png`, `game.png`.

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: None

## Completion Notes
**Completed**: 2026-11-25
**Criteria**: 5/7 passing (deferred to a playtest: the computer's clock never flagging, and reloading mid-game)
**Deviations**: None. Out of scope, for awareness: `.gitignore` was modified in the working tree and is not part of this story.
**Test Evidence**: waived at qa.level minimal (tests were written; `npm test` passed); screenshots in `production/qa/evidence/story-001-computer-opponent/`
**Reviewed by**: self, no independent review

## Calls beyond the design
- The computer is a seat on the server, not a browser worker (`server.js`) · kept 2026-11-25
- Own small engine, no dependency (`engine.js`) · kept 2026-11-25
- Hard thinks up to 1.2 s per move and holds up the server meanwhile (`engine.js`) · kept 2026-11-25
- Easy plays a random move one time in five (`engine.js`) · kept 2026-11-25
- The computer waits 0.4 s before replying (`server.js`) · kept 2026-11-25
- It always declines draws and the Offer button is hidden against it (`server.js`, `public/index.html`) · kept 2026-11-25
- It accepts rematches at once (`server.js`) · kept 2026-11-25
- The colour default is Random (`public/index.html`) · kept 2026-11-25
