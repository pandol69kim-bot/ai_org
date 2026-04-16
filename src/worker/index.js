/**
 * Worker Entry Point
 * BullMQ Worker - 큐에서 태스크를 꺼내 Orchestrator로 전달
 */

import { Worker } from 'bullmq';
import { Orchestrator } from '../orchestrator/orchestrator.js';
import { TaskQueue } from './queue.js';
import { Logger } from '../utils/logger.js';
import { loadConfig } from '../utils/config.js';

const logger = new Logger('worker');

async function main() {
  const config = await loadConfig();
  const queue = new TaskQueue(config.redis);
  const orchestrator = new Orchestrator(config, queue);

  const connection = {
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password,
  };

  // 동시 처리 수: 2 (API 레이트리밋 대응)
  const worker = new Worker(
    'dispatch',
    async (job) => {
      logger.info(`[Worker] Job ${job.id} 처리 시작`);
      const result = await orchestrator.handleTask(job.data);
      logger.info(`[Worker] Job ${job.id} 처리 완료: ${result?.status}`);
      return result;
    },
    {
      connection,
      concurrency: 2,
      limiter: {
        max: 10,
        duration: 60_000, // 분당 10개
      },
    }
  );

  worker.on('completed', (job) => {
    logger.info(`✅ Job ${job.id} 완료`);
  });

  worker.on('failed', (job, err) => {
    logger.error(`❌ Job ${job?.id} 실패: ${err.message}`);
  });

  worker.on('error', (err) => {
    logger.error('Worker 내부 오류:', err.message);
  });

  // Graceful shutdown
  process.on('SIGTERM', async () => {
    await worker.close();
    await queue.close();
    process.exit(0);
  });

  logger.info(`✅ Worker 준비 완료 (concurrency: 2, 분당 최대: 10)`);
}

main().catch((err) => {
  console.error('Worker 시작 실패:', err);
  process.exit(1);
});
