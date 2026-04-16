/**
 * Task Queue - BullMQ 기반 태스크 큐
 * API 레이트리밋 대응을 위한 동시 호출 제어
 */

import { Queue, Worker, QueueEvents } from 'bullmq';
import { Logger } from '../utils/logger.js';

const logger = new Logger('queue');

export class TaskQueue {
  constructor(redisConfig = {}) {
    const connection = {
      host: redisConfig.host || 'localhost',
      port: redisConfig.port || 6379,
      password: redisConfig.password,
    };

    this.queue = new Queue('dispatch', {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 50 },
      },
    });

    this.events = new QueueEvents('dispatch', { connection });
    this.workers = [];
    this.connection = connection;

    this._setupEvents();
  }

  _setupEvents() {
    this.events.on('completed', ({ jobId }) => {
      logger.info(`✅ Job ${jobId} 완료`);
    });

    this.events.on('failed', ({ jobId, failedReason }) => {
      logger.error(`❌ Job ${jobId} 실패: ${failedReason}`);
    });

    this.events.on('stalled', ({ jobId }) => {
      logger.warn(`⚠️ Job ${jobId} stalled - 재처리 예정`);
    });
  }

  /**
   * 태스크 추가
   * @param {string} name - 큐 이름
   * @param {object} data - 태스크 데이터
   * @param {object} opts - 옵션 (priority, delay 등)
   */
  async add(name, data, opts = {}) {
    const priority = data.priority === 'high' ? 1 : data.priority === 'medium' ? 5 : 10;
    const job = await this.queue.add(name, data, { priority, ...opts });
    logger.info(`📤 태스크 추가: ${job.id} (priority: ${priority})`);
    return job;
  }

  /**
   * 워커 등록 (동시 처리 수 제한으로 레이트리밋 대응)
   * @param {string} name - 큐 이름
   * @param {Function} processor - 처리 함수
   * @param {number} concurrency - 동시 처리 수 (기본 2 - API 레이트리밋 대응)
   */
  process(name, processor, concurrency = 2) {
    const worker = new Worker(name, processor, {
      connection: this.connection,
      concurrency,
      limiter: {
        max: 10,        // 10개 작업
        duration: 60000, // 1분당
      },
    });

    worker.on('error', (err) => {
      logger.error('Worker 에러:', err.message);
    });

    this.workers.push(worker);
    logger.info(`Worker 시작: concurrency=${concurrency}`);
  }

  async close() {
    await Promise.all(this.workers.map((w) => w.close()));
    await this.queue.close();
    await this.events.close();
  }
}
