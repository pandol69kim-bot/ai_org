#!/usr/bin/env node
/**
 * CLI - 원격 제어 인터페이스
 * 사용법:
 *   node cli.js dispatch "마케팅 주간 리포트 작성해줘" --priority high
 *   node cli.js status [taskId]
 *   node cli.js logs --tail 20
 *   node cli.js stats
 */

import { readFile, readdir } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadConfig } from './src/utils/config.js';
import { TaskQueue } from './src/worker/queue.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TASKS_DIR = path.join(__dirname, 'tasks');
const LOGS_DIR = path.join(__dirname, 'logs');

const COMMANDS = ['dispatch', 'status', 'logs', 'stats', 'help'];

// ─────────────────────────────────────────────
// 컬러 출력 헬퍼
// ─────────────────────────────────────────────
const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
};
const color = (c, str) => `${c}${str}${C.reset}`;

// ─────────────────────────────────────────────
// 메인
// ─────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === 'help' || !COMMANDS.includes(command)) {
    printHelp();
    process.exit(0);
  }

  try {
    switch (command) {
      case 'dispatch': await cmdDispatch(args.slice(1)); break;
      case 'status':   await cmdStatus(args.slice(1)); break;
      case 'logs':     await cmdLogs(args.slice(1)); break;
      case 'stats':    await cmdStats(); break;
    }
  } catch (err) {
    console.error(color(C.red, `오류: ${err.message}`));
    process.exit(1);
  }

  process.exit(0);
}

// ─────────────────────────────────────────────
// dispatch: 태스크 발행
// ─────────────────────────────────────────────
async function cmdDispatch(args) {
  const content = args.find((a) => !a.startsWith('--'));
  if (!content) {
    console.error(color(C.red, '오류: 태스크 내용을 입력하세요'));
    console.log('예시: node cli.js dispatch "마케팅 주간 리포트 작성해줘"');
    return;
  }

  const priorityIdx = args.indexOf('--priority');
  const priority = priorityIdx >= 0 ? args[priorityIdx + 1] : 'medium';

  const config = await loadConfig();
  const queue = new TaskQueue(config.redis);

  const taskId = `cli_${Date.now()}`;
  await queue.add('dispatch', {
    id: taskId,
    content,
    priority,
    requester: 'cli',
  });

  await queue.close();

  console.log(color(C.green, '✅ 태스크 발행 완료'));
  console.log(`  ID       : ${color(C.cyan, taskId)}`);
  console.log(`  내용     : ${content.slice(0, 80)}${content.length > 80 ? '...' : ''}`);
  console.log(`  우선순위 : ${priority}`);
  console.log(`\n상태 확인: ${color(C.gray, `node cli.js status ${taskId}`)}`);
}

// ─────────────────────────────────────────────
// status: 태스크 상태 조회
// ─────────────────────────────────────────────
async function cmdStatus(args) {
  const taskId = args[0];

  if (taskId) {
    // 단일 태스크
    const file = path.join(TASKS_DIR, `${taskId}.json`);
    try {
      const raw = await readFile(file, 'utf-8');
      const state = JSON.parse(raw);
      printTaskState(state);
    } catch {
      console.log(color(C.yellow, `태스크 '${taskId}'를 찾을 수 없습니다`));
    }
  } else {
    // 전체 최근 10개
    try {
      const files = (await readdir(TASKS_DIR))
        .filter((f) => f.endsWith('.json'))
        .sort()
        .slice(-10)
        .reverse();

      if (files.length === 0) {
        console.log(color(C.gray, '태스크 없음'));
        return;
      }

      console.log(color(C.bold, '\n최근 태스크 현황'));
      console.log('─'.repeat(70));

      for (const f of files) {
        const raw = await readFile(path.join(TASKS_DIR, f), 'utf-8');
        const s = JSON.parse(raw);
        const statusColor = s.status === 'completed' ? C.green : s.status === 'failed' ? C.red : C.yellow;
        console.log(
          `${color(statusColor, s.status.padEnd(12))} | ` +
          `${color(C.cyan, s.department?.padEnd(18) || '?'.padEnd(18))} | ` +
          `${(s.task_content || '').slice(0, 30).padEnd(32)} | ` +
          `${color(C.gray, s.updated_at?.slice(0, 19) || '')}`
        );
      }
      console.log('─'.repeat(70));
    } catch {
      console.log(color(C.gray, `tasks 디렉토리 없음 (아직 실행된 태스크 없음)`));
    }
  }
}

function printTaskState(s) {
  const statusColor = s.status === 'completed' ? C.green : s.status === 'failed' ? C.red : C.yellow;
  console.log('\n' + color(C.bold, '태스크 상세'));
  console.log('─'.repeat(50));
  console.log(`ID         : ${color(C.cyan, s.task_id)}`);
  console.log(`부서       : ${s.department}`);
  console.log(`상태       : ${color(statusColor, s.status)}`);
  console.log(`진행 단계  : ${s.checkpoint?.step} / ${s.checkpoint?.total_steps}`);
  console.log(`생성       : ${s.created_at}`);
  console.log(`업데이트   : ${s.updated_at}`);

  if (s.result) {
    console.log('\n결과 요약:');
    console.log(`  confidence : ${s.result.confidence}`);
    console.log(`  next_action: ${s.result.next_action}`);
    if (s.result.output_summary) {
      console.log(`  출력 미리보기:\n    ${s.result.output_summary.replace(/\n/g, '\n    ')}`);
    }
  }

  if (s.error) {
    console.log(color(C.red, `\n오류: ${s.error}`));
  }
  console.log('─'.repeat(50));
}

// ─────────────────────────────────────────────
// logs: 로그 파일 조회
// ─────────────────────────────────────────────
async function cmdLogs(args) {
  const tailIdx = args.indexOf('--tail');
  const tail = tailIdx >= 0 ? parseInt(args[tailIdx + 1]) : 30;

  const today = new Date().toISOString().split('T')[0];
  const logFile = path.join(LOGS_DIR, `${today}.log`);

  try {
    const content = await readFile(logFile, 'utf-8');
    const lines = content.trim().split('\n');
    const recent = lines.slice(-tail);

    console.log(color(C.bold, `\n로그 (최근 ${tail}줄) - ${today}`));
    console.log('─'.repeat(70));
    recent.forEach((line) => {
      if (line.includes('[ERROR]')) console.log(color(C.red, line));
      else if (line.includes('[WARN]'))  console.log(color(C.yellow, line));
      else if (line.includes('[INFO]'))  console.log(color(C.green, line));
      else console.log(line);
    });
    console.log('─'.repeat(70));
    console.log(color(C.gray, `전체 ${lines.length}줄 중 ${recent.length}줄 표시`));
  } catch {
    console.log(color(C.yellow, `오늘 로그 파일 없음: ${logFile}`));
  }
}

// ─────────────────────────────────────────────
// stats: 전체 통계
// ─────────────────────────────────────────────
async function cmdStats() {
  try {
    const files = (await readdir(TASKS_DIR)).filter((f) => f.endsWith('.json'));
    const stats = { total: 0, completed: 0, failed: 0, pending: 0, by_dept: {} };

    for (const f of files) {
      const raw = await readFile(path.join(TASKS_DIR, f), 'utf-8');
      const s = JSON.parse(raw);
      stats.total++;
      stats[s.status] = (stats[s.status] || 0) + 1;
      if (s.department) {
        stats.by_dept[s.department] = (stats.by_dept[s.department] || 0) + 1;
      }
    }

    console.log(color(C.bold, '\n📊 AI 조직 운영 통계'));
    console.log('─'.repeat(40));
    console.log(`총 태스크   : ${color(C.bold, String(stats.total))}`);
    console.log(`  ✅ 완료   : ${color(C.green, String(stats.completed || 0))}`);
    console.log(`  ❌ 실패   : ${color(C.red, String(stats.failed || 0))}`);
    console.log(`  ⏳ 대기   : ${color(C.yellow, String(stats.pending || 0))}`);

    if (Object.keys(stats.by_dept).length > 0) {
      console.log('\n부서별 처리량:');
      Object.entries(stats.by_dept)
        .sort((a, b) => b[1] - a[1])
        .forEach(([dept, count]) => {
          const bar = '█'.repeat(Math.min(count, 20));
          console.log(`  ${dept.padEnd(20)} ${color(C.cyan, bar)} ${count}`);
        });
    }
    console.log('─'.repeat(40));
  } catch {
    console.log(color(C.gray, '통계 데이터 없음 (tasks 디렉토리 비어있음)'));
  }
}

// ─────────────────────────────────────────────
// help
// ─────────────────────────────────────────────
function printHelp() {
  console.log(`
${color(C.bold, '🤖 AI Organization CLI')}
${color(C.gray, 'Claude Code 기반 AI 조직 원격 제어 도구')}

${color(C.bold, '사용법:')}
  node cli.js <command> [options]

${color(C.bold, '명령어:')}
  ${color(C.cyan, 'dispatch')} <내용> [--priority high|medium|low]
      태스크를 AI 조직에 발행합니다
      예: node cli.js dispatch "이번 주 마케팅 콘텐츠 3개 작성해줘" --priority high

  ${color(C.cyan, 'status')} [taskId]
      태스크 상태를 조회합니다 (taskId 생략 시 최근 10개)
      예: node cli.js status cli_1234567890

  ${color(C.cyan, 'logs')} [--tail N]
      오늘 로그를 출력합니다 (기본 30줄)
      예: node cli.js logs --tail 50

  ${color(C.cyan, 'stats')}
      전체 운영 통계를 출력합니다

  ${color(C.cyan, 'help')}
      이 도움말을 출력합니다
`);
}

main();
