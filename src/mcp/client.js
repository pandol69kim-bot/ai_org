/**
 * MCP Client Factory
 * 각 에이전트가 사용할 MCP 툴 연동 래퍼
 *
 * 실제 MCP 서버 연동은 Claude Code CLI 환경에서 자동 처리됨
 * 이 파일은 독립 Node.js 서버로 실행 시 MCP 기능을 시뮬레이션
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { Logger } from '../utils/logger.js';

const logger = new Logger('mcp');

// ─────────────────────────────────────────────
// Filesystem Tool
// ─────────────────────────────────────────────
export const filesystemTool = {
  async read(filePath) {
    try {
      return await readFile(filePath, 'utf-8');
    } catch (e) {
      logger.error(`파일 읽기 실패: ${filePath}`, e.message);
      throw e;
    }
  },

  async write(filePath, content) {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, content, 'utf-8');
    logger.info(`파일 저장: ${filePath}`);
  },
};

// ─────────────────────────────────────────────
// Notion Tool (Stub - MCP 서버 연동 전 대용)
// ─────────────────────────────────────────────
export const notionTool = {
  async createPage(databaseId, title, content) {
    if (!process.env.NOTION_TOKEN) {
      logger.warn('NOTION_TOKEN 미설정 - Notion 연동 스킵');
      return { id: 'mock', url: '#' };
    }

    const res = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.NOTION_TOKEN}`,
        'Content-Type': 'application/json',
        'Notion-Version': '2022-06-28',
      },
      body: JSON.stringify({
        parent: { database_id: databaseId },
        properties: {
          Name: { title: [{ text: { content: title } }] },
        },
        children: [
          {
            object: 'block',
            type: 'paragraph',
            paragraph: {
              rich_text: [{ type: 'text', text: { content } }],
            },
          },
        ],
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(`Notion API 오류: ${err.message}`);
    }

    const page = await res.json();
    logger.info(`Notion 페이지 생성: ${page.url}`);
    return page;
  },
};

// ─────────────────────────────────────────────
// Slack Tool
// ─────────────────────────────────────────────
export const slackTool = {
  async sendMessage(channel, text) {
    const webhookUrl = process.env.SLACK_WEBHOOK_URL;
    if (!webhookUrl) {
      logger.warn('SLACK_WEBHOOK_URL 미설정 - Slack 전송 스킵');
      return;
    }

    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, text }),
    });

    logger.info(`Slack 메시지 전송 → ${channel}`);
  },
};

// ─────────────────────────────────────────────
// Tool Registry - 에이전트별 허용 툴 맵
// ─────────────────────────────────────────────
export const TOOL_REGISTRY = {
  marketing:        ['filesystem', 'notion', 'web_search'],
  sales:            ['filesystem', 'notion', 'gmail'],
  finance:          ['filesystem', 'google_sheets', 'notion'],
  hr:               ['filesystem', 'notion', 'calendar'],
  customer_support: ['filesystem', 'notion', 'slack'],
  legal:            ['filesystem', 'web_search'],
  management:       ['filesystem', 'notion', 'google_sheets', 'slack'],
};

export function getToolsForDept(dept) {
  return TOOL_REGISTRY[dept] || ['filesystem'];
}
