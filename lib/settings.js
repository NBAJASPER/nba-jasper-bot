import fs from 'node:fs';
import path from 'node:path';

const file = path.join(process.cwd(), 'data', 'settings.json');

const defaults = {
  mode: null, // null = use config MODE
  autoread: false,
  autotyping: false,
  anticall: false,
  groups: {}, // jid -> { antilink, welcome, goodbye }
  economy: {}, // jid -> { balance, lastDaily }
};

let cache = null;

export function loadSettings() {
  if (cache) return cache;
  try {
    cache = { ...structuredClone(defaults), ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    cache = structuredClone(defaults);
  }
  return cache;
}

export function saveSettings() {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(loadSettings(), null, 2));
}

export function groupSettings(jid) {
  const s = loadSettings();
  if (!s.groups[jid]) s.groups[jid] = { antilink: false, welcome: false, goodbye: false };
  return s.groups[jid];
}
