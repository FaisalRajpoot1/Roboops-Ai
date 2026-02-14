// =============================================================================
// RoboOps AI — PM2 Ecosystem Configuration
// =============================================================================
// Start:   pm2 start deployment/ecosystem.config.js
// Reload:  pm2 reload roboops-backend
// Logs:    pm2 logs roboops-backend
// =============================================================================

module.exports = {
  apps: [
    {
      // ---- Identity ----------------------------------------------------------
      name: 'roboops-backend',
      script: './backend/dist/server.js',
      cwd: '/var/www/roboops',

      // ---- Clustering -------------------------------------------------------
      instances: 2,
      exec_mode: 'cluster',

      // ---- Environment Variables --------------------------------------------
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },

      // ---- Memory & Restart Policy ------------------------------------------
      max_memory_restart: '512M',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      restart_delay: 4000,

      // ---- Watching (disabled in production) --------------------------------
      watch: false,
      ignore_watch: ['node_modules', 'logs', '.git'],

      // ---- Logging ----------------------------------------------------------
      // PM2 built-in log rotation via pm2-logrotate module
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: '/var/log/pm2/roboops-backend-error.log',
      out_file: '/var/log/pm2/roboops-backend-out.log',
      merge_logs: true,
      log_type: 'json',

      // ---- Graceful Shutdown ------------------------------------------------
      kill_timeout: 5000,
      listen_timeout: 8000,
      shutdown_with_message: true,

      // ---- Source Maps & Node Args ------------------------------------------
      node_args: '--enable-source-maps',
    },
  ],

  // ---- PM2 Deploy (optional — uncomment and configure for pm2 deploy) ------
  // deploy: {
  //   production: {
  //     user: 'deploy',
  //     host: ['your-server.com'],
  //     ref: 'origin/main',
  //     repo: 'git@github.com:your-org/roboops-ai.git',
  //     path: '/var/www/roboops',
  //     'pre-deploy-local': '',
  //     'post-deploy':
  //       'npm ci && npm run build && pm2 reload ecosystem.config.js --env production',
  //     'pre-setup': '',
  //   },
  // },
};
