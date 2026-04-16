/**
 * AI Organization Orchestrator
 * Claude Code 기반 멀티에이전트 조직 시스템 - 메인 진입점
 */

import { Orchestrator } from './orchestrator.js';
import { TaskQueue } from '../worker/queue.js';
import { Logger } from '../utils/logger.js';
import { loadConfig } from '../utils/config.js';

const logger = new Logger('main');

async function main() {
  logger.info('🚀 AI Organization System 시작...');

  const config = await loadConfig();
  const queue = new TaskQueue(config.redis);
  const orchestrator = new Orchestrator(config, queue);

  // 프로세스 종료 시 graceful shutdown
  process.on('SIGTERM', async () => {
    logger.info('SIGTERM 수신 - 종료 중...');
    await orchestrator.shutdown();
    await queue.close();
    process.exit(0);
  });

  process.on('SIGINT', async () => {
    logger.info('SIGINT 수신 - 종료 중...');
    await orchestrator.shutdown();
    await queue.close();
    process.exit(0);
  });

  // 처리되지 않은 에러 핸들링
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('처리되지 않은 Promise 거부:', { reason, promise });
  });

  await orchestrator.start();
  logger.info('✅ Orchestrator 준비 완료. 태스크 대기 중...');
}

main().catch((err) => {
  console.error('치명적 오류:', err);
  process.exit(1);
});
