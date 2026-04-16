/**
 * Scheduler
 * 일간/주간 자동 실행 태스크
 */

import cron from 'node-cron';
import { Logger } from '../utils/logger.js';
import { Notifier } from '../utils/notifier.js';
import { loadConfig } from '../utils/config.js';
import { TaskQueue } from '../worker/queue.js';

const logger = new Logger('scheduler');

async function main() {
  const config = await loadConfig();
  const queue = new TaskQueue(config.redis);
  const notifier = new Notifier(config.slack);

  logger.info('⏰ 스케줄러 시작...');

  // ─── 매일 오전 9시: 일간 업무 브리핑 ───
  cron.schedule('0 9 * * 1-5', async () => {
    logger.info('📅 일간 브리핑 태스크 발행');
    await queue.add('dispatch', {
      id: `daily_briefing_${Date.now()}`,
      content: '오늘의 주요 업무 현황을 부서별로 정리하고 오늘 처리해야 할 우선순위 태스크를 제안해줘.',
      priority: 'medium',
      requester: 'scheduler',
    });
  }, { timezone: 'Asia/Seoul' });

  // ─── 매주 월요일 오전 9시: 주간 계획 ───
  cron.schedule('0 9 * * 1', async () => {
    logger.info('📅 주간 계획 태스크 발행');
    await queue.add('dispatch', {
      id: `weekly_plan_${Date.now()}`,
      content: '이번 주 주요 목표와 부서별 액션 아이템을 정리해줘. KPI 달성률도 함께 체크해줘.',
      priority: 'high',
      requester: 'scheduler',
    });
  }, { timezone: 'Asia/Seoul' });

  // ─── 매일 오후 6시: 일간 요약 알림 ───
  cron.schedule('0 18 * * 1-5', async () => {
    logger.info('📊 일간 요약 알림 전송');
    // 실제로는 checkpoint 파일에서 당일 통계 집계
    await notifier.sendDailySummary({
      total: 0,    // TODO: checkpoint 파일 집계
      success: 0,
      failed: 0,
      escalated: 0,
      estimatedCost: 0,
    });
  }, { timezone: 'Asia/Seoul' });

  // ─── 매달 1일 오전 10시: 월간 재무 리포트 ───
  cron.schedule('0 10 1 * *', async () => {
    logger.info('📅 월간 재무 리포트 태스크 발행');
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    const period = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, '0')}`;

    await queue.add('dispatch', {
      id: `monthly_finance_${period}`,
      content: `${period} 월간 지출 집계 및 손익 리포트를 작성해줘. 전월 대비 변동 분석도 포함해줘.`,
      priority: 'high',
      requester: 'scheduler',
    });
  }, { timezone: 'Asia/Seoul' });

  logger.info('✅ 스케줄러 등록 완료');
  logger.info('  - 평일 09:00: 일간 브리핑');
  logger.info('  - 매주 월 09:00: 주간 계획');
  logger.info('  - 평일 18:00: 일간 요약 알림');
  logger.info('  - 매달 1일 10:00: 월간 재무 리포트');
}

main().catch((err) => {
  console.error('스케줄러 오류:', err);
  process.exit(1);
});
