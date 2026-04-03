/**
 * 检查就绪度 CI - TypeScript 类型定义
 */

// 规则优先级
export type Priority = 'HIGH' | 'MEDIUM' | 'LOW';

// 规则类别
export type RuleCategory =
  | '医疗质量'
  | '护理管理'
  | '抗菌药物管理'
  | '病案管理'
  | '患者安全'
  | '危急值管理'
  | '输血安全'
  | '信息安全'
  | '信息互通'
  | '应急预案';

// 数据源类型
export type SourceType = 'mock' | 'api' | 'database';

// 数据源配置
export interface CheckSource {
  id: string;
  name: string;
  type: SourceType;
  // Mock数据时使用的模拟数据ID
  mockData?: string;
  // 真实数据源时的配置
  connectionString?: string;
  apiEndpoint?: string;
  // 获取数据的方法
  fetch?: () => Promise<any[]>;
}

// 检查规则定义
export interface CheckRule {
  id: string;
  name: string;
  description: string;
  // 所属科室
  department: string;
  // 优先级
  priority: Priority;
  // 类别
  category: RuleCategory;
  // 数据来源
  source: CheckSource;
  // 条件表达式 DSL
  condition: string;
  // 失败时是否告警
  alertOnFail: boolean;
  // 上次检查时间
  lastChecked?: Date;
  // 规则是否启用
  enabled: boolean;
}

// 检查结果
export interface CheckResult {
  ruleId: string;
  passed: boolean;
  message: string;
  // 失败时的详细原因
  details?: {
    expected?: string;
    actual?: string;
    count?: number;
    items?: string[];
  };
  checkedAt: Date;
}

// 科室信息
export interface Department {
  id: string;
  name: string;
  // 该科室关联的规则ID列表
  checkRuleIds: string[];
}

// 趋势数据
export interface TrendData {
  // 通过率趋势（每天的通过率百分比）
  passRateTrend: number[];
  // 连续失败次数
  consecutiveFailures: Record<string, number>;
  // 改进率
  improvementRate: number;
  // 趋势方向：up, down, stable
  trend: 'up' | 'down' | 'stable';
}

// 报告数据
export interface Report {
  generatedAt: Date;
  totalRules: number;
  passed: number;
  failed: number;
  byDepartment: {
    departmentId: string;
    departmentName: string;
    total: number;
    passed: number;
    failed: number;
    passRate: number;
  }[];
  byPriority: {
    priority: Priority;
    total: number;
    passed: number;
    failed: number;
    passRate: number;
  }[];
  trend: TrendData;
}

// 告警记录
export interface Alert {
  ruleId: string;
  ruleName: string;
  message: string;
  sentAt: Date;
  method: 'console' | 'log' | 'email';
}

// 条件表达式解析结果
export interface ConditionFunction {
  (data: any): boolean;
}

export interface EvaluationResult {
  passed: boolean;
  value?: any;
  message?: string;
}

// 检查历史记录
export interface CheckHistory {
  date: string; // YYYYMMDD
  results: CheckResult[];
}

// 配置类型（在 config.ts 中扩展）
export interface AlertConfig {
  enabled: boolean;
  methods: ('console' | 'log' | 'email')[];
  emailTo?: string;
}

export interface Config {
  port: number;
  host: string;
  checkIntervalMs: number;
  dataRefreshIntervalMs: number;
  departments: Department[];
  alertConfig: AlertConfig;
}
