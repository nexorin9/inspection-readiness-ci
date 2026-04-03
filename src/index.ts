/**
 * 主程序入口
 * 检测运行模式（CLI vs Server）并启动相应模式
 */

import { createCLI } from './cli';
import { startServer } from './server';
import { loadConfig } from './config';
import { loadRules } from './engine/rulesLoader';

/**
 * 检测是否应进入 CLI 模式
 * 如果命令行参数中包含命令（如 check, report, status, serve），则进入 CLI 模式
 */
function isCLIMode(): boolean {
  // commander 会解析这些命令
  const knownCommands = ['check', 'report', 'status', 'serve', '--help', '-h', '--version', '-V'];
  return process.argv.slice(2).some(arg =>
    knownCommands.includes(arg) ||
    arg.startsWith('--dept=') ||
    arg.startsWith('--priority=') ||
    arg.startsWith('--format=') ||
    arg.startsWith('-d=') ||
    arg.startsWith('-p=') ||
    arg.startsWith('-f=')
  );
}

/**
 * 启动 CLI 模式
 */
async function runCLIMode(): Promise<void> {
  const program = createCLI();
  program.parse(process.argv);
}

/**
 * 启动服务器模式
 */
async function runServerMode(): Promise<void> {
  console.log('===========================================');
  console.log('  等级评审检查就绪度系统');
  console.log('  CI Pipeline for Hospital Inspection Readiness');
  console.log('===========================================');
  console.log('  模式: 服务器模式');
  console.log('===========================================');

  // 加载配置验证
  try {
    const config = loadConfig();
    console.log(`  配置加载成功`);
    console.log(`  端口: ${config.port}`);
    console.log(`  主机: ${config.host}`);
    console.log(`  检查间隔: ${config.checkIntervalMs / 1000 / 60} 分钟`);
  } catch (error) {
    console.error('❌ 配置加载失败:', (error as Error).message);
    process.exit(1);
  }

  // 加载规则验证
  try {
    const rules = loadRules();
    console.log(`  规则加载成功: ${rules.length} 条规则`);
  } catch (error) {
    console.error('❌ 规则加载失败:', (error as Error).message);
    process.exit(1);
  }

  console.log('===========================================');
  console.log('');

  // 启动服务器
  await startServer();
}

/**
 * 入口函数
 */
async function main(): Promise<void> {
  // 检测运行模式并启动
  if (isCLIMode()) {
    await runCLIMode();
  } else {
    await runServerMode();
  }
}

// 执行主函数
main().catch((error) => {
  console.error('❌ 应用启动失败:', error);
  process.exit(1);
});
