// LAN chess: authoritative server. Move legality comes from chess.js (castling, en passant,
// promotion, check/checkmate/stalemate, insufficient material). This file adds FIDE game-end rules.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Chess } from 'chess.js';
import { chooseMove, createEngineWorker, LEVELS } from './engine.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const halfmoves = chess => Number(chess.fen().split(' ')[4]);

// Max occurrences of any position (placement, side to move, castling, en passant) in the game.
function maxRepetition(chess) {
  const r = new Chess();
  const key = () => r.fen().split(' ').slice(0, 4).join(' ');
  const seen = new Map([[key(), 1]]);
  let max = 1;
  for (const san of chess.history()) {
    r.move(san);
    const n = (seen.get(key()) || 0) + 1;
    seen.set(key(), n);
    max = Math.max(max, n);
  }
  return max;
}

// FIDE 6.9: a timeout is a draw when the side with time left could not checkmate by any series of legal moves.
// That is a bare king, or a lone minor piece against a bare king. Anything else can mate if the opponent helps
// (two knights, or one minor piece while the opponent still has a piece to get in the way). Same-colour bishops are not told apart.
function canMate(chess, color) {
  const mine = [], theirs = [];
  for (const p of chess.board().flat()) if (p && p.type !== 'k') (p.color === color ? mine : theirs).push(p.type);
  if (!mine.length) return false;
  if (mine.length === 1 && (mine[0] === 'n' || mine[0] === 'b')) return theirs.length > 0;
  return true;
}

const MAX_ROOMS = 200, MAX_CONNS_PER_IP = 30, MAX_BUFFERED = 1 << 20; // abuse limits: rooms, sockets per address, unsent bytes before a slow client is dropped
const REPLAY_GAP_MS = 500; // minimum gap between one socket's replay requests
const PGN_GAP_MS = 500; // minimum gap between one socket's PGN requests
const CHAT_MAX = 200, CHAT_KEEP = 50, CHAT_GAP_MS = 250; // chat: characters per line, lines kept per room, minimum gap between one socket's lines
export const CLOCK_MINUTES = [0, 1, 3, 5, 10, 15]; // 0 = untimed
export const CLOCK_INCREMENTS = [0, 2, 3, 5, 10]; // seconds added after each move

const CPU = 'computer'; // seat token held by the computer opponent
const CPU_THINK_MS = 400; // pause so the computer's reply is visible

export const NAME_MAX = 20;
// Free-text display name: strings only, control characters and whitespace runs collapsed, capped at NAME_MAX.
export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const n = raw.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, NAME_MAX).trim();
  return n || null;
}

export class Game {
  // minutes: time per side (0 = untimed); increment: seconds added after each move except White's first.
  // The clock starts once White has moved; `now` is injectable for tests.
  constructor(minutes = 0, now = Date.now, increment = 0) {
    this.minutes = minutes;
    this.increment = increment;
    this.now = now;
    this.players = { w: null, b: null }; // reconnect tokens
    this.online = { w: false, b: false }; // socket currently connected
    this.computer = null; // { color, level } when one seat is played by the engine
    this.names = { w: null, b: null }; // display names; they travel with the seat through a rematch swap
    this.reset();
  }
  reset() {
    this.chess = new Chess();
    this.result = null; // { winner: 'w'|'b'|null, reason }
    this.drawOffer = null;
    this.takeback = null; // colour of the player asking to take back their last move
    this.tbDeclined = { w: 0, b: 0 }; // requests declined this game, per requester (against the computer: takebacks used)
    this.snaps = []; // clock values (ms) before each ply, so a takeback restores them exactly
    this.rematchVotes = new Set();
    this.time = { w: this.minutes * 60_000, b: this.minutes * 60_000 }; // ms left, as of `since`
    this.since = null; // when the side to move started thinking; null = clock not running
  }
  // Remaining ms for both sides, including the running side's elapsed time.
  remaining() {
    const t = { ...this.time };
    if (this.since !== null) t[this.chess.turn()] -= this.now() - this.since;
    return t;
  }
  // Flag fall: the side to move ran out of time. Dead position for the opponent (bare king) is a draw.
  expire() {
    if (this.result || this.since === null) return false;
    const loser = this.chess.turn();
    if (this.remaining()[loser] > 0) return false;
    this.time[loser] = 0; this.since = null;
    const winner = loser === 'w' ? 'b' : 'w';
    this.result = !canMate(this.chess, winner) ? { winner: null, reason: 'timeout vs insufficient material' } : { winner, reason: 'timeout' };
    return true;
  }
  // Rematch needs both players; colours swap. Returns true when the board was reset.
  rematch(color) {
    if (!this.result) return false;
    this.rematchVotes.add(color);
    if (this.computer) this.rematchVotes.add(this.computer.color); // the computer always accepts
    if (this.rematchVotes.size < 2) return false;
    for (const k of ['players', 'online', 'names']) [this[k].w, this[k].b] = [this[k].b, this[k].w];
    if (this.computer) this.computer.color = this.computer.color === 'w' ? 'b' : 'w';
    this.reset();
    return true;
  }
  // Give one seat to the computer at the given strength; the human takes the other.
  addComputer(color, level) {
    this.computer = { color, level };
    this.players[color] = CPU;
    this.names[color] = `Computer (${level})`;
    this.online[color] = true;
  }
  computerToMove() {
    return !!this.computer && !this.result && this.chess.turn() === this.computer.color;
  }
  // Play the computer's move if it is its turn; returns true when a move was made.
  computerMove() {
    if (!this.computerToMove()) return false;
    const m = chooseMove(this.chess, this.computer.level);
    return !!m && this.move(this.computer.color, m) === null;
  }
  seat(token) {
    for (const c of ['w', 'b']) if (this.players[c] === token) return c;
    for (const c of ['w', 'b']) if (!this.players[c]) { this.players[c] = token; return c; }
    return null;
  }
  // Automatic endings: mate, stalemate, dead position, FIDE 9.6 (75 moves / fivefold).
  autoEnd() {
    const c = this.chess;
    if (c.isCheckmate()) return { winner: c.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' };
    if (c.isStalemate()) return { winner: null, reason: 'stalemate' };
    if (c.isInsufficientMaterial()) return { winner: null, reason: 'insufficient material' };
    if (halfmoves(c) >= 150) return { winner: null, reason: '75-move rule' };
    if (this.repetition() >= 5) return { winner: null, reason: 'fivefold repetition' };
    return null;
  }
  move(color, { from, to, promotion }) {
    this.expire();
    if (this.result || this.chess.turn() !== color) return 'not your turn';
    const left = this.remaining()[color];
    const before = { ...this.remaining(), running: this.since !== null };
    try { this.chess.move({ from, to, promotion }); } catch { return 'illegal move'; }
    this.snaps.push(before);
    if (this.minutes) { // clock starts after White's first move, which earns no increment
      this.time[color] = left + (this.since === null ? 0 : this.increment * 1000);
      this.since = this.now();
    }
    this.drawOffer = null;
    this.takeback = null; // the position the request was about is gone
    this.result = this.autoEnd();
    if (this.result) this.since = null;
    return null;
  }
  // maxRepetition of the current game, replayed once per position: view() runs for every seat on every push.
  // Keyed by the move list itself, so a move, a takeback or a board loaded by a test can never serve a stale count.
  repetition() {
    const key = this.chess.history().join(' ');
    if (this._rep?.key !== key) this._rep = { key, max: maxRepetition(this.chess) };
    return this._rep.max;
  }
  // The position allows a claim: threefold repetition (FIDE 9.2) or 50 moves per side (9.3).
  drawClaimable() {
    return !this.result && (this.repetition() >= 3 || halfmoves(this.chess) >= 100);
  }
  // Only the player on move may claim (a simplification of FIDE 9.2/9.3, which also allow a claim with the claiming move).
  claimable(color) {
    return color === this.chess.turn() && this.drawClaimable();
  }
  // Plies a takeback by `color` would undo (1 if they just moved, 2 if the opponent replied), or an error text.
  takebackPlies(color) {
    if (color !== 'w' && color !== 'b') return 'spectators cannot play';
    const h = this.chess.history({ verbose: true });
    const n = this.chess.turn() === color ? 2 : 1;
    if (h.length < n || h[h.length - n].color !== color || this.snaps.length !== h.length) return 'you have no move to take back';
    return n;
  }
  // Undo n plies. Default: the clock goes back to what it showed before the first undone ply and restarts for that side.
  // keepClock (takebacks against the computer): the board goes back, the clocks do not. Time already used stays spent,
  // and the increment an undone move earned is taken back, since replaying the move earns it again.
  undo(n, keepClock = false) {
    const spent = this.remaining(); // read before the undo: remaining() depends on chess.turn()
    const movers = [];
    for (let i = 0; i < n; i++) movers.push(this.chess.undo().color); // newest first
    const snaps = this.snaps.splice(-n); // oldest first
    if (this.minutes) {
      this.since = snaps[0].running ? this.now() : null;
      if (!keepClock) this.time = { w: snaps[0].w, b: snaps[0].b };
      else {
        this.time = spent;
        movers.forEach((c, i) => { if (snaps[n - 1 - i].running) this.time[c] = Math.max(0, this.time[c] - this.increment * 1000); });
      }
    }
    this.drawOffer = null; this.takeback = null;
  }
  act(color, type) {
    this.expire(); // a fallen flag ends the game before any resign, claim or draw can
    if (this.result) return 'game over';
    if (type === 'resign') this.result = { winner: color === 'w' ? 'b' : 'w', reason: 'resignation' };
    else if (type === 'claim') {
      if (!this.drawClaimable()) return 'no claimable draw';
      if (color !== this.chess.turn()) return 'you can claim a draw only on your move';
      this.result = { winner: null, reason: 'draw claimed (repetition / 50-move rule)' };
    } else if (type === 'offer') {
      if (this.computer) return 'the computer declines a draw';
      this.drawOffer = color;
    }
    else if (type === 'takeback') {
      if (this.takeback) return 'a takeback is already requested';
      if (this.tbDeclined[color] >= 3) return this.computer ? 'takeback limit reached (3 used)' : 'takeback limit reached (3 declined)';
      const n = this.takebackPlies(color);
      if (typeof n === 'string') return n;
      if (this.computer) { this.tbDeclined[color]++; this.undo(n, true); } // the computer never refuses; each use counts toward the cap and the clock is not refunded
      else this.takeback = color;
    }
    else if (type === 'tbaccept' || type === 'tbdecline') {
      if (color !== 'w' && color !== 'b') return 'spectators cannot play';
      if (!this.takeback || this.takeback === color) return 'no takeback to answer';
      if (type === 'tbdecline') { this.tbDeclined[this.takeback]++; this.takeback = null; }
      else this.undo(this.chess.turn() === this.takeback ? 2 : 1);
    }
    else if (type === 'accept' && this.drawOffer && this.drawOffer !== color) this.result = { winner: null, reason: 'draw agreed' };
    else if (type === 'decline') this.drawOffer = null;
    else return 'bad action';
    if (this.result) { this.time = this.remaining(); this.since = null; }
    return null;
  }
  // One line for the lobby list: what a passer-by needs to decide whether to join or watch.
  // Store a player's name on their seat (ignored when empty); a name the other seat already shows gets " (2)".
  setName(color, raw) {
    const n = cleanName(raw);
    if (!n) return;
    this.names[color] = n === this.names[color === 'w' ? 'b' : 'w'] ? `${n} (2)` : n;
  }
  summary() {
    return {
      names: { ...this.names },
      seats: (this.players.w ? 1 : 0) + (this.players.b ? 1 : 0), // 2 = full (the computer holds a seat)
      moves: this.chess.history().length, over: !!this.result,
      minutes: this.minutes, increment: this.increment, vs: this.computer?.level ?? null,
    };
  }
  // Last move's squares, and the piece types each colour has captured, in one pass over the game.
  trail() {
    const taken = { w: [], b: [] };
    let last = null;
    for (const m of this.chess.history({ verbose: true })) {
      if (m.captured) taken[m.color].push(m.captured);
      last = { from: m.from, to: m.to };
    }
    return { last, captured: taken };
  }
  // Every position of the game, ply 0 (start) to n, from a fresh board so the live one is never touched.
  positions() {
    const c = new Chess(), taken = { w: [], b: [] };
    const out = [{ fen: c.fen(), san: null, from: null, to: null, captured: { w: [], b: [] }, check: c.inCheck() }];
    for (const m of this.chess.history({ verbose: true })) {
      c.move(m.san);
      if (m.captured) taken[m.color].push(m.captured);
      out.push({ fen: c.fen(), san: m.san, from: m.from, to: m.to, captured: { w: [...taken.w], b: [...taken.b] }, check: c.inCheck() });
    }
    return out;
  }
  // PGN of the game so far, built from a fresh board so header changes never touch the live one.
  // Unnamed seats are written "?" (the PGN convention for unknown). Date is the UTC day of the request.
  pgn(date = new Date()) {
    const c = new Chess();
    for (const san of this.chess.history()) c.move(san);
    const r = this.result;
    const result = !r ? '*' : r.winner === 'w' ? '1-0' : r.winner === 'b' ? '0-1' : '1/2-1/2';
    const reason = !r ? null : /timeout/.test(r.reason) ? 'time forfeit' : r.reason === 'resignation' ? 'resignation'
      : /draw agreed|claimed/.test(r.reason) ? 'agreement' : 'normal';
    const h = {
      Event: 'Network Chess', Site: 'LAN', Date: `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}` /* server's local day */, Round: '-',
      White: this.names.w ?? '?', Black: this.names.b ?? '?', Result: result,
      TimeControl: this.minutes ? `${this.minutes * 60}+${this.increment}` : '-',
    };
    if (reason) h.Termination = reason;
    for (const [k, v] of Object.entries(h)) c.setHeader(k, String(v).replace(/["\\]/g, "'"));
    return c.pgn();
  }
  // color null is a spectator: the same state with no legal moves.
  view(color) {
    const c = this.chess;
    const mine = color !== null && !this.result && c.turn() === color;
    return {
      type: 'state', you: color, names: { ...this.names }, ...this.trail(), fen: c.fen(), turn: c.turn(), check: c.inCheck(),
      history: c.history(), result: this.result, drawOffer: this.drawOffer,
      claimable: this.claimable(color), opponent: color === null ? this.online.w && this.online.b : this.online[color === 'w' ? 'b' : 'w'],
      takeback: { pending: this.result ? null : this.takeback, left: { w: 3 - this.tbDeclined.w, b: 3 - this.tbDeclined.b }, can: !this.result && !this.takeback && color !== null && this.tbDeclined[color] < 3 && typeof this.takebackPlies(color) === 'number' },
      rematch: [...this.rematchVotes], vs: this.computer?.level ?? null,
      clock: this.minutes ? { ...this.remaining(), running: this.since !== null && !this.result ? c.turn() : null } : null,
      legal: mine ? c.moves({ verbose: true }).map(m => ({ from: m.from, to: m.to, promotion: m.promotion })) : [],
    };
  }
}

export function createServer({ roomIdleMs = 10 * 60_000, heartbeatMs = 15_000, maxSpectators = 20, engine = createEngineWorker(), thinkTimeoutMs = 8000 } = {}) {
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/rooms') { // the lobby's list: every room with its state
      const list = [...rooms].map(([room, r]) => ({ room, ...r.game.summary(), spectators: r.spectators.size }));
      return res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(list));
    }
    const file = path.join(PUBLIC, url === '/' ? 'index.html' : path.basename(url));
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end('not found');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(data);
    });
  });
  const rooms = new Map(); // code -> { game, sockets: {w,b} }
  // Same-origin pages only (or non-browser clients with no Origin): another site cannot drive a visitor's browser into the game.
  const wss = new WebSocketServer({ server, maxPayload: 1024, verifyClient: ({ req }) => {
    const o = req.headers.origin;
    if (!o) return true;
    try { return new URL(o).host === req.headers.host; } catch { return false; }
  } });
  const deliver = (s, text) => { // a client that stopped reading is dropped, not buffered without limit
    if (s.bufferedAmount > MAX_BUFFERED) return s.terminate();
    s.send(text);
  };
  const perIp = new Map();
  server.on('close', () => engine.close());
  // One search that always settles: a crashed or never-answering engine counts as a failed search (null), so `thinking` cannot stick.
  const search = (fen, level, history) => new Promise(resolve => {
    const timer = setTimeout(resolve, thinkTimeoutMs, null);
    timer.unref();
    engine.choose(fen, level, history).then(resolve, () => resolve(null)).finally(() => clearTimeout(timer));
  });
  // Think in the worker; apply the result only if the room and position are still the ones it was asked about.
  const think = room => {
    const g = room.game;
    if (room.thinking || !g.computerToMove()) return;
    const fen = g.chess.fen(), color = g.computer.color;
    room.thinking = true;
    search(fen, g.computer.level, g.chess.history()).then(move => {
      room.thinking = false;
      if (![...rooms.values()].includes(room)) return;
      if (g.chess.fen() !== fen || !g.computerToMove()) return push(room); // stale: push reschedules if the computer is still to move
      if (move && g.move(color, move) === null) room.cpuFails = 0;
      else if ((room.cpuFails = (room.cpuFails ?? 0) + 1) > 2) { // the search keeps failing: play any legal move so the game goes on
        const legal = g.chess.moves({ verbose: true }), m = legal[Math.floor(Math.random() * legal.length)];
        g.move(color, { from: m.from, to: m.to, promotion: m.promotion });
        room.cpuFails = 0;
      }
      push(room);
    }).catch(e => console.error('computer move failed:', e));
  };
  const push = room => {
    clearTimeout(room.flag);
    const g = room.game;
    if (g.since !== null && !g.result) {
      room.flag = setTimeout(() => { g.expire(); push(room); }, g.remaining()[g.chess.turn()] + 5); // push re-arms the timer if the flag has not fallen yet
      room.flag.unref();
    }
    if (g.computerToMove() && !room.cpu) { // one pending think at a time: a player's message must not postpone it
      room.cpu = setTimeout(() => { room.cpu = null; think(room); }, CPU_THINK_MS);
      room.cpu.unref();
    }
    for (const c of ['w', 'b']) {
      const s = room.sockets[c];
      if (s?.readyState === 1) deliver(s, JSON.stringify(room.game.view(c)));
    }
    const watching = JSON.stringify(room.game.view(null));
    for (const s of room.spectators) if (s.readyState === 1) deliver(s, watching);
  };
  // Drop connections that stopped answering pings (sleeping laptop, lost Wi-Fi).
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, heartbeatMs).unref();
  wss.on('close', () => clearInterval(heartbeat));
  wss.on('connection', (ws, req) => {
    let room = null;
    const ip = req.socket.remoteAddress;
    if ((perIp.get(ip) ?? 0) >= MAX_CONNS_PER_IP) return ws.terminate();
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    ws.on('close', () => { const n = perIp.get(ip) - 1; n > 0 ? perIp.set(ip, n) : perIp.delete(ip); });
    ws.on('error', () => ws.terminate()); // an oversized or malformed frame must not become an uncaught exception
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    const err = message => ws.send(JSON.stringify({ type: 'error', message }));
    ws.on('message', raw => {
      let m;
      try { m = JSON.parse(raw); } catch { return err('bad json'); }
      if (!m || typeof m !== 'object') return err('bad message');
      if (ws.replaced) return; // a newer connection took this seat
      if (m.type === 'join') {
        if (room) return err('already joined');
        const code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
        if (!code) return err('enter a room code');
        if (m.spectate) { // watch an existing room: read-only
          const r = rooms.get(code);
          if (!r) return err('no such room');
          if (r.spectators.size >= maxSpectators) return err('too many spectators');
          room = r; ws.color = null; ws.name = cleanName(m.name); r.spectators.add(ws);
          ws.send(JSON.stringify({ type: 'joined', room: code, color: null }));
          if (r.chat.length) ws.send(JSON.stringify({ type: 'chatlog', log: r.chat }));
          return ws.send(JSON.stringify(r.game.view(null)));
        }
        const token = typeof m.token === 'string' && m.token.length >= 8 && m.token.length <= 64 && m.token !== CPU ? m.token : randomUUID();
        if (!rooms.has(code)) {
          if (m.rejoin) return err('no such room'); // a reconnecting client must not resurrect a deleted room
          if (rooms.size >= MAX_ROOMS) return err('too many rooms');
          const game = new Game(CLOCK_MINUTES.includes(m.minutes) ? m.minutes : 0, Date.now, CLOCK_INCREMENTS.includes(m.increment) ? m.increment : 0);
          if (Object.hasOwn(LEVELS, m.vs)) { // play the computer; m.play is the human's colour
            const human = m.play === 'w' || m.play === 'b' ? m.play : Math.random() < 0.5 ? 'w' : 'b';
            game.addComputer(human === 'w' ? 'b' : 'w', m.vs);
          }
          rooms.set(code, { game, sockets: {}, spectators: new Set(), chat: [] });
        }
        const r = rooms.get(code);
        const c = r.game.seat(token);
        if (!c) return err('room is full');
        clearTimeout(r.idle);
        const old = r.sockets[c]; // same seat opened elsewhere: the newer connection wins, the old one stops at once
        if (old) { old.replaced = true; old.close(4000, 'replaced'); } // code 4000 tells that tab not to reconnect
        room = r; ws.color = c; r.sockets[c] = ws; r.game.online[c] = true; r.game.setName(c, m.name);
        ws.send(JSON.stringify({ type: 'joined', room: code, token, color: c }));
        if (r.chat.length) ws.send(JSON.stringify({ type: 'chatlog', log: r.chat }));
        return push(r);
      }
      if (!room) return err('join a room first');
      if (m.type === 'replay') { // every position for stepping through; any room member, answered to this socket only
        const now = Date.now();
        if (now - (ws.lastReplay ?? 0) < REPLAY_GAP_MS) return;
        ws.lastReplay = now;
        return ws.send(JSON.stringify({ type: 'replay', plies: room.game.positions() }));
      }
      if (m.type === 'pgn') { // game record for anyone in the room, spectators included; answered to this socket only
        const now = Date.now();
        if (now - (ws.lastPgn ?? 0) < PGN_GAP_MS) return;
        ws.lastPgn = now;
        return ws.send(JSON.stringify({ type: 'pgn', text: room.game.pgn() }));
      }
      if (m.type === 'chat') { // players and spectators; the last CHAT_KEEP lines are kept for late joiners
        const text = typeof m.text === 'string' ? m.text.trim().slice(0, CHAT_MAX) : '';
        const now = Date.now();
        if (!text || now - (ws.lastChat ?? 0) < CHAT_GAP_MS) return;
        ws.lastChat = now;
        const nm = ws.color ? room.game.names[ws.color] : ws.name;
        const seat = ws.color === 'w' ? 'White' : 'Black';
        const from = ws.color ? (nm ? `${nm} (${seat})` : seat) : nm ? `${nm} (watching)` : 'Spectator';
        const line = { from, text };
        room.chat.push(line);
        if (room.chat.length > CHAT_KEEP) room.chat.shift();
        const out = JSON.stringify({ type: 'chat', ...line });
        for (const s of [room.sockets.w, room.sockets.b, ...room.spectators]) if (s?.readyState === 1) deliver(s, out);
        return;
      }
      if (!ws.color) return err('spectators cannot play');
      let e = null;
      if (m.type === 'move') e = room.game.move(ws.color, m);
      else if (m.type === 'action') e = room.game.act(ws.color, m.action);
      else if (m.type === 'rematch') {
        if (room.game.rematch(ws.color)) {
          room.cpuFails = 0; // a new game starts with a clean failure count
          [room.sockets.w, room.sockets.b] = [room.sockets.b, room.sockets.w]; // seats swapped with colours
          for (const c of ['w', 'b']) if (room.sockets[c]) room.sockets[c].color = c;
        }
      } else e = 'bad message';
      if (e) err(e);
      push(room);
    });
    ws.on('close', () => {
      room?.spectators.delete(ws);
      if (!room || room.sockets[ws.color] !== ws) return;
      room.sockets[ws.color] = null;
      room.game.online[ws.color] = false;
      push(room);
      if (!room.sockets.w && !room.sockets.b) {
        room.idle = setTimeout(() => {
          for (const [k, v] of rooms) if (v === room) rooms.delete(k);
          clearTimeout(room.flag); clearTimeout(room.cpu);
          for (const s of room.spectators) s.close();
        }, roomIdleMs);
        room.idle.unref();
      }
    });
  });
  server.rooms = rooms;
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer().listen(PORT, '0.0.0.0', () => {
    console.log('Chess running. Both players open one of these addresses:');
    for (const list of Object.values(os.networkInterfaces()))
      for (const i of list) if (i.family === 'IPv4' && !i.internal) console.log(`  http://${i.address}:${PORT}`);
  });
}
