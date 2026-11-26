// Small computer opponent: alpha-beta search over chess.js with material + piece-square scoring.
// It only ever returns a move chess.js lists as legal. Strength is the search depth; the deepest level
// also has a time budget (it deepens one ply at a time and keeps the last depth it finished), because it
// runs inside the server process and must not hold it up for long.
import { Worker } from 'node:worker_threads';
import { Chess } from 'chess.js';

export const LEVELS = { easy: 1, medium: 2, hard: 3 };

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100000;
const TIME_MS = { hard: 1200 };
const TIMEOUT = Symbol('timeout');

// Bonus for standing near the centre; kings stay home, pawns are pushed. `rank` counts 0 to 7 from the piece's own side.
function placement(type, file, rank) {
  if (type === 'p') return rank * 6 + (file > 1 && file < 6 ? 4 : 0);
  if (type === 'n' || type === 'b') return (3.5 - Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5))) * 6;
  if (type === 'k') return rank === 0 ? 10 : -10;
  return 0;
}

// Score from White's point of view, read straight off the FEN placement (cheaper than chess.board()).
function evaluate(chess) {
  let score = 0, row = 0, file = 0;
  for (const ch of chess.fen().split(' ')[0]) {
    if (ch === '/') { row++; file = 0; continue; }
    if (ch >= '1' && ch <= '8') { file += +ch; continue; }
    const white = ch < 'a', type = ch.toLowerCase();
    score += (white ? 1 : -1) * (VALUE[type] + placement(type, file, white ? 7 - row : row));
    file++;
  }
  return score;
}

// Captures first, then checks and promotions: makes alpha-beta cut much sooner.
function ordered(chess) {
  const rank = m => (m.captured ? 10 * VALUE[m.captured] - VALUE[m.piece] : 0) + (m.promotion ? 800 : 0) + (m.san.endsWith('+') ? 50 : 0);
  return chess.moves({ verbose: true }).sort((a, b) => rank(b) - rank(a));
}

// Negamax with alpha-beta: the score is from the point of view of the side to move.
function search(chess, depth, alpha, beta, ply, deadline) {
  if (chess.isCheckmate()) return -MATE + ply;
  if (chess.isDraw()) return 0;
  if (Date.now() > deadline) throw TIMEOUT; // checked at leaves too, so the budget is hard
  if (depth === 0) return (chess.turn() === 'w' ? 1 : -1) * evaluate(chess);
  let best = -Infinity;
  for (const m of ordered(chess)) {
    chess.move(m.san);
    const score = -search(chess, depth - 1, -beta, -alpha, ply + 1, deadline);
    chess.undo();
    best = Math.max(best, score);
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}

// Best moves at one depth. The root window sits a point below the best score so far: a move that cannot
// reach the best is cut off early, while moves that tie with it are still found and chosen between at random.
function rootSearch(chess, moves, depth, deadline) {
  let best = -Infinity, bestMoves = [];
  for (const m of moves) {
    chess.move(m.san);
    const score = -search(chess, depth - 1, -Infinity, -(best - 1), 1, deadline);
    chess.undo();
    if (score > best) { best = score; bestMoves = [m]; }
    else if (score === best) bestMoves.push(m);
  }
  return bestMoves;
}

// A board holding the game's moves, so repetitions and the 50-move count are visible to the search.
// Falls back to the bare position when the moves do not lead to it (a game set up from a FEN).
export function withHistory(fen, history = []) {
  try {
    const c = new Chess();
    for (const san of history) c.move(san);
    if (c.fen() === fen) return c;
  } catch { /* history does not fit: use the position alone */ }
  return new Chess(fen);
}

// Pick a move for the side to move. `random` is injectable for tests. Returns null when there is none.
// The search runs on a copy, so the caller's game is never touched.
export function chooseMove(game, level = 'medium', random = Math.random) {
  const chess = withHistory(game.fen(), game.history());
  const moves = ordered(chess);
  if (!moves.length) return null;
  const deadline = Date.now() + (TIME_MS[level] ?? Infinity);
  let bestMoves = moves;
  for (let depth = 1; depth <= LEVELS[level]; depth++) {
    try { bestMoves = rootSearch(chess, moves, depth, deadline); } catch (e) { if (e === TIMEOUT) break; throw e; }
  }
  // Easy blunders: a fifth of its moves are random. Others play the best move.
  return pick(level === 'easy' && random() < 0.2 ? moves : bestMoves, random);
}

function pick(list, random) {
  const m = list[Math.floor(random() * list.length)];
  return { from: m.from, to: m.to, promotion: m.promotion };
}

// Async variant for the server: one reusable worker thread. Returns { choose, close }.
// Requests run one at a time, so REQUEST_TIMEOUT_MS counts from when a search starts, not from when it was queued.
// choose() resolves to null when the worker fails or that search overruns; only the overrunning request fails, queued ones carry on.
const REQUEST_TIMEOUT_MS = 5000;
export function createEngineWorker() {
  let worker = null, nextId = 0, current = null;
  const queue = [];
  const finish = move => { // settle the running request, then start the next one
    if (!current) return;
    clearTimeout(current.timer);
    const { resolve } = current;
    current = null;
    resolve(move);
    next();
  };
  const start = () => {
    const w = worker = new Worker(new URL('./engine-worker.js', import.meta.url));
    w.unref();
    w.on('message', ({ id, move }) => { if (w === worker && current?.id === id) finish(move); });
    // Only the current worker's failure counts: a late event from a replaced one must not strand the new one's request.
    const dead = () => { if (w !== worker) return; worker = null; finish(null); };
    w.on('error', dead);
    w.on('exit', dead);
    return w;
  };
  function next() {
    if (current || !queue.length) return;
    const { resolve, fen, level, history } = queue.shift(), id = nextId++, w = worker ?? start();
    const timer = setTimeout(() => { const old = worker; worker = null; old?.terminate(); finish(null); }, REQUEST_TIMEOUT_MS);
    timer.unref();
    current = { id, resolve, timer };
    w.postMessage({ id, fen, level, history });
  }
  return {
    choose: (fen, level, history = []) => new Promise(resolve => { queue.push({ resolve, fen, level, history }); next(); }),
    close() {
      const w = worker;
      worker = null;
      for (const r of queue.splice(0)) r.resolve(null);
      w?.terminate();
      finish(null);
    },
  };
}
