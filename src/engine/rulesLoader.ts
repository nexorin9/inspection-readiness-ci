/**
 * 规则加载和解析模块
 * 从 rules.yaml 加载规则，支持规则过滤和启用/禁用
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { CheckRule, Priority, RuleCategory } from '../types';

// YAML规则文件结构
interface RulesYaml {
  rules: RawRule[];
}

interface RawRule {
  id: string;
  name: string;
  description: string;
  department: string;
  priority: Priority;
  category: string;
  source: {
    id: string;
    name: string;
    type: 'mock' | 'api' | 'database';
    mockData?: string;
    connectionString?: string;
    apiEndpoint?: string;
  };
  condition: string;
  alertOnFail: boolean;
  enabled: boolean;
}

/**
 * 规则过滤选项
 */
export interface FilterOptions {
  /** 按科室过滤 */
  department?: string;
  /** 按优先级过滤 */
  priority?: Priority;
  /** 按类别过滤 */
  category?: RuleCategory;
  /** 只返回启用的规则 */
  enabledOnly?: boolean;
}

/**
 * 加载规则文件
 * @param yamlPath rules.yaml 文件路径
 * @returns 解析后的 CheckRule 数组
 */
export function loadRules(yamlPath: string = path.join(process.cwd(), 'data', 'rules.yaml')): CheckRule[] {
  if (!fs.existsSync(yamlPath)) {
    console.warn(`警告: 规则文件不存在 ${yamlPath}`);
    return [];
  }

  try {
    const fileContent = fs.readFileSync(yamlPath, 'utf8');
    const yamlData = yaml.load(fileContent) as RulesYaml;

    if (!yamlData || !yamlData.rules) {
      console.warn('警告: 规则文件格式错误或无规则');
      return [];
    }

    // 转换为 CheckRule 类型
    const rules: CheckRule[] = yamlData.rules.map(rawRule => ({
      id: rawRule.id,
      name: rawRule.name,
      description: rawRule.description,
      department: rawRule.department,
      priority: rawRule.priority,
      category: rawRule.category as RuleCategory,
      source: {
        id: rawRule.source.id,
        name: rawRule.source.name,
        type: rawRule.source.type,
        mockData: rawRule.source.mockData,
        connectionString: rawRule.source.connectionString,
        apiEndpoint: rawRule.source.apiEndpoint,
      },
      condition: rawRule.condition,
      alertOnFail: rawRule.alertOnFail,
      enabled: rawRule.enabled,
      lastChecked: undefined,
    }));

    return rules;
  } catch (error) {
    console.error(`错误: 加载规则文件失败 ${yamlPath}:`, (error as Error).message);
    return [];
  }
}

/**
 * 过滤规则
 * @param rules 规则数组
 * @param options 过滤选项
 * @returns 过滤后的规则数组
 */
export function filterRules(rules: CheckRule[], options: FilterOptions): CheckRule[] {
  let filtered = [...rules];

  // 按科室过滤
  if (options.department) {
    const dept = options.department.toLowerCase();
    filtered = filtered.filter(
      rule =>
        rule.department.toLowerCase().includes(dept) ||
        dept.includes('全院') ||
        rule.department === '全院'
    );
  }

  // 按优先级过滤
  if (options.priority) {
    filtered = filtered.filter(rule => rule.priority === options.priority);
  }

  // 按类别过滤
  if (options.category) {
    filtered = filtered.filter(rule => rule.category === options.category);
  }

  // 只返回启用的规则
  if (options.enabledOnly) {
    filtered = filtered.filter(rule => rule.enabled);
  }

  return filtered;
}

/**
 * 根据规则ID获取规则
 * @param rules 规则数组
 * @param ruleId 规则ID
 * @returns 找到的规则或 undefined
 */
export function getRuleById(rules: CheckRule[], ruleId: string): CheckRule | undefined {
  return rules.find(rule => rule.id === ruleId);
}

/**
 * 启用/禁用规则
 * @param rules 规则数组
 * @param ruleId 规则ID
 * @param enabled 是否启用
 * @returns 更新后的规则数组
 */
export function setRuleEnabled(rules: CheckRule[], ruleId: string, enabled: boolean): CheckRule[] {
  return rules.map(rule =>
    rule.id === ruleId ? { ...rule, enabled } : rule
  );
}

/**
 * 批量启用/禁用规则
 * @param rules 规则数组
 * @param ruleIds 规则ID数组
 * @param enabled 是否启用
 * @returns 更新后的规则数组
 */
export function setRulesEnabled(rules: CheckRule[], ruleIds: string[], enabled: boolean): CheckRule[] {
  const idSet = new Set(ruleIds);
  return rules.map(rule =>
    idSet.has(rule.id) ? { ...rule, enabled } : rule
  );
}

/**
 * 获取规则统计信息
 * @param rules 规则数组
 * @returns 统计信息
 */
export function getRulesStats(rules: CheckRule[]): {
  total: number;
  enabled: number;
  disabled: number;
  byPriority: Record<Priority, number>;
  byCategory: Record<string, number>;
} {
  const byPriority: Record<Priority, number> = {
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };
  const byCategory: Record<string, number> = {};

  for (const rule of rules) {
    byPriority[rule.priority]++;
    byCategory[rule.category] = (byCategory[rule.category] || 0) + 1;
  }

  return {
    total: rules.length,
    enabled: rules.filter(r => r.enabled).length,
    disabled: rules.filter(r => !r.enabled).length,
    byPriority,
    byCategory,
  };
}

export default {
  loadRules,
  filterRules,
  getRuleById,
  setRuleEnabled,
  setRulesEnabled,
  getRulesStats,
};
