// Riddle game: the answer is NEVER posted under the riddle. One active
// riddle per chat; players answer with .guess/.a, .hint unlocks after
// 60s, .reveal is owner/admin only, and the answer auto-reveals after
// 3 minutes if nobody gets it.

export const RIDDLE_HINT_AFTER_MS = 60 * 1000;
export const RIDDLE_TIMEOUT_MS = 3 * 60 * 1000;

export function normalizeAnswer(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !['a', 'an', 'the'].includes(w))
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .join(' ')
    .trim();
}

export function answerMatches(guess, answer) {
  const g = normalizeAnswer(guess);
  const a = normalizeAnswer(answer);
  if (!g || !a) return false;
  return g === a || g.split(' ').join(' ') === a || ` ${g} `.includes(` ${a} `);
}

export function hintFor(answer) {
  const clean = String(answer || '').replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const shape = words.map((w) => `${w[0].toUpperCase()}${'_'.repeat(Math.max(0, w.length - 1))}`).join(' ');
  return `💡 *Hint:* e start with *${words[0]?.[0]?.toUpperCase() || '?'}* — ${shape} (${words.length} word${words.length === 1 ? '' : 's'})`;
}

export function createRiddleGame({ setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout } = {}) {
  const active = new Map(); // key -> { q, a, startedAt, attempts, timer, onTimeout }

  function stop(key) {
    const game = active.get(key);
    if (game?.timer) clearTimeoutFn(game.timer);
    active.delete(key);
    return game || null;
  }

  return {
    active,
    get(key, now = Date.now()) {
      const game = active.get(key);
      if (!game) return null;
      if (now - game.startedAt >= RIDDLE_TIMEOUT_MS) { stop(key); return null; }
      return game;
    },
    start(key, riddle, { now = Date.now(), onTimeout = null } = {}) {
      const existing = this.get(key, now);
      if (existing) return { ok: false, game: existing, remainingMs: RIDDLE_TIMEOUT_MS - (now - existing.startedAt) };
      const game = { q: riddle.q, a: riddle.a, startedAt: now, attempts: 0, timer: null, onTimeout };
      if (onTimeout) {
        game.timer = setTimeoutFn(() => {
          if (active.get(key) === game) { active.delete(key); onTimeout(game); }
        }, RIDDLE_TIMEOUT_MS);
        game.timer?.unref?.();
      }
      active.set(key, game);
      return { ok: true, game };
    },
    guess(key, text, now = Date.now()) {
      const game = this.get(key, now);
      if (!game) return { ok: false, reason: 'none' };
      game.attempts += 1;
      if (answerMatches(text, game.a)) {
        stop(key);
        return { ok: true, correct: true, game };
      }
      return { ok: true, correct: false, game };
    },
    hint(key, now = Date.now()) {
      const game = this.get(key, now);
      if (!game) return { ok: false, reason: 'none' };
      const waitMs = RIDDLE_HINT_AFTER_MS - (now - game.startedAt);
      if (waitMs > 0) return { ok: false, reason: 'early', waitMs, game };
      return { ok: true, hint: hintFor(game.a), game };
    },
    reveal(key, now = Date.now()) {
      const game = this.get(key, now);
      if (!game) return null;
      stop(key);
      return game;
    },
    stop,
  };
}

// Shared instance for the bot process. Keyed by owner+chat in commands so
// multi-tenant instances never share a riddle.
export const riddleGame = createRiddleGame();
