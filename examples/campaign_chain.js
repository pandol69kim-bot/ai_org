/**
 * 부서 간 협업 체인 워크플로우 예시
 * "신제품 런칭 캠페인" 시나리오
 *
 * 실행: node examples/campaign_chain.js
 */

import { loadConfig } from '../src/utils/config.js';
import { TaskQueue } from '../src/worker/queue.js';

async function runCampaignChain() {
  const config = await loadConfig();
  const queue = new TaskQueue(config.redis);

  console.log('🚀 신제품 런칭 캠페인 체인 워크플로우 시작\n');

  // Step 1: 경영지원 → 캠페인 기획서
  const task1 = await queue.add('dispatch', {
    id: 'campaign_step1_planning',
    content: `신제품 "AI Assistant Pro" 런칭 캠페인 기획서를 작성해줘.
    - 출시일: 다음 달 1일
    - 타겟: B2B 중소기업
    - 예산: 500만원
    - 채널: SNS, 이메일, 블로그`,
    priority: 'high',
    requester: 'user',
    workflow: 'campaign_launch',
    workflow_step: 1,
  });
  console.log(`✅ Step 1 발행: 경영지원 - 캠페인 기획서 (Job: ${task1.id})`);

  // 3초 딜레이 후 Step 2 (실제로는 Step 1 완료 후 자동 체인)
  await sleep(3000);

  // Step 2: 마케팅 → 콘텐츠 제작
  const task2 = await queue.add('dispatch', {
    id: 'campaign_step2_content',
    content: `AI Assistant Pro 런칭 캠페인용 SNS 콘텐츠를 제작해줘.
    - Instagram 포스팅 3개
    - LinkedIn 아티클 1개
    - 이메일 뉴스레터 본문 1개
    브랜드 톤: 전문적이고 혁신적인 이미지`,
    priority: 'high',
    requester: 'management',
    workflow: 'campaign_launch',
    workflow_step: 2,
  });
  console.log(`✅ Step 2 발행: 마케팅 - 콘텐츠 제작 (Job: ${task2.id})`);

  await sleep(3000);

  // Step 3: 법무 → 법적 검토
  const task3 = await queue.add('dispatch', {
    id: 'campaign_step3_legal',
    content: `마케팅 캠페인 콘텐츠의 법적 리스크를 검토해줘.
    - 광고 표현의 과장 여부
    - 경쟁사 비교 표현 적법성
    - 개인정보 수집 동의 문구 적절성
    - 전자상거래법 준수 여부`,
    priority: 'medium',
    requester: 'marketing',
    workflow: 'campaign_launch',
    workflow_step: 3,
  });
  console.log(`✅ Step 3 발행: 법무 - 법적 검토 (Job: ${task3.id})`);

  await sleep(3000);

  // Step 4: 영업 → 거래처 제안서
  const task4 = await queue.add('dispatch', {
    id: 'campaign_step4_sales',
    content: `AI Assistant Pro 런칭에 맞춰 기존 거래처 10곳에 보낼 영업 제안서를 작성해줘.
    - 기존 고객 대상 얼리버드 할인 15%
    - 도입 ROI 분석 포함
    - 3개월 무료 지원 포함`,
    priority: 'high',
    requester: 'management',
    workflow: 'campaign_launch',
    workflow_step: 4,
  });
  console.log(`✅ Step 4 발행: 영업 - 거래처 제안서 (Job: ${task4.id})`);

  await sleep(3000);

  // Step 5: 고객지원 → FAQ 사전 준비
  const task5 = await queue.add('dispatch', {
    id: 'campaign_step5_cs',
    content: `AI Assistant Pro 런칭 후 예상되는 고객 문의 FAQ를 사전에 준비해줘.
    - 가격 및 플랜 관련 30개
    - 기술 지원 관련 20개
    - 계약/환불 관련 10개
    답변 톤: 친절하고 명확하게`,
    priority: 'medium',
    requester: 'management',
    workflow: 'campaign_launch',
    workflow_step: 5,
  });
  console.log(`✅ Step 5 발행: 고객지원 - FAQ 준비 (Job: ${task5.id})`);

  console.log('\n📋 모든 워크플로우 태스크 발행 완료!');
  console.log('상태 확인: node cli.js status\n');

  await queue.close();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

runCampaignChain().catch(console.error);
