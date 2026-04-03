/**
 * 管理后台路由
 * 提供手动触发检查、生成报告、查看配置等管理功能
 */

import { Router, Request, Response } from 'express';
import { CheckResult, Priority } from '../types';
import { CheckEngine } from '../engine/checkEngine';
import { loadRules, filterRules } from '../engine/rulesLoader';
import { dataSource } from '../data/sources';
import { calculateTrend } from '../engine/trendCalculator';
import { generateAndSaveReport } from '../reports/reportGenerator';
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
 * POST /api/admin/check
 * 手动触发检查运行
 * 可指定科室(dept)、优先级(priority)进行筛选检查
 */
router.post('/check', (req: Request, res: Response) => {
  try {
    const engine = getEngine();
    const { dept, priority } = req.query as { dept?: string; priority?: string };

    let results: CheckResult[];

    if (dept) {
      // 按科室运行检查
      results = engine.runChecksByDepartment(dept);
    } else if (priority) {
      // 按优先级运行检查
      results = engine.runChecksByPriority(priority as Priority);
    } else {
      // 运行所有检查
      results = engine.runAllChecks();
    }

    // 计算统计信息
    const passed = results.filter(r => r.passed).length;
    const failed = results.length - passed;
    const passRate = results.length > 0 ? (passed / results.length * 100).toFixed(1) : '0';

    res.json({
      success: true,
      message: `检查完成，共 ${results.length} 条规则`,
      summary: {
        total: results.length,
        passed,
        failed,
        passRate: `${passRate}%`,
      },
      results,
    });
  } catch (error) {
    console.error('手动触发检查失败:', error);
    res.status(500).json({
      success: false,
      error: '检查执行失败',
      message: (error as Error).message,
    });
  }
});

/**
 * POST /api/admin/report
 * 生成检查报告
 * 可选参数: days(趋势天数，默认7)
 */
router.post('/report', (req: Request, res: Response) => {
  try {
    const engine = getEngine();
    const rules = loadRules();
    const config = getConfig();
    const days = parseInt(req.query.days as string) || 7;

    // 获取最新检查结果
    let results = engine.getAllLastCheckResults();

    // 如果没有结果，先运行检查
    if (results.length === 0) {
      results = engine.runAllChecks();
    }

    // 计算趋势数据
    const trend = calculateTrend(days);

    // 生成并保存报告
    const { markdownPath, htmlPath } = generateAndSaveReport(
      results,
      trend,
      rules,
      config.departments
    );

    res.json({
      success: true,
      message: '报告生成成功',
      report: {
        markdownPath,
        htmlPath,
        generatedAt: new Date().toISOString(),
        days,
      },
    });
  } catch (error) {
    console.error('生成报告失败:', error);
    res.status(500).json({
      success: false,
      error: '报告生成失败',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /api/admin/config
 * 查看当前配置
 */
router.get('/config', (req: Request, res: Response) => {
  try {
    const config = getConfig();

    res.json({
      success: true,
      config: {
        port: config.port,
        host: config.host,
        checkIntervalMs: config.checkIntervalMs,
        checkIntervalMinutes: config.checkIntervalMs / 1000 / 60,
        dataRefreshIntervalMs: config.dataRefreshIntervalMs,
        dataRefreshIntervalMinutes: config.dataRefreshIntervalMs / 1000 / 60,
        departments: config.departments,
        alertConfig: config.alertConfig,
      },
    });
  } catch (error) {
    console.error('获取配置失败:', error);
    res.status(500).json({
      success: false,
      error: '获取配置失败',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /api/admin/rules
 * 查看所有规则（管理视角）
 */
router.get('/rules', (req: Request, res: Response) => {
  try {
    const rules = loadRules();
    const enabledCount = rules.filter(r => r.enabled).length;

    res.json({
      success: true,
      total: rules.length,
      enabled: enabledCount,
      disabled: rules.length - enabledCount,
      rules,
    });
  } catch (error) {
    console.error('获取规则列表失败:', error);
    res.status(500).json({
      success: false,
      error: '获取规则列表失败',
      message: (error as Error).message,
    });
  }
});

/**
 * PUT /api/admin/rules/:id
 * 更新规则启用/禁用状态
 */
router.put('/rules/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { enabled } = req.body;

    if (typeof enabled !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: '参数错误',
        message: 'enabled 参数必须为 boolean 类型',
      });
    }

    const rules = loadRules();
    const rule = rules.find(r => r.id === id);

    if (!rule) {
      return res.status(404).json({
        success: false,
        error: '规则不存在',
        ruleId: id,
      });
    }

    rule.enabled = enabled;

    res.json({
      success: true,
      message: `规则 ${id} 已 ${enabled ? '启用' : '禁用'}`,
      rule: {
        id: rule.id,
        name: rule.name,
        enabled: rule.enabled,
      },
    });
  } catch (error) {
    console.error('更新规则失败:', error);
    res.status(500).json({
      success: false,
      error: '更新规则失败',
      message: (error as Error).message,
    });
  }
});

/**
 * DELETE /api/admin/cache
 * 清除检查结果缓存
 */
router.delete('/cache', (req: Request, res: Response) => {
  try {
    // 重置检查引擎缓存
    engineInstance = null;

    res.json({
      success: true,
      message: '缓存已清除',
    });
  } catch (error) {
    console.error('清除缓存失败:', error);
    res.status(500).json({
      success: false,
      error: '清除缓存失败',
      message: (error as Error).message,
    });
  }
});

export default router;