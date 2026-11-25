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

export class Game {
  constructor() {
    this.players = { w: null, b: null }; // reconnect tokens
    this.online = { w: false, b: false }; // socket currently connected
    this.reset();
  }
  reset() {
    this.chess = new Chess();
    this.result = null; // { winner: 'w'|'b'|null, reason }
    this.drawOffer = null;
    this.rematchVotes = new Set();
  }
  // Rematch needs both players; colours swap. Returns true when the board was reset.
  rematch(color) {
    if (!this.result) return false;
    this.rematchVotes.add(color);
    if (this.rematchVotes.size < 2) return false;
    for (const k of ['players', 'online']) [this[k].w, this[k].b] = [this[k].b, this[k].w];
    this.reset();
    return true;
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
    if (maxRepetition(c) >= 5) return { winner: null, reason: 'fivefold repetition' };
    return null;
  }
  move(color, { from, to, promotion }) {
    if (this.result || this.chess.turn() !== color) return 'not your turn';
    try { this.chess.move({ from, to, promotion }); } catch { return 'illegal move'; }
    this.drawOffer = null;
    this.result = this.autoEnd();
    return null;
  }
  // Draw may be claimed on threefold repetition (FIDE 9.2) or 50 moves per side (9.3).
  claimable() {
    return !this.result && (maxRepetition(this.chess) >= 3 || halfmoves(this.chess) >= 100);
  }
  act(color, type) {
    if (this.result) return 'game over';
    if (type === 'resign') this.result = { winner: color === 'w' ? 'b' : 'w', reason: 'resignation' };
    else if (type === 'claim') {
      if (!this.claimable()) return 'no claimable draw';
      this.result = { winner: null, reason: 'draw claimed (repetition / 50-move rule)' };
    } else if (type === 'offer') this.drawOffer = color;
    else if (type === 'accept' && this.drawOffer && this.drawOffer !== color) this.result = { winner: null, reason: 'draw agreed' };
    else if (type === 'decline') this.drawOffer = null;
    else return 'bad action';
    return null;
  }
  view(color) {
    const c = this.chess;
    const mine = !this.result && c.turn() === color;
    return {
      type: 'state', you: color, fen: c.fen(), turn: c.turn(), check: c.inCheck(),
      history: c.history(), result: this.result, drawOffer: this.drawOffer,
      claimable: this.claimable(), opponent: this.online[color === 'w' ? 'b' : 'w'],
      rematch: [...this.rematchVotes],
      legal: mine ? c.moves({ verbose: true }).map(m => ({ from: m.from, to: m.to, promotion: m.promotion })) : [],
    };
  }
}

export function createServer({ roomIdleMs = 10 * 60_000, heartbeatMs = 15_000 } = {}) {
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    const file = path.join(PUBLIC, url === '/' ? 'index.html' : path.basename(url));
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end('not found');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(data);
    });
  });
  const rooms = new Map(); // code -> { game, sockets: {w,b} }
  const wss = new WebSocketServer({ server, maxPayload: 1024 });
  const push = room => {
    for (const c of ['w', 'b']) {
      const s = room.sockets[c];
      if (s?.readyState === 1) s.send(JSON.stringify(room.game.view(c)));
    }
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
  wss.on('connection', ws => {
    let room = null;
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    const err = message => ws.send(JSON.stringify({ type: 'error', message }));
    ws.on('message', raw => {
      let m;
      try { m = JSON.parse(raw); } catch { return err('bad json'); }
      if (!m || typeof m !== 'object') return err('bad message');
      if (m.type === 'join') {
        if (room) return err('already joined');
        const code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
        if (!code) return err('enter a room code');
        const token = typeof m.token === 'string' && m.token.length <= 64 ? m.token : randomUUID();
        if (!rooms.has(code)) rooms.set(code, { game: new Game(), sockets: {} });
        const r = rooms.get(code);
        const c = r.game.seat(token);
        if (!c) return err('room is full');
        clearTimeout(r.idle);
        r.sockets[c]?.close(); // same seat opened elsewhere: the newer connection wins
        room = r; ws.color = c; r.sockets[c] = ws; r.game.online[c] = true;
        ws.send(JSON.stringify({ type: 'joined', room: code, token, color: c }));
        return push(r);
      }
      if (!room) return err('join a room first');
      let e = null;
      if (m.type === 'move') e = room.game.move(ws.color, m);
      else if (m.type === 'action') e = room.game.act(ws.color, m.action);
      else if (m.type === 'rematch') {
        if (room.game.rematch(ws.color)) {
          [room.sockets.w, room.sockets.b] = [room.sockets.b, room.sockets.w]; // seats swapped with colours
          for (const c of ['w', 'b']) if (room.sockets[c]) room.sockets[c].color = c;
        }
      } else e = 'bad message';
      if (e) err(e);
      push(room);
    });
    ws.on('close', () => {
      if (!room || room.sockets[ws.color] !== ws) return;
      room.sockets[ws.color] = null;
      room.game.online[ws.color] = false;
      push(room);
      if (!room.sockets.w && !room.sockets.b) {
        room.idle = setTimeout(() => { for (const [k, v] of rooms) if (v === room) rooms.delete(k); }, roomIdleMs);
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
