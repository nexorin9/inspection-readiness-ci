/**
 * 告警管理器
 * 当检查失败且为高优先级规则时，生成告警记录
 */

import * as fs from 'fs';
import * as path from 'path';
import { Alert, AlertConfig, CheckResult, CheckRule } from '../types';

export class AlertManager {
  private rules: CheckRule[];
  private alertConfig: AlertConfig;
  private alertsFilePath: string;

  constructor(rules: CheckRule[], alertConfig: AlertConfig, logsDir: string = 'logs') {
    this.rules = rules;
    this.alertConfig = alertConfig;
    this.alertsFilePath = path.join(logsDir, 'alerts.json');
  }

  /**
   * 根据规则ID获取规则
   */
  private getRuleById(ruleId: string): CheckRule | undefined {
    return this.rules.find(rule => rule.id === ruleId);
  }

  /**
   * 检查结果并生成告警
   * 仅当规则为 HIGH 优先级、alertOnFail 为 true 且检查失败时触发告警
   */
  checkAndAlert(results: CheckResult[]): Alert[] {
    if (!this.alertConfig.enabled) {
      return [];
    }

    const alerts: Alert[] = [];

    for (const result of results) {
      // 只处理失败的检查结果
      if (result.passed) {
        continue;
      }

      const rule = this.getRuleById(result.ruleId);
      if (!rule) {
        continue;
      }

      // 检查是否需要告警：HIGH 优先级 + alertOnFail 为 true
      if (rule.priority === 'HIGH' && rule.alertOnFail) {
        const alert: Alert = {
          ruleId: rule.id,
          ruleName: rule.name,
          message: result.message,
          sentAt: new Date(),
          method: this.alertConfig.methods.includes('log') ? 'log' :
                 this.alertConfig.methods.includes('console') ? 'console' : 'log'
        };
        alerts.push(alert);

        // 输出告警到控制台（如果配置了 console 方式）
        if (this.alertConfig.methods.includes('console')) {
          console.warn(`[ALERT] ${rule.name} (${rule.id}) - ${result.message}`);
        }
      }
    }

    // 保存告警到文件
    if (alerts.length > 0) {
      this.saveAlerts(alerts);
    }

    return alerts;
  }

  /**
   * 保存告警到文件（追加模式）
   */
  private saveAlerts(newAlerts: Alert[]): void {
    try {
      let existingAlerts: Alert[] = [];

      // 读取现有告警（如果文件存在）
      if (fs.existsSync(this.alertsFilePath)) {
        const data = fs.readFileSync(this.alertsFilePath, 'utf-8');
        existingAlerts = JSON.parse(data);
      }

      // 追加新告警
      existingAlerts = [...existingAlerts, ...newAlerts];

      // 写入文件
      fs.writeFileSync(this.alertsFilePath, JSON.stringify(existingAlerts, null, 2), 'utf-8');
    } catch (error) {
      console.error(`[AlertManager] Failed to save alerts: ${error}`);
    }
  }

  /**
   * 获取所有未解决的告警
   * 当前实现：返回最近24小时内的告警视为未解决
   */
  getUnresolvedAlerts(): Alert[] {
    try {
      if (!fs.existsSync(this.alertsFilePath)) {
        return [];
      }

      const data = fs.readFileSync(this.alertsFilePath, 'utf-8');
      const alerts: Alert[] = JSON.parse(data);

      // 过滤24小时内的告警视为未解决
      const now = new Date();
      const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      return alerts.filter(alert => {
        const sentAt = new Date(alert.sentAt);
        return sentAt >= oneDayAgo;
      });
    } catch (error) {
      console.error(`[AlertManager] Failed to read alerts: ${error}`);
      return [];
    }
  }

  /**
   * 获取所有告警（可选：按时间范围）
   */
  getAllAlerts(since?: Date): Alert[] {
    try {
      if (!fs.existsSync(this.alertsFilePath)) {
        return [];
      }

      const data = fs.readFileSync(this.alertsFilePath, 'utf-8');
      const alerts: Alert[] = JSON.parse(data);

      if (since) {
        return alerts.filter(alert => new Date(alert.sentAt) >= since);
      }

      return alerts;
    } catch (error) {
      console.error(`[AlertManager] Failed to read alerts: ${error}`);
      return [];
    }
  }

  /**
   * 清除所有告警记录
   */
  clearAlerts(): void {
    try {
      if (fs.existsSync(this.alertsFilePath)) {
        fs.unlinkSync(this.alertsFilePath);
      }
    } catch (error) {
      console.error(`[AlertManager] Failed to clear alerts: ${error}`);
    }
  }
}