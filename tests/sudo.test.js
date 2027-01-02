import test from 'node:test';
import assert from 'node:assert/strict';
import { addSudo, removeSudo, findSudo, isSudoUser, parsePhoneInput, auditSudo, SUDO_CAP } from '../lib/sudo.js';
import { allCommands, registry } from '../commands/index.js';

const PN = '2347037078801@s.whatsapp.net';
const LID = '123456789012345@lid';
const fresh = () => ({ sudoUsers: [], sudoAuditLog: [], banned: [] });

test('sudo: add by PN, match by PN and by learned LID', () => {
  const s = fresh();
  assert.equal(addSudo(s, { pn: PN, ownerNumber: '2349010809436' }).ok, true);
  assert.equal(isSudoUser(s, { pn: PN }), true);
  assert.equal(isSudoUser(s, { lid: LID }), false); // LID not known yet
  const entry = findSudo(s, { pn: PN, lid: LID });
  entry.lid = LID; // handler fills this in on first sight
  assert.equal(isSudoUser(s, { lid: LID }), true);
});

test('sudo: identity conflict fails closed (same number, different LID)', () => {
  const s = fresh();
  addSudo(s, { pn: PN, lid: LID });
  assert.equal(isSudoUser(s, { pn: PN, lid: '999999999999999@lid' }), false);
  assert.equal(isSudoUser(s, { pn: '2348000000000@s.whatsapp.net', lid: LID }), false);
});

test('sudo: LID digits alone never match a phone entry', () => {
  const s = fresh();
  addSudo(s, { pn: PN });
  assert.equal(isSudoUser(s, { lid: '2347037078801@lid' }), false);
});

test('sudo: duplicate, owner, cap and ban-clearing', () => {
  const s = fresh();
  s.banned = [PN];
  assert.equal(addSudo(s, { pn: PN }).ok, true);
  assert.deepEqual(s.banned, []); // setsudo clears instance ban
  assert.equal(addSudo(s, { pn: PN }).reason, 'duplicate');
  assert.equal(addSudo(s, { pn: '2349010809436@s.whatsapp.net', ownerNumber: '2349010809436' }).reason, 'owner');
  const s2 = fresh();
  for (let i = 0; i < SUDO_CAP; i++) addSudo(s2, { pn: `23480000000${String(i).padStart(2, '0')}@s.whatsapp.net` });
  assert.equal(addSudo(s2, { pn: '2348999999999@s.whatsapp.net' }).reason, 'cap');
});

test('sudo: remove takes effect immediately', () => {
  const s = fresh();
  addSudo(s, { pn: PN, lid: LID });
  assert.ok(removeSudo(s, { lid: LID }));
  assert.equal(isSudoUser(s, { pn: PN }), false);
  assert.equal(removeSudo(s, { pn: PN }), null);
});

test('sudo: phone input formats', () => {
  assert.equal(parsePhoneInput('+234 703 707 8801'), '2347037078801');
  assert.equal(parsePhoneInput('2347037078801'), '2347037078801');
  assert.equal(parsePhoneInput('002347037078801'), '2347037078801');
  assert.equal(parsePhoneInput('07037078801'), '2347037078801');
  assert.equal(parsePhoneInput('12345'), null);
  assert.equal(parsePhoneInput('hello'), null);
});

test('sudo: audit log caps at 100', () => {
  const s = fresh();
  for (let i = 0; i < 120; i++) auditSudo(s, { actor: PN, command: 'ban' });
  assert.equal(s.sudoAuditLog.length, 100);
});

test('sudo: commands exist, are owner-only, and default-deny holds', () => {
  for (const name of ['setsudo', 'delsudo', 'listsudo', 'sudolog']) {
    const c = registry.get(name);
    assert.ok(c, name);
    assert.equal(c.ownerOnly, true, name);
    assert.ok(!c.sudoAllowed, `${name} must stay owner-only`);
  }
  // Dangerous owner commands must never be sudo-allowed.
  for (const name of ['mode', 'restart', 'broadcast', 'gencode', 'addpremium', 'delpremium', 'premiumlist', 'setbotname', 'setownername', 'setprefix', 'antidelete', 'setpp', 'block', 'joingroup', 'leavegroup', 'backup', 'setprice', 'setpaydetails', 'saleslog']) {
    const c = registry.get(name);
    assert.ok(c, name);
    assert.ok(!c.sudoAllowed, `${name} must not be sudoAllowed`);
  }
  // Helpful operational commands are sudo-allowed.
  for (const name of ['settings', 'ban', 'unban', 'stats', 'autoreply', 'pendingorders']) {
    assert.equal(registry.get(name).sudoAllowed, true, name);
  }
  // No premium command is sudo-allowed (sudo never grants premium).
  assert.equal(allCommands.filter((c) => c.premium && c.sudoAllowed).length, 0);
});

test('sudo: registry count is 554 unique commands', () => {
  assert.equal(allCommands.length, 554);
  assert.equal(new Set(allCommands.map((c) => c.name)).size, 554);
});
