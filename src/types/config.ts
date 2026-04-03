/**
 * 配置文件类型定义
 */

import { Department, AlertConfig } from './index';

/**
 * 应用配置接口
 */
export interface Config {
  /** 服务器端口 */
  port: number;
  /** 服务器主机 */
  host: string;
  /** 检查间隔（毫秒） */
  checkIntervalMs: number;
  /** 数据刷新间隔（毫秒） */
  dataRefreshIntervalMs: number;
  /** 科室列表 */
  departments: Department[];
  /** 告警配置 */
  alertConfig: AlertConfig;
}

/**
 * 默认配置值
 */
export const DEFAULT_CONFIG: Partial<Config> = {
  port: 3000,
  host: '0.0.0.0',
  checkIntervalMs: 30 * 60 * 1000, // 30分钟
  dataRefreshIntervalMs: 60 * 60 * 1000, // 1小时
};
