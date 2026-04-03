/**
 * 调度器模块
 * 实现定时检查功能，定期运行检查并保存历史记录
 */

import { CheckResult } from '../types';
import { loadHistory, saveToHistory } from '../engine/trendCalculator';
import { CheckEngine } from '../engine/checkEngine';
import { AlertManager } from '../alerts/alertManager';
import * as fs from 'fs';
import * as path from 'path';

// 调度器状态
let schedulerInterval: NodeJS.Timeout | null = null;
let isRunning = false;

// 调度器配置
export interface SchedulerConfig {
  checkEngine: CheckEngine;
  alertManager?: AlertManager;
  logsDir?: string;
}

/**
 * 启动调度器
 * @param intervalMs 检查间隔（毫秒），默认30分钟
 * @param config 调度器配置
 * @returns 调度器是否成功启动
 */
export function startScheduler(intervalMs: number, config: SchedulerConfig): boolean {
  const { checkEngine, alertManager, logsDir = path.join(process.cwd(), 'logs') } = config;

  // 如果已经在运行，先停止
  if (schedulerInterval) {
    stopScheduler();
  }

  // 确保 logs 目录存在
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  console.log(`[Scheduler] 调度器启动，检查间隔: ${intervalMs}ms (${intervalMs / 1000 / 60}分钟)`);

  // 立即运行一次检查
  runScheduledCheck(config);

  // 设置定时任务
  schedulerInterval = setInterval(() => {
    runScheduledCheck(config);
  }, intervalMs);

  return true;
}

/**
 * 停止调度器
 */
export function stopScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    console.log('[Scheduler] 调度器已停止');
  }
}

/**
 * 运行一次定时检查
 */
function runScheduledCheck(config: SchedulerConfig): void {
  if (isRunning) {
    console.log('[Scheduler] 上一次检查尚未完成，跳过本次执行');
    return;
  }

  isRunning = true;
  const startTime = Date.now();

  try {
    console.log('[Scheduler] 开始执行定时检查...');

    // 运行所有检查
    const results = config.checkEngine.runAllChecks();

    // 保存到历史记录
    saveToHistory(results);

    // 处理告警
    if (config.alertManager) {
      const alerts = config.alertManager.checkAndAlert(results);
      if (alerts.length > 0) {
        console.log(`[Scheduler] 生成 ${alerts.length} 条告警记录`);
      }
    }

    const duration = Date.now() - startTime;
    const passed = results.filter(r => r.passed).length;
    const failed = results.length - passed;

    console.log(`[Scheduler] 检查完成: 总数=${results.length}, 通过=${passed}, 失败=${failed}, 耗时=${duration}ms`);

    // 更新调度器状态文件
    updateSchedulerStatus({
      lastRun: new Date().toISOString(),
      lastResult: {
        total: results.length,
        passed,
        failed,
        duration,
      },
    });
  } catch (error) {
    console.error('[Scheduler] 检查执行失败:', (error as Error).message);

    // 记录错误状态
    updateSchedulerStatus({
      lastRun: new Date().toISOString(),
      lastError: (error as Error).message,
    });
  } finally {
    isRunning = false;
  }
}

/**
 * 获取历史检查结果
 * @param days 天数
 * @returns 每天的检查结果数组
 */
export function getHistory(days: number): CheckResult[][] {
  return loadHistory(days);
}

/**
 * 获取调度器状态
 */
export function getSchedulerStatus(): {
  isRunning: boolean;
  lastRun?: string;
  lastResult?: {
    total: number;
    passed: number;
    failed: number;
    duration: number;
  };
  lastError?: string;
} {
  const statusFile = path.join(process.cwd(), 'logs', 'scheduler-status.json');

  try {
    if (fs.existsSync(statusFile)) {
      const data = fs.readFileSync(statusFile, 'utf8');
      const status = JSON.parse(data);
      return {
        isRunning: schedulerInterval !== null,
        lastRun: status.lastRun,
        lastResult: status.lastResult,
        lastError: status.lastError,
      };
    }
  } catch (error) {
    console.warn('[Scheduler] 读取调度器状态失败:', (error as Error).message);
  }

  return {
    isRunning: schedulerInterval !== null,
  };
}

/**
 * 更新调度器状态文件
 */
function updateSchedulerStatus(status: {
  lastRun: string;
  lastResult?: { total: number; passed: number; failed: number; duration: number };
  lastError?: string;
}): void {
  const logsDir = path.join(process.cwd(), 'logs');
  const statusFile = path.join(logsDir, 'scheduler-status.json');

  try {
    fs.writeFileSync(statusFile, JSON.stringify(status, null, 2), 'utf8');
  } catch (error) {
    console.warn('[Scheduler] 更新调度器状态失败:', (error as Error).message);
  }
}

/**
 * 检查调度器是否正在运行
 */
export function isSchedulerRunning(): boolean {
  return schedulerInterval !== null;
}

export default {
  startScheduler,
  stopScheduler,
  getHistory,
  getSchedulerStatus,
  isSchedulerRunning,
};