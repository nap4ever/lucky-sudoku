/**
 * Lucky Sudoku - LocalStorage Persistence, Statistics & Cross-Device Sync
 */
(function (global) {
  'use strict';

  const KEYS = {
    GAME: 'lucky_sudoku_v1_game',
    STATS: 'lucky_sudoku_v1_stats',
    SETTINGS: 'lucky_sudoku_v1_settings',
  };

  const MAX_HISTORY = 60;
  const MAX_UNDO = 120;

  function getTodayStr(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function safeRead(key) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function safeWrite(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function defaultStats() {
    return {
      totalCompleted: 0,
      currentStreak: 0,
      bestStreak: 0,
      bestTimes: {
        easy: null,
        medium: null,
        hard: null,
      },
      completedByDiff: {
        easy: 0,
        medium: 0,
        hard: 0,
      },
      playedDates: [],
      history: [],
    };
  }

  function normalizeStats(raw) {
    const base = defaultStats();
    if (!raw || typeof raw !== 'object') return base;
    base.totalCompleted = Math.max(0, Number(raw.totalCompleted) || 0);
    base.currentStreak = Math.max(0, Number(raw.currentStreak) || 0);
    base.bestStreak = Math.max(base.currentStreak, Number(raw.bestStreak) || 0);

    if (raw.bestTimes && typeof raw.bestTimes === 'object') {
      ['easy', 'medium', 'hard'].forEach((k) => {
        const v = raw.bestTimes[k];
        base.bestTimes[k] = typeof v === 'number' && v >= 0 ? Math.floor(v) : null;
      });
    }

    if (raw.completedByDiff && typeof raw.completedByDiff === 'object') {
      ['easy', 'medium', 'hard'].forEach((k) => {
        base.completedByDiff[k] = Math.max(0, Number(raw.completedByDiff[k]) || 0);
      });
    }

    if (Array.isArray(raw.playedDates)) {
      const unique = new Set(
        raw.playedDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
      );
      base.playedDates = Array.from(unique).sort();
    }

    if (Array.isArray(raw.history)) {
      base.history = raw.history
        .filter((h) => h && typeof h === 'object' && typeof h.timeSec === 'number')
        .slice(0, MAX_HISTORY);
    }

    return base;
  }

  function loadStats() {
    return normalizeStats(safeRead(KEYS.STATS));
  }

  function saveStats(stats) {
    return safeWrite(KEYS.STATS, normalizeStats(stats));
  }

  function getOverallBestTime(stats) {
    const times = ['easy', 'medium', 'hard']
      .map((k) => stats.bestTimes[k])
      .filter((v) => typeof v === 'number' && v >= 0);
    if (times.length === 0) return null;
    return Math.min(...times);
  }

  function markTodayPlayed(stats) {
    const today = getTodayStr();
    if (!stats.playedDates.includes(today)) {
      stats.playedDates.push(today);
      stats.playedDates.sort();
      saveStats(stats);
    }
    return stats;
  }

  function recordWin(stats, { gameId, difficulty, timeSec, mistakes, revives = 0, hintsUsed, luckyAssist = false }) {
    const next = normalizeStats(stats);
    const diff = ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : 'medium';
    const cleanTime = Math.max(1, Math.floor(timeSec || 1));

    // Avoid double-recording same gameId
    if (gameId && next.history.some((h) => h.id === gameId)) {
      return { stats: next, isNewBest: false, isDiffBest: false };
    }

    const prevOverallBest = getOverallBestTime(next);
    const prevDiffBest = next.bestTimes[diff];

    next.totalCompleted += 1;
    next.completedByDiff[diff] = (next.completedByDiff[diff] || 0) + 1;
    next.currentStreak += 1;
    if (next.currentStreak > next.bestStreak) {
      next.bestStreak = next.currentStreak;
    }

    let isDiffBest = false;
    if (!luckyAssist && (prevDiffBest === null || cleanTime < prevDiffBest)) {
      next.bestTimes[diff] = cleanTime;
      isDiffBest = true;
    }
    const isNewBest = !luckyAssist && (prevOverallBest === null || cleanTime < prevOverallBest);

    const today = getTodayStr();
    if (!next.playedDates.includes(today)) {
      next.playedDates.push(today);
      next.playedDates.sort();
    }

    next.history.unshift({
      id: gameId || `g_${Date.now()}`,
      date: today,
      finishedAt: Date.now(),
      difficulty: diff,
      timeSec: cleanTime,
      mistakes: Math.max(0, Number(mistakes) || 0),
      revives,
      hintsUsed: Math.max(0, Number(hintsUsed) || 0),
      luckyAssist,
      isDiffBest,
    });
    next.history = next.history.slice(0, MAX_HISTORY);

    saveStats(next);
    return { stats: next, isNewBest, isDiffBest };
  }

  function recordLoss(stats) {
    const next = normalizeStats(stats);
    next.currentStreak = 0;
    const today = getTodayStr();
    if (!next.playedDates.includes(today)) {
      next.playedDates.push(today);
      next.playedDates.sort();
    }
    saveStats(next);
    return next;
  }

  function defaultSettings() {
    return {
      soundEnabled: true,
      autoCleanNotes: true,
      highlightSameNumber: true,
      mistakeLimitEnabled: true,
      petCount: 0,
    };
  }

  function loadSettings() {
    const raw = safeRead(KEYS.SETTINGS);
    return Object.assign(defaultSettings(), raw && typeof raw === 'object' ? raw : {});
  }

  function saveSettings(settings) {
    return safeWrite(KEYS.SETTINGS, Object.assign(defaultSettings(), settings));
  }

  function loadGame() {
    const raw = safeRead(KEYS.GAME);
    if (!raw || typeof raw !== 'object') return null;
    if (
      !Array.isArray(raw.puzzle) ||
      raw.puzzle.length !== 81 ||
      !Array.isArray(raw.solution) ||
      raw.solution.length !== 81 ||
      !Array.isArray(raw.board) ||
      raw.board.length !== 81
    ) {
      return null;
    }
    if (!Array.isArray(raw.notes) || raw.notes.length !== 81) {
      raw.notes = Array.from({ length: 81 }, () => []);
    }
    if (!Array.isArray(raw.undoStack)) {
      raw.undoStack = [];
    }
    raw.elapsedSec = Math.max(0, Number(raw.elapsedSec) || 0);
    raw.mistakes = Math.max(0, Number(raw.mistakes) || 0);
    raw.maxMistakes = Math.max(1, Number(raw.maxMistakes) || 5);
    raw.revives = Math.max(0, Math.floor(Number(raw.revives) || 0));
    raw.chancesLeft = Number.isInteger(raw.chancesLeft)
      ? Math.max(0, Math.min(raw.maxMistakes, raw.chancesLeft))
      : Math.max(0, raw.maxMistakes - raw.mistakes);
    raw.hintsLeft = Math.max(0, typeof raw.hintsLeft === 'number' ? raw.hintsLeft : 3);
    raw.hintsUsed = Math.max(0, Number(raw.hintsUsed) || 0);
    return raw;
  }

  function saveGame(game) {
    if (!game) return false;
    const toSave = Object.assign({}, game, {
      undoStack: Array.isArray(game.undoStack) ? game.undoStack.slice(-MAX_UNDO) : [],
      updatedAt: Date.now(),
    });
    return safeWrite(KEYS.GAME, toSave);
  }

  function clearGame() {
    try {
      global.localStorage.removeItem(KEYS.GAME);
    } catch (_) {}
  }

  function resetAllStats() {
    const fresh = defaultStats();
    saveStats(fresh);
    return fresh;
  }

  // UTF-8 safe Base64 helpers for cross-device sync codes
  function encodeBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  function decodeBase64(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function exportSyncCode() {
    const stats = loadStats();
    const settings = loadSettings();
    const payload = {
      v: 1,
      s: stats,
      p: { petCount: settings.petCount || 0 },
    };
    return 'LUCKY1:' + encodeBase64(JSON.stringify(payload));
  }

  function importSyncCode(code) {
    const trimmed = String(code || '').trim();
    if (!trimmed.startsWith('LUCKY1:')) {
      throw new Error('同步码格式不对哦，请复制完整的 LUCKY1:... 文本');
    }
    const jsonStr = decodeBase64(trimmed.slice(7));
    const payload = JSON.parse(jsonStr);
    if (!payload || payload.v !== 1 || !payload.s) {
      throw new Error('同步码内容已损坏');
    }

    const incoming = normalizeStats(payload.s);
    const local = loadStats();

    // Smart merge: union playedDates, merge history by id, keep best times & highest progress
    const mergedDates = Array.from(new Set([...local.playedDates, ...incoming.playedDates])).sort();

    const historyMap = new Map();
    [...local.history, ...incoming.history].forEach((h) => {
      if (h && h.id) historyMap.set(h.id, h);
    });
    const mergedHistory = Array.from(historyMap.values())
      .sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0))
      .slice(0, MAX_HISTORY);

    const bestTimes = { easy: null, medium: null, hard: null };
    ['easy', 'medium', 'hard'].forEach((k) => {
      const a = local.bestTimes[k];
      const b = incoming.bestTimes[k];
      if (a === null) bestTimes[k] = b;
      else if (b === null) bestTimes[k] = a;
      else bestTimes[k] = Math.min(a, b);
    });

    const completedByDiff = {
      easy: Math.max(local.completedByDiff.easy, incoming.completedByDiff.easy),
      medium: Math.max(local.completedByDiff.medium, incoming.completedByDiff.medium),
      hard: Math.max(local.completedByDiff.hard, incoming.completedByDiff.hard),
    };

    const sumByDiff = completedByDiff.easy + completedByDiff.medium + completedByDiff.hard;
    const totalCompleted = Math.max(local.totalCompleted, incoming.totalCompleted, sumByDiff);

    const merged = normalizeStats({
      totalCompleted,
      currentStreak: Math.max(local.currentStreak, incoming.currentStreak),
      bestStreak: Math.max(local.bestStreak, incoming.bestStreak),
      bestTimes,
      completedByDiff,
      playedDates: mergedDates,
      history: mergedHistory,
    });

    saveStats(merged);

    if (payload.p && typeof payload.p.petCount === 'number') {
      const curSettings = loadSettings();
      curSettings.petCount = Math.max(curSettings.petCount || 0, payload.p.petCount);
      saveSettings(curSettings);
    }

    return merged;
  }

  function formatTime(totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(totalSeconds)) {
      return '--:--:--';
    }
    const sec = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  }

  global.LuckyStorage = {
    getTodayStr,
    loadStats,
    saveStats,
    getOverallBestTime,
    markTodayPlayed,
    recordWin,
    recordLoss,
    loadSettings,
    saveSettings,
    loadGame,
    saveGame,
    clearGame,
    resetAllStats,
    exportSyncCode,
    importSyncCode,
    formatTime,
  };
})(typeof window !== 'undefined' ? window : globalThis);
