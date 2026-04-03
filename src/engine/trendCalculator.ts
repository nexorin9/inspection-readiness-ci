/**
 * 检查结果趋势计算模块
 * 基于历史检查结果计算趋势数据
 */

import * as fs from 'fs';
import * as path from 'path';
import { CheckResult, TrendData } from '../types';

// 历史记录目录
const HISTORY_DIR = path.join(process.cwd(), 'logs', 'history');

/**
 * 加载指定天数的历史检查结果
 * @param days 天数
 * @returns 每天的检查结果数组
 */
export function loadHistory(days: number): CheckResult[][] {
  const result: CheckResult[][] = [];
  const today = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = formatDate(date);
    const historyFile = path.join(HISTORY_DIR, `history-${dateStr}.json`);

    try {
      if (fs.existsSync(historyFile)) {
        const data = fs.readFileSync(historyFile, 'utf8');
        const history = JSON.parse(data);
        const results: CheckResult[] = history.results.map((r: any) => ({
          ...r,
          checkedAt: new Date(r.checkedAt),
        }));
        result.push(results);
      } else {
        result.push([]);
      }
    } catch (error) {
      console.warn(`加载历史记录失败 ${historyFile}:`, (error as Error).message);
      result.push([]);
    }
  }

  return result;
}

/**
 * 格式化日期为 YYYYMMDD 格式
 */
function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

/**
 * 计算某条规则在历史记录中的通过率趋势
 * @param ruleId 规则ID
 * @param historyDays 历史天数
 * @returns 每天的通过率数组（0-1），索引0是最早的一天
 */
export function getPassRateTrend(ruleId: string, historyDays: number = 7): number[] {
  const history = loadHistory(historyDays);
  const trend: number[] = [];

  for (const dayResults of history) {
    if (dayResults.length === 0) {
      trend.push(NaN);
      continue;
    }

    const ruleResult = dayResults.find(r => r.ruleId === ruleId);
    if (ruleResult) {
      trend.push(ruleResult.passed ? 1 : 0);
    } else {
      trend.push(NaN);
    }
  }

  return trend;
}

/**
 * 计算某条规则的连续失败次数
 * @param ruleId 规则ID
 * @param history 历史检查结果数组
 * @returns 连续失败次数（从最近往前数）
 */
export function getConsecutiveFailures(ruleId: string, history: CheckResult[]): number {
  let consecutive = 0;

  // 从最新往前数
  for (let i = history.length - 1; i >= 0; i--) {
    const result = history[i];
    if (result.ruleId !== ruleId) continue;

    if (!result.passed) {
      consecutive++;
    } else {
      break;
    }
  }

  return consecutive;
}

/**
 * 计算某科室的改进率
 * @param deptId 科室ID
 * @param historyDays 历史天数
 * @returns 改进率百分比（0-100），正值表示改进，负值表示退步
 */
export function getImprovementRate(deptId: string, historyDays: number = 7): number {
  const history = loadHistory(historyDays);

  if (history.length < 2) return 0;

  // 计算前半段和后半段的通过率
  const midPoint = Math.floor(history.length / 2);
  const firstHalf = history.slice(0, midPoint).flat();
  const secondHalf = history.slice(midPoint).flat();

  const firstRate = calculatePassRate(firstHalf);
  const secondRate = calculatePassRate(secondHalf);

  // 改进率 = (后半段通过率 - 前半段通过率) * 100
  if (firstRate === 0 && secondRate === 0) return 0;
  if (firstRate === 0) return 100;

  return ((secondRate - firstRate) / firstRate) * 100;
}

/**
 * 计算一组检查结果的通过率
 */
function calculatePassRate(results: CheckResult[]): number {
  if (results.length === 0) return 0;
  const passed = results.filter(r => r.passed).length;
  return passed / results.length;
}

/**
 * 判断趋势方向
 * @param rates 通过率数组
 * @returns 趋势方向：up, down, stable
 */
function determineTrendDirection(rates: number[]): 'up' | 'down' | 'stable' {
  // 过滤掉 NaN
  const validRates = rates.filter(r => !isNaN(r));
  if (validRates.length < 2) return 'stable';

  // 计算线性回归斜率
  const n = validRates.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += validRates[i];
    sumXY += i * validRates[i];
    sumX2 += i * i;
  }

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);

  // 斜率阈值判断
  if (slope > 0.02) return 'up';
  if (slope < -0.02) return 'down';
  return 'stable';
}

/**
 * 计算趋势数据
 * @param historyDays 历史天数（默认7天）
 * @returns 趋势数据对象
 */
export function calculateTrend(historyDays: number = 7): TrendData {
  const history = loadHistory(historyDays);

  // 计算每天的总体通过率
  const passRateTrend: number[] = history.map(dayResults => {
    if (dayResults.length === 0) return NaN;
    return calculatePassRate(dayResults);
  });

  // 计算所有规则的连续失败次数（使用最近一次检查结果）
  const latestResults = history.length > 0 ? history[history.length - 1] : [];
  const consecutiveFailures: Record<string, number> = {};

  for (const result of latestResults) {
    // 从所有历史中找到该规则的所有结果
    const ruleHistory: CheckResult[] = [];
    for (const dayResults of history) {
      const ruleResult = dayResults.find(r => r.ruleId === result.ruleId);
      if (ruleResult) {
        ruleHistory.push(ruleResult);
      }
    }
    consecutiveFailures[result.ruleId] = getConsecutiveFailures(result.ruleId, ruleHistory);
  }

  // 计算总体改进率
  const improvementRate = getImprovementRate('all', historyDays);

  // 判断趋势方向
  const trend = determineTrendDirection(passRateTrend);

  return {
    passRateTrend,
    consecutiveFailures,
    improvementRate,
    trend,
  };
}

/**
 * 计算指定科室的趋势数据
 * @param deptId 科室ID
 * @param historyDays 历史天数
 * @returns 趋势数据对象
 */
export function calculateDeptTrend(deptId: string, historyDays: number = 7): TrendData {
  const history = loadHistory(historyDays);

  // 过滤出该科室的检查结果
  const deptHistory = history.map(dayResults =>
    dayResults.filter(r => r.ruleId.startsWith(`dept-${deptId}-`) || r.ruleId.includes(deptId))
  );

  // 计算每天的通过率
  const passRateTrend: number[] = deptHistory.map(dayResults => {
    if (dayResults.length === 0) return NaN;
    return calculatePassRate(dayResults);
  });

  // 计算连续失败
  const consecutiveFailures: Record<string, number> = {};
  const latestResults = deptHistory.length > 0 ? deptHistory[deptHistory.length - 1] : [];

  for (const result of latestResults) {
    const ruleHistory: CheckResult[] = [];
    for (const dayResults of deptHistory) {
      const ruleResult = dayResults.find(r => r.ruleId === result.ruleId);
      if (ruleResult) {
        ruleHistory.push(ruleResult);
      }
    }
    consecutiveFailures[result.ruleId] = getConsecutiveFailures(result.ruleId, ruleHistory);
  }

  // 计算改进率
  const improvementRate = getImprovementRate(deptId, historyDays);

  // 判断趋势方向
  const trend = determineTrendDirection(passRateTrend);

  return {
    passRateTrend,
    consecutiveFailures,
    improvementRate,
    trend,
  };
}

/**
 * 保存检查结果到历史记录
 * @param results 检查结果
 * @param date 可选，指定日期，默认为今天
 */
export function saveToHistory(results: CheckResult[], date?: Date): void {
  const targetDate = date || new Date();
  const dateStr = formatDate(targetDate);

  // 确保目录存在
  if (!fs.existsSync(HISTORY_DIR)) {
    fs.mkdirSync(HISTORY_DIR, { recursive: true });
  }

  const historyFile = path.join(HISTORY_DIR, `history-${dateStr}.json`);

  try {
    // 如果文件已存在，读取并合并
    let existingData: { date: string; results: CheckResult[] } | null = null;
    if (fs.existsSync(historyFile)) {
      const data = fs.readFileSync(historyFile, 'utf8');
      existingData = JSON.parse(data);
    }

    const historyEntry = {
      date: dateStr,
      results: existingData
        ? [...existingData.results, ...results]
        : results,
    };

    fs.writeFileSync(historyFile, JSON.stringify(historyEntry, null, 2), 'utf8');
  } catch (error) {
    console.error('保存历史记录失败:', (error as Error).message);
  }
}

export default {
  calculateTrend,
  calculateDeptTrend,
  getPassRateTrend,
  getConsecutiveFailures,
  getImprovementRate,
  loadHistory,
  saveToHistory,
};
