// pm2 process manager config — keeps the bot alive 24/7.
//   npm install -g pm2
//   pm2 start ecosystem.config.cjs            (single bot)
//   pm2 start ecosystem.config.cjs --only nba-jasper-pairing
//   pm2 save && pm2 startup                   (survive server reboots)
module.exports = {
  apps: [
    {
      name: 'nba-jasper-bot',
      script: 'index.js',
      autorestart: true, // restart on crash; session resumes from ./session
      max_restarts: 50,
      min_uptime: '10s',
      restart_delay: 5000,
      max_memory_restart: '512M',
      env: { NODE_ENV: 'production' },
    },
    {
      name: 'nba-jasper-pairing',
      script: 'pairing/server.js',
      autorestart: true, // restart on crash; all paired sessions auto-resume
      max_restarts: 50,
      min_uptime: '10s',
      restart_delay: 5000,
      max_memory_restart: '1G',
      env: { NODE_ENV: 'production' },
    },
  ],
};
