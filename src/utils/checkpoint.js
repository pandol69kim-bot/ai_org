/**
 * Checkpoint Manager
 * 태스크 상태를 파일로 영속화 (세션 망각 대응)
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TASKS_DIR = path.resolve(__dirname, '../../tasks');

const logger = new Logger('checkpoint');

export class CheckpointManager {
  constructor() {
    this._ensureDir();
  }

  async _ensureDir() {
    await mkdir(TASKS_DIR, { recursive: true });
  }

  _filePath(taskId) {
    return path.join(TASKS_DIR, `${taskId}.json`);
  }

  async init(taskId, data) {
    const state = {
      task_id: taskId,
      department: data.dept,
      task_content: data.task.content,
      status: 'pending',
      checkpoint: { step: 0, total_steps: 3 },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await this._write(taskId, state);
    return state;
  }

  async update(taskId, updates) {
    const state = await this._read(taskId);
    const updated = {
      ...state,
      ...updates,
      checkpoint: { ...state.checkpoint, ...updates.checkpoint },
      updated_at: new Date().toISOString(),
    };
    await this._write(taskId, updated);
    return updated;
  }

  async complete(taskId, result) {
    const state = await this._read(taskId);
    const updated = {
      ...state,
      status: 'completed',
      result: {
        status: result.status,
        confidence: result.confidence,
        next_action: result.next_action,
        output_summary: result.output?.main?.slice(0, 200),
      },
      checkpoint: { ...state.checkpoint, step: 3 },
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await this._write(taskId, updated);
    logger.info(`체크포인트 완료: ${taskId}`);
  }

  async fail(taskId, errorMessage) {
    try {
      const state = await this._read(taskId);
      const updated = {
        ...state,
        status: 'failed',
        error: errorMessage,
        failed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await this._write(taskId, updated);
    } catch {
      // 체크포인트 파일이 없는 경우 무시
    }
  }

  async get(taskId) {
    try {
      return await this._read(taskId);
    } catch {
      return null;
    }
  }

  async _read(taskId) {
    const raw = await readFile(this._filePath(taskId), 'utf-8');
    return JSON.parse(raw);
  }

  async _write(taskId, state) {
    await writeFile(this._filePath(taskId), JSON.stringify(state, null, 2), 'utf-8');
  }
}
