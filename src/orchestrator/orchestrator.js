/**
 * Orchestrator Core
 * 태스크 수신 → 부서 라우팅 → 에이전트 디스패치 → 결과 수집
 */

import Anthropic from '@anthropic-ai/sdk';
import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Logger } from '../utils/logger.js';
import { CheckpointManager } from '../utils/checkpoint.js';
import { Notifier } from '../utils/notifier.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AGENTS_DIR = path.resolve(__dirname, '../../agents');

// ─────────────────────────────────────────────
// 부서 라우팅 규칙
// ─────────────────────────────────────────────
const ROUTING_RULES = [
  { pattern: /콘텐츠|SNS|광고|카피|마케팅|캠페인|블로그|SEO/i, dept: 'marketing' },
  { pattern: /제안서|견적|영업|리드|거래처|고객사|계약\s*체결/i, dept: 'sales' },
  { pattern: /지출|재무|정산|예산|세금|손익|비용|회계/i, dept: 'finance' },
  { pattern: /채용|공고|JD|온보딩|인사|직원|급여|교육훈련/i, dept: 'hr' },
  { pattern: /고객\s*문의|CS|불만|환불|A\/S|지원\s*요청/i, dept: 'customer_support' },
  { pattern: /계약서|법적|법무|NDA|약관|저작권|IP|소송/i, dept: 'legal' },
  { pattern: /회의록|KPI|기획|보고서|경영|전략|조율/i, dept: 'management' },
];

const DEPT_LABELS = {
  marketing: '마케팅',
  sales: '영업',
  finance: '재무',
  hr: '인사',
  customer_support: '고객지원',
  legal: '법무',
  management: '경영지원',
};

export class Orchestrator {
  constructor(config, queue) {
    this.config = config;
    this.queue = queue;
    this.client = new Anthropic({ apiKey: config.anthropicApiKey });
    this.logger = new Logger('orchestrator');
    this.checkpoint = new CheckpointManager();
    this.notifier = new Notifier(config.slack);
    this.agentCache = {}; // AGENT.md 파일 캐시
  }

  async start() {
    // BullMQ 워커로부터 태스크 수신
    this.queue.process('dispatch', async (job) => {
      return this.handleTask(job.data);
    });
  }

  async shutdown() {
    this.logger.info('Orchestrator 종료 중...');
  }

  // ─────────────────────────────────────────────
  // 메인 태스크 핸들러
  // ─────────────────────────────────────────────
  async handleTask(task) {
    const taskId = task.id || crypto.randomUUID();
    this.logger.info(`[${taskId}] 태스크 수신: "${task.content.slice(0, 60)}..."`);

    try {
      // 1. 부서 라우팅
      const dept = this.routeToDepartment(task.content);
      this.logger.info(`[${taskId}] → ${DEPT_LABELS[dept]} 부서로 라우팅`);

      // 2. 체크포인트 초기화
      await this.checkpoint.init(taskId, { dept, task, step: 0 });

      // 3. 에이전트 실행
      const result = await this.dispatchToAgent(taskId, dept, task);

      // 4. 결과 처리
      await this.handleResult(taskId, dept, task, result);

      return result;

    } catch (error) {
      await this.handleError(taskId, error, task);
      throw error;
    }
  }

  // ─────────────────────────────────────────────
  // 부서 라우팅
  // ─────────────────────────────────────────────
  routeToDepartment(content) {
    for (const rule of ROUTING_RULES) {
      if (rule.pattern.test(content)) {
        return rule.dept;
      }
    }
    // 매칭 없으면 경영지원으로 기본 라우팅
    this.logger.warn('라우팅 규칙 미매칭 - management로 기본 라우팅');
    return 'management';
  }

  // ─────────────────────────────────────────────
  // 에이전트 디스패치 (Stateless 설계)
  // ─────────────────────────────────────────────
  async dispatchToAgent(taskId, dept, task, retryCount = 0) {
    const MAX_RETRIES = 3;
    const agentMd = await this.loadAgentMd(dept);

    const systemPrompt = `${agentMd}

## Current Task Context
- Task ID: ${taskId}
- Requested by: ${task.requester || 'system'}
- Priority: ${task.priority || 'medium'}
- Timestamp: ${new Date().toISOString()}

반드시 Output Format에 명시된 JSON 형식으로만 응답하세요.
JSON 외 다른 텍스트를 포함하지 마세요.`;

    try {
      await this.checkpoint.update(taskId, { step: 1, status: 'calling_api' });

      const response = await this.client.messages.create({
        model: this.selectModel(task),
        max_tokens: 4096,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: task.content,
          },
        ],
      });

      const rawOutput = response.content[0].text;
      const parsed = this.parseAgentOutput(rawOutput, dept);

      await this.checkpoint.update(taskId, { step: 2, status: 'completed', output: parsed });

      this.logger.info(`[${taskId}] 에이전트 응답 완료. status=${parsed.status}, confidence=${parsed.confidence}`);
      return parsed;

    } catch (error) {
      if (retryCount < MAX_RETRIES) {
        const delay = Math.pow(2, retryCount) * 1000; // exponential backoff
        this.logger.warn(`[${taskId}] API 오류 - ${delay}ms 후 재시도 (${retryCount + 1}/${MAX_RETRIES})`);
        await this.sleep(delay);
        return this.dispatchToAgent(taskId, dept, task, retryCount + 1);
      }
      throw error;
    }
  }

  // ─────────────────────────────────────────────
  // 모델 선택 전략 (비용 최적화)
  // ─────────────────────────────────────────────
  selectModel(task) {
    const highComplexityDepts = ['legal', 'finance', 'management'];
    const dept = this.routeToDepartment(task.content);

    if (task.priority === 'high' || highComplexityDepts.includes(dept)) {
      return 'claude-sonnet-4-5'; // 복잡한 작업
    }
    return 'claude-haiku-4-5-20251001'; // 경량 작업 (비용 절감)
  }

  // ─────────────────────────────────────────────
  // 에이전트 출력 파싱
  // ─────────────────────────────────────────────
  parseAgentOutput(raw, dept) {
    try {
      // JSON 블록 추출 (```json ... ``` 형식 대응)
      const jsonMatch = raw.match(/```json\s*([\s\S]*?)\s*```/) || raw.match(/(\{[\s\S]*\})/);
      const jsonStr = jsonMatch ? jsonMatch[1] : raw;
      const parsed = JSON.parse(jsonStr.trim());

      // 필수 필드 검증
      if (!parsed.status || parsed.confidence === undefined) {
        throw new Error('필수 필드 누락: status 또는 confidence');
      }

      return parsed;
    } catch (e) {
      this.logger.error(`[${dept}] JSON 파싱 실패:`, e.message);
      // fallback: 원본 텍스트를 output.main으로 래핑
      return {
        status: 'error',
        output: { main: raw },
        confidence: 0.3,
        reasoning: `JSON 파싱 실패: ${e.message}`,
        next_action: 'supervisor 검토 필요',
      };
    }
  }

  // ─────────────────────────────────────────────
  // 결과 후처리 (에스컬레이션 / 부서 간 협업)
  // ─────────────────────────────────────────────
  async handleResult(taskId, dept, task, result) {
    // 에스컬레이션 처리
    if (result.status === 'escalate' || result.confidence < 0.7) {
      this.logger.warn(`[${taskId}] 에스컬레이션 발생 (confidence: ${result.confidence})`);
      await this.notifier.send({
        level: 'warning',
        title: `⚠️ 에스컬레이션 [${DEPT_LABELS[dept]}]`,
        message: `Task ID: ${taskId}\n사유: ${result.reasoning || '낮은 신뢰도'}\n원본: ${task.content.slice(0, 100)}`,
      });
    }

    // 다음 부서 체인 실행 (next_action에 부서명 포함 시)
    if (result.next_action && result.status === 'success') {
      const chainDept = this.detectChainDept(result.next_action);
      if (chainDept && chainDept !== dept) {
        this.logger.info(`[${taskId}] 체인 실행: ${dept} → ${chainDept}`);
        await this.queue.add('dispatch', {
          id: `${taskId}_chain_${chainDept}`,
          content: `[${DEPT_LABELS[dept]} 결과 기반 후속 작업]\n\n${result.output?.main || ''}\n\n원래 요청: ${task.content}`,
          priority: task.priority,
          requester: dept,
          parentTaskId: taskId,
        });
      }
    }

    // 결과 저장
    await this.checkpoint.complete(taskId, result);
  }

  // next_action 텍스트에서 연계 부서 감지
  detectChainDept(nextAction) {
    for (const rule of ROUTING_RULES) {
      if (rule.pattern.test(nextAction)) return rule.dept;
    }
    return null;
  }

  // ─────────────────────────────────────────────
  // 에러 핸들링
  // ─────────────────────────────────────────────
  async handleError(taskId, error, task) {
    this.logger.error(`[${taskId}] 태스크 실패:`, error.message);
    await this.checkpoint.fail(taskId, error.message);
    await this.notifier.send({
      level: 'error',
      title: `🚨 태스크 실패 [${taskId}]`,
      message: `오류: ${error.message}\n태스크: ${task.content.slice(0, 100)}`,
    });
  }

  // ─────────────────────────────────────────────
  // AGENT.md 로더 (캐시 적용)
  // ─────────────────────────────────────────────
  async loadAgentMd(dept) {
    if (this.agentCache[dept]) return this.agentCache[dept];

    const mdPath = path.join(AGENTS_DIR, dept, 'AGENT.md');
    const content = await readFile(mdPath, 'utf-8');
    this.agentCache[dept] = content;
    return content;
  }

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
