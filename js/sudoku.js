/**
 * Lucky Sudoku - Core Sudoku Engine
 * Guaranteed unique-solution generator with fast MRV bitmask solver.
 * Zero external dependencies.
 */
(function (global) {
  'use strict';

  const DIFFICULTIES = {
    easy: { key: 'easy', label: '简单', targetClues: 40, minClues: 38, maxClues: 42 },
    medium: { key: 'medium', label: '中等', targetClues: 32, minClues: 30, maxClues: 34 },
    hard: { key: 'hard', label: '困难', targetClues: 26, minClues: 24, maxClues: 28 },
  };

  // Precompute box index and peer indices for every cell 0..80
  const ROW = new Uint8Array(81);
  const COL = new Uint8Array(81);
  const BOX = new Uint8Array(81);
  const PEERS = Array.from({ length: 81 }, () => []);

  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    ROW[i] = r;
    COL[i] = c;
    BOX[i] = Math.floor(r / 3) * 3 + Math.floor(c / 3);
  }

  for (let i = 0; i < 81; i++) {
    const set = new Set();
    for (let j = 0; j < 81; j++) {
      if (i === j) continue;
      if (ROW[i] === ROW[j] || COL[i] === COL[j] || BOX[i] === BOX[j]) {
        set.add(j);
      }
    }
    PEERS[i] = Array.from(set);
  }

  // Precompute popcount for 9-bit masks (0..511)
  const POPCOUNT = new Uint8Array(512);
  for (let m = 1; m < 512; m++) {
    POPCOUNT[m] = POPCOUNT[m >> 1] + (m & 1);
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function initMasks(grid) {
    const rowMask = new Int32Array(9);
    const colMask = new Int32Array(9);
    const boxMask = new Int32Array(9);

    for (let i = 0; i < 81; i++) {
      const v = grid[i];
      if (v === 0) continue;
      const bit = 1 << (v - 1);
      const r = ROW[i];
      const c = COL[i];
      const b = BOX[i];
      if ((rowMask[r] & bit) || (colMask[c] & bit) || (boxMask[b] & bit)) {
        return null; // invalid grid
      }
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;
    }
    return { rowMask, colMask, boxMask };
  }

  /**
   * Count solutions up to `limit` using MRV heuristic + bitmasks.
   */
  function countSolutions(grid, limit) {
    const maxSolutions = limit || 2;
    const work = grid.slice();
    const masks = initMasks(work);
    if (!masks) return 0;

    const { rowMask, colMask, boxMask } = masks;
    let count = 0;

    function backtrack() {
      if (count >= maxSolutions) return;

      // Find empty cell with Minimum Remaining Values (MRV)
      let bestIdx = -1;
      let bestMask = 0;
      let bestCount = 10;

      for (let i = 0; i < 81; i++) {
        if (work[i] !== 0) continue;
        const used = rowMask[ROW[i]] | colMask[COL[i]] | boxMask[BOX[i]];
        const avail = (~used) & 0x1ff;
        const c = POPCOUNT[avail];
        if (c === 0) return; // dead end
        if (c < bestCount) {
          bestCount = c;
          bestIdx = i;
          bestMask = avail;
          if (c === 1) break;
        }
      }

      if (bestIdx === -1) {
        count += 1;
        return;
      }

      const r = ROW[bestIdx];
      const c = COL[bestIdx];
      const b = BOX[bestIdx];

      let m = bestMask;
      while (m !== 0) {
        const bit = m & -m;
        m ^= bit;
        const digit = Math.clz32(bit) ? 32 - Math.clz32(bit) : 1; // 1..9

        work[bestIdx] = digit;
        rowMask[r] |= bit;
        colMask[c] |= bit;
        boxMask[b] |= bit;

        backtrack();

        work[bestIdx] = 0;
        rowMask[r] ^= bit;
        colMask[c] ^= bit;
        boxMask[b] ^= bit;

        if (count >= maxSolutions) return;
      }
    }

    backtrack();
    return count;
  }

  /**
   * Generate a random complete valid 9x9 Sudoku board.
   */
  function generateCompleteBoard() {
    const grid = new Array(81).fill(0);
    const rowMask = new Int32Array(9);
    const colMask = new Int32Array(9);
    const boxMask = new Int32Array(9);
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];

    function fill(idx) {
      if (idx === 81) return true;
      const r = ROW[idx];
      const c = COL[idx];
      const b = BOX[idx];
      const used = rowMask[r] | colMask[c] | boxMask[b];

      const order = shuffle(digits.slice());
      for (let k = 0; k < 9; k++) {
        const d = order[k];
        const bit = 1 << (d - 1);
        if (used & bit) continue;

        grid[idx] = d;
        rowMask[r] |= bit;
        colMask[c] |= bit;
        boxMask[b] |= bit;

        if (fill(idx + 1)) return true;

        grid[idx] = 0;
        rowMask[r] ^= bit;
        colMask[c] ^= bit;
        boxMask[b] ^= bit;
      }
      return false;
    }

    fill(0);
    return grid;
  }

  /**
   * Estimate human solving ease (naked singles count) to make Easy puzzles genuinely smooth.
   */
  function countNakedSinglesStep(grid) {
    const work = grid.slice();
    const masks = initMasks(work);
    if (!masks) return false;
    const { rowMask, colMask, boxMask } = masks;

    let progress = true;
    let remaining = 0;
    for (let i = 0; i < 81; i++) if (work[i] === 0) remaining++;

    while (progress && remaining > 0) {
      progress = false;
      for (let i = 0; i < 81; i++) {
        if (work[i] !== 0) continue;
        const avail = (~(rowMask[ROW[i]] | colMask[COL[i]] | boxMask[BOX[i]])) & 0x1ff;
        if (POPCOUNT[avail] === 1) {
          const digit = 32 - Math.clz32(avail);
          work[i] = digit;
          rowMask[ROW[i]] |= avail;
          colMask[COL[i]] |= avail;
          boxMask[BOX[i]] |= avail;
          remaining--;
          progress = true;
        }
      }
    }
    return remaining;
  }

  /**
   * Generate a unique-solution Sudoku puzzle for the requested difficulty.
   */
  function generatePuzzle(difficultyKey) {
    const spec = DIFFICULTIES[difficultyKey] || DIFFICULTIES.medium;
    let bestCandidate = null;

    // Try up to 4 attempts to meet both clue count and solving smoothness
    for (let attempt = 0; attempt < 4; attempt++) {
      const solution = generateCompleteBoard();
      const puzzle = solution.slice();
      const targetClues =
        spec.minClues + Math.floor(Math.random() * (spec.maxClues - spec.minClues + 1));

      // Remove cells in shuffled order (paired symmetrically first for pleasing aesthetics)
      const pairs = [];
      for (let i = 0; i < 40; i++) {
        pairs.push([i, 80 - i]);
      }
      shuffle(pairs);

      let clues = 81;

      // Try symmetric pair removal first
      for (let p = 0; p < pairs.length && clues - 2 >= targetClues; p++) {
        const [a, b] = pairs[p];
        const savedA = puzzle[a];
        const savedB = puzzle[b];
        puzzle[a] = 0;
        puzzle[b] = 0;

        if (countSolutions(puzzle, 2) === 1) {
          clues -= 2;
        } else {
          puzzle[a] = savedA;
          puzzle[b] = savedB;
        }
      }

      // Single-cell cleanup pass to hit targetClues accurately
      if (clues > targetClues) {
        const singles = shuffle(Array.from({ length: 81 }, (_, i) => i));
        for (let k = 0; k < singles.length && clues > targetClues; k++) {
          const idx = singles[k];
          if (puzzle[idx] === 0) continue;
          const saved = puzzle[idx];
          puzzle[idx] = 0;
          if (countSolutions(puzzle, 2) === 1) {
            clues -= 1;
          } else {
            puzzle[idx] = saved;
          }
        }
      }

      const candidate = {
        difficulty: spec.key,
        puzzle,
        solution,
        clues,
      };

      // For easy mode, prefer puzzles solvable cleanly with singles (or very few non-singles)
      if (spec.key === 'easy') {
        const leftover = countNakedSinglesStep(puzzle);
        if (leftover <= 4) {
          return candidate;
        }
        if (!bestCandidate || leftover < bestCandidate.leftover) {
          bestCandidate = Object.assign({ leftover }, candidate);
        }
      } else if (spec.key === 'hard') {
        if (clues <= spec.maxClues) {
          return candidate;
        }
        if (!bestCandidate || clues < bestCandidate.clues) {
          bestCandidate = candidate;
        }
      } else {
        if (clues <= spec.maxClues) {
          return candidate;
        }
        bestCandidate = candidate;
      }
    }

    return {
      difficulty: bestCandidate.difficulty,
      puzzle: bestCandidate.puzzle,
      solution: bestCandidate.solution,
      clues: bestCandidate.clues,
    };
  }

  function validateSolution(board) {
    if (!Array.isArray(board) || board.length !== 81) return false;
    const masks = initMasks(board);
    if (!masks) return false;
    for (let i = 0; i < 81; i++) {
      if (board[i] < 1 || board[i] > 9) return false;
    }
    return true;
  }

  function isBoardWon(board, solution) {
    for (let i = 0; i < 81; i++) {
      if (board[i] !== solution[i]) return false;
    }
    return true;
  }

  function getDigitCounts(board, solution) {
    const counts = new Int32Array(10); // index 1..9
    for (let i = 0; i < 81; i++) {
      const v = board[i];
      if (v >= 1 && v <= 9 && v === solution[i]) {
        counts[v] += 1;
      }
    }
    return counts;
  }

  function getCandidates(board, idx) {
    if (board[idx] !== 0) return [];
    const used = new Set();
    const peers = PEERS[idx];
    for (let k = 0; k < peers.length; k++) {
      const v = board[peers[k]];
      if (v >= 1 && v <= 9) used.add(v);
    }
    const res = [];
    for (let d = 1; d <= 9; d++) {
      if (!used.has(d)) res.push(d);
    }
    return res;
  }

  /**
   * Choose the best cell to hint:
   * 1. Currently selected cell if empty or incorrect
   * 2. Otherwise the empty/incorrect cell with fewest valid candidates (easiest logical step)
   */
  function pickSmartHintCell(board, solution, selectedIndex) {
    if (
      typeof selectedIndex === 'number' &&
      selectedIndex >= 0 &&
      selectedIndex < 81 &&
      board[selectedIndex] !== solution[selectedIndex]
    ) {
      return selectedIndex;
    }

    let bestIdx = -1;
    let bestScore = 99;
    // Build a clean board (ignoring wrong entries) to score logical candidates
    const clean = board.map((v, i) => (v === solution[i] ? v : 0));

    for (let i = 0; i < 81; i++) {
      if (board[i] === solution[i]) continue;
      const candCount = getCandidates(clean, i).length;
      if (candCount < bestScore) {
        bestScore = candCount;
        bestIdx = i;
        if (candCount <= 1) break;
      }
    }
    return bestIdx;
  }

  /**
   * Detect newly completed row, column, or 3x3 box after placing a correct digit at `idx`.
   */
  function getNewlyCompletedCells(prevBoard, nextBoard, solution, idx) {
    if (nextBoard[idx] !== solution[idx]) return [];
    const r = ROW[idx];
    const c = COL[idx];
    const b = BOX[idx];

    const completed = new Set();

    // Check row
    let rowWas = true;
    let rowNow = true;
    for (let col = 0; col < 9; col++) {
      const i = r * 9 + col;
      if (prevBoard[i] !== solution[i]) rowWas = false;
      if (nextBoard[i] !== solution[i]) rowNow = false;
    }
    if (!rowWas && rowNow) {
      for (let col = 0; col < 9; col++) completed.add(r * 9 + col);
    }

    // Check col
    let colWas = true;
    let colNow = true;
    for (let row = 0; row < 9; row++) {
      const i = row * 9 + c;
      if (prevBoard[i] !== solution[i]) colWas = false;
      if (nextBoard[i] !== solution[i]) colNow = false;
    }
    if (!colWas && colNow) {
      for (let row = 0; row < 9; row++) completed.add(row * 9 + c);
    }

    // Check 3x3 box
    const br = Math.floor(b / 3) * 3;
    const bc = (b % 3) * 3;
    let boxWas = true;
    let boxNow = true;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        const i = (br + dr) * 9 + (bc + dc);
        if (prevBoard[i] !== solution[i]) boxWas = false;
        if (nextBoard[i] !== solution[i]) boxNow = false;
      }
    }
    if (!boxWas && boxNow) {
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          completed.add((br + dr) * 9 + (bc + dc));
        }
      }
    }

    return Array.from(completed);
  }

  const api = {
    DIFFICULTIES,
    ROW,
    COL,
    BOX,
    PEERS,
    countSolutions,
    generatePuzzle,
    validateSolution,
    isBoardWon,
    getDigitCounts,
    getCandidates,
    pickSmartHintCell,
    getNewlyCompletedCells,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.SudokuEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
