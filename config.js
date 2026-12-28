export const config = {
  botName: process.env.BOT_NAME || 'NBA JASPER BOT',
  ownerName: process.env.OWNER_NAME || 'NBA',
  ownerNumber: (process.env.OWNER_NUMBER || '2349010809436').replace(/\D/g, ''),
  prefix: process.env.PREFIX || '.',
  mode: (process.env.MODE || 'private').toLowerCase(), // private | self | public
  pairingNumber: (process.env.PAIRING_NUMBER || '').replace(/\D/g, ''),
  openaiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  // WhatsApp linked-device identity shown in Linked devices.
  // Default: Safari (Mac). Override with BROWSER_OS/BROWSER_NAME/BROWSER_VERSION.
  browserIdentity: [
    process.env.BROWSER_OS || 'Mac OS',
    process.env.BROWSER_NAME || 'Safari',
    process.env.BROWSER_VERSION || '17.0',
  ],

  store: {
    name: 'NBA JASPER TECH STORE',
    whatsapp: '0901 080 9436',
    whatsappLink: 'https://wa.me/2349010809436',
    website: 'https://nba-jasper-tech-store.neocities.org/',
    tiktok: '@nba_jasper',
    email: 'nbajasper74@gmail.com',
  },

  payments: {
    general: [
      { bank: 'OPay', number: '9150984798', name: 'Mubarak Ibrahim' },
      { bank: 'PalmPay', number: '9010809436', name: 'Mubarak Ibrahim' },
      { bank: 'Moniepoint', number: '9010809436', name: 'Mubarak Ibrahim' },
    ],
    data: { bank: 'Moniepoint', number: '6999597546', name: 'Honor world(Mub)' },
  },
};

export const ownerJid = () => `${config.ownerNumber}@s.whatsapp.net`;
