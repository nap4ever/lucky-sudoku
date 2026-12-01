/**
 * lucky Sudoku (lucky 数独) — Interactive App Controller
 * Connects SudokuEngine, LuckyStorage, LuckySound, keyboard/touch input,
 * animated Lucky reactions, and responsive desktop + mobile UI.
 */
(function () {
  'use strict';

  const Engine = window.SudokuEngine;
  const Store = window.LuckyStorage;
  const Sound = window.LuckySound;

  const MAX_HINTS = 3;
  const MAX_MISTAKES = 5;

  // ==================== APPLICATION STATE ====================
  let game = null;
  let stats = Store.loadStats();
  let settings = Store.loadSettings();
  let selectedIdx = -1;
  let notesMode = false;
  let lockedDigit = 0;
  let timerHandle = null;
  let pendingConfirmAction = null;
  let toastTimer = null;

  Sound.setEnabled(settings.soundEnabled);

  // ==================== DOM REFERENCES ====================
  const el = {
    boardFrame: document.getElementById('boardFrame'),
    board: document.getElementById('sudokuBoard'),
    numpad: document.getElementById('numpad'),
    timerDisplay: document.getElementById('timerDisplay'),
    timerPauseBtn: document.getElementById('timerPauseBtn'),
    mistakesWrap: document.getElementById('mistakesWrap'),
    mistakesDisplay: document.getElementById('mistakesDisplay'),
    mistakeLabel: document.getElementById('mistakeLabel'),
    pauseOverlay: document.getElementById('pauseOverlay'),
    overlayResumeBtn: document.getElementById('overlayResumeBtn'),

    continueBtn: document.getElementById('continueBtn'),
    continueBtnIcon: document.getElementById('continueBtnIcon'),
    continueBtnLabel: document.getElementById('continueBtnLabel'),
    newGameBtn: document.getElementById('newGameBtn'),
    diffButtons: Array.from(document.querySelectorAll('.diff-btn')),
    compactDifficulty: document.getElementById('compactDifficulty'),

    hintBtn: document.getElementById('hintBtn'),
    hintBadge: document.getElementById('hintBadge'),
    noteBtn: document.getElementById('noteBtn'),
    noteStatePill: document.getElementById('noteStatePill'),
    eraseBtn: document.getElementById('eraseBtn'),
    undoBtn: document.getElementById('undoBtn'),

    recordsCard: document.getElementById('recordsCard'),
    statBestTime: document.getElementById('statBestTime'),
    statCompleted: document.getElementById('statCompleted'),
    statStreak: document.getElementById('statStreak'),
    statDays: document.getElementById('statDays'),

    heroDogBtn: document.getElementById('heroDogBtn'),
    sitDogBtn: document.getElementById('sitDogBtn'),
    sleepDogBtn: document.getElementById('sleepDogBtn'),

    openMenuBtn: document.getElementById('openMenuBtn'),
    toast: document.getElementById('toast'),
    confettiLayer: document.getElementById('confettiLayer'),

    // Records Modal
    recordsModal: document.getElementById('recordsModal'),
    mTotalCompleted: document.getElementById('mTotalCompleted'),
    mCurrentStreak: document.getElementById('mCurrentStreak'),
    mBestStreak: document.getElementById('mBestStreak'),
    mPlayDays: document.getElementById('mPlayDays'),
    mBestEasy: document.getElementById('mBestEasy'),
    mBestMedium: document.getElementById('mBestMedium'),
    mBestHard: document.getElementById('mBestHard'),
    mCountEasy: document.getElementById('mCountEasy'),
    mCountMedium: document.getElementById('mCountMedium'),
    mCountHard: document.getElementById('mCountHard'),
    checkinStrip: document.getElementById('checkinStrip'),
    historyList: document.getElementById('historyList'),
    copySyncBtn: document.getElementById('copySyncBtn'),
    syncInput: document.getElementById('syncInput'),
    importSyncBtn: document.getElementById('importSyncBtn'),

    // Menu Modal
    menuModal: document.getElementById('menuModal'),
    optSound: document.getElementById('optSound'),
    optAutoNotes: document.getElementById('optAutoNotes'),
    optHighlightSame: document.getElementById('optHighlightSame'),
    optMistakeLimit: document.getElementById('optMistakeLimit'),
    menuOpenRecordsBtn: document.getElementById('menuOpenRecordsBtn'),
    resetStatsBtn: document.getElementById('resetStatsBtn'),

    // Win Modal
    winModal: document.getElementById('winModal'),
    winLuckyPortrait: document.getElementById('winLuckyPortrait'),
    winLucky: document.getElementById('winLucky'),
    winNewBestBadge: document.getElementById('winNewBestBadge'),
    winSubtitle: document.getElementById('winSubtitle'),
    winAccuracy: document.getElementById('winAccuracy'),
    winDiff: document.getElementById('winDiff'),
    winTime: document.getElementById('winTime'),
    winStreak: document.getElementById('winStreak'),
    winViewRecordsBtn: document.getElementById('winViewRecordsBtn'),
    winPlayAgainBtn: document.getElementById('winPlayAgainBtn'),

    // Lose Modal
    loseModal: document.getElementById('loseModal'),
    reviveHeart: document.getElementById('reviveHeart'),
    secondChanceBtn: document.getElementById('secondChanceBtn'),
    restartSameBtn: document.getElementById('restartSameBtn'),
    loseNewGameBtn: document.getElementById('loseNewGameBtn'),

    // Confirm Modal
    confirmModal: document.getElementById('confirmModal'),
    confirmDesc: document.getElementById('confirmDesc'),
    confirmCancelBtn: document.getElementById('confirmCancelBtn'),
    confirmOkBtn: document.getElementById('confirmOkBtn'),
  };

  // Pre-build 81 cells & 9 number pad buttons
  const cellNodes = [];
  const numBtnNodes = [];

  function buildBoardDOM() {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 81; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.dataset.idx = String(i);
      btn.dataset.row = String(Engine.ROW[i]);
      btn.dataset.col = String(Engine.COL[i]);
      btn.setAttribute('role', 'gridcell');
      btn.setAttribute('aria-label', `第 ${Engine.ROW[i] + 1} 行第 ${Engine.COL[i] + 1} 列`);
      btn.addEventListener('click', () => handleSelectCell(i));
      cellNodes.push(btn);
      frag.appendChild(btn);
    }
    el.board.innerHTML = '';
    el.board.appendChild(frag);
  }

  function buildNumpadDOM() {
    const frag = document.createDocumentFragment();
    for (let d = 1; d <= 9; d++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'num-btn';
      btn.dataset.digit = String(d);
      btn.setAttribute('aria-label', `数字 ${d}`);
      btn.innerHTML = `<span class="num-digit">${d}</span><span class="num-rem"></span>`;
      btn.title = '长按锁定数字';
      bindDigitButton(btn, d);
      numBtnNodes.push(btn);
      frag.appendChild(btn);
    }
    el.numpad.innerHTML = '';
    el.numpad.appendChild(frag);
  }

  function bindDigitButton(btn, digit) {
    let pressTimer;
    let skipClick = false;
    let startX, startY;
    function cancelPress() {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    btn.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      cancelPress();
      skipClick = false;
      startX = event.clientX;
      startY = event.clientY;
      if (game?.status !== 'playing') return;
      pressTimer = setTimeout(() => {
        pressTimer = null;
        skipClick = true;
        if (game?.status !== 'playing' || document.hidden || isAnyModalOpen()) return;
        lockedDigit = lockedDigit === digit ? 0 : digit;
        renderNumpad();
        renderBoard();
      }, 450);
    });
    btn.addEventListener('pointermove', event => {
      if (pressTimer && Math.hypot(event.clientX - startX, event.clientY - startY) > 10) {
        skipClick = true;
        cancelPress();
      }
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) {
      btn.addEventListener(type, cancelPress);
    }
    btn.addEventListener('contextmenu', event => event.preventDefault());
    btn.addEventListener('keydown', () => { skipClick = false; });
    btn.addEventListener('click', () => {
      if (skipClick) {
        skipClick = false;
        return;
      }
      if (lockedDigit) {
        lockedDigit = lockedDigit === digit ? 0 : digit;
        renderNumpad();
        renderBoard();
        return;
      }
      handleDigitInput(digit);
    });
  }

  // ==================== LUCKY FEEDBACK & TOAST ====================
  function showToast(msg, duration) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('show');
    }, duration || 2100);
  }

  function petLucky(btnEl, isSleeping) {
    Sound.pet();
    settings.petCount = (settings.petCount || 0) + 1;
    Store.saveSettings(settings);

    if (isSleeping) {
      btnEl.classList.remove('pet-bounce');
      void btnEl.offsetWidth;
      btnEl.classList.add('pet-bounce');
    }
  }

  function burstConfetti() {
    const colors = ['#ffd752', '#ff7a90', '#7cc4fa', '#84cc58', '#f5a65b', '#c69df7'];
    el.confettiLayer.innerHTML = '';
    for (let i = 0; i < 52; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.backgroundColor = colors[i % colors.length];
      piece.style.width = `${7 + Math.random() * 6}px`;
      piece.style.height = `${7 + Math.random() * 6}px`;
      piece.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
      piece.style.animationDelay = `${Math.random() * 0.45}s`;
      el.confettiLayer.appendChild(piece);
    }
    setTimeout(() => {
      el.confettiLayer.innerHTML = '';
    }, 3900);
  }

  // ==================== GAME LIFECYCLE ====================
  function createFreshGame(difficultyKey, options) {
    const autoStart = Boolean(options && options.autoStart);
    const diff = Engine.DIFFICULTIES[difficultyKey] ? difficultyKey : 'medium';
    const generated = Engine.generatePuzzle(diff);

    stopTimer();
    game = {
      id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      difficulty: generated.difficulty,
      puzzle: generated.puzzle,
      solution: generated.solution,
      board: generated.puzzle.slice(),
      notes: Array.from({ length: 81 }, () => []),
      hintedCells: [],
      elapsedSec: 0,
      mistakes: 0,
      chancesLeft: MAX_MISTAKES,
      revives: 0,
      maxMistakes: MAX_MISTAKES,
      hintsLeft: MAX_HINTS,
      hintsUsed: 0,
      undoStack: [],
      status: autoStart ? 'playing' : 'ready', // 'ready' | 'playing' | 'paused' | 'won' | 'lost'
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    // Select a nice center-ish empty cell initially (like reference image!)
    selectedIdx = findInitialFocusCell(game.board);
    notesMode = false;
    lockedDigit = 0;
    stats = Store.markTodayPlayed(stats);
    Store.saveGame(game);
    if (autoStart) {
      startTimer();
    }
    renderAll();
  }

  function findInitialFocusCell(board) {
    if (board[40] === 0) return 40; // center cell (4,4)
    // Prefer an empty cell close to center
    let best = -1;
    let bestDist = 999;
    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const dist = Math.abs(Engine.ROW[i] - 4) + Math.abs(Engine.COL[i] - 4);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return best !== -1 ? best : 40;
  }

  function hasUnfinishedProgress() {
    if (!game || game.status === 'ready' || game.status === 'won' || game.status === 'lost') {
      return false;
    }
    if (game.elapsedSec >= 10) return true;
    for (let i = 0; i < 81; i++) {
      if (game.puzzle[i] === 0 && (game.board[i] !== 0 || game.notes[i].length > 0)) {
        return true;
      }
    }
    return false;
  }

  function requestNewGame(targetDifficulty) {
    const diff = targetDifficulty || (game ? game.difficulty : 'medium');
    if (hasUnfinishedProgress()) {
      const diffLabel = Engine.DIFFICULTIES[diff].label;
      el.confirmDesc.textContent = `当前棋盘还有未完成的进度，要放弃并开始一局新的「${diffLabel}」数独吗？`;
      pendingConfirmAction = () => createFreshGame(diff, { autoStart: false });
      openModal('confirmModal');
    } else {
      createFreshGame(diff, { autoStart: false });
    }
  }

  function restartSamePuzzle() {
    if (!game) return;
    game.board = game.puzzle.slice();
    game.notes = Array.from({ length: 81 }, () => []);
    game.hintedCells = [];
    game.elapsedSec = 0;
    game.mistakes = 0;
    game.maxMistakes = MAX_MISTAKES;
    game.chancesLeft = MAX_MISTAKES;
    game.revives = 0;
    game.hintsLeft = MAX_HINTS;
    game.hintsUsed = 0;
    game.undoStack = [];
    game.status = 'playing';
    selectedIdx = findInitialFocusCell(game.board);
    notesMode = false;
    lockedDigit = 0;
    Store.saveGame(game);
    startTimer();
    renderAll();
    showToast('已重置本局，加油！');
  }

  function togglePause(forceState) {
    if (!game || game.status === 'won' || game.status === 'lost') {
      createFreshGame(game ? game.difficulty : 'medium', { autoStart: true });
      return;
    }

    // If waiting on the initial Gaussian-blurred start screen, start the game!
    if (game.status === 'ready') {
      if (forceState === true) return;
      game.status = 'playing';
      startTimer();
      Store.saveGame(game);
      renderControls();
      return;
    }

    const shouldPause =
      typeof forceState === 'boolean' ? forceState : game.status === 'playing';

    if (shouldPause) {
      game.status = 'paused';
      lockedDigit = 0;
      renderNumpad();
      renderBoard();
      stopTimer();
      Store.saveGame(game);
    } else {
      game.status = 'playing';
      startTimer();
      Store.saveGame(game);
    }
    renderControls();
  }

  function startTimer() {
    stopTimer();
    if (!game || game.status !== 'playing') return;
    timerHandle = setInterval(() => {
      if (!game || game.status !== 'playing') return;
      if (document.hidden) return;
      game.elapsedSec += 1;
      el.timerDisplay.textContent = Store.formatTime(game.elapsedSec);
      if (game.elapsedSec % 5 === 0) {
        Store.saveGame(game);
      }
    }, 1000);
  }

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  // ==================== GAMEPLAY ACTIONS ====================
  function handleSelectCell(idx) {
    if (!game || game.status !== 'playing') return;
    selectedIdx = idx;
    if (lockedDigit && !game.puzzle[idx] && game.board[idx] !== game.solution[idx]) {
      handleDigitInput(lockedDigit);
      return;
    }
    Sound.click();
    renderBoard();
    renderNumpad();
  }

  function pushUndoSnapshot(changedCells) {
    const snap = changedCells.map((idx) => ({
      idx,
      val: game.board[idx],
      notes: game.notes[idx].slice(),
    }));
    game.undoStack.push(snap);
  }

  function handleDigitInput(digit) {
    if (!game || game.status !== 'playing') return;
    if (selectedIdx < 0 || selectedIdx > 80) {
      showToast('先点选一个空格再填数字哦～');
      return;
    }

    // Cannot overwrite original fixed clues or already-correct cells
    if (game.puzzle[selectedIdx] !== 0) {
      Sound.click();
      return;
    }

    stats = Store.markTodayPlayed(stats);

    // ---- NOTES MODE ----
    if (notesMode) {
      if (game.board[selectedIdx] !== 0) {
        // If the cell currently holds a wrong value, clear it and start taking notes
        if (game.board[selectedIdx] === game.solution[selectedIdx]) {
          return;
        }
        pushUndoSnapshot([selectedIdx]);
        game.board[selectedIdx] = 0;
        game.notes[selectedIdx] = [digit];
      } else {
        pushUndoSnapshot([selectedIdx]);
        const list = game.notes[selectedIdx];
        const pos = list.indexOf(digit);
        if (pos >= 0) {
          list.splice(pos, 1);
        } else {
          list.push(digit);
          list.sort((a, b) => a - b);
        }
      }
      Sound.note();
      Store.saveGame(game);
      renderAll();
      return;
    }

    // ---- NORMAL DIGIT ENTRY ----
    if (game.board[selectedIdx] === digit) {
      // Tapping the same wrong number toggles/clears it nicely
      if (digit !== game.solution[selectedIdx]) {
        handleErase();
      }
      return;
    }

    const prevBoard = game.board.slice();
    const isCorrect = digit === game.solution[selectedIdx];

    // Collect cells affected for undo (selected cell + peer notes auto-cleaned if correct)
    const peersToClean = [];
    if (isCorrect && settings.autoCleanNotes) {
      const peers = Engine.PEERS[selectedIdx];
      for (let k = 0; k < peers.length; k++) {
        const pIdx = peers[k];
        if (game.notes[pIdx].includes(digit)) {
          peersToClean.push(pIdx);
        }
      }
    }

    pushUndoSnapshot([selectedIdx, ...peersToClean]);

    game.board[selectedIdx] = digit;
    game.notes[selectedIdx] = [];

    if (isCorrect) {
      for (let k = 0; k < peersToClean.length; k++) {
        const pIdx = peersToClean[k];
        game.notes[pIdx] = game.notes[pIdx].filter((n) => n !== digit);
      }

      const newlyCompleted = Engine.getNewlyCompletedCells(
        prevBoard,
        game.board,
        game.solution,
        selectedIdx
      );

      if (Engine.isBoardWon(game.board, game.solution)) {
        handleWin();
        return;
      }

      if (newlyCompleted.length > 0) {
        Sound.unitComplete();
      } else {
        Sound.place();
      }

      Store.saveGame(game);
      renderAll();

      // Animate placed cell and newly completed units
      animateCell(selectedIdx, 'pop-in');
      newlyCompleted.forEach((cIdx) => animateCell(cIdx, 'unit-celebrate'));
    } else {
      // Incorrect entry
      game.mistakes += 1;
      if (settings.mistakeLimitEnabled) game.chancesLeft = Math.max(0, game.chancesLeft - 1);
      Sound.error();
      Store.saveGame(game);
      renderAll();
      animateCell(selectedIdx, 'shake');

      if (settings.mistakeLimitEnabled && game.chancesLeft === 0) {
        handleLose();
      }
    }
  }

  function handleErase() {
    if (!game || game.status !== 'playing') return;
    if (selectedIdx < 0 || selectedIdx > 80) return;
    if (game.puzzle[selectedIdx] !== 0) return;
    if (game.board[selectedIdx] === 0 && game.notes[selectedIdx].length === 0) return;

    pushUndoSnapshot([selectedIdx]);
    game.board[selectedIdx] = 0;
    game.notes[selectedIdx] = [];
    Sound.erase();
    Store.saveGame(game);
    renderAll();
  }

  function handleUndo() {
    if (!game || game.status !== 'playing') return;
    if (!game.undoStack || game.undoStack.length === 0) {
      showToast('没有可以撤销的步骤啦');
      return;
    }

    const snap = game.undoStack.pop();
    for (let k = 0; k < snap.length; k++) {
      const item = snap[k];
      game.board[item.idx] = item.val;
      game.notes[item.idx] = item.notes.slice();
    }
    if (snap.length > 0) {
      selectedIdx = snap[0].idx;
    }

    Sound.erase();
    Store.saveGame(game);
    renderAll();
  }

  function handleHint() {
    if (!game || game.status !== 'playing') return;
    if (game.hintsLeft <= 0) {
      showToast('本局的 3 次提示已经用完啦～');
      return;
    }

    const targetIdx = Engine.pickSmartHintCell(game.board, game.solution, selectedIdx);
    if (targetIdx === -1) return;

    const prevBoard = game.board.slice();
    const answer = game.solution[targetIdx];

    const peersToClean = [];
    if (settings.autoCleanNotes) {
      const peers = Engine.PEERS[targetIdx];
      for (let k = 0; k < peers.length; k++) {
        const pIdx = peers[k];
        if (game.notes[pIdx].includes(answer)) {
          peersToClean.push(pIdx);
        }
      }
    }

    pushUndoSnapshot([targetIdx, ...peersToClean]);

    game.board[targetIdx] = answer;
    game.notes[targetIdx] = [];
    for (let k = 0; k < peersToClean.length; k++) {
      const pIdx = peersToClean[k];
      game.notes[pIdx] = game.notes[pIdx].filter((n) => n !== answer);
    }

    if (!Array.isArray(game.hintedCells)) game.hintedCells = [];
    if (!game.hintedCells.includes(targetIdx)) {
      game.hintedCells.push(targetIdx);
    }

    game.hintsLeft -= 1;
    game.hintsUsed = (game.hintsUsed || 0) + 1;
    selectedIdx = targetIdx;

    if (Engine.isBoardWon(game.board, game.solution)) {
      handleWin();
      return;
    }

    Sound.hint();
    if (window.innerWidth < 860) showToast('已使用一次提示', 1800);
    Store.saveGame(game);
    renderAll();

    animateCell(targetIdx, 'pop-in');
    const newlyCompleted = Engine.getNewlyCompletedCells(
      prevBoard,
      game.board,
      game.solution,
      targetIdx
    );
    newlyCompleted.forEach((cIdx) => animateCell(cIdx, 'unit-celebrate'));
  }

  function toggleNotesMode() {
    notesMode = !notesMode;
    Sound.click();
    renderControls();
    if (window.innerWidth < 860) {
      showToast(notesMode ? '✏️ 笔记模式已开启' : '✏️ 笔记模式已关闭', 1100);
    }
  }

  function handleWin(luckyAssist = false) {
    lockedDigit = 0;
    game.status = 'won';
    stopTimer();
    Store.saveGame(game);

    const outcome = Store.recordWin(stats, {
      gameId: game.id,
      difficulty: game.difficulty,
      timeSec: game.elapsedSec,
      mistakes: game.mistakes,
      revives: game.revives,
      hintsUsed: game.hintsUsed || 0,
      luckyAssist,
    });
    stats = outcome.stats;

    Sound.win();
    burstConfetti();
    renderAll();

    // Populate Victory Modal
    const diffInfo = Engine.DIFFICULTIES[game.difficulty] || Engine.DIFFICULTIES.medium;
    el.winDiff.textContent = diffInfo.label;
    el.winTime.textContent = Store.formatTime(game.elapsedSec);
    el.winStreak.textContent = `${stats.currentStreak} 局`;
    el.winNewBestBadge.classList.toggle('hidden', !(outcome.isNewBest || outcome.isDiffBest));
    el.winSubtitle.textContent =
      game.mistakes === 0
        ? '零失误完美通关！Lucky 探出头来，冲你笑了！'
        : '完成啦！Lucky 为你高兴！';

    if (luckyAssist) el.winSubtitle.textContent = 'Lucky 帮忙完成了这一局！';
    el.winAccuracy.textContent = `累计失误 ${game.mistakes} 次 · 续命 ${game.revives} 次`;

    setTimeout(() => openModal('winModal'), 360);
  }

  function handleLose() {
    lockedDigit = 0;
    game.status = 'lost';
    stopTimer();
    Store.saveGame(game);
    stats = Store.recordLoss(stats);
    renderAll();
    showReviveOffer();
  }

  function showReviveOffer() {
    document.querySelector('.app-shell').inert = true;
    openModal('loseModal');
    el.secondChanceBtn.focus({ preventScroll: true });
  }

  async function acceptSecondChance() {
    if (game?.status !== 'lost') return;
    // Clear any currently wrong cells so she has a clean slate, grant 1 extra chance
    for (let i = 0; i < 81; i++) {
      if (game.board[i] !== 0 && game.board[i] !== game.solution[i]) {
        game.board[i] = 0;
      }
    }
    game.chancesLeft = 1;
    game.revives += 1;
    game.status = 'playing';
    Store.saveGame(game);
    const resumedGame = game;
    Sound.click();
    el.loseModal.classList.add('is-receiving');
    const actions = [el.secondChanceBtn, el.restartSameBtn, el.loseNewGameBtn];
    actions.forEach(button => { button.disabled = true; });
    const drop = el.reviveHeart.getAnimations?.()[0];
    if (drop) await drop.finished.catch(() => {});
    closeModal('loseModal');
    el.loseModal.classList.remove('is-receiving');
    actions.forEach(button => { button.disabled = false; });
    if (game !== resumedGame || game.status !== 'playing') return;
    startTimer();
    renderAll();
    cellNodes[selectedIdx]?.focus({ preventScroll: true });
    if (window.innerWidth < 860) showToast('已续命，可以继续本局', 1800);
  }

  function animateCell(idx, className) {
    const node = cellNodes[idx];
    if (!node) return;
    node.classList.remove(className);
    void node.offsetWidth;
    node.classList.add(className);
    setTimeout(() => node.classList.remove(className), 680);
  }

  // ==================== RENDERING ====================
  function renderAll() {
    renderBoard();
    renderNumpad();
    renderControls();
    renderStatsSummary();
  }

  function renderBoard() {
    if (!game) return;

    const selVal = lockedDigit || (selectedIdx >= 0 ? game.board[selectedIdx] : 0);
    const selRow = selectedIdx >= 0 ? Engine.ROW[selectedIdx] : -1;
    const selCol = selectedIdx >= 0 ? Engine.COL[selectedIdx] : -1;
    const selBox = selectedIdx >= 0 ? Engine.BOX[selectedIdx] : -1;
    const hintedSet = new Set(game.hintedCells || []);

    for (let i = 0; i < 81; i++) {
      const node = cellNodes[i];
      const val = game.board[i];
      const isGiven = game.puzzle[i] !== 0;
      const isError = val !== 0 && val !== game.solution[i];
      const isSelected = i === selectedIdx;
      const isPeer =
        selectedIdx >= 0 &&
        !isSelected &&
        (Engine.ROW[i] === selRow || Engine.COL[i] === selCol || Engine.BOX[i] === selBox);
      const isSameNum =
        settings.highlightSameNumber &&
        selVal !== 0 &&
        val === selVal &&
        !isSelected;

      node.className = 'cell';
      if (isGiven) node.classList.add('given');
      else if (val !== 0 && hintedSet.has(i) && !isError) node.classList.add('hint-val');
      else if (val !== 0) node.classList.add('user-val');

      if (isPeer) node.classList.add('peer');
      if (isSameNum) node.classList.add('same-num');
      if (isSelected) node.classList.add('selected');
      if (isError) node.classList.add('error');

      if (val !== 0) {
        if (node.textContent !== String(val) || node.childElementCount > 0) {
          node.textContent = String(val);
        }
      } else {
        const notes = game.notes[i];
        if (notes && notes.length > 0) {
          let html = '<div class="notes-grid">';
          for (let d = 1; d <= 9; d++) {
            const has = notes.includes(d);
            const match =
              has && settings.highlightSameNumber && selVal === d ? ' note-match' : '';
            html += `<span class="note-digit${match}">${has ? d : ''}</span>`;
          }
          html += '</div>';
          node.innerHTML = html;
        } else if (node.innerHTML !== '') {
          node.innerHTML = '';
        }
      }
    }
  }

  function renderNumpad() {
    if (!game) return;
    const counts = Engine.getDigitCounts(game.board, game.solution);
    const activeDigit = lockedDigit || (selectedIdx >= 0 ? game.board[selectedIdx] : 0);

    for (let d = 1; d <= 9; d++) {
      const btn = numBtnNodes[d - 1];
      const rem = 9 - counts[d];
      const isDone = rem <= 0;
      btn.classList.toggle('completed', isDone);
      btn.setAttribute('aria-pressed', String(lockedDigit === d));
      btn.classList.toggle('active-digit', !isDone && activeDigit === d);
      const remSpan = btn.querySelector('.num-rem');
      if (remSpan) {
        remSpan.textContent = isDone ? '✓' : String(rem);
      }
    }
  }

  function renderControls() {
    if (!game) return;

    // Timer & Mistakes
    el.timerDisplay.textContent = Store.formatTime(game.elapsedSec);
    el.mistakeLabel.textContent = settings.mistakeLimitEnabled ? '剩余机会' : '累计失误';
    el.mistakesDisplay.textContent = `${settings.mistakeLimitEnabled ? game.chancesLeft : game.mistakes} 次`;
    el.mistakesWrap.classList.toggle('warn', settings.mistakeLimitEnabled && game.chancesLeft <= 1);
    document.body.classList.toggle('in-game', game.status === 'playing' || game.status === 'paused');
    el.compactDifficulty.value = game.difficulty;

    // Ready / Pause Blur Overlay & Primary Start/Continue/Pause Button
    const isReady = game.status === 'ready';
    const isPaused = game.status === 'paused';
    const isBlurred = isReady || isPaused;
    const isFinished = game.status === 'won' || game.status === 'lost';

    el.boardFrame.classList.toggle('is-blurred', isBlurred);
    el.pauseOverlay.classList.toggle('hidden', !isBlurred);
    el.pauseOverlay.setAttribute('aria-hidden', String(!isBlurred));

    if (isReady) {
      el.overlayResumeBtn.textContent = '▶ 开始游戏';
    } else if (isPaused) {
      el.overlayResumeBtn.textContent = '▶ 继续游戏';
    }

    if (isFinished) {
      el.continueBtnIcon.textContent = '▶';
      el.continueBtnLabel.textContent = '再来一局';
    } else if (isReady) {
      el.continueBtnIcon.textContent = '▶';
      el.continueBtnLabel.textContent = '开始游戏';
    } else if (isPaused) {
      el.continueBtnIcon.textContent = '▶';
      el.continueBtnLabel.textContent = '继续游戏';
    } else {
      el.continueBtnIcon.textContent = '⏸';
      el.continueBtnLabel.textContent = '暂停游戏';
    }

    // Difficulty buttons
    el.diffButtons.forEach((btn) => {
      const active = btn.dataset.difficulty === game.difficulty;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
    });

    // Tools
    el.hintBadge.textContent = String(game.hintsLeft);
    el.hintBadge.classList.toggle('empty', game.hintsLeft <= 0);
    el.hintBtn.disabled = game.hintsLeft <= 0 || game.status !== 'playing';

    el.noteBtn.classList.toggle('active', notesMode);
    el.noteBtn.setAttribute('aria-pressed', String(notesMode));
    el.noteStatePill.textContent = notesMode ? '开' : '关';

    el.undoBtn.disabled = !game.undoStack || game.undoStack.length === 0 || game.status !== 'playing';
  }

  function renderStatsSummary() {
    const overallBest = Store.getOverallBestTime(stats);
    el.statBestTime.textContent = Store.formatTime(overallBest);
    el.statCompleted.textContent = `${stats.totalCompleted} 局`;
    el.statStreak.textContent = `${stats.currentStreak} 局`;
    el.statDays.textContent = `${Math.max(1, stats.playedDates.length)} 天`;
  }

  function renderRecordsModal() {
    el.mTotalCompleted.textContent = String(stats.totalCompleted);
    el.mCurrentStreak.textContent = String(stats.currentStreak);
    el.mBestStreak.textContent = String(stats.bestStreak);
    el.mPlayDays.textContent = String(Math.max(1, stats.playedDates.length));

    el.mBestEasy.textContent = Store.formatTime(stats.bestTimes.easy);
    el.mBestMedium.textContent = Store.formatTime(stats.bestTimes.medium);
    el.mBestHard.textContent = Store.formatTime(stats.bestTimes.hard);
    el.mCountEasy.textContent = `${stats.completedByDiff.easy} 局`;
    el.mCountMedium.textContent = `${stats.completedByDiff.medium} 局`;
    el.mCountHard.textContent = `${stats.completedByDiff.hard} 局`;

    // Build 14-day check-in calendar
    const todayStr = Store.getTodayStr();
    const playedSet = new Set(stats.playedDates);
    const checkinFrag = document.createDocumentFragment();
    for (let offset = 13; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const ds = Store.getTodayStr(d);
      const cell = document.createElement('div');
      cell.className = 'checkin-day';
      if (playedSet.has(ds)) cell.classList.add('played');
      if (ds === todayStr) cell.classList.add('today');
      cell.innerHTML = `<span class="checkin-mark">${playedSet.has(ds) ? '🐾' : '·'}</span><span>${d.getMonth() + 1}/${d.getDate()}</span>`;
      checkinFrag.appendChild(cell);
    }
    el.checkinStrip.innerHTML = '';
    el.checkinStrip.appendChild(checkinFrag);

    // Recent History
    if (!stats.history || stats.history.length === 0) {
      el.historyList.innerHTML = '<div class="history-empty">还没有通关记录，快去完成第一局数独吧！🐾</div>';
    } else {
      const diffLabels = { easy: '简单', medium: '中等', hard: '困难' };
      const frag = document.createDocumentFragment();
      stats.history.slice(0, 20).forEach((item) => {
        const row = document.createElement('div');
        row.className = 'history-item';
        const dKey = item.difficulty || 'medium';
        row.innerHTML = `
          <div class="history-left">
            <span class="diff-tag ${dKey}">${diffLabels[dKey] || '中等'}</span>
            ${item.luckyAssist ? '<span class="history-date">Lucky 帮忙完成</span>' : ''}
            <span class="history-date">${item.date || ''}</span>
          </div>
          <div class="history-right">
            <span class="mono">${Store.formatTime(item.timeSec)}</span>
            <span class="history-date">${item.mistakes ? `${item.mistakes}误` : '零失误'}</span>
            ${item.revives > 0 ? `<span class="history-date">续命 ${Number(item.revives)} 次</span>` : ''}
          </div>
        `;
        frag.appendChild(row);
      });
      el.historyList.innerHTML = '';
      el.historyList.appendChild(frag);
    }
  }

  function renderSettingsModal() {
    el.optSound.checked = Boolean(settings.soundEnabled);
    el.optAutoNotes.checked = Boolean(settings.autoCleanNotes);
    el.optHighlightSame.checked = Boolean(settings.highlightSameNumber);
    el.optMistakeLimit.checked = Boolean(settings.mistakeLimitEnabled);
  }

  // ==================== MODALS ====================
  function showWinLucky() {
    const poster = el.winLucky.cloneNode();
    poster.addEventListener('error', () => {
      poster.alt = 'Lucky';
      poster.src = './assets/lucky/lucky-idle.png';
    }, { once: true });
    el.winLuckyPortrait.replaceChildren(poster);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const animation = el.winLucky.cloneNode();
    animation.removeAttribute('id');
    animation.onload = () => poster.replaceWith(animation);
    animation.src = './assets/lucky/lucky-win.gif';
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    if (id === 'recordsModal') renderRecordsModal();
    if (id === 'menuModal') renderSettingsModal();
    if (id === 'winModal') showWinLucky();
    modal.classList.remove('hidden');
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    if (id === 'loseModal') document.querySelector('.app-shell').inert = false;
    modal.classList.add('hidden');
  }

  function isAnyModalOpen() {
    return Boolean(document.querySelector('.modal-backdrop:not(.hidden)'));
  }

  // ==================== EVENT BINDINGS ====================
  function bindPetWinGesture() {
    const requiredTaps = 10;
    const maxGapMs = 350;
    const windowMs = 2200;
    const taps = [];
    let lastDog = null;

    function reset() {
      taps.length = 0;
      lastDog = null;
    }

    document.addEventListener('keydown', reset, true);
    document.addEventListener('visibilitychange', reset);
    window.addEventListener('blur', reset);
    // Capture every click, including taps during an ongoing petting animation.
    document.addEventListener('click', event => {
      const dog = event.target.closest?.('button');
      if ((dog !== el.heroDogBtn && dog !== el.sitDogBtn) || event.detail === 0 ||
          event.button !== 0 || game?.status !== 'playing' || isAnyModalOpen()) {
        reset();
        return;
      }

      const now = event.timeStamp;
      if (dog !== lastDog || now - taps[taps.length - 1] > maxGapMs) reset();
      lastDog = dog;
      while (taps.length && now - taps[0] > windowMs) taps.shift();
      taps.push(now);
      if (taps.length !== requiredTaps) return;

      reset();
      game.board = game.solution.slice();
      game.notes = game.board.map(() => []);
      game.undoStack = [];
      handleWin(true);
    }, true);
  }

  function bindEvents() {
    bindPetWinGesture();
    // Primary action buttons
    el.continueBtn.addEventListener('click', () => {
      Sound.click();
      togglePause();
    });
    el.overlayResumeBtn.addEventListener('click', () => {
      Sound.click();
      togglePause(false);
    });
    el.timerPauseBtn.addEventListener('click', () => {
      Sound.click();
      if (game && (game.status === 'ready' || game.status === 'playing' || game.status === 'paused')) {
        togglePause();
      }
    });
    el.newGameBtn.addEventListener('click', () => {
      Sound.click();
      requestNewGame(game ? game.difficulty : 'medium');
    });

    // Difficulty selection
    el.compactDifficulty.addEventListener('change', () => {
      const target = el.compactDifficulty.value;
      el.compactDifficulty.value = game.difficulty;
      requestNewGame(target);
    });
    el.diffButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        const target = btn.dataset.difficulty;
        if (game && game.difficulty === target && (game.status === 'playing' || game.status === 'ready')) {
          showToast(`当前已经是「${Engine.DIFFICULTIES[target].label}」难度啦～`, 1400);
          return;
        }
        requestNewGame(target);
      });
    });

    // Tools
    el.hintBtn.addEventListener('click', handleHint);
    el.noteBtn.addEventListener('click', toggleNotesMode);
    el.eraseBtn.addEventListener('click', handleErase);
    el.undoBtn.addEventListener('click', handleUndo);

    // Petting Lucky!
    for (const button of [el.heroDogBtn, el.sitDogBtn]) {
      const pet = new window.LuckyPet(button);
      button.addEventListener('click', () => {
        if (pet.play('Petting')) petLucky(button, false);
      });
    }
    el.sleepDogBtn.addEventListener('click', () => petLucky(el.sleepDogBtn, true));

    // Records card & Menu button
    el.recordsCard.addEventListener('click', () => {
      Sound.click();
      openModal('recordsModal');
    });
    el.recordsCard.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openModal('recordsModal');
      }
    });
    el.openMenuBtn.addEventListener('click', () => {
      Sound.click();
      openModal('menuModal');
    });

    // Close modals by button or backdrop click
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        closeModal(btn.dataset.closeModal);
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop && backdrop !== el.loseModal) {
          backdrop.classList.add('hidden');
        }
      });
    });

    // Settings toggles
    el.optSound.addEventListener('change', () => {
      settings.soundEnabled = el.optSound.checked;
      Sound.setEnabled(settings.soundEnabled);
      Store.saveSettings(settings);
      if (settings.soundEnabled) Sound.click();
    });
    el.optAutoNotes.addEventListener('change', () => {
      settings.autoCleanNotes = el.optAutoNotes.checked;
      Store.saveSettings(settings);
    });
    el.optHighlightSame.addEventListener('change', () => {
      settings.highlightSameNumber = el.optHighlightSame.checked;
      Store.saveSettings(settings);
      renderBoard();
    });
    el.optMistakeLimit.addEventListener('change', () => {
      settings.mistakeLimitEnabled = el.optMistakeLimit.checked;
      Store.saveSettings(settings);
      renderControls();
    });

    el.menuOpenRecordsBtn.addEventListener('click', () => {
      Sound.click();
      closeModal('menuModal');
      openModal('recordsModal');
    });

    let resetArmed = false;
    let resetTimer = null;
    el.resetStatsBtn.addEventListener('click', () => {
      if (!resetArmed) {
        resetArmed = true;
        el.resetStatsBtn.textContent = '再点一次确认清空所有记录';
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          resetArmed = false;
          el.resetStatsBtn.textContent = '清空本地统计记录';
        }, 3500);
      } else {
        resetArmed = false;
        el.resetStatsBtn.textContent = '清空本地统计记录';
        stats = Store.resetAllStats();
        stats = Store.markTodayPlayed(stats);
        renderStatsSummary();
        showToast('已清空本地统计记录');
        closeModal('menuModal');
      }
    });

    // Cross-device sync code
    el.copySyncBtn.addEventListener('click', async () => {
      const code = Store.exportSyncCode();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(code);
          showToast('同步码已复制！粘贴到另一台设备即可合并记录');
        } else {
          el.syncInput.value = code;
          el.syncInput.select();
          document.execCommand('copy');
          showToast('同步码已复制到剪贴板！');
        }
      } catch (_) {
        el.syncInput.value = code;
        el.syncInput.select();
        showToast('已生成同步码在输入框中，手动全选复制即可');
      }
    });

    el.importSyncBtn.addEventListener('click', () => {
      const val = el.syncInput.value.trim();
      if (!val) {
        showToast('请先粘贴 LUCKY1:... 同步码');
        return;
      }
      try {
        stats = Store.importSyncCode(val);
        settings = Store.loadSettings();
        el.syncInput.value = '';
        renderStatsSummary();
        renderRecordsModal();
        Sound.hint();
        showToast('🎉 记录合并同步成功！');
      } catch (err) {
        showToast(err.message || '同步码无效，请检查后重试');
      }
    });

    // Win modal actions
    el.winViewRecordsBtn.addEventListener('click', () => {
      Sound.click();
      closeModal('winModal');
      openModal('recordsModal');
    });
    el.winPlayAgainBtn.addEventListener('click', () => {
      Sound.click();
      closeModal('winModal');
      createFreshGame(game ? game.difficulty : 'medium', { autoStart: true });
    });

    // Lose modal actions
    el.secondChanceBtn.addEventListener('click', acceptSecondChance);
    el.restartSameBtn.addEventListener('click', () => {
      closeModal('loseModal');
      restartSamePuzzle();
    });
    el.loseNewGameBtn.addEventListener('click', () => {
      closeModal('loseModal');
      createFreshGame(game ? game.difficulty : 'medium', { autoStart: false });
    });

    // Confirm modal actions
    el.confirmCancelBtn.addEventListener('click', () => {
      pendingConfirmAction = null;
      closeModal('confirmModal');
    });
    el.confirmOkBtn.addEventListener('click', () => {
      const fn = pendingConfirmAction;
      pendingConfirmAction = null;
      closeModal('confirmModal');
      if (typeof fn === 'function') fn();
    });

    // Keyboard shortcuts (Desktop)
    document.addEventListener('keydown', (e) => {
      if (e.key === ' ' && e.target.closest?.('.dog-pet-btn')) return;
      // Ignore shortcuts while typing in sync input
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;

      if (e.key === 'Escape') {
        if (!el.loseModal.classList.contains('hidden')) return;
        document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
        return;
      }

      if (isAnyModalOpen()) return;

      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleDigitInput(Number(e.key));
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        handleErase();
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'n') {
        e.preventDefault();
        toggleNotesMode();
        return;
      }
      if (lower === 'h') {
        e.preventDefault();
        handleHint();
        return;
      }
      if ((lower === 'z' && (e.ctrlKey || e.metaKey)) || lower === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.key === ' ' || lower === 'p') {
        e.preventDefault();
        togglePause();
        return;
      }

      // Navigation with Arrow keys or WASD
      let dr = 0;
      let dc = 0;
      if (e.key === 'ArrowUp' || lower === 'w') dr = -1;
      else if (e.key === 'ArrowDown' || lower === 's') dr = 1;
      else if (e.key === 'ArrowLeft' || lower === 'a') dc = -1;
      else if (e.key === 'ArrowRight' || lower === 'd') dc = 1;

      if (dr !== 0 || dc !== 0) {
        if (!game || game.status !== 'playing') return;
        e.preventDefault();
        if (selectedIdx < 0) selectedIdx = 40;
        const r = (Engine.ROW[selectedIdx] + dr + 9) % 9;
        const c = (Engine.COL[selectedIdx] + dc + 9) % 9;
        selectedIdx = r * 9 + c;
        renderBoard();
        renderNumpad();
      }
    });

    // Save automatically on tab hide / mobile app switch
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game) {
        Store.saveGame(game);
      }
    });
    window.addEventListener('pagehide', () => {
      if (game) Store.saveGame(game);
    });
  }

  // ==================== BOOTSTRAP ====================
  function init() {
    buildBoardDOM();
    buildNumpadDOM();
    bindEvents();

    stats = Store.markTodayPlayed(stats);
    const saved = Store.loadGame();
    if (saved?.status === 'lost') {
      game = saved;
      game.maxMistakes = MAX_MISTAKES;
      game.chancesLeft = 0;
      selectedIdx = findInitialFocusCell(game.board);
      renderAll();
      showReviveOffer();
      return;
    }

    if (saved && (saved.status === 'ready' || saved.status === 'playing' || saved.status === 'paused')) {
      game = saved;
      game.chancesLeft = Math.min(MAX_MISTAKES, Math.max(0, game.chancesLeft + MAX_MISTAKES - game.maxMistakes));
      game.maxMistakes = MAX_MISTAKES;
      // Never auto-start timer on page open: wait behind Gaussian blur until user clicks Start / Continue
      const hasAnyMove = game.board.some((v, idx) => game.puzzle[idx] === 0 && (v !== 0 || (game.notes[idx] && game.notes[idx].length > 0)));
      if (game.status === 'ready' || (game.elapsedSec === 0 && !hasAnyMove)) {
        game.status = 'ready';
      } else {
        game.status = 'paused';
      }
      selectedIdx = findInitialFocusCell(game.board);
      Store.saveGame(game);
      renderAll();
    } else {
      createFreshGame('medium', { autoStart: false });
    }
  }

  init();
})();
