// Runs chooseMove off the main thread so a deep search never stalls the server's event loop.
import { parentPort } from 'node:worker_threads';
import { chooseMove, withHistory } from './engine.js';

parentPort.on('message', ({ id, fen, level, history }) => {
  let move = null;
  try { move = chooseMove(withHistory(fen, history), level); } catch { /* reply null: the server just skips the move */ }
  parentPort.postMessage({ id, move });
});
