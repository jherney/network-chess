import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createServer, Game } from './server.js';

// Rules-level checks on the Game class
const play = (g, moves) => { for (const [f, t, p] of moves) { const c = g.chess.turn(); assert.equal(g.move(c, { from: f, to: t, promotion: p }), null, `${f}${t}`); } };
let g = new Game();
assert.equal(g.move('b', { from: 'e7', to: 'e5' }), 'not your turn');
assert.equal(g.move('w', { from: 'e2', to: 'e5' }), 'illegal move');
play(g, [['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']]);
assert.deepEqual(g.result, { winner: 'b', reason: 'checkmate' }); // fool's mate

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
assert.equal(g.result, null); assert.ok(g.claimable());
assert.equal(g.act('w', 'claim'), null); assert.equal(g.result.winner, null);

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

// a timed room flags by itself on the server
const ta = await client(), tb = await client();
ta.send(JSON.stringify({ type: 'join', room: 'clk', minutes: 1 })); await until(ta, m => m.type === 'state');
tb.send(JSON.stringify({ type: 'join', room: 'clk' })); await until(tb, m => m.type === 'state');
const room = server.rooms.get('CLK'); assert.equal(room.game.minutes, 1);
ta.send(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' })); await until(tb, m => m.type === 'state' && m.clock.running === 'b');
room.game.time.b = 50; room.game.since = Date.now(); // 50 ms left for Black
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
console.log('all tests passed');
for (const w of [c]) w.close(); server.close(); process.exit(0);
