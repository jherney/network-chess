# Screen-reader checklist (Orca + Firefox, Fedora)

**STATUS: NOT RUN.** Nobody has performed these steps with a screen reader. All result boxes are empty. Fill in the date, versions and each result.

Setup: start `node server.js` (default port, see server.js), open the page in Firefox, turn Orca on (Super+Alt+S). Use a second browser window as the opponent.

Date: ____  Orca: ____  Firefox: ____  Tester: ____

| # | Step | Expected | Result (pass/fail + notes) |
|---|------|----------|----------------------------|
| 1 | Land on the lobby | Room code field is focused and announced with its help text | [ ] |
| 2 | Type a room code, press Enter | Game screen shows; status (for example "Your move (White)") is announced | [ ] |
| 3 | Opponent joins in the second window | Status change is announced without moving focus | [ ] |
| 4 | Tab to the board | Focus lands on one square; Orca reads labels like "e2, white pawn" | [ ] |
| 5 | Arrow keys move between squares | Each square is read with its piece and state | [ ] |
| 6 | Enter on own pawn, arrow to target, Enter | Selected square read as "selected", target as "legal move"; move is made and status updates | [ ] |
| 7 | Opponent moves | New move and whose turn it is are announced | [ ] |
| 8 | Reach a promotion (1.h4 g5 2.hxg5 h6 3.gxh6 Nf6 4.h7 Rg8), select h7, Enter on g8 | Promotion dialog announced; focus on Queen; Queen/Rook/Bishop/Knight read by name | [ ] |
| 9 | Press Esc in the promotion dialog | Dialog closes, no move made, pawn still selected, focus returns to the board | [ ] |
| 10 | Choose a piece with Enter | Move is made, promoted piece is read | [ ] |
| 11 | Activate Resign | Confirm dialog announced, buttons named, Esc cancels, confirming ends the game and the result is announced | [ ] |
| 12 | Tab to the chat input, type, Enter | Input is named ("Chat message"); sent and received messages are announced via the chat log | [ ] |
| 13 | Read the clocks | Both clocks readable on demand; they do not announce every second | [ ] |
| 14 | Game over | Result announced; rematch controls reachable by Tab | [ ] |
