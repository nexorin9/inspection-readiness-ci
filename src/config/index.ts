/**
 * 配置加载模块
 * 从 config.yaml 加载配置，支持环境变量覆盖（PORT, HOST）
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { Config, DEFAULT_CONFIG } from '../types/config';
import { Department, AlertConfig } from '../types';

/**
 * 配置加载选项
 */
export interface LoadConfigOptions {
  /** 配置文件路径，默认为 config.yaml */
  configPath?: string;
  /** 是否允许环境变量覆盖 */
  allowEnvOverride?: boolean;
}

/**
 * 加载配置文件
 * @param options 配置加载选项
 * @returns 配置对象
 */
export function loadConfig(options: LoadConfigOptions = {}): Config {
  const {
    configPath = path.join(process.cwd(), 'config.yaml'),
    allowEnvOverride = true,
  } = options;

  let fileConfig: Partial<Config> = {};

  // 尝试从配置文件读取
  if (fs.existsSync(configPath)) {
    try {
      const fileContent = fs.readFileSync(configPath, 'utf8');
      fileConfig = yaml.load(fileContent) as Partial<Config>;
    } catch (error) {
      console.warn(`警告: 读取配置文件失败 ${configPath}:`, (error as Error).message);
    }
  } else {
    console.warn(`警告: 配置文件不存在 ${configPath}，使用默认配置`);
  }

  // 合并配置：默认值 < 文件配置 < 环境变量覆盖
  const config: Config = {
    port: DEFAULT_CONFIG.port || 3000,
    host: DEFAULT_CONFIG.host || '0.0.0.0',
    checkIntervalMs: DEFAULT_CONFIG.checkIntervalMs || 30 * 60 * 1000,
    dataRefreshIntervalMs: DEFAULT_CONFIG.dataRefreshIntervalMs || 60 * 60 * 1000,
    departments: [],
    alertConfig: { enabled: false, methods: ['console'] },
  };

  // 合并文件配置
  if (fileConfig.port !== undefined) config.port = fileConfig.port;
  if (fileConfig.host !== undefined) config.host = fileConfig.host;
  if (fileConfig.checkIntervalMs !== undefined) config.checkIntervalMs = fileConfig.checkIntervalMs;
  if (fileConfig.dataRefreshIntervalMs !== undefined) config.dataRefreshIntervalMs = fileConfig.dataRefreshIntervalMs;
  if (fileConfig.departments !== undefined) config.departments = fileConfig.departments;
  if (fileConfig.alertConfig !== undefined) config.alertConfig = fileConfig.alertConfig;

  // 环境变量覆盖（仅当 allowEnvOverride 为 true 时）
  if (allowEnvOverride) {
    if (process.env.PORT) {
      const port = parseInt(process.env.PORT, 10);
      if (!isNaN(port) && port > 0 && port < 65536) {
        config.port = port;
      }
    }
    if (process.env.HOST) {
      config.host = process.env.HOST;
    }
    if (process.env.CHECK_INTERVAL_MS) {
      const interval = parseInt(process.env.CHECK_INTERVAL_MS, 10);
      if (!isNaN(interval) && interval > 0) {
        config.checkIntervalMs = interval;
      }
    }
    if (process.env.DATA_REFRESH_INTERVAL_MS) {
      const interval = parseInt(process.env.DATA_REFRESH_INTERVAL_MS, 10);
      if (!isNaN(interval) && interval > 0) {
        config.dataRefreshIntervalMs = interval;
      }
    }
    if (process.env.ALERT_ENABLED) {
      config.alertConfig = {
        ...config.alertConfig,
        enabled: process.env.ALERT_ENABLED === 'true',
      };
    }
  }

  return config;
}

/**
 * 获取配置（单例模式）
 * 首次调用后缓存配置，后续调用直接返回缓存
 */
let cachedConfig: Config | null = null;

export function getConfig(options?: LoadConfigOptions): Config {
  if (!cachedConfig) {
    cachedConfig = loadConfig(options);
  }
  return cachedConfig;
}

/**
 * 重置配置缓存
 * 下次调用 getConfig() 时将重新加载
 */
export function resetConfigCache(): void {
  cachedConfig = null;
}

export default { loadConfig, getConfig, resetConfigCache };