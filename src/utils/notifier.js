/**
 * Notifier
 * Slack webhook 기반 알림 (에스컬레이션, 에러, 일간 요약)
 */

import { Logger } from './logger.js';

const logger = new Logger('notifier');

const LEVEL_EMOJI = {
  info: 'ℹ️',
  warning: '⚠️',
  error: '🚨',
  success: '✅',
};

export class Notifier {
  constructor(slackConfig = {}) {
    this.webhookUrl = slackConfig.webhookUrl || process.env.SLACK_WEBHOOK_URL;
    this.channel = slackConfig.channel || '#ai-org-alerts';
    this.enabled = !!this.webhookUrl;

    if (!this.enabled) {
      logger.warn('Slack 웹훅 미설정 - 알림 비활성화');
    }
  }

  /**
   * 알림 전송
   * @param {object} payload
   * @param {string} payload.level - 'info' | 'warning' | 'error' | 'success'
   * @param {string} payload.title
   * @param {string} payload.message
   * @param {object} [payload.fields] - 추가 필드 (key-value)
   */
  async send(payload) {
    const { level = 'info', title, message, fields = {} } = payload;

    // 로컬 로그는 항상 기록
    logger[level === 'warning' ? 'warn' : level](`[알림] ${title}: ${message}`);

    if (!this.enabled) return;

    const emoji = LEVEL_EMOJI[level] || 'ℹ️';
    const blocks = [
      {
        type: 'header',
        text: { type: 'plain_text', text: `${emoji} ${title}` },
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: message },
      },
    ];

    // 추가 필드
    if (Object.keys(fields).length > 0) {
      blocks.push({
        type: 'section',
        fields: Object.entries(fields).map(([k, v]) => ({
          type: 'mrkdwn',
          text: `*${k}*\n${v}`,
        })),
      });
    }

    // 타임스탬프
    blocks.push({
      type: 'context',
      elements: [{ type: 'mrkdwn', text: `🕐 ${new Date().toLocaleString('ko-KR')}` }],
    });

    try {
      const res = await fetch(this.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: this.channel, blocks }),
      });

      if (!res.ok) {
        logger.error('Slack 알림 실패:', await res.text());
      }
    } catch (err) {
      logger.error('Slack 알림 전송 오류:', err.message);
    }
  }

  async sendDailySummary(stats) {
    await this.send({
      level: 'info',
      title: '📊 AI 조직 일간 현황 리포트',
      message: `총 처리 태스크: ${stats.total}개`,
      fields: {
        '✅ 성공': String(stats.success),
        '❌ 실패': String(stats.failed),
        '⚠️ 에스컬레이션': String(stats.escalated),
        '💰 예상 비용': `$${stats.estimatedCost?.toFixed(4) || '0.0000'}`,
        '🏆 처리율': `${((stats.success / stats.total) * 100).toFixed(1)}%`,
      },
    });
  }
}
