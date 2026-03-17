// pm2 process manager config for billionbot
// Usage:
//   npm run build
//   npm install -g pm2
//   pm2 start ecosystem.config.cjs
//   pm2 save && pm2 startup   # auto-restart on reboot
//
// Useful pm2 commands:
//   pm2 status                # show running apps
//   pm2 logs billionbot       # tail logs
//   pm2 restart billionbot    # restart (picks up env changes)
//   pm2 stop billionbot       # stop
//   pm2 delete billionbot     # remove from pm2

module.exports = {
  apps: [
    {
      name: "billionbot",
      script: "dist/index.js",
      interpreter: "node",

      // Load env vars from .env file (same as Docker env_file)
      env_file: ".env",

      // Don't watch for file changes — restart manually after builds
      watch: false,

      // Restart policy
      max_restarts: 10,
      restart_delay: 5000,  // ms between restarts
      min_uptime: "10s",    // count as crashed if exits before 10s

      // Graceful shutdown: send SIGINT and wait up to 5s before SIGKILL
      kill_timeout: 5000,
      listen_timeout: 5000,

      // Merge stdout and stderr into one log stream (pm2 default paths)
      merge_logs: true,

      // Node.js flags (optional — uncomment if needed)
      // node_args: "--max-old-space-size=512",
    },
  ],
};
