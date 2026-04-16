#!/usr/bin/env node
/**
 * Setup Script - 최초 환경 초기화
 * 실행: node scripts/setup.js
 */

import { mkdir, access, copyFile, readFile, writeFile } from 'fs/promises';
import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const C = {
  green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m',
  cyan: '\x1b[36m', bold: '\x1b[1m', reset: '\x1b[0m',
};
const log = (c, msg) => console.log(`${c}${msg}${C.reset}`);
const step = (msg) => console.log(`\n${C.bold}${C.cyan}▶ ${msg}${C.reset}`);
const ok = (msg) => log(C.green, `  ✅ ${msg}`);
const warn = (msg) => log(C.yellow, `  ⚠️  ${msg}`);
const err = (msg) => log(C.red, `  ❌ ${msg}`);

async function main() {
  console.log(`\n${C.bold}🤖 AI Organization System - 초기 설정${C.reset}\n`);

  // 1. Node.js 버전 확인
  step('Node.js 버전 확인');
  const nodeVer = process.versions.node;
  const major = parseInt(nodeVer.split('.')[0]);
  if (major >= 20) {
    ok(`Node.js v${nodeVer} (✓ 20 이상)`);
  } else {
    err(`Node.js v${nodeVer} → v20 이상 필요`);
    process.exit(1);
  }

  // 2. 디렉토리 생성
  step('디렉토리 생성');
  const dirs = ['logs', 'tasks', 'config', 'scripts'];
  for (const d of dirs) {
    await mkdir(path.join(ROOT, d), { recursive: true });
    ok(d);
  }

  // 3. .env 파일 확인
  step('.env 파일 확인');
  try {
    await access(path.join(ROOT, '.env'));
    ok('.env 파일 존재');
  } catch {
    await copyFile(
      path.join(ROOT, '.env.example'),
      path.join(ROOT, '.env')
    );
    warn('.env.example → .env 복사됨. API Key를 설정하세요!');
    warn('  vim .env  또는  nano .env');
  }

  // 4. npm 패키지 설치
  step('npm 패키지 설치');
  try {
    execSync('npm install', { cwd: ROOT, stdio: 'inherit' });
    ok('패키지 설치 완료');
  } catch {
    err('npm install 실패');
    process.exit(1);
  }

  // 5. PM2 전역 설치 확인
  step('PM2 확인');
  try {
    execSync('pm2 --version', { stdio: 'pipe' });
    ok('PM2 설치됨');
  } catch {
    warn('PM2 미설치 → 설치 중...');
    try {
      execSync('npm install -g pm2', { stdio: 'inherit' });
      ok('PM2 설치 완료');
    } catch {
      warn('PM2 설치 실패 (권한 필요: sudo npm install -g pm2)');
    }
  }

  // 6. Redis 연결 확인
  step('Redis 연결 확인');
  try {
    execSync('redis-cli ping', { stdio: 'pipe' });
    ok('Redis 연결 OK');
  } catch {
    warn('Redis 미실행 또는 미설치');
    warn('  설치: sudo apt install redis-server  (Ubuntu)');
    warn('  실행: redis-server --daemonize yes');
    warn('  대안: Upstash (https://upstash.com) 무료 플랜 사용 가능');
  }

  // 7. 최종 안내
  console.log(`\n${'─'.repeat(50)}`);
  log(C.bold, '🎉 설정 완료! 다음 단계:');
  console.log(`
  1. .env 파일에 API Key 설정
     ${C.cyan}vim .env${C.reset}

  2. Redis 실행 (미실행 시)
     ${C.cyan}redis-server --daemonize yes${C.reset}

  3. 시스템 시작
     ${C.cyan}npm start${C.reset}          # PM2로 전체 시작
     ${C.cyan}npm run dev${C.reset}        # 개발 모드 (단일 프로세스)

  4. 태스크 발행 테스트
     ${C.cyan}node cli.js dispatch "마케팅 주간 리포트 작성해줘"${C.reset}

  5. 상태 확인
     ${C.cyan}node cli.js status${C.reset}
     ${C.cyan}npm run monit${C.reset}      # PM2 대시보드
`);
}

main().catch(console.error);
