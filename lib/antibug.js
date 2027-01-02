// Anti-bug guard: detect crash/lag payloads (huge text, repetition flood,
// mass mentions, invisible/control floods, zalgo). Detection only; the
// handler deletes + warns. Thresholds are deliberately high so normal
// long messages, code pastes and emoji spam pass.
export function detectBugPayload({ text = '', mentionedCount = 0, quotedText = '' } = {}) {
  const body = String(text || '');
  const quoted = String(quotedText || '');
  if (mentionedCount > 25) return 'mass mentions';
  for (const [label, value] of [['message', body], ['quoted message', quoted]]) {
    if (!value) continue;
    if (value.length > 20000) return `${label} too long`;
    if (/(.)\1{999,}/s.test(value)) return `${label} repetition flood`;
    const lines = value.split('\n');
    if (lines.length > 1000) return `${label} line flood`;
    if (lines.length > 50) {
      const counts = new Map();
      for (const line of lines) if (line.trim()) counts.set(line, (counts.get(line) || 0) + 1);
      if ([...counts.values()].some((n) => n > 200)) return `${label} repeated lines`;
    }
    if (/\p{M}{16,}/u.test(value)) return `${label} zalgo flood`;
    const invisible = (value.match(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g) || []).length;
    if (invisible > 500 || (invisible > 50 && invisible / value.length > 0.2)) return `${label} invisible flood`;
    const controls = (value.match(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g) || []).length;
    if (controls > 50) return `${label} control flood`;
  }
  return null;
}
