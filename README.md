# 🤖 AI Organization System

> Claude API 기반 100인 규모 AI 에이전트 조직 자동화 시스템  
> 7개 부서 × 멀티에이전트 × 무중단 운영

---

## 📁 프로젝트 구조

```
ai-org/
├── agents/                    # 부서별 에이전트 정의
│   ├── marketing/AGENT.md     # 마케팅 에이전트 JD
│   ├── sales/AGENT.md         # 영업 에이전트 JD
│   ├── finance/AGENT.md       # 재무 에이전트 JD
│   ├── hr/AGENT.md            # 인사 에이전트 JD
│   ├── customer_support/      # 고객지원 에이전트 JD
│   ├── legal/AGENT.md         # 법무 에이전트 JD
│   └── management/AGENT.md    # 경영지원 에이전트 JD
├── src/
│   ├── orchestrator/
│   │   ├── index.js           # 메인 진입점
│   │   └── orchestrator.js    # 라우팅 + 디스패치 코어
│   ├── worker/
│   │   ├── index.js           # BullMQ 워커
│   │   └── queue.js           # 태스크 큐 래퍼
│   ├── scheduler/
│   │   └── index.js           # cron 자동 스케줄러
│   ├── mcp/
│   │   └── client.js          # MCP 툴 팩토리
│   └── utils/
│       ├── logger.js          # 로거
│       ├── checkpoint.js      # 태스크 상태 영속화
│       ├── notifier.js        # Slack 알림
│       └── config.js          # 환경변수 로더
├── examples/
│   └── campaign_chain.js      # 부서 간 협업 시나리오 예시
├── cli.js                     # 원격 제어 CLI
├── ecosystem.config.cjs       # PM2 설정
├── mcp_config.json            # MCP 서버 설정
├── .env.example               # 환경변수 템플릿
└── package.json
```

---

## ⚡ 빠른 시작

### 1. 설치

```bash
git clone <repo>
cd ai-org
node scripts/setup.js
```

### 2. 환경변수 설정

```bash
cp .env.example .env
vim .env  # ANTHROPIC_API_KEY 필수 입력
```

### 3. Redis 실행

```bash
# Ubuntu/Mac
redis-server --daemonize yes

# Docker
docker run -d -p 6379:6379 redis:alpine

# 클라우드 (무료)
# https://upstash.com → Redis URL을 .env에 입력
```

### 4. 시스템 시작

```bash
npm start          # PM2로 전체 시작 (권장)
npm run dev        # 개발 모드
```

---

## 🎮 CLI 사용법

```bash
# 태스크 발행
node cli.js dispatch "이번 주 인스타그램 포스팅 3개 작성해줘" --priority high
node cli.js dispatch "ABC기업 영업 제안서 작성해줘, 예산 500만원"
node cli.js dispatch "지난달 지출 집계 및 손익 리포트 만들어줘"

# 상태 확인
node cli.js status              # 최근 10개 태스크
node cli.js status cli_1234567  # 특정 태스크 상세

# 로그 확인
node cli.js logs --tail 50

# 통계
node cli.js stats
```

---

## 🏗️ 아키텍처

```
사용자/스케줄러
      │
      ▼
  BullMQ 태스크 큐  ──── Redis
      │
      ▼
  Orchestrator
  (키워드 기반 라우팅)
      │
  ┌───┴──────────────────┐
  ▼                      ▼
마케팅 에이전트        법무 에이전트
(AGENT.md + Claude API)  (AGENT.md + Claude API)
      │
  체크포인트 저장 (tasks/*.json)
      │
  결과 처리 + Slack 알림
      │
  필요 시 다음 부서 체인 실행
```

### 라우팅 규칙

| 키워드 패턴 | 라우팅 부서 |
|------------|-----------|
| 콘텐츠, SNS, 광고, 마케팅 | 마케팅 |
| 제안서, 영업, 리드, 거래처 | 영업 |
| 지출, 재무, 예산, 세금 | 재무 |
| 채용, JD, 인사, 급여 | 인사 |
| 고객 문의, CS, 환불 | 고객지원 |
| 계약서, 법적, NDA | 법무 |
| 회의록, KPI, 경영 | 경영지원 |

---

## 💰 비용 최적화

| 작업 유형 | 모델 | 예상 비용/건 |
|---------|------|------------|
| 간단한 콘텐츠, CS 대응 | claude-haiku-4-5 | ~$0.001 |
| 복잡한 법무/재무 분석 | claude-sonnet-4-5 | ~$0.01 |
| 긴급/고우선순위 | claude-sonnet-4-5 | ~$0.01 |

> 일 50건 처리 기준 월 **$5~15** 예상

---

## 🔧 커스터마이징

### 새 부서 추가

1. `agents/<dept_name>/AGENT.md` 작성
2. `src/orchestrator/orchestrator.js`의 `ROUTING_RULES`에 패턴 추가
3. `src/mcp/client.js`의 `TOOL_REGISTRY`에 허용 툴 등록

### 라우팅 규칙 수정

```js
// src/orchestrator/orchestrator.js
const ROUTING_RULES = [
  { pattern: /새로운_키워드/i, dept: 'new_dept' },
  // ...
];
```

---

## 🚨 오류 대응 가이드

| 상황 | 원인 | 해결 |
|------|------|------|
| API 레이트리밋 | 동시 호출 과다 | `queue.js` concurrency 낮추기 |
| 에이전트 JSON 파싱 실패 | 모델 응답 형식 불일치 | AGENT.md Output Format 강화 |
| Redis 연결 실패 | Redis 미실행 | `redis-server` 재시작 |
| 체크포인트 읽기 실패 | tasks/ 디렉토리 권한 | `chmod 755 tasks/` |

---

## 📞 원격 제어 (핸드폰)

```bash
# SSH 터널을 통한 원격 명령
ssh user@your-server 'cd /ai-org && node cli.js dispatch "긴급 고객 CS 대응 필요"'

# Telegram Bot 설정 (선택)
# scripts/telegram_bot.js 참고
```
