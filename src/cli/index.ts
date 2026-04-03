/**
 * CLI 入口程序
 * 使用 commander 实现命令行接口
 * 支持命令：check, report, status, serve
 */

import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import { loadConfig } from '../config';
import { loadRules } from '../engine/rulesLoader';
import { CheckEngine } from '../engine/checkEngine';
import { dataSource } from '../data/sources';
import { calculateTrend } from '../engine/trendCalculator';
import { generateAndSaveReport } from '../reports/reportGenerator';
import { CheckResult, Priority } from '../types';

// 最后检查结果文件路径
const LAST_CHECK_FILE = path.join(process.cwd(), 'logs', 'last-check.json');

/**
 * 加载上次检查结果
 */
function loadLastCheckResults(): CheckResult[] {
  try {
    if (fs.existsSync(LAST_CHECK_FILE)) {
      const data = fs.readFileSync(LAST_CHECK_FILE, 'utf8');
      const results: CheckResult[] = JSON.parse(data);
      return results.map(r => ({
        ...r,
        checkedAt: new Date(r.checkedAt),
      }));
    }
  } catch (error) {
    console.warn('加载上次检查结果失败:', (error as Error).message);
  }
  return [];
}

/**
 * 格式化日期时间
 */
function formatDateTime(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

/**
 * 获取状态emoji
 */
function getStatusEmoji(passed: boolean): string {
  return passed ? '✅' : '❌';
}

/**
 * 获取优先级标签
 */
function getPriorityLabel(priority: Priority): string {
  switch (priority) {
    case 'HIGH': return '🔴 高';
    case 'MEDIUM': return '🟡 中';
    case 'LOW': return '🟢 低';
  }
}

/**
 * check 命令：运行检查并输出摘要到控制台
 */
async function runCheck(options: { dept?: string; priority?: Priority; format?: string }): Promise<void> {
  console.log('🔍 正在运行检查...\n');

  // 加载配置和规则
  const config = loadConfig();
  const rules = loadRules();

  if (rules.length === 0) {
    console.error('❌ 未加载到任何规则，请检查 rules.yaml 文件');
    process.exit(1);
  }

  // 创建检查引擎
  const engine = new CheckEngine({
    rules,
    dataSource,
    cacheDir: path.join(process.cwd(), 'logs'),
  });

  // 根据选项运行检查
  let results: CheckResult[];
  if (options.dept) {
    console.log(`📋 按科室筛选: ${options.dept}`);
    results = engine.runChecksByDepartment(options.dept);
  } else if (options.priority) {
    console.log(`📋 按优先级筛选: ${options.priority}`);
    results = engine.runChecksByPriority(options.priority);
  } else {
    results = engine.runAllChecks();
  }

  // 输出摘要
  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const failed = total - passed;
  const passRate = total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0';

  console.log('═══════════════════════════════════════════');
  console.log('           检查结果摘要');
  console.log('═══════════════════════════════════════════');
  console.log(`  规则总数: ${total}`);
  console.log(`  ✅ 通过: ${passed}`);
  console.log(`  ❌ 失败: ${failed}`);
  console.log(`  通过率: ${passRate}%`);
  console.log('═══════════════════════════════════════════\n');

  // 按优先级分组显示失败项
  const failedResults = results.filter(r => !r.passed);
  if (failedResults.length > 0) {
    console.log('❌ 失败规则详情:');
    for (const result of failedResults) {
      const rule = rules.find(r => r.id === result.ruleId);
      if (!rule) continue;
      console.log(`  ${getStatusEmoji(false)} [${rule.priority}] ${rule.name}`);
      console.log(`     科室: ${rule.department}`);
      console.log(`     原因: ${result.message}`);
      console.log('');
    }
  }

  // 输出格式选项
  if (options.format === 'json') {
    console.log('\n📄 JSON 格式输出:');
    console.log(JSON.stringify(results, null, 2));
  }

  console.log(`\n⏰ 检查完成时间: ${formatDateTime(new Date())}`);
}

/**
 * report 命令：生成报告文件并输出路径
 */
async function runReport(options: { dept?: string; priority?: string }): Promise<void> {
  console.log('📊 正在生成报告...\n');

  // 加载配置、规则和数据
  const config = loadConfig();
  const rules = loadRules();

  if (rules.length === 0) {
    console.error('❌ 未加载到任何规则，请检查 rules.yaml 文件');
    process.exit(1);
  }

  // 创建检查引擎
  const engine = new CheckEngine({
    rules,
    dataSource,
    cacheDir: path.join(process.cwd(), 'logs'),
  });

  // 运行检查
  let results: CheckResult[];
  if (options.dept) {
    results = engine.runChecksByDepartment(options.dept);
  } else if (options.priority) {
    results = engine.runChecksByPriority(options.priority as Priority);
  } else {
    results = engine.runAllChecks();
  }

  // 计算趋势
  const trend = calculateTrend(7);

  // 生成报告
  const departments = dataSource.queryDepartments();
  const { markdownPath, htmlPath } = generateAndSaveReport(results, trend, rules, departments);

  console.log('═══════════════════════════════════════════');
  console.log('           报告生成完成');
  console.log('═══════════════════════════════════════════');
  console.log(`  📝 Markdown 报告: ${markdownPath}`);
  console.log(`  🌐 HTML 报告: ${htmlPath}`);
  console.log('═══════════════════════════════════════════\n');
}

/**
 * status 命令：读取上次检查结果并输出
 */
async function runStatus(): Promise<void> {
  console.log('📋 正在读取上次检查状态...\n');

  const results = loadLastCheckResults();

  if (results.length === 0) {
    console.log('⚠️  未找到上次检查结果，请先运行 check 命令');
    return;
  }

  // 加载规则用于显示规则名称
  const rules = loadRules();

  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const failed = total - passed;
  const passRate = total > 0 ? ((passed / total) * 100).toFixed(1) : '0.0';

  // 获取最新检查时间
  const latestTime = results.reduce((latest, r) => {
    const checkTime = new Date(r.checkedAt);
    return checkTime > latest ? checkTime : latest;
  }, new Date(0));

  console.log('═══════════════════════════════════════════');
  console.log('         上次检查状态');
  console.log('═══════════════════════════════════════════');
  console.log(`  ⏰ 上次检查时间: ${formatDateTime(latestTime)}`);
  console.log(`  规则总数: ${total}`);
  console.log(`  ✅ 通过: ${passed}`);
  console.log(`  ❌ 失败: ${failed}`);
  console.log(`  通过率: ${passRate}%`);
  console.log('═══════════════════════════════════════════\n');

  // 显示失败规则
  const failedResults = results.filter(r => !r.passed);
  if (failedResults.length > 0) {
    console.log('❌ 失败的规则:');
    for (const result of failedResults) {
      const rule = rules.find(r => r.id === result.ruleId);
      const ruleName = rule ? rule.name : result.ruleId;
      const ruleDept = rule ? rule.department : '未知';
      console.log(`  ${getStatusEmoji(false)} ${ruleName} (${ruleDept})`);
      console.log(`     检查时间: ${formatDateTime(new Date(result.checkedAt))}`);
      console.log(`     原因: ${result.message}\n`);
    }
  } else {
    console.log('✅ 所有规则均已通过！\n');
  }
}

/**
 * serve 命令：启动 Express 服务器
 */
async function runServe(): Promise<void> {
  console.log('🚀 正在启动服务器...\n');

  // 动态导入 server.ts 避免提前加载整个应用
  const { startServer } = await import('../server');
  startServer();
}

/**
 * 创建并配置 CLI 程序
 */
function createCLI(): Command {
  const program = new Command();

  program
    .name('inspection-ci')
    .description('等级评审/飞检准备就绪度 CI 系统')
    .version('1.0.0');

  // check 命令
  program
    .command('check')
    .description('运行检查并输出摘要到控制台')
    .option('-d, --dept <department>', '按科室筛选')
    .option('-p, --priority <priority>', '按优先级筛选 (HIGH, MEDIUM, LOW)')
    .option('-f, --format <format>', '输出格式 (json)', 'text')
    .action(runCheck);

  // report 命令
  program
    .command('report')
    .description('生成检查报告（Markdown + HTML）')
    .option('-d, --dept <department>', '按科室筛选')
    .option('-p, --priority <priority>', '按优先级筛选 (HIGH, MEDIUM, LOW)')
    .action(runReport);

  // status 命令
  program
    .command('status')
    .description('读取上次检查结果并输出')
    .action(runStatus);

  // serve 命令
  program
    .command('serve')
    .description('启动 Web 服务器')
    .action(runServe);

  return program;
}

// 导出CLI创建函数（用于主入口）
export { createCLI, runCheck, runReport, runStatus, runServe };

// 仅在直接运行时执行（非 import 时）
// 使用 require.main 兼容性检测
if (typeof require !== 'undefined' && require.main === module) {
  const program = createCLI();
  program.parse(process.argv);
}
