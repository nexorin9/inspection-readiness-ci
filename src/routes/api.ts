/**
 * API 路由
 * 提供检查结果、科室就绪度、趋势数据等 REST API
 */

import { Router, Request, Response } from 'express';
import { CheckResult, Department, TrendData, CheckRule } from '../types';
import { CheckEngine } from '../engine/checkEngine';
import { loadRules, filterRules } from '../engine/rulesLoader';
import { calculateTrend, calculateDeptTrend } from '../engine/trendCalculator';
import { dataSource } from '../data/sources';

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
 * 获取科室汇总数据
 */
function getDepartmentSummary(): Array<{
  id: string;
  name: string;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  status: 'pass' | 'warn' | 'fail';
}> {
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

  // 转换为数组，包含科室ID
  const deptIdMap: Record<string, string> = {
    '全院': 'all',
    '手术室': 'operating-room',
    '护理部': 'nursing',
    '药剂科': 'pharmacy',
    '病案室': 'medical-records',
    '检验科': 'lab',
    '输血科': 'blood-bank',
    '信息科': 'it',
    '医务科': 'medical-affairs',
  };

  return Array.from(deptMap.entries()).map(([name, data]) => ({
    id: deptIdMap[name] || name,
    name,
    total: data.total,
    passed: data.passed,
    failed: data.failed,
    passRate: data.total > 0 ? Math.round((data.passed / data.total) * 100) / 100 : 0,
    status: data.failed === 0 ? 'pass' as const : data.passed / data.total >= 0.8 ? 'warn' as const : 'fail' as const,
  }));
}

/**
 * 获取规则列表（带检查结果）
 */
function getRulesWithResults(): Array<CheckRule & { lastResult?: CheckResult }> {
  const engine = getEngine();
  const rules = loadRules();
  const results = engine.getAllLastCheckResults();

  return rules.map(rule => {
    const lastResult = results.find(r => r.ruleId === rule.id);
    return {
      ...rule,
      lastResult,
    };
  });
}

// 状态端点
router.get('/status', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    message: '检查就绪度系统运行中',
    timestamp: new Date().toISOString(),
  });
});

/**
 * GET /api/checks
 * 获取所有检查结果
 */
router.get('/checks', (req: Request, res: Response) => {
  try {
    const engine = getEngine();
    const results = engine.getAllLastCheckResults();

    // 如果没有结果，运行一次检查
    if (results.length === 0) {
      const rules = loadRules();
      for (const rule of rules) {
        if (rule.enabled) {
          engine.runSingleCheck(rule);
        }
      }
      return res.json(engine.getAllLastCheckResults());
    }

    res.json(results);
  } catch (error) {
    console.error('获取检查结果失败:', error);
    res.status(500).json({
      error: '获取检查结果失败',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /api/checks/by-department/:dept
 * 按科室获取检查结果
 * dept 参数可以是科室ID或科室名称
 */
router.get('/checks/by-department/:dept', (req: Request, res: Response) => {
  try {
    const { dept } = req.params;
    const engine = getEngine();
    const rules = loadRules();
    const results = engine.getAllLastCheckResults();

    // 科室名称映射
    const deptNameMap: Record<string, string> = {
      'all': '全院',
      'operating-room': '手术室',
      'nursing': '护理部',
      'pharmacy': '药剂科',
      'medical-records': '病案室',
      'lab': '检验科',
      'blood-bank': '输血科',
      'it': '信息科',
      'medical-affairs': '医务科',
    };

    const deptName = deptNameMap[dept] || dept;

    // 过滤出该科室的规则对应的结果
    const deptRules = rules.filter(r => r.department === deptName || r.department === '全院');
    const deptResults = deptRules.map(rule => {
      const result = results.find(r => r.ruleId === rule.id);
      return result || {
        ruleId: rule.id,
        passed: false,
        message: `[${rule.name}] 暂无检查结果`,
        checkedAt: new Date(),
      };
    });

    res.json(deptResults);
  } catch (error) {
    console.error('按科室获取检查结果失败:', error);
    res.status(500).json({
      error: '按科室获取检查结果失败',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /api/checks/:id
 * 获取单条检查结果
 */
router.get('/checks/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const engine = getEngine();
    const result = engine.getLastCheckResult(id);

    if (!result) {
      // 尝试运行该规则的检查
      const rules = loadRules();
      const rule = rules.find(r => r.id === id);
      if (!rule) {
        return res.status(404).json({
          error: '规则不存在',
          ruleId: id,
        });
      }

      const newResult = engine.runSingleCheck(rule);
      return res.json(newResult);
    }

    res.json(result);
  } catch (error) {
    console.error('获取检查结果失败:', error);
    res.status(500).json({
      error: '获取检查结果失败',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /api/departments
 * 获取科室列表及就绪度
 */
router.get('/departments', (req: Request, res: Response) => {
  try {
    const summary = getDepartmentSummary();
    res.json(summary);
  } catch (error) {
    console.error('获取科室列表失败:', error);
    res.status(500).json({
      error: '获取科室列表失败',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /api/trend
 * 获取趋势数据
 */
router.get('/trend', (req: Request, res: Response) => {
  try {
    const days = parseInt(req.query.days as string) || 7;
    const dept = req.query.dept as string;

    let trendData: TrendData;
    if (dept) {
      trendData = calculateDeptTrend(dept, days);
    } else {
      trendData = calculateTrend(days);
    }

    res.json(trendData);
  } catch (error) {
    console.error('获取趋势数据失败:', error);
    res.status(500).json({
      error: '获取趋势数据失败',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /api/rules
 * 获取所有规则（带检查结果）
 */
router.get('/rules', (req: Request, res: Response) => {
  try {
    const rulesWithResults = getRulesWithResults();
    res.json(rulesWithResults);
  } catch (error) {
    console.error('获取规则列表失败:', error);
    res.status(500).json({
      error: '获取规则列表失败',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /api/stats
 * 获取统计数据摘要
 */
router.get('/stats', (req: Request, res: Response) => {
  try {
    const engine = getEngine();
    const stats = engine.getStats();
    res.json(stats);
  } catch (error) {
    console.error('获取统计数据失败:', error);
    res.status(500).json({
      error: '获取统计数据失败',
      message: (error as Error).message,
    });
  }
});

export default router;