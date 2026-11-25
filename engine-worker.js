// Runs chooseMove off the main thread so a deep search never stalls the server's event loop.
import { parentPort } from 'node:worker_threads';
import { Chess } from 'chess.js';
import { chooseMove } from './engine.js';

parentPort.on('message', ({ id, fen, level }) => {
  let move = null;
  try { move = chooseMove(new Chess(fen), level); } catch { /* reply null: the server just skips the move */ }
  parentPort.postMessage({ id, move });
});
