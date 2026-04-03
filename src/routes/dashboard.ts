/**
 * 仪表盘路由
 * GET / - 显示主页仪表盘
 */

import { Router, Request, Response } from 'express';
import { CheckEngine } from '../engine/checkEngine';
import { loadRules } from '../engine/rulesLoader';
import { calculateTrend } from '../engine/trendCalculator';
import { dataSource } from '../data/sources';
import { getConfig } from '../config';

const router = Router();

// 缓存检查引擎实例
let engineInstance: CheckEngine | null = null;

/**
 * 获取或初始化检查引擎
 */
function getEngine(): CheckEngine {
  if (!engineInstance) {
    const rules = loadRules();
    engineInstance = new CheckEngine({
      rules,
      dataSource,
      cacheDir: undefined,
    });
  }
  return engineInstance;
}

/**
 * 运行检查并获取结果
 */
function runChecks(): { results: any[]; stats: any } {
  const engine = getEngine();

  // 运行所有检查
  const results = engine.runAllChecks();

  // 获取统计数据
  const stats = engine.getStats();

  return { results, stats };
}

/**
 * 获取科室汇总数据
 */
function getDepartmentSummary() {
  const engine = getEngine();
  const results = engine.getAllLastCheckResults();
  const rules = loadRules();

  // 按科室分组统计
  const deptMap = new Map<string, { total: number; passed: number; failed: number }>();

  for (const rule of rules) {
    const dept = rule.department === '全院' ? '全院' : rule.department;
    if (!deptMap.has(dept)) {
      deptMap.set(dept, { total: 0, passed: 0, failed: 0 });
    }
    const entry = deptMap.get(dept)!;
    entry.total++;

    const result = results.find(r => r.ruleId === rule.id);
    if (result) {
      if (result.passed) {
        entry.passed++;
      } else {
        entry.failed++;
      }
    }
  }

  // 转换为数组
  const departmentSummary = Array.from(deptMap.entries()).map(([name, data]) => ({
    name,
    total: data.total,
    passed: data.passed,
    failed: data.failed,
    passRate: data.total > 0 ? data.passed / data.total : 0,
    status: data.failed === 0 ? 'pass' : data.passed / data.total >= 0.8 ? 'warn' : 'fail',
  }));

  return departmentSummary;
}

/**
 * GET /
 * 仪表盘主页
 */
router.get('/', (req: Request, res: Response) => {
  try {
    // 运行检查
    const { results, stats } = runChecks();

    // 获取趋势数据
    const trendData = calculateTrend(7);

    // 获取科室汇总
    const departmentSummary = getDepartmentSummary();

    // 渲染视图
    res.render('dashboard', {
      title: '检查就绪度仪表盘',
      totalRules: stats.total,
      passedCount: stats.passed,
      failedCount: stats.failed,
      passRate: stats.passRate,
      passRatePercent: Math.round(stats.passRate * 100),
      departmentSummary,
      trendData,
      results,
      byPriority: stats.byPriority,
    });
  } catch (error) {
    console.error('仪表盘渲染失败:', error);
    res.status(500).render('error', {
      title: '错误',
      message: '仪表盘加载失败',
      error: { status: 500, message: (error as Error).message },
    });
  }
});

export default router;