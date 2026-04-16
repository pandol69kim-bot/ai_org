/**
 * Config Loader
 * .env 파일 및 환경변수 기반 설정 로드
 */

import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

export async function loadConfig() {
  // .env 파일 수동 파싱 (dotenv 의존성 제거)
  try {
    const envFile = await readFile(path.join(ROOT, '.env'), 'utf-8');
    envFile.split('\n').forEach((line) => {
      const [key, ...rest] = line.split('=');
      if (key && rest.length && !key.startsWith('#')) {
        process.env[key.trim()] = rest.join('=').trim().replace(/^["']|["']$/g, '');
      }
    });
  } catch {
    // .env 없으면 환경변수 그대로 사용
  }

  const config = {
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    redis: {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD,
    },
    slack: {
      webhookUrl: process.env.SLACK_WEBHOOK_URL,
      channel: process.env.SLACK_CHANNEL || '#ai-org-alerts',
    },
    scheduler: {
      dailySummaryHour: parseInt(process.env.DAILY_SUMMARY_HOUR || '9'),
    },
  };

  // 필수값 검증
  if (!config.anthropicApiKey) {
    throw new Error('ANTHROPIC_API_KEY 환경변수가 필요합니다');
  }

  return config;
}
