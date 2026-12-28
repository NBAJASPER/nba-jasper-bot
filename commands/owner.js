import { saveSettings } from '../lib/settings.js';

const cmd = (name, aliases, desc, run) => ({ name, aliases, category: 'OWNER', desc, run, ownerOnly: true });

const toggle = (key, label, emoji) => async (ctx) => {
  const v = (ctx.args[0] || '').toLowerCase();
  if (v === 'on') ctx.settings[key] = true;
  else if (v === 'off') ctx.settings[key] = false;
  else return ctx.reply(`${emoji} ${label} is *${ctx.settings[key] ? 'ON' : 'OFF'}*. Use .${key} on/off`);
  saveSettings();
  return ctx.reply(`${emoji} ${label} is now *${ctx.settings[key] ? 'ON' : 'OFF'}*.`);
};

export default [
  cmd('mode', ['public', 'private', 'self'], 'Bot mode public/private/self', async (ctx) => {
    let v = (ctx.args[0] || '').toLowerCase();
    if (!v && ['public', 'private', 'self'].includes(ctx.command)) v = ctx.command;
    if (!['public', 'private', 'self'].includes(v)) {
      return ctx.reply(`🔖 Mode now: *${ctx.settings.mode || 'private (config)'}*\nUse: .mode private | .mode self | .mode public\n⚠️ Public mode = higher ban risk.`);
    }
    ctx.settings.mode = v;
    saveSettings();
    return ctx.reply(`🔖 Mode changed to *${v}*.${v === 'public' ? '\n⚠️ Everyone can use the bot now — the ban risk has increased.' : ''}`);
  }),
  cmd('autoread', [], 'Auto-read messages on/off', toggle('autoread', 'Autoread', '👀')),
  cmd('autotyping', [], 'Auto-typing on/off', toggle('autotyping', 'Autotyping', '⌨️')),
  cmd('anticall', [], 'Reject calls on/off', toggle('anticall', 'Anticall', '📵')),
  cmd('restart', [], 'Restart the bot', async (ctx) => {
    await ctx.reply('♻️ Restarting... (the panel/pm2 will bring it back; if you run it manually, start it again)');
    setTimeout(() => process.exit(0), 500);
  }),
  cmd('broadcast', ['bc'], 'Broadcast (disabled, anti-spam)', async (ctx) =>
    ctx.reply('🚫 *Broadcast is disabled in this bot.*\nBulk messages are the fastest way to get a WhatsApp ban. Message your customers normally, or use the WhatsApp Business broadcast list in the app.')),
  cmd('settings', [], 'Show bot settings', async (ctx) =>
    ctx.reply(`⚙️ *Settings*\nMode: ${ctx.settings.mode || 'private (config)'}\nAutoread: ${ctx.settings.autoread ? 'ON' : 'OFF'}\nAutotyping: ${ctx.settings.autotyping ? 'ON' : 'OFF'}\nAnticall: ${ctx.settings.anticall ? 'ON' : 'OFF'}`)),
];
