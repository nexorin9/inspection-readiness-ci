/**
 * 检查引擎核心
 * 运行所有规则并返回检查结果
 */

import * as fs from 'fs';
import * as path from 'path';
import { CheckRule, CheckResult, Priority } from '../types';
import { DataSource } from '../data/sources';
import { parseCondition, evaluateCondition } from './conditionParser';
import { filterRules } from './rulesLoader';

// 检查引擎配置
export interface CheckEngineConfig {
  rules: CheckRule[];
  dataSource: DataSource;
  cacheDir?: string;
}

// 上次检查结果缓存文件
const LAST_CHECK_FILE = 'last-check.json';

/**
 * 检查引擎类
 * 负责运行规则检查并返回结果
 */
export class CheckEngine {
  private rules: CheckRule[];
  private dataSource: DataSource;
  private cacheDir: string;
  private lastCheckResults: Map<string, CheckResult> = new Map();

  constructor(config: CheckEngineConfig) {
    this.rules = config.rules;
    this.dataSource = config.dataSource;
    this.cacheDir = config.cacheDir || path.join(process.cwd(), 'logs');
    this.loadLastCheckResults();
  }

  /**
   * 加载上次的检查结果
   */
  private loadLastCheckResults(): void {
    const cachePath = path.join(this.cacheDir, LAST_CHECK_FILE);
    try {
      if (fs.existsSync(cachePath)) {
        const data = fs.readFileSync(cachePath, 'utf8');
        const results: CheckResult[] = JSON.parse(data);
        for (const result of results) {
          // 恢复 Date 对象
          result.checkedAt = new Date(result.checkedAt);
          this.lastCheckResults.set(result.ruleId, result);
        }
      }
    } catch (error) {
      console.warn('加载上次检查结果失败:', (error as Error).message);
    }
  }

  /**
   * 保存检查结果到缓存
   */
  private saveLastCheckResults(): void {
    // 确保 logs 目录存在
    if (!fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }

    const cachePath = path.join(this.cacheDir, LAST_CHECK_FILE);
    const results = Array.from(this.lastCheckResults.values());
    try {
      fs.writeFileSync(cachePath, JSON.stringify(results, null, 2), 'utf8');
    } catch (error) {
      console.error('保存检查结果失败:', (error as Error).message);
    }
  }

  /**
   * 运行单条规则检查
   */
  runSingleCheck(rule: CheckRule): CheckResult {
    const checkedAt = new Date();

    try {
      // 解析条件表达式
      const conditionFn = parseCondition(rule.condition);

      // 评估条件
      const evalResult = evaluateCondition(conditionFn, this.dataSource);

      const result: CheckResult = {
        ruleId: rule.id,
        passed: evalResult.passed,
        message: evalResult.passed
          ? `[${rule.name}] 检查通过`
          : `[${rule.name}] 检查失败: ${evalResult.message}`,
        details: evalResult.passed ? undefined : {
          expected: rule.condition,
          actual: evalResult.message,
        },
        checkedAt,
      };

      return result;
    } catch (error) {
      return {
        ruleId: rule.id,
        passed: false,
        message: `[${rule.name}] 检查执行错误: ${(error as Error).message}`,
        checkedAt,
      };
    }
  }

  /**
   * 运行所有启用的规则检查
   * @returns 检查结果数组
   */
  runAllChecks(): CheckResult[] {
    const enabledRules = filterRules(this.rules, { enabledOnly: true });
    const results: CheckResult[] = [];

    for (const rule of enabledRules) {
      const result = this.runSingleCheck(rule);
      results.push(result);
      this.lastCheckResults.set(rule.id, result);

      // 更新规则的最后检查时间
      rule.lastChecked = result.checkedAt;
    }

    this.saveLastCheckResults();
    return results;
  }

  /**
   * 按科室运行检查
   * @param deptId 科室ID
   * @returns 检查结果数组
   */
  runChecksByDepartment(deptId: string): CheckResult[] {
    const deptRules = filterRules(this.rules, {
      enabledOnly: true,
      department: deptId,
    });
    const results: CheckResult[] = [];

    for (const rule of deptRules) {
      const result = this.runSingleCheck(rule);
      results.push(result);
      this.lastCheckResults.set(rule.id, result);
      rule.lastChecked = result.checkedAt;
    }

    this.saveLastCheckResults();
    return results;
  }

  /**
   * 按优先级运行检查
   * @param priority 优先级
   * @returns 检查结果数组
   */
  runChecksByPriority(priority: Priority): CheckResult[] {
    const priorityRules = filterRules(this.rules, {
      enabledOnly: true,
      priority,
    });
    const results: CheckResult[] = [];

    for (const rule of priorityRules) {
      const result = this.runSingleCheck(rule);
      results.push(result);
      this.lastCheckResults.set(rule.id, result);
      rule.lastChecked = result.checkedAt;
    }

    this.saveLastCheckResults();
    return results;
  }

  /**
   * 获取上次检查结果
   * @param ruleId 规则ID
   * @returns 上次检查结果或 undefined
   */
  getLastCheckResult(ruleId: string): CheckResult | undefined {
    return this.lastCheckResults.get(ruleId);
  }

  /**
   * 获取所有上次检查结果
   * @returns 所有上次检查结果
   */
  getAllLastCheckResults(): CheckResult[] {
    return Array.from(this.lastCheckResults.values());
  }

  /**
   * 获取规则通过率
   * @returns 通过率 (0-1)
   */
  getPassRate(): number {
    const results = this.getAllLastCheckResults();
    if (results.length === 0) return 0;
    const passed = results.filter(r => r.passed).length;
    return passed / results.length;
  }

  /**
   * 获取检查统计信息
   */
  getStats(): {
    total: number;
    passed: number;
    failed: number;
    passRate: number;
    byPriority: Record<Priority, { total: number; passed: number }>;
  } {
    const results = this.getAllLastCheckResults();
    const byPriority: Record<Priority, { total: number; passed: number }> = {
      HIGH: { total: 0, passed: 0 },
      MEDIUM: { total: 0, passed: 0 },
      LOW: { total: 0, passed: 0 },
    };

    let passed = 0;
    let failed = 0;

    for (const result of results) {
      const rule = this.rules.find(r => r.id === result.ruleId);
      if (rule) {
        byPriority[rule.priority].total++;
        if (result.passed) {
          byPriority[rule.priority].passed++;
          passed++;
        } else {
          failed++;
        }
      }
    }

    return {
      total: results.length,
      passed,
      failed,
      passRate: results.length > 0 ? passed / results.length : 0,
      byPriority,
    };
  }
}

export default CheckEngine;
