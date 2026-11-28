import assert from 'node:assert/strict';
assert.equal(1, 2, "deliberate failure to test the ruleset");
import { WebSocket } from 'ws';
import { createServer, Game } from './server.js';

// Rules-level checks on the Game class
const play = (g, moves) => { for (const [f, t, p] of moves) { const c = g.chess.turn(); assert.equal(g.move(c, { from: f, to: t, promotion: p }), null, `${f}${t}`); } };
let g = new Game();
assert.equal(g.move('b', { from: 'e7', to: 'e5' }), 'not your turn');
assert.equal(g.move('w', { from: 'e2', to: 'e5' }), 'illegal move');
play(g, [['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']]);
assert.deepEqual(g.result, { winner: 'b', reason: 'checkmate' }); // fool's mate

// Last move and captures are reported in the view, including an en passant capture
g = new Game();
assert.deepEqual(g.view('w').last, null); assert.deepEqual(g.view('w').captured, { w: [], b: [] });
play(g, [['e2','e4'],['d7','d5'],['e4','d5'],['d8','d5']]);
assert.deepEqual(g.view('b').last, { from: 'd8', to: 'd5' });
assert.deepEqual(g.view(null).captured, { w: ['p'], b: ['p'] });
g = new Game(); play(g, [['e2','e4'],['a7','a6'],['e4','e5'],['d7','d5'],['e5','d6']]); // en passant takes a pawn
assert.deepEqual(g.view('w').captured, { w: ['p'], b: [] });

g = new Game(); // castling both sides + en passant
play(g, [['e2','e4'],['a7','a6'],['e4','e5'],['d7','d5'],['e5','d6']]); // en passant
assert.equal(g.chess.get('d5'), undefined);
g = new Game();
play(g, [['g1','f3'],['g8','f6'],['e2','e4'],['e7','e5'],['f1','c4'],['f8','c5'],['e1','g1']]);
assert.equal(g.chess.get('f1').type, 'r');

g = new Game(); // promotion needs a piece choice; underpromotion allowed
g.chess.load('8/P6k/8/8/8/8/8/K7 w - - 0 1');
assert.equal(g.move('w', { from: 'a7', to: 'a8' }), 'illegal move');
assert.equal(g.move('w', { from: 'a7', to: 'a8', promotion: 'n' }), null);

g = new Game(); g.chess.load('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'); // stalemate
g.result = g.autoEnd(); assert.equal(g.result.reason, 'stalemate');

g = new Game(); // threefold repetition is claimable, not automatic
play(g, [['g1','f3'],['g8','f6'],['f3','g1'],['f6','g8'],['g1','f3'],['g8','f6'],['f3','g1'],['f6','g8']]);
assert.equal(g.result, null); assert.ok(g.claimable('w')); assert.ok(!g.claimable('b')); assert.ok(!g.claimable(null));
assert.equal(g.view('w').claimable, true); assert.equal(g.view('b').claimable, false); assert.equal(g.view(null).claimable, false);
assert.equal(g.act('b', 'claim'), 'you can claim a draw only on your move'); assert.equal(g.result, null);
assert.equal(g.act('w', 'claim'), null); assert.equal(g.result.winner, null);
assert.equal(new Game().act('w', 'claim'), 'no claimable draw');

// Clock: starts after White's first move, flag fall loses, bare-king winner draws, rematch resets it
let t = 0; const now = () => t;
g = new Game(1, now);
assert.deepEqual(g.view('w').clock, { w: 60000, b: 60000, running: null });
t = 5000; play(g, [['e2','e4']]); // White's clock never ran
t = 8000; assert.deepEqual(g.view('b').clock, { w: 60000, b: 57000, running: 'b' });
play(g, [['e7','e5']]); t = 10000;
assert.deepEqual(g.remaining(), { w: 58000, b: 57000 });
t = 70000; assert.equal(g.move('w', { from: 'g1', to: 'f3' }), 'not your turn'); // flagged mid-move
assert.deepEqual(g.result, { winner: 'b', reason: 'timeout' });
assert.equal(g.view('w').clock.running, null);
g = new Game(1, now); t = 0; play(g, [['e2','e4']]); g.chess.load('k7/8/8/8/8/8/8/K7 b - - 0 1'); t = 61000; // black flags, White has bare king
assert.ok(g.expire()); assert.equal(g.result.winner, null);
assert.equal(new Game(0).view('w').clock, null);
g = new Game(1, now, 3); t = 0; // increment: none for White's first move, +3 s after each later move
play(g, [['e2','e4']]); assert.equal(g.time.w, 60000);
t = 4000; play(g, [['e7','e5']]); assert.equal(g.time.b, 59000); // 60 - 4 + 3
t = 6000; play(g, [['g1','f3']]); assert.equal(g.time.w, 61000); // White's clock ran 4000 to 6000: 60 - 2 + 3


// Computer opponent: legal moves at every level, finds mate in one, wins material, declines draws, accepts rematch
import { chooseMove } from './engine.js';
import { Chess } from 'chess.js';
for (const level of ['easy', 'medium', 'hard']) {
  const ch = new Chess();
  for (let i = 0; i < (level === 'hard' ? 3 : 12) && !ch.isGameOver(); i++) { // hard thinks about a second per move: three plies prove legality
    const m = chooseMove(ch, level);
    assert.ok(ch.moves({ verbose: true }).some(x => x.from === m.from && x.to === m.to), `${level} played an illegal move`);
    ch.move(m);
  }
}
// Takebacks by agreement: rules level with the injectable clock
{
  const mv = (g, f, t) => assert.equal(g.move(g.chess.turn(), { from: f, to: t }), null, `${f}${t}`);
  const ask = (g, who, ans = 'tbaccept') => { assert.equal(g.act(who, 'takeback'), null); return g.act(who === 'w' ? 'b' : 'w', ans); };
  let g = new Game();
  assert.equal(g.act('w', 'takeback'), 'you have no move to take back');
  mv(g, 'e2', 'e4');
  assert.equal(g.act('b', 'takeback'), 'you have no move to take back'); // Black has not moved yet
  assert.equal(g.act('w', 'tbaccept'), 'no takeback to answer');
  g.drawOffer = 'b';
  assert.equal(g.act('w', 'takeback'), null);
  assert.equal(g.view('b').takeback.pending, 'w'); assert.equal(g.view('w').takeback.can, false);
  assert.equal(g.act('w', 'takeback'), 'a takeback is already requested');
  assert.equal(g.act('w', 'tbaccept'), 'no takeback to answer'); // you cannot accept your own request
  assert.equal(g.act('b', 'tbaccept'), null);
  assert.equal(g.chess.history().length, 0); assert.equal(g.chess.turn(), 'w');
  assert.equal(g.drawOffer, null); assert.equal(g.takeback, null);
  assert.deepEqual(g.trail(), { last: null, captured: { w: [], b: [] } });
  // two plies: the reply and the requester's move go; captures and last-move highlight revert
  g = new Game(); mv(g, 'e2', 'e4'); mv(g, 'd7', 'd5'); mv(g, 'e4', 'd5'); mv(g, 'd8', 'd5');
  assert.equal(ask(g, 'w'), null);
  assert.deepEqual(g.chess.history(), ['e4', 'd5']); assert.equal(g.chess.turn(), 'w');
  assert.deepEqual(g.trail(), { last: { from: 'd7', to: 'd5' }, captured: { w: [], b: [] } });
  // a move by the opponent while a request is pending voids it
  g = new Game(); mv(g, 'e2', 'e4'); assert.equal(g.act('w', 'takeback'), null); mv(g, 'e7', 'e5');
  assert.equal(g.takeback, null); assert.equal(g.act('b', 'tbaccept'), 'no takeback to answer');
  // takeback just after a check
  g = new Game(); mv(g, 'e2', 'e4'); mv(g, 'f7', 'f6'); mv(g, 'd1', 'h5');
  assert.equal(g.view('b').check, true);
  assert.equal(ask(g, 'w'), null);
  assert.equal(g.chess.inCheck(), false); assert.equal(g.view('w').check, false); assert.deepEqual(g.chess.history(), ['e4', 'f6']);
  assert.deepEqual(g.view('w').last, { from: 'f7', to: 'f6' });
  // decline, and at most 3 declined requests
  g = new Game(); mv(g, 'e2', 'e4');
  for (let i = 0; i < 3; i++) {
    assert.equal(g.view('w').takeback.left.w, 3 - i);
    assert.equal(ask(g, 'w', 'tbdecline'), null); assert.equal(g.takeback, null); assert.equal(g.chess.history().length, 1);
  }
  assert.equal(g.act('w', 'takeback'), 'takeback limit reached (3 declined)'); assert.equal(g.view('w').takeback.can, false);
  assert.equal(g.view('w').takeback.left.w, 0); assert.equal(g.view('b').takeback.left.b, 3);
  // game over, spectators
  assert.equal(g.act('w', 'resign'), null); assert.equal(g.act('b', 'takeback'), 'game over');
  assert.equal(g.act(null, 'takeback'), 'game over');
  g = new Game(); mv(g, 'e2', 'e4'); assert.equal(g.act(null, 'takeback'), 'spectators cannot play'); assert.equal(g.act(null, 'tbaccept'), 'spectators cannot play');
  // rematch clears everything
  g = new Game(); mv(g, 'e2', 'e4'); g.act('w', 'takeback'); g.act('b', 'tbdecline'); g.act('w', 'takeback');
  g.act('b', 'resign'); g.rematch('w'); assert.equal(g.rematch('b'), true);
  assert.equal(g.takeback, null); assert.deepEqual(g.tbDeclined, { w: 0, b: 0 }); assert.equal(g.snaps.length, 0);
  assert.equal(g.view('w').takeback.left.w, 3);
  // timed with increment: clock values come back exactly, increment included
  let t = 0; const now = () => t;
  g = new Game(1, now, 2);
  t = 3000; mv(g, 'e2', 'e4'); // White's first move: clock starts, no increment
  assert.equal(g.view('w').clock.running, 'b');
  t = 5000; mv(g, 'e7', 'e5'); t = 8000; mv(g, 'g1', 'f3'); // White 60000 - 3000 + 2000, Black untouched
  assert.deepEqual(g.remaining(), { w: 59000, b: 60000 });
  t = 10000; assert.equal(ask(g, 'w'), null); // one ply: Nf3 goes, White's clock is back to 57000 and runs again
  assert.deepEqual(g.remaining(), { w: 57000, b: 60000 }); assert.equal(g.view('w').clock.running, 'w');
  t = 12000; assert.deepEqual(g.remaining(), { w: 55000, b: 60000 }); // keeps ticking for White
  t = 12000; mv(g, 'g1', 'f3'); assert.deepEqual(g.remaining(), { w: 57000, b: 60000 }); // 55000 + 2000 increment
  t = 13000; mv(g, 'b8', 'c6'); assert.deepEqual(g.remaining(), { w: 57000, b: 61000 }); // 60000 - 1000 + 2000
  t = 15000; assert.equal(ask(g, 'w'), null); // two plies: Nc6 and Nf3 go
  assert.equal(g.chess.history().length, 2); assert.deepEqual(g.remaining(), { w: 55000, b: 60000 }); // the values before the second Nf3
  t = 16000; assert.deepEqual(g.remaining(), { w: 54000, b: 60000 });
  // undoing White's very first move stops the clock at full time
  g = new Game(1, now, 2); t = 3000; mv(g, 'e2', 'e4');
  assert.equal(ask(g, 'w'), null);
  assert.equal(g.since, null); assert.equal(g.view('w').clock.running, null); assert.deepEqual(g.remaining(), { w: 60000, b: 60000 });
  t = 9000; assert.deepEqual(g.remaining(), { w: 60000, b: 60000 }); // still not started
  mv(g, 'd2', 'd4'); t = 10000; assert.deepEqual(g.remaining(), { w: 60000, b: 59000 }); // clock started again, no increment for the first move
  // computer seat: instant, no approval, same plies rule
  g = new Game(); g.addComputer('b', 'easy'); mv(g, 'e2', 'e4');
  assert.equal(g.act('w', 'takeback'), null); assert.equal(g.chess.history().length, 0); assert.equal(g.takeback, null);
  mv(g, 'e2', 'e4'); mv(g, 'e7', 'e5'); // computer replied
  assert.equal(g.act('w', 'takeback'), null); assert.equal(g.chess.history().length, 0);
  g = new Game(); g.addComputer('w', 'easy'); mv(g, 'e2', 'e4'); mv(g, 'e7', 'e5');
  assert.equal(g.act('b', 'takeback'), null); assert.deepEqual(g.chess.history(), ['e4']); // White (computer) is to move: one ply
  assert.equal(g.act('b', 'takeback'), 'you have no move to take back');
  // takeback against the computer does not refund the clock; the increment is not farmed
  g = new Game(1, now, 2); g.addComputer('b', 'easy'); g.players.w = 'h';
  t = 0; mv(g, 'e2', 'e4'); t = 1000; mv(g, 'e7', 'e5'); // b: 60000 - 1000 + 2000 = 61000
  t = 31000; mv(g, 'g1', 'f3'); // w: 60000 - 30000 + 2000 = 32000
  t = 32000; mv(g, 'b8', 'c6'); // b: 61000 - 1000 + 2000 = 62000
  t = 33000; assert.equal(g.act('w', 'takeback'), null); assert.deepEqual(g.chess.history(), ['e4', 'e5']);
  assert.deepEqual(g.remaining(), { w: 29000, b: 60000 }); // (32000 - 1000 running) - 2000 increment; 62000 - 2000
  t = 34000; mv(g, 'g1', 'f3'); assert.equal(g.time.w, 30000); // 29000 - 1000 + 2000: the replay earns the increment once
  // one ply while the computer is still thinking: White's first move undone, the clock stops, Black stays charged
  g = new Game(1, now, 2); g.addComputer('b', 'easy'); g.players.w = 'h';
  t = 0; mv(g, 'e2', 'e4'); t = 10000; assert.equal(g.act('w', 'takeback'), null);
  assert.equal(g.since, null); assert.deepEqual(g.remaining(), { w: 60000, b: 50000 });
}
const mate = new Chess('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'); // Ra8#
for (const level of ['medium', 'hard']) assert.equal(chooseMove(mate, level).to, 'a8');
const free = new Chess('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1'); // Rxd5 wins the queen
assert.equal(chooseMove(free, 'hard').to, 'd5');
assert.equal(chooseMove(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), null); // stalemate: no move

g = new Game(); g.addComputer('b', 'medium');
assert.equal(g.view('w').vs, 'medium'); assert.equal(g.seat('tok'), 'w'); assert.equal(g.seat('other'), null); // computer holds Black
assert.equal(g.computerMove(), false); // White to move
play(g, [['e2','e4']]); assert.ok(g.computerToMove()); assert.ok(g.computerMove()); assert.equal(g.chess.turn(), 'w');
assert.equal(g.act('w', 'offer'), 'the computer declines a draw'); assert.equal(g.drawOffer, null);
g.act('w', 'resign'); assert.equal(g.rematch('w'), true); // computer accepts at once
assert.equal(g.computer.color, 'w'); assert.equal(g.players.w, 'computer'); assert.equal(g.players.b, 'tok'); assert.ok(g.computerToMove());

// End-to-end over websockets
const server = createServer({ roomIdleMs: 50, heartbeatMs: 100 });
await new Promise(r => server.listen(0, r));
const url = `ws://localhost:${server.address().port}`;
const client = () => new Promise(res => {
  const ws = new WebSocket(url); const q = []; let wait;
  ws.on('message', d => { const m = JSON.parse(d); wait ? (wait(m), wait = null) : q.push(m); });
  ws.next = () => new Promise(r => q.length ? r(q.shift()) : (wait = r));
  ws.on('open', () => res(ws));
});
const until = async (ws, pred) => { for (;;) { const m = await ws.next(); if (pred(m)) return m; } };
const a = await client(), b = await client(), c = await client();
a.send(JSON.stringify({ type: 'join', room: 'x1' }));
assert.equal((await a.next()).color, 'w'); await a.next();
b.send(JSON.stringify({ type: 'join', room: 'x1' }));
assert.equal((await b.next()).color, 'b'); await b.next(); await a.next();
c.send(JSON.stringify({ type: 'join', room: 'x1' }));
assert.equal((await c.next()).message, 'room is full');
a.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
const sa = await a.next(), sb = await b.next();
assert.equal(sb.turn, 'b'); assert.equal(sb.legal.length, 20); assert.equal(sa.legal.length, 0);
b.send(JSON.stringify({ type: 'move', from: 'e7', to: 'e4' }));
assert.equal((await b.next()).message, 'illegal move');
// double join on one socket is rejected
a.send(JSON.stringify({ type: 'join', room: 'other' }));
assert.equal((await until(a, m => m.type === 'error')).message, 'already joined');

// K+N vs K is a dead position (mate impossible even with cooperation): chess.js ends it
g = new Game(); g.chess.load('8/8/8/8/8/2k5/8/K1N5 w - - 0 1');
assert.equal(g.autoEnd().reason, 'insufficient material');

// rematch needs both players and swaps colours
g = new Game(); g.players = { w: 'A', b: 'B' }; g.online = { w: true, b: true };
assert.equal(g.rematch('w'), false); // game not over yet
g.act('w', 'resign');
assert.equal(g.rematch('w'), false); assert.deepEqual(g.view('b').rematch, ['w']);
assert.equal(g.rematch('b'), true);
assert.deepEqual(g.players, { w: 'B', b: 'A' }); assert.equal(g.result, null);

// a computer room: human plays White, the server answers with its own move
const ca = await client();
ca.send(JSON.stringify({ type: 'join', room: 'cpu1', vs: 'easy', play: 'w' }));
assert.equal((await until(ca, m => m.type === 'joined')).color, 'w');
const first = await until(ca, m => m.type === 'state'); assert.equal(first.opponent, true); assert.equal(first.vs, 'easy');
ca.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
const reply = await until(ca, m => m.type === 'state' && m.history.length === 2); assert.equal(reply.turn, 'w');
const hum = await client(); hum.send(JSON.stringify({ type: 'join', room: 'cpu1' }));
assert.equal((await until(hum, m => m.type === 'error')).message, 'room is full'); hum.close();
ca.send(JSON.stringify({ type: 'join', room: 'cpu2', vs: 'constructor' })); // not a real level: ignored in an existing join
const cb = await client(); cb.send(JSON.stringify({ type: 'join', room: 'cpu3', vs: 'toString' }));
assert.equal((await until(cb, m => m.type === 'state')).vs, null); cb.close();
// computer plays White first when the human takes Black
const cw = await client(); cw.send(JSON.stringify({ type: 'join', room: 'cpu4', vs: 'easy', play: 'b' }));
const asBlack = await until(cw, m => m.type === 'state' && m.history.length === 1); assert.equal(asBlack.you, 'b');
ca.close(); cw.close();

// spectators: read-only, same updates, listed in /rooms; unknown room and the cap are refused
const rooms = async () => (await fetch(`http://localhost:${server.address().port}/rooms`)).json();
const sp = await client(); sp.send(JSON.stringify({ type: 'join', room: 'nope', spectate: true }));
assert.equal((await until(sp, m => m.type === 'error')).message, 'no such room');
const wa = await client(), wb = await client();
wa.send(JSON.stringify({ type: 'join', room: 'watch', minutes: 5, increment: 3 })); await until(wa, m => m.type === 'state');
let listed = (await rooms()).find(r => r.room === 'WATCH');
assert.deepEqual(listed, { room: 'WATCH', names: { w: null, b: null }, seats: 1, moves: 0, over: false, minutes: 5, increment: 3, vs: null, spectators: 0 });
wb.send(JSON.stringify({ type: 'join', room: 'watch' })); await until(wb, m => m.type === 'state');
sp.send(JSON.stringify({ type: 'join', room: 'watch', spectate: true }));
const sj = await until(sp, m => m.type === 'joined'); assert.equal(sj.color, null);
const s0 = await until(sp, m => m.type === 'state'); assert.equal(s0.you, null); assert.equal(s0.legal.length, 0); assert.equal(s0.opponent, true);
wa.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
assert.deepEqual((await until(sp, m => m.type === 'state' && m.history.length === 1)).history, ['e4']);
sp.send(JSON.stringify({ type: 'move', from: 'e7', to: 'e5' }));
assert.equal((await until(sp, m => m.type === 'error')).message, 'spectators cannot play');
sp.send(JSON.stringify({ type: 'action', action: 'resign' }));
assert.equal((await until(sp, m => m.type === 'error')).message, 'spectators cannot play');
listed = (await rooms()).find(r => r.room === 'WATCH');
assert.equal(listed.seats, 2); assert.equal(listed.moves, 1); assert.equal(listed.spectators, 1);
sp.close(); await new Promise(r => setTimeout(r, 50));
assert.equal((await rooms()).find(r => r.room === 'WATCH').spectators, 0);
// hardening: a fallen flag beats resign/draw actions, odd tokens never seat anyone as the computer, bad frames and origins are survived
t = 0; g = new Game(1, now); play(g, [['e2','e4'],['e7','e5']]); t = 120000; // White's clock has run out, its timer has not fired yet
assert.equal(g.act('b', 'resign'), 'game over'); assert.equal(g.result.reason, 'timeout');
const vc = await client(); vc.send(JSON.stringify({ type: 'join', room: 'cpu1', vs: 'easy', play: 'w', token: 'computer' }));
const vj = await until(vc, m => m.type === 'joined'); assert.equal(vj.color, 'w'); assert.notEqual(vj.token, 'computer');
const e1 = await client(); e1.send(JSON.stringify({ type: 'join', room: 'tok1', token: '' }));
const ej = await until(e1, m => m.type === 'joined'); assert.ok(ej.token.length >= 8);
const e2 = await client(); e2.send(JSON.stringify({ type: 'join', room: 'tok1', token: 'abc' }));
assert.equal((await until(e2, m => m.type === 'joined')).color, 'b'); // the empty token did not leave White's seat open
const big = await client(); big.send('x'.repeat(5000)); await new Promise(r => setTimeout(r, 100));
const alive = await client(); alive.send(JSON.stringify({ type: 'join', room: 'alive' })); assert.equal((await until(alive, m => m.type === 'joined')).color, 'w'); // server survived
const foreign = new WebSocket(url, { headers: { Origin: 'http://evil.example' } });
assert.equal(await new Promise(r => { foreign.on('open', () => r('open')); foreign.on('error', () => r('refused')); }), 'refused');
const same = new WebSocket(url, { headers: { Origin: `http://localhost:${server.address().port}` } });
assert.equal(await new Promise(r => { same.on('open', () => r('open')); same.on('error', () => r('refused')); }), 'open'); same.close();
const o1 = await client(); o1.send(JSON.stringify({ type: 'join', room: 'swap1', token: 'seat-token-1' })); await until(o1, m => m.type === 'state');
const o2 = await client(); o2.send(JSON.stringify({ type: 'join', room: 'swap1', token: 'seat-token-1' })); await until(o2, m => m.type === 'state');
o1.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' })); await new Promise(r => setTimeout(r, 100));
assert.equal(server.rooms.get('SWAP1').game.chess.history().length, 0); // the replaced connection can no longer act
for (const w of [vc, e1, e2, big, alive, o1, o2]) w.close();
// chat: players and spectators talk, lines carry the seat, are trimmed and capped, and late joiners get the log
const cs = await client(); cs.send(JSON.stringify({ type: 'join', room: 'watch', spectate: true })); await until(cs, m => m.type === 'state');
wa.send(JSON.stringify({ type: 'chat', text: '  hello <b>there</b>  ' }));
for (const w of [wa, wb, cs]) assert.deepEqual(await until(w, m => m.type === 'chat'), { type: 'chat', from: 'White', text: 'hello <b>there</b>' });
cs.send(JSON.stringify({ type: 'chat', text: 'nice game' }));
assert.equal((await until(wb, m => m.type === 'chat')).from, 'Spectator');
wb.send(JSON.stringify({ type: 'chat', text: 'x'.repeat(500) }));
assert.equal((await until(wa, m => m.type === 'chat' && m.from === 'Black')).text.length, 200);
wa.send(JSON.stringify({ type: 'chat', text: '   ' })); wa.send(JSON.stringify({ type: 'chat', text: 42 }));
const late = await client(); late.send(JSON.stringify({ type: 'join', room: 'watch', spectate: true }));
assert.deepEqual((await until(late, m => m.type === 'chatlog')).log.map(l => l.from), ['White', 'Spectator', 'Black']);
cs.close(); late.close();
wa.close(); wb.close();
const capped = createServer({ maxSpectators: 1 }); await new Promise(r => capped.listen(0, r));
const cu = `ws://localhost:${capped.address().port}`;
const open = () => new Promise(res => { const w = new WebSocket(cu); const q = []; w.on('message', d => q.push(JSON.parse(d))); w.on('open', () => res([w, q])); });
const [p1, q1] = await open(); p1.send(JSON.stringify({ type: 'join', room: 'cap' }));
const [s1] = await open(), [s2, q2] = await open();
s1.send(JSON.stringify({ type: 'join', room: 'cap', spectate: true })); s2.send(JSON.stringify({ type: 'join', room: 'cap', spectate: true }));
await new Promise(r => setTimeout(r, 100));
assert.ok(q2.some(m => m.message === 'too many spectators'));
for (const w of [p1, s1, s2]) w.close(); capped.close();

// a timed room flags by itself on the server
const ta = await client(), tb = await client();
ta.send(JSON.stringify({ type: 'join', room: 'clk', minutes: 1 })); await until(ta, m => m.type === 'state');
tb.send(JSON.stringify({ type: 'join', room: 'clk' })); await until(tb, m => m.type === 'state');
const room = server.rooms.get('CLK'); assert.equal(room.game.minutes, 1);
ta.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' })); await until(tb, m => m.type === 'state' && m.clock.running === 'b');
room.game.time.b = 50; room.game.since = Date.now(); // 50 ms left for Black
ta.send(JSON.stringify({ type: 'action', action: 'offer' })); // any action makes the server reschedule its flag timer from the new time (otherwise it would still wait for the original minute)
const flagged = await until(tb, m => m.type === 'state' && m.result); assert.equal(flagged.result.reason, 'timeout');
ta.close(); tb.close();

// disconnect is reported to the opponent, and an idle room is deleted
const b2 = await client();
b.close();
assert.equal((await until(a, m => m.type === 'state' && !m.opponent)).opponent, false);
a.close();
await new Promise(r => setTimeout(r, 200));
assert.equal(server.rooms.has('X1'), false);
b2.close();
// F6 reconnect: a force-closed player rejoins with the same token, same seat, exact state; opponent sees false then true
{
  const tok = 'reconnect-token-1234';
  const w1 = await client(); w1.send(JSON.stringify({ type: 'join', room: 'rc', token: tok, minutes: 5 }));
  assert.equal((await until(w1, m => m.type === 'joined')).color, 'w');
  const o = await client(); o.send(JSON.stringify({ type: 'join', room: 'rc' }));
  await until(o, m => m.type === 'state' && m.opponent);
  w1.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' })); await until(o, m => m.type === 'state' && m.history.length === 1);
  const before = server.rooms.get('RC').game.view('w');
  w1.terminate();
  assert.equal((await until(o, m => m.type === 'state' && !m.opponent)).opponent, false);
  const w2 = await client(); w2.send(JSON.stringify({ type: 'join', room: 'rc', token: tok, rejoin: true }));
  const j = await until(w2, m => m.type === 'joined'); assert.equal(j.color, 'w'); assert.equal(j.token, tok);
  const after = await until(w2, m => m.type === 'state');
  assert.deepEqual({ ...after, clock: null }, { ...before, clock: null, opponent: true }); // exact, apart from the running clock reading
  assert.equal(after.history.length, 1); assert.ok(after.opponent);
  assert.equal((await until(o, m => m.type === 'state' && m.opponent)).opponent, true);
  // a rejoin to a deleted room is refused instead of creating a fresh one
  const w3 = await client(); w3.send(JSON.stringify({ type: 'join', room: 'gone-rc', token: tok, rejoin: true }));
  assert.equal((await until(w3, m => m.type === 'error')).message, 'no such room'); assert.equal(server.rooms.has('GONERC'), false);
  for (const w of [w2, o, w3]) w.close();
}
// Engine worker: the event loop stays responsive during a hard search, and the answer is legal
{
  const { createEngineWorker } = await import('./engine.js');
  const eng = createEngineWorker();
  const mid = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
  let last = Date.now(), gap = 0;
  const tick = setInterval(() => { const n = Date.now(); gap = Math.max(gap, n - last); last = n; }, 10);
  const mv = await eng.choose(mid, 'hard');
  clearInterval(tick);
  assert.ok(gap < 100, `event loop blocked ${gap} ms`);
  assert.ok(new Chess(mid).move(mv));
  const done = await eng.choose('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'medium'); // back-rank mate in one
  const fin = new Chess('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'); fin.move(done); assert.ok(fin.isCheckmate());
  eng.close();
  // a request in flight when the worker is closed resolves to null, and the late exit event of the old worker must not fail the next request
  const e2 = createEngineWorker();
  const lost = e2.choose(mid, 'hard'); e2.close(); assert.equal(await lost, null);
  const again = await e2.choose(mid, 'hard'); assert.ok(again && again.from, 'the next request is not failed by the old worker'); assert.ok(new Chess(mid).move(again)); e2.close();
}
// A result that arrives after its room was deleted is dropped
{
  const sc = await client(); sc.send(JSON.stringify({ type: 'join', room: 'stale', vs: 'hard', play: 'b' }));
  await until(sc, m => m.type === 'state');
  const room = server.rooms.get('STALE'); assert.ok(room);
  const waitFor = async (cond, ms) => { for (const end = Date.now() + ms; Date.now() < end && !cond();) await new Promise(r => setTimeout(r, 20)); return cond(); };
  assert.ok(await waitFor(() => room.thinking, 3000), 'computer (White) starts searching');
  server.rooms.delete('STALE');
  assert.ok(await waitFor(() => !room.thinking, 8000), 'the late result is received');
  assert.equal(room.game.chess.history().length, 0);
  sc.close();
}
// Computer retry path: a failed search is retried; after three failures a random legal move is played
for (const [name, script, first] of [['RETRY', [null, null, { from: 'e2', to: 'e4' }], 'e4'], ['FAIL3', [], null]]) {
  let calls = 0;
  const stub = { choose: async () => script[calls++] ?? null, close() {} };
  const s2 = createServer({ engine: stub }); await new Promise(r => s2.listen(0, r));
  const ws = new WebSocket(`ws://localhost:${s2.address().port}`);
  await new Promise(r => ws.on('open', r));
  ws.send(JSON.stringify({ type: 'join', room: name, vs: 'hard', play: 'b' }));
  const waitFor = async (cond, ms) => { for (const end = Date.now() + ms; Date.now() < end && !cond();) await new Promise(r => setTimeout(r, 10)); return cond(); };
  const room = () => s2.rooms.get(name);
  assert.ok(await waitFor(() => room()?.game.chess.history().length >= 1, 5000), `${name}: the computer moved after failed searches`);
  assert.equal(calls, 3, `${name}: three searches were made`);
  if (first) assert.equal(room().game.chess.history()[0], first);
  assert.ok(await waitFor(() => room().thinking === false, 2000)); assert.equal(room().cpuFails, 0);
  ws.close(); s2.close();
}
// Takebacks over the socket: human pair, and a computer search in flight when the takeback lands
{
  const x = await client(), y = await client(), z = await client();
  x.send(JSON.stringify({ type: 'join', room: 'tbws' })); await until(x, m => m.type === 'state');
  y.send(JSON.stringify({ type: 'join', room: 'tbws' })); await until(y, m => m.type === 'state');
  z.send(JSON.stringify({ type: 'join', room: 'tbws', spectate: true })); await until(z, m => m.type === 'state');
  x.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' })); await until(y, m => m.history.length === 1);
  z.send(JSON.stringify({ type: 'action', action: 'takeback' })); assert.equal((await until(z, m => m.type === 'error')).message, 'spectators cannot play');
  x.send(JSON.stringify({ type: 'action', action: 'takeback' }));
  assert.equal((await until(y, m => m.type === 'state' && m.takeback.pending)).takeback.pending, 'w');
  y.send(JSON.stringify({ type: 'action', action: 'tbaccept' }));
  const back = await until(x, m => m.type === 'state' && m.history.length === 0); assert.equal(back.takeback.pending, null); assert.equal(back.turn, 'w');
  for (const w of [x, y, z]) w.close();
  const slow = { choose: () => new Promise(r => setTimeout(() => r({ from: 'e7', to: 'e5' }), 500)), close() {} };
  const s3 = createServer({ engine: slow }); await new Promise(r => s3.listen(0, r));
  const h = new WebSocket(`ws://localhost:${s3.address().port}`); await new Promise(r => h.on('open', r));
  h.send(JSON.stringify({ type: 'join', room: 'tbcpu', vs: 'hard', play: 'w' }));
  h.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
  const cr = () => s3.rooms.get('TBCPU');
  for (const end = Date.now() + 3000; Date.now() < end && !cr()?.thinking;) await new Promise(r => setTimeout(r, 10));
  assert.ok(cr().thinking, 'search in flight');
  h.send(JSON.stringify({ type: 'action', action: 'takeback' }));
  for (const end = Date.now() + 3000; Date.now() < end && cr().thinking;) await new Promise(r => setTimeout(r, 10));
  assert.equal(cr().thinking, false); assert.equal(cr().game.chess.history().length, 0, 'the stale reply was not applied');
  await new Promise(r => setTimeout(r, 700)); assert.equal(cr().game.chess.history().length, 0);
  h.close(); s3.close();
}

// Player names: sanitising, duplicates, rematch swap, summary, chat labels, computer, rejoin
{
  const { cleanName } = await import('./server.js');
  assert.equal(cleanName('  Al \t\n  ice\u0007 '), 'Al ice');
  assert.equal(cleanName('x'.repeat(30)), 'x'.repeat(20));
  assert.equal(cleanName('a'.repeat(19) + '  b'), 'a'.repeat(19)); // cut then trimmed
  for (const bad of [42, null, {}, ['a'], '   ', '\u0001\u0002']) assert.equal(cleanName(bad), null);
  assert.equal(cleanName('<img src=x onerror=alert(1)>'), '<img src=x onerror=a');
  const ng = new Game(); ng.players = { w: 'A', b: 'B' };
  ng.setName('w', 'Alex'); ng.setName('b', 'Alex');
  assert.deepEqual(ng.view('w').names, { w: 'Alex', b: 'Alex (2)' });
  assert.deepEqual(ng.summary().names, { w: 'Alex', b: 'Alex (2)' });
  ng.online = { w: true, b: true }; ng.act('w', 'resign'); ng.rematch('w'); ng.rematch('b');
  assert.deepEqual(ng.view(null).names, { w: 'Alex (2)', b: 'Alex' }); // names follow the seat
  assert.deepEqual(new Game().view(null).names, { w: null, b: null });
  const cg = new Game(); cg.addComputer('b', 'hard'); assert.equal(cg.view(null).names.b, 'Computer (hard)');

  const s4 = createServer(); await new Promise(r => s4.listen(0, r));
  const mk = () => new Promise(res => {
    const w = new WebSocket(`ws://localhost:${s4.address().port}`); const q = []; let wait;
    w.on('message', d => { const m = JSON.parse(d); wait ? (wait(m), wait = null) : q.push(m); });
    w.next = () => new Promise(r => q.length ? r(q.shift()) : (wait = r));
    w.on('open', () => res(w));
  });
  const un = async (w, p) => { for (;;) { const m = await w.next(); if (p(m)) return m; } };
  const [p1, p2, sp, sp2] = [await mk(), await mk(), await mk(), await mk()];
  p1.send(JSON.stringify({ type: 'join', room: 'nm1', name: '  Alice  ', token: 'tokenAlice1' })); await un(p1, m => m.type === 'state');
  p2.send(JSON.stringify({ type: 'join', room: 'nm1', name: 'Alice' }));
  assert.deepEqual((await un(p2, m => m.type === 'state')).names, { w: 'Alice', b: 'Alice (2)' });
  sp.send(JSON.stringify({ type: 'join', room: 'nm1', spectate: true, name: 'Zed' })); await un(sp, m => m.type === 'state');
  sp2.send(JSON.stringify({ type: 'join', room: 'nm1', spectate: true, name: 7 })); await un(sp2, m => m.type === 'state');
  p1.send(JSON.stringify({ type: 'chat', text: 'hi' }));
  assert.equal((await un(p2, m => m.type === 'chat')).from, 'Alice (White)');
  p2.send(JSON.stringify({ type: 'chat', text: 'yo' }));
  assert.equal((await un(p1, m => m.type === 'chat' && m.text === 'yo')).from, 'Alice (2) (Black)');
  sp.send(JSON.stringify({ type: 'chat', text: 'hey' })); assert.equal((await un(p1, m => m.text === 'hey')).from, 'Zed (watching)');
  sp2.send(JSON.stringify({ type: 'chat', text: 'hey' })); assert.equal((await un(p1, m => m.text === 'hey')).from, 'Spectator');
  const rows = await (await fetch(`http://localhost:${s4.address().port}/rooms`)).json();
  assert.deepEqual(rows.find(r => r.room === 'NM1').names, { w: 'Alice', b: 'Alice (2)' });
  // rejoin keeps the name
  p1.close(); await un(p2, m => m.type === 'state' && !m.opponent);
  const p1b = await mk();
  p1b.send(JSON.stringify({ type: 'join', room: 'nm1', rejoin: true, name: 'Alice', token: 'tokenAlice1' }));
  assert.equal((await un(p1b, m => m.type === 'joined')).color, 'w');
  assert.deepEqual((await un(p1b, m => m.type === 'state')).names, { w: 'Alice', b: 'Alice (2)' });
  // rematch swaps names with colours over the wire
  p1b.send(JSON.stringify({ type: 'action', action: 'resign' })); await un(p2, m => m.type === 'state' && m.result);
  p1b.send(JSON.stringify({ type: 'rematch' })); p2.send(JSON.stringify({ type: 'rematch' }));
  assert.deepEqual((await un(p2, m => m.type === 'state' && !m.result)).names, { w: 'Alice (2)', b: 'Alice' });
  await new Promise(r => setTimeout(r, 300)); // chat rate limit
  p2.send(JSON.stringify({ type: 'chat', text: 'swap' }));
  assert.equal((await un(p1b, m => m.text === 'swap')).from, 'Alice (2) (White)');
  for (const w of [p1b, p2, sp, sp2]) w.close(); s4.close();
}

// PGN export: Game.pgn() and the websocket {type:'pgn'} message
{
  const mvs = (g, list) => { for (const [f, t] of list) assert.equal(g.move(g.chess.turn(), { from: f, to: t }), null, `${f}${t}`); };
  const tag = (txt, k) => txt.match(new RegExp(`^\\[${k} "(.*)"\\]$`, 'm'))?.[1];
  const day = new Date(2026, 2, 9, 12); // local noon: the Date header is the server's local day, so this holds in any timezone
  const roundTrip = (g, txt) => { const c = new Chess(); c.loadPgn(txt); assert.equal(c.fen(), g.chess.fen()); return c; };
  // finished game (fool's mate), named, timed with increment
  let g = new Game(10, Date.now, 3); g.names = { w: 'Ann', b: 'Bob' };
  mvs(g, [['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']]);
  let txt = g.pgn(day);
  assert.deepEqual(['Event','Site','Date','Round','White','Black','Result','TimeControl','Termination'].map(k => tag(txt, k)),
    ['Network Chess', 'LAN', '2026.03.09', '-', 'Ann', 'Bob', '0-1', '600+3', 'normal']);
  assert.match(txt, /1\. f3 e5 2\. g4 Qh4# 0-1\s*$/); roundTrip(g, txt);
  // running, unnamed, untimed
  g = new Game(); mvs(g, [['e2','e4'],['e7','e5'],['g1','f3']]); txt = g.pgn(day);
  assert.deepEqual(['White','Black','Result','TimeControl','Termination'].map(k => tag(txt, k)), ['?', '?', '*', '-', undefined]);
  assert.match(txt, /1\. e4 e5 2\. Nf3 \*\s*$/); roundTrip(g, txt);
  assert.equal(g.chess.history().length, 3); assert.equal(new Game().pgn(day).includes('1.'), false); // live board untouched, empty game ok
  // name with quotes cannot break the header
  g.names.w = 'A"B\\'; roundTrip(g, g.pgn(day));
  // resignation, draw by agreement, timeout, computer name
  g.act('b', 'resign'); txt = g.pgn(day); assert.equal(tag(txt, 'Result'), '1-0'); assert.equal(tag(txt, 'Termination'), 'resignation');
  g = new Game(); mvs(g, [['e2','e4']]); g.act('w', 'offer'); g.act('b', 'accept'); txt = g.pgn(day);
  assert.equal(tag(txt, 'Result'), '1/2-1/2'); assert.equal(tag(txt, 'Termination'), 'agreement'); roundTrip(g, txt);
  let t = 0; g = new Game(1, () => t); mvs(g, [['e2','e4'],['e7','e5']]); t = 100000; assert.ok(g.expire()); txt = g.pgn(day);
  assert.equal(tag(txt, 'Result'), '0-1'); assert.equal(tag(txt, 'Termination'), 'time forfeit'); assert.equal(tag(txt, 'TimeControl'), '60+0');
  g = new Game(); g.addComputer('b', 'hard'); assert.equal(tag(g.pgn(day), 'Black'), 'Computer (hard)');
  g = new Game(); g.chess.load('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'); // stalemate, "normal"
  g.result = g.autoEnd(); assert.equal(tag(g.pgn(day), 'Termination'), 'normal');

  // over the wire: player, spectator, rate limit, reply goes to the requester only
  const s5 = createServer(); await new Promise(r => s5.listen(0, r));
  const mk = () => new Promise(res => {
    const w = new WebSocket(`ws://localhost:${s5.address().port}`); const q = []; let wait;
    w.on('message', d => { const m = JSON.parse(d); wait ? (wait(m), wait = null) : q.push(m); });
    w.next = () => new Promise(r => q.length ? r(q.shift()) : (wait = r));
    w.on('open', () => res(w));
  });
  const un = async (w, p) => { for (;;) { const m = await w.next(); if (p(m)) return m; } };
  const J = o => JSON.stringify(o);
  const [a, b, sp] = [await mk(), await mk(), await mk()];
  a.send(J({ type: 'pgn' })); assert.equal((await un(a, m => m.type === 'error')).message, 'join a room first');
  a.send(J({ type: 'join', room: 'pg1', name: 'Ann' })); await un(a, m => m.type === 'state');
  b.send(J({ type: 'join', room: 'pg1', name: 'Bob' })); await un(b, m => m.type === 'state');
  sp.send(J({ type: 'join', room: 'pg1', spectate: true })); await un(sp, m => m.type === 'state');
  a.send(J({ type: 'move', from: 'e2', to: 'e4' })); await un(sp, m => m.type === 'state' && m.history.length === 1);
  sp.send(J({ type: 'pgn' }));
  const r1 = await un(sp, m => m.type === 'pgn');
  assert.equal(tag(r1.text, 'White'), 'Ann'); assert.match(r1.text, /1\. e4 \*\s*$/);
  sp.send(J({ type: 'pgn' })); // immediately again: dropped
  await new Promise(r => setTimeout(r, 150));
  let got = 0; for (;;) { const m = await Promise.race([sp.next(), new Promise(r => setTimeout(() => r(null), 100))]); if (!m) break; if (m.type === 'pgn') got++; }
  assert.equal(got, 0, 'second request inside the gap is ignored');
  await new Promise(r => setTimeout(r, 450));
  sp.send(J({ type: 'pgn', text: 'ignored' })); assert.equal((await un(sp, m => m.type === 'pgn')).text, r1.text);
  a.send(J({ type: 'pgn' })); await un(a, m => m.type === 'pgn');
  let leaked = false; for (;;) { const m = await Promise.race([b.next(), new Promise(r => setTimeout(() => r(null), 100))]); if (!m) break; if (m.type === 'pgn') leaked = true; }
  assert.equal(leaked, false, 'PGN goes only to the asker');
  for (const w of [a, b, sp]) w.close(); s5.close();
}

// Replay: Game.positions() and the websocket {type:'replay'} message
{
  const SAN = (g, list) => { for (const x of list) assert.ok(g.chess.move(x), x); };
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  let g = new Game();
  let ps = g.positions(); assert.equal(ps.length, 1); assert.equal(ps[0].fen, START); assert.equal(ps[0].san, null); assert.equal(ps[0].check, false);
  assert.deepEqual(ps[0].captured, { w: [], b: [] }); // empty game: only ply 0
  // capture, promotion with capture, check
  SAN(g, ['a4','b5','axb5','a6','bxa6','e6','a7','Qh4','axb8=Q','Qxf2+']);
  const live = g.chess.fen(), hist = g.chess.history().join(' ');
  ps = g.positions();
  assert.equal(ps.length, 11); assert.equal(g.chess.fen(), live); assert.equal(g.chess.history().join(' '), hist); // live board untouched
  const ref = new Chess(); ps.slice(1).forEach((p, i) => { ref.move(p.san); assert.equal(p.fen, ref.fen(), `ply ${i + 1}`); assert.equal(p.check, ref.inCheck()); });
  assert.deepEqual(ps[3].captured, { w: ['p'], b: [] }); assert.deepEqual(ps[2].captured, { w: [], b: [] });
  assert.deepEqual(ps[5].captured, { w: ['p', 'p'], b: [] });
  assert.deepEqual([ps[9].san, ps[9].from, ps[9].to], ['axb8=Q', 'a7', 'b8']); assert.deepEqual(ps[9].captured, { w: ['p', 'p', 'n'], b: [] });
  assert.match(ps[9].fen, /^rQb1kbnr/); assert.equal(ps[9].check, false);
  assert.deepEqual(ps[10].captured, { w: ['p', 'p', 'n'], b: ['p'] }); assert.equal(ps[10].check, true);
  assert.deepEqual(ps[10].captured, g.view('w').captured); assert.deepEqual([ps[10].from, ps[10].to], [g.view('w').last.from, g.view('w').last.to]);
  // castling and en passant
  g = new Game(); SAN(g, ['e4','a6','e5','f5','exf6','Nxf6','Nf3','e6','Be2','Be7','O-O','O-O']);
  ps = g.positions();
  assert.deepEqual(ps[5].captured, { w: ['p'], b: [] }); assert.equal(ps[5].fen.split(' ')[0], 'rnbqkbnr/1pppp1pp/p4P2/8/8/8/PPPP1PPP/RNBQKBNR');
  assert.deepEqual(ps[6].captured, { w: ['p'], b: ['p'] });
  assert.equal(ps[11].fen.split(' ')[0], 'rnbqk2r/1pppb1pp/p3pn2/8/8/5N2/PPPPBPPP/RNBQ1RK1'); assert.equal(ps[11].san, 'O-O');
  assert.equal(ps[12].san, 'O-O'); assert.equal(ps[12].fen.split(' ')[0], 'rnbq1rk1/1pppb1pp/p3pn2/8/8/5N2/PPPPBPPP/RNBQ1RK1'); assert.equal(ps[12].fen, g.chess.fen());
  // takeback shrinks it
  g = new Game(); for (const [f, t] of [['e2','e4'],['e7','e5']]) assert.equal(g.move(g.chess.turn(), { from: f, to: t }), null);
  assert.equal(g.positions().length, 3); assert.equal(g.act('w', 'takeback'), null); assert.equal(g.act('b', 'tbaccept'), null);
  assert.equal(g.positions().length, g.chess.history().length + 1); assert.ok(g.positions().length < 3);

  const s6 = createServer(); await new Promise(r => s6.listen(0, r));
  const mk = () => new Promise(res => {
    const w = new WebSocket(`ws://localhost:${s6.address().port}`); const q = []; let wait;
    w.on('message', d => { const m = JSON.parse(d); wait ? (wait(m), wait = null) : q.push(m); });
    w.next = () => new Promise(r => q.length ? r(q.shift()) : (wait = r));
    w.on('open', () => res(w));
  });
  const un = async (w, p) => { for (;;) { const m = await w.next(); if (p(m)) return m; } };
  const quiet = async (w, type) => { let n = 0; for (;;) { const m = await Promise.race([w.next(), new Promise(r => setTimeout(() => r(null), 100))]); if (!m) return n; if (m.type === type) n++; } };
  const J = o => JSON.stringify(o);
  const [a, b, sp] = [await mk(), await mk(), await mk()];
  a.send(J({ type: 'replay' })); assert.equal((await un(a, m => m.type === 'error')).message, 'join a room first');
  a.send(J({ type: 'join', room: 'rp1' })); await un(a, m => m.type === 'state');
  b.send(J({ type: 'join', room: 'rp1' })); await un(b, m => m.type === 'state');
  sp.send(J({ type: 'join', room: 'rp1', spectate: true })); await un(sp, m => m.type === 'state');
  sp.send(J({ type: 'replay' })); assert.equal((await un(sp, m => m.type === 'replay')).plies.length, 1); // spectator, empty game
  a.send(J({ type: 'move', from: 'e2', to: 'e4' })); await un(sp, m => m.type === 'state' && m.history.length === 1);
  await new Promise(r => setTimeout(r, 550));
  sp.send(J({ type: 'replay', plies: 'x', fen: 'bad', extra: 1 }));
  const r = await un(sp, m => m.type === 'replay');
  assert.equal(r.plies.length, 2); assert.equal(r.plies[1].san, 'e4');
  sp.send(J({ type: 'replay' })); // inside the gap: dropped
  assert.equal(await quiet(sp, 'replay'), 0, 'second request inside the gap is ignored');
  await new Promise(r => setTimeout(r, 450));
  a.send(J({ type: 'replay' })); await un(a, m => m.type === 'replay');
  assert.equal(await quiet(b, 'replay'), 0, 'replay goes only to the asker');
  for (const w of [a, b, sp]) w.close(); s6.close();
}

// Review fixes: computer timer, engine queue, other-tab close code, takeback cap, repetition awareness
{
  const { createEngineWorker, withHistory } = await import('./engine.js');
  const waitFor = async (cond, ms) => { for (const end = Date.now() + ms; Date.now() < end && !cond();) await new Promise(r => setTimeout(r, 10)); return cond(); };
  // 1. a player's rejected messages must not postpone the computer's move
  const quick = { choose: async () => ({ from: 'e7', to: 'e5' }), close() {} };
  const s7 = createServer({ engine: quick }); await new Promise(r => s7.listen(0, r));
  const url = `ws://localhost:${s7.address().port}`;
  const h = new WebSocket(url); await new Promise(r => h.on('open', r));
  h.send(JSON.stringify({ type: 'join', room: 'spam', vs: 'easy', play: 'w' }));
  h.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
  const spam = setInterval(() => h.send(JSON.stringify({ type: 'action', action: 'decline' })), 100);
  assert.ok(await waitFor(() => s7.rooms.get('SPAM')?.game.chess.history().length === 2, 1500), 'the computer moved despite message spam');
  clearInterval(spam);
  // 2. the same seat opened elsewhere: the old socket closes with code 4000
  const t1 = new WebSocket(url); await new Promise(r => t1.on('open', r));
  t1.send(JSON.stringify({ type: 'join', room: 'twotab', token: 'tab-token-1234' }));
  await new Promise(r => t1.once('message', r));
  const closed = new Promise(r => t1.on('close', code => r(code)));
  const t2 = new WebSocket(url); await new Promise(r => t2.on('open', r));
  t2.send(JSON.stringify({ type: 'join', room: 'twotab', token: 'tab-token-1234' }));
  assert.equal(await closed, 4000);
  h.close(); t2.close(); s7.close();
  // 3. engine queue: concurrent requests all resolve, one at a time
  const eng = createEngineWorker(), start = new Chess().fen();
  const all = await Promise.all([eng.choose(start, 'easy'), eng.choose(start, 'medium'), eng.choose(start, 'easy')]);
  for (const m of all) assert.ok(m && new Chess().move(m));
  eng.close();
  // 4. takebacks against the computer are capped
  const cg = new Game(); cg.addComputer('b', 'easy'); cg.players.w = 'x';
  for (let i = 0; i < 3; i++) { play(cg, [['e2', 'e4']]); cg.chess.move({ from: 'e7', to: 'e5' }); cg.snaps.push({ ...cg.remaining(), running: false }); assert.equal(cg.act('w', 'takeback'), null); }
  play(cg, [['e2', 'e4']]); cg.chess.move({ from: 'e7', to: 'e5' }); cg.snaps.push({ ...cg.remaining(), running: false });
  assert.equal(cg.act('w', 'takeback'), 'takeback limit reached (3 used)');
  // 5. the search sees repetitions: a replayed history is a threefold repetition, a bare FEN is not
  const loop = ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8'], rc = new Chess();
  for (const san of loop) rc.move(san);
  assert.ok(withHistory(rc.fen(), loop).isThreefoldRepetition());
  assert.ok(!withHistory(rc.fen(), []).isThreefoldRepetition());
}

// Timed computer games: the computer flags, a stalled engine loses on time, a reload mid-think keeps the single search
{
  const waitFor = async (cond, ms) => { for (const end = Date.now() + ms; Date.now() < end && !cond();) await new Promise(r => setTimeout(r, 10)); return cond(); };
  // (a) unit: the computer flags; its late move is refused and the result stands
  let tt = 0; const fake = () => tt;
  const fg = new Game(1, fake); fg.addComputer('b', 'easy'); fg.players.w = 'h';
  assert.equal(fg.move('w', { from: 'e2', to: 'e4' }), null);
  tt = 61000; assert.equal(fg.computerToMove(), true); assert.equal(fg.computerMove(), false);
  assert.deepEqual(fg.result, { winner: 'w', reason: 'timeout' }); assert.equal(fg.chess.history().length, 1);
  assert.equal(fg.computerToMove(), false);

  // (b) server: the engine never answers; the human wins when the computer's clock runs out
  const hung = { choose: () => new Promise(() => {}), close() {} };
  const sh = createServer({ engine: hung }); await new Promise(r => sh.listen(0, r));
  const hw = new WebSocket(`ws://localhost:${sh.address().port}`); await new Promise(r => hw.on('open', r));
  const msgs = []; hw.on('message', d => msgs.push(JSON.parse(d)));
  hw.send(JSON.stringify({ type: 'join', room: 'stall', vs: 'hard', play: 'w', minutes: 1 }));
  assert.ok(await waitFor(() => sh.rooms.get('STALL'), 2000));
  const sr = sh.rooms.get('STALL'); let st = 0; sr.game.now = () => st; // swap in a fake clock before the first move
  hw.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
  assert.ok(await waitFor(() => sr.thinking, 3000), 'search started and never returns');
  st = 61000; hw.send(JSON.stringify({ type: 'action', action: 'decline' })); // any player message runs expire()
  assert.ok(await waitFor(() => sr.game.result, 2000));
  assert.deepEqual(sr.game.result, { winner: 'w', reason: 'timeout' });
  assert.ok(await waitFor(() => msgs.some(m => m.type === 'state' && m.result?.reason === 'timeout'), 2000), 'the human is told');
  assert.equal(sr.game.chess.history().length, 1);
  hw.close(); sh.close();

  // (c) server: reload mid-think (same token, rejoin): one search, one move, the seat is kept
  let calls = 0, release;
  const gated = { choose: () => { calls++; return new Promise(r => { release = () => r({ from: 'e7', to: 'e5' }); }); }, close() {} };
  const sg = createServer({ engine: gated }); await new Promise(r => sg.listen(0, r));
  const gurl = `ws://localhost:${sg.address().port}`, tok = 'reload-token-1234';
  const open = () => new Promise(r => { const w = new WebSocket(gurl); w.msgs = []; w.on('message', d => w.msgs.push(JSON.parse(d))); w.on('open', () => r(w)); });
  const w1 = await open();
  w1.send(JSON.stringify({ type: 'join', room: 'reload', vs: 'hard', play: 'w', token: tok, minutes: 1 }));
  assert.ok(await waitFor(() => w1.msgs.some(m => m.type === 'joined'), 2000));
  w1.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' }));
  const gr = sg.rooms.get('RELOAD');
  assert.ok(await waitFor(() => gr.thinking && calls === 1, 3000), 'search in flight');
  w1.close(); // reload: the tab goes away mid-think
  const w2 = await open();
  w2.send(JSON.stringify({ type: 'join', room: 'reload', token: tok, rejoin: true }));
  assert.ok(await waitFor(() => w2.msgs.some(m => m.type === 'joined'), 2000));
  const joined = w2.msgs.find(m => m.type === 'joined');
  assert.equal(joined.color, 'w'); assert.equal(joined.token, tok);
  assert.equal(w2.msgs.findLast(m => m.type === 'state').history.length, 1);
  await new Promise(r => setTimeout(r, 600)); // longer than CPU_THINK_MS: a rejoin must not start a second search
  assert.equal(calls, 1, 'rejoin does not start another search');
  release();
  assert.ok(await waitFor(() => w2.msgs.some(m => m.type === 'state' && m.history.length === 2), 2000), 'the reply reaches the new socket');
  assert.equal(gr.game.chess.history().join(), 'e4,e5'); assert.equal(gr.thinking, false); assert.equal(calls, 1);
  w2.close(); sg.close();
}

// A never-answering engine does not stick the room; failures do not carry over a rematch
{
  const waitFor = async (cond, ms) => { for (const end = Date.now() + ms; Date.now() < end && !cond();) await new Promise(r => setTimeout(r, 10)); return cond(); };
  const hung = { choose: () => new Promise(() => {}), close() {} };
  const sx = createServer({ engine: hung, thinkTimeoutMs: 100 }); await new Promise(r => sx.listen(0, r));
  const hx = new WebSocket(`ws://localhost:${sx.address().port}`); await new Promise(r => hx.on('open', r));
  hx.send(JSON.stringify({ type: 'join', room: 'hangmv', vs: 'easy', play: 'b' })); // the computer is White and never gets an answer
  const hr = () => sx.rooms.get('HANGMV');
  assert.ok(await waitFor(() => hr()?.game.chess.history().length >= 1, 5000), 'after repeated timeouts the computer still moves');
  assert.ok(await waitFor(() => hr().thinking === false, 1000));
  assert.equal(hr().cpuFails, 0);
  // rematch resets the failure count
  hr().cpuFails = 2;
  hx.send(JSON.stringify({ type: 'action', action: 'resign' }));
  assert.ok(await waitFor(() => hr().game.result, 2000));
  hx.send(JSON.stringify({ type: 'rematch' }));
  assert.ok(await waitFor(() => !hr().game.result, 2000));
  assert.equal(hr().cpuFails, 0, 'a rematch resets the failure count');
  hx.close(); sx.close();
}

// Timeout draw rule (FIDE 6.9): a win only if the side with time left could mate
{
  let tm = 0;
  const flagged = fen => { const f = new Game(1, () => tm); f.chess.load(fen); tm = 0; f.since = 0; tm = 61000; f.expire(); return f.result; }; // the side to move runs out
  assert.equal(flagged('4k3/8/8/8/8/8/8/4K1N1 b - - 0 1').winner, null, 'K+N vs K: draw');
  assert.equal(flagged('4k3/8/8/8/8/8/8/4K1B1 b - - 0 1').winner, null, 'K+B vs K: draw');
  assert.equal(flagged('4k3/8/8/8/8/8/8/4K3 b - - 0 1').winner, null, 'bare king wins nothing');
  assert.equal(flagged('4k3/8/8/8/8/8/8/4K1N1 b - - 0 1').reason, 'timeout vs insufficient material');
  assert.equal(flagged('4k3/p7/8/8/8/8/8/4K1N1 b - - 0 1').winner, 'w', 'K+N vs K+P: the pawn could help');
  assert.equal(flagged('4k3/8/8/8/8/8/8/4K1NN b - - 0 1').winner, 'w', 'K+N+N can mate with help');
  assert.equal(flagged('4k3/8/8/8/8/8/8/4K2R b - - 0 1').winner, 'w', 'K+R can mate');
  assert.equal(flagged('4k3/8/8/8/8/8/P7/4K3 b - - 0 1').winner, 'w', 'a pawn can promote');
  assert.equal(flagged('4k1n1/8/8/8/8/8/8/4K3 w - - 0 1').winner, null, 'Black K+N vs bare White K, White flags: draw');
}

// Repetition count is cached per position and never stale
{
  const rg = new Game(); rg.players = { w: 'a', b: 'b' };
  const loop = [['g1','f3'],['g8','f6'],['f3','g1'],['f6','g8']];
  play(rg, [...loop, ...loop.slice(0, 3)]); // start position seen twice more after the last move below
  assert.equal(rg.repetition(), 2);
  const cached = rg._rep; rg.repetition(); rg.view('w'); rg.view('b'); rg.view(null);
  assert.equal(rg._rep, cached, 'views reuse the cached count');
  play(rg, [['f6','g8']]); assert.equal(rg.repetition(), 3); assert.ok(rg.drawClaimable());
  rg.undo(1); assert.equal(rg.repetition(), 2); assert.ok(!rg.drawClaimable(), 'a takeback invalidates the count');
  play(rg, [['f6','g8']]); assert.ok(rg.drawClaimable());
  play(rg, [...loop, ...loop]); assert.equal(rg.repetition(), 5); assert.equal(rg.result.reason, 'fivefold repetition');
}
console.log('all tests passed');
for (const w of [c]) w.close(); server.close(); process.exit(0);
