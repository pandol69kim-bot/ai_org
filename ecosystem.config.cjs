/**
 * PM2 Ecosystem Config
 * 무중단 운영을 위한 프로세스 관리 설정
 *
 * 실행: pm2 start ecosystem.config.cjs
 * 모니터링: pm2 monit
 * 로그: pm2 logs
 */

module.exports = {
  apps: [
    // ─── Orchestrator (메인 라우터) ───
    {
      name: 'ai-org-orchestrator',
      script: 'src/orchestrator/index.js',
      interpreter: 'node',
      interpreter_args: '--experimental-vm-modules',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: '10s',
      env: {
        NODE_ENV: 'production',
        LOG_LEVEL: 'info',
      },
      env_development: {
        NODE_ENV: 'development',
        LOG_LEVEL: 'debug',
      },
      error_file: 'logs/orchestrator-error.log',
      out_file: 'logs/orchestrator-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },

    // ─── Task Workers (병렬 처리) ───
    {
      name: 'ai-org-worker',
      script: 'src/worker/index.js',
      interpreter: 'node',
      interpreter_args: '--experimental-vm-modules',
      instances: 2,          // 병렬 워커 수 (API 레이트리밋 고려)
      exec_mode: 'cluster',
      watch: false,
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: '10s',
      env: {
        NODE_ENV: 'production',
        LOG_LEVEL: 'info',
      },
      error_file: 'logs/worker-error.log',
      out_file: 'logs/worker-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },

    // ─── Scheduler (cron 기반 자동 태스크) ───
    {
      name: 'ai-org-scheduler',
      script: 'src/scheduler/index.js',
      interpreter: 'node',
      interpreter_args: '--experimental-vm-modules',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      restart_delay: 5000,
      max_restarts: 5,
      cron_restart: '0 0 * * *', // 매일 자정 재시작 (메모리 누수 방지)
      env: {
        NODE_ENV: 'production',
        LOG_LEVEL: 'info',
      },
      error_file: 'logs/scheduler-error.log',
      out_file: 'logs/scheduler-out.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
