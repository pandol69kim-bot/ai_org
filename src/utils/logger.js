/**
 * Logger Utility
 * 콘솔 + 파일 동시 기록, 레벨별 필터링
 */

import { createWriteStream, mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGS_DIR = path.resolve(__dirname, '../../logs');

// logs 디렉토리 보장
mkdirSync(LOGS_DIR, { recursive: true });

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const COLORS = {
  debug: '\x1b[36m',  // cyan
  info: '\x1b[32m',   // green
  warn: '\x1b[33m',   // yellow
  error: '\x1b[31m',  // red
  reset: '\x1b[0m',
};

const LOG_LEVEL = process.env.LOG_LEVEL || 'info';

// 날짜별 로그 파일
const today = new Date().toISOString().split('T')[0];
const logStream = createWriteStream(path.join(LOGS_DIR, `${today}.log`), { flags: 'a' });

export class Logger {
  constructor(context = 'app') {
    this.context = context;
  }

  _log(level, message, meta = '') {
    if (LEVELS[level] < LEVELS[LOG_LEVEL]) return;

    const ts = new Date().toISOString();
    const metaStr = meta && typeof meta === 'object' ? JSON.stringify(meta) : meta;
    const plain = `[${ts}] [${level.toUpperCase()}] [${this.context}] ${message} ${metaStr}`.trimEnd();
    const colored = `${COLORS[level]}${plain}${COLORS.reset}`;

    console.log(colored);
    logStream.write(plain + '\n');
  }

  debug(msg, meta) { this._log('debug', msg, meta); }
  info(msg, meta)  { this._log('info',  msg, meta); }
  warn(msg, meta)  { this._log('warn',  msg, meta); }
  error(msg, meta) { this._log('error', msg, meta); }
}
