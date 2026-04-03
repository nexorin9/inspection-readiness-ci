/**
 * 条件表达式解析器
 * 解析 rules.yaml 中的 condition DSL，转换为可执行函数
 *
 * 支持的语法：
 * - 属性访问：medicalRecords.completeness
 * - 比较操作符：>, <, >=, <=, ==, !=, =
 * - 字符串操作：contains, startsWith
 * - 过滤器：filter(category='xxx'), filter(type='xxx')
 * - 聚合函数：count(), sum(), avg(), min(), max()
 */

import { ConditionFunction, EvaluationResult } from '../types';
import { DataSource } from '../data/sources';

// 操作符优先级
const OPERATORS: Record<string, number> = {
  '>=': 1,
  '<=': 1,
  '!=': 1,
  '>': 1,
  '<': 1,
  '==': 1,
  '=': 1,
};

/**
 * 解析条件表达式字符串为可执行函数
 * @param conditionStr 条件表达式字符串，如 "medicalRecords.completeness >= 0.90"
 * @returns 可执行的条件函数
 */
export function parseCondition(conditionStr: string): ConditionFunction {
  const trimmed = conditionStr.trim();

  // 解析表达式：left OPERATOR right
  let operator: string | null = null;
  let operatorIndex = -1;

  // 优先匹配多字符操作符
  for (const op of ['>=', '<=', '!=', '==', '>', '<', '=']) {
    const idx = trimmed.indexOf(op);
    if (idx !== -1 && (operatorIndex === -1 || idx < operatorIndex)) {
      operator = op;
      operatorIndex = idx;
    }
  }

  if (!operator || operatorIndex === -1) {
    throw new Error(`无法解析操作符: ${trimmed}`);
  }

  const leftStr = trimmed.substring(0, operatorIndex).trim();
  const rightStr = trimmed.substring(operatorIndex + operator.length).trim();

  // 解析左侧表达式（可能是属性路径或聚合表达式）
  const leftExpr = parseExpression(leftStr);

  // 解析右侧值
  const rightValue = parseValue(rightStr);

  // 返回条件函数
  return (data: any) => {
    try {
      const leftValue = evaluateExpression(leftExpr, data);
      return compare(leftValue, operator, rightValue);
    } catch (error) {
      console.error(`条件求值失败: ${conditionStr}`, error);
      return false;
    }
  };
}

/**
 * 解析表达式
 * 支持：属性路径、过滤器表达式、聚合函数
 */
interface Expression {
  type: 'property' | 'filter' | 'aggregate';
  // 对于 property: 属性路径数组
  // 对于 filter: { path: string[], filters: Filter[] }
  // 对于 aggregate: { path: string[], func: string, filters?: Filter[] }
  path?: string[];
  filters?: Filter[];
  func?: string;
  target?: Expression;
}

interface Filter {
  field: string;
  value: string;
}

/**
 * 解析表达式字符串
 * 格式可能是：
 * - simple.property.path
 * - collection.filter(field='value').property
 * - collection.filter(field='value').count()
 * - collection.count()
 */
function parseExpression(exprStr: string): Expression {
  const str = exprStr.trim();

  // 检查是否是聚合函数
  const aggregateMatch = str.match(/^(.+?)\.(\w+)\(\)$/);
  if (aggregateMatch) {
    const pathStr = aggregateMatch[1];
    const func = aggregateMatch[2];

    if (['count', 'sum', 'avg', 'min', 'max'].includes(func)) {
      const { basePath, filters } = parsePathWithFilters(pathStr);
      return {
        type: 'aggregate',
        path: basePath,
        func,
        filters,
      };
    }
  }

  // 检查是否有过滤器
  if (str.includes('.filter(')) {
    const filterIndex = str.indexOf('.filter(');
    const basePath = str.substring(0, filterIndex);
    const filterStr = str.substring(filterIndex + 1);

    const { basePath: path, filters } = parsePathWithFilters(basePath + '.' + filterStr);

    // 检查过滤器后面是否还有属性访问
    const remaining = filterStr.replace(/\.filter\([^)]+\)/, '');
    if (remaining) {
      return {
        type: 'filter',
        path: path,
        filters,
        target: parseExpression(remaining) as Expression,
      };
    }

    return {
      type: 'filter',
      path,
      filters,
    };
  }

  // 简单属性路径
  return {
    type: 'property',
    path: str.split('.'),
  };
}

/**
 * 解析路径和过滤器
 * 如：orders.filter(type='抗菌药物').filter(category='围手术期')
 */
function parsePathWithFilters(pathStr: string): { basePath: string[]; filters: Filter[] } {
  const filters: Filter[] = [];
  let currentPath = pathStr;

  // 循环解析所有 filter 表达式
  while (currentPath.includes('.filter(')) {
    const filterMatch = currentPath.match(/^(.+?)\.filter\(([^)]+)\)/);
    if (!filterMatch) break;

    const beforeFilter = filterMatch[1];
    const filterContent = filterMatch[2];

    // 更新当前路径（去除已解析的 filter 部分）
    currentPath = beforeFilter;

    // 解析过滤器内容
    const filter = parseFilterContent(filterContent);
    if (filter) {
      filters.push(filter);
    }
  }

  // 解析基础路径
  const basePath = currentPath.split('.').filter(p => p.length > 0);

  return { basePath, filters };
}

/**
 * 解析过滤器内容
 * 如：category='手术安全' 或 type='抗菌药物'
 */
function parseFilterContent(content: string): Filter | null {
  // 支持 category='xxx' 或 category="xxx" 或 category=xxx
  const match = content.match(/(\w+)\s*=\s*['"]([^'"]+)['"]/);
  if (match) {
    return {
      field: match[1],
      value: match[2],
    };
  }
  return null;
}

/**
 * 解析值
 * 支持：数字、布尔值、字符串
 */
function parseValue(valueStr: string): any {
  const str = valueStr.trim();

  // 数字
  if (/^-?\d+(\.\d+)?$/.test(str)) {
    return parseFloat(str);
  }

  // 布尔值
  if (str === 'true') return true;
  if (str === 'false') return false;

  // 字符串（去除引号）
  if ((str.startsWith("'") && str.endsWith("'")) ||
      (str.startsWith('"') && str.endsWith('"'))) {
    return str.slice(1, -1);
  }

  // 尝试作为数字解析
  const num = parseFloat(str);
  if (!isNaN(num)) return num;

  return str;
}

/**
 * 评估表达式获取值
 */
function evaluateExpression(expr: Expression, data: any): any {
  switch (expr.type) {
    case 'property':
      return getNestedValue(data, expr.path || []);

    case 'filter': {
      const baseValue = getNestedValue(data, expr.path || []);
      let filtered = baseValue;

      // 应用过滤器
      if (expr.filters && expr.filters.length > 0) {
        filtered = applyFilters(baseValue, expr.filters);
      }

      // 如果有后续目标表达式，继续求值
      if (expr.target) {
        const contextKey = expr.path?.join('.') || 'filtered';
        return evaluateExpression(expr.target, { [contextKey]: filtered });
      }

      return filtered;
    }

    case 'aggregate': {
      const baseValue = getNestedValue(data, expr.path || []);
      let values = baseValue;

      // 应用过滤器
      if (expr.filters && expr.filters.length > 0) {
        values = applyFilters(baseValue, expr.filters);
      }

      return computeAggregate(expr.func || 'count', values);
    }

    default:
      return undefined;
  }
}

/**
 * 从嵌套对象获取属性值
 */
function getNestedValue(obj: any, path: string[]): any {
  let current = obj;
  for (const key of path) {
    if (current === null || current === undefined) {
      return undefined;
    }
    current = current[key];
  }
  return current;
}

/**
 * 应用过滤器条件
 */
function applyFilters(data: any[], filters: Filter[]): any[] {
  if (!Array.isArray(data)) {
    console.warn('过滤器只能应用于数组');
    return data;
  }

  let result = data;

  for (const filter of filters) {
    result = result.filter((item: any) => {
      const itemValue = item[filter.field];
      if (typeof itemValue === 'string') {
        return itemValue === filter.value;
      }
      return itemValue == filter.value;
    });
  }

  return result;
}

/**
 * 计算聚合值
 */
function computeAggregate(func: string, data: any[]): number {
  if (!Array.isArray(data)) {
    return 0;
  }

  const values = data.map(item => {
    // 如果是对象，尝试获取数值属性
    if (typeof item === 'object' && item !== null) {
      // 常见数值属性
      for (const key of ['value', 'count', 'rate', 'passRate', 'completeness', 'accuracy']) {
        if (typeof item[key] === 'number') {
          return item[key];
        }
      }
      return 1; // 对象存在计数为1
    }
    return typeof item === 'number' ? item : 1;
  }).filter(v => typeof v === 'number') as number[];

  switch (func) {
    case 'count':
      return values.length;
    case 'sum':
      return values.reduce((a, b) => a + b, 0);
    case 'avg':
      return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    case 'min':
      return values.length > 0 ? Math.min(...values) : 0;
    case 'max':
      return values.length > 0 ? Math.max(...values) : 0;
    default:
      return values.length;
  }
}

/**
 * 比较操作
 */
function compare(left: any, operator: string, right: any): boolean {
  // 处理字符串 contains
  if (operator === 'contains') {
    return typeof left === 'string' && left.includes(right);
  }

  // 处理字符串 startsWith
  if (operator === 'startsWith') {
    return typeof left === 'string' && left.startsWith(right);
  }

  // 数值比较
  const leftNum = typeof left === 'number' ? left : parseFloat(left);
  const rightNum = typeof right === 'number' ? right : parseFloat(right);

  if (!isNaN(leftNum) && !isNaN(rightNum)) {
    switch (operator) {
      case '>': return leftNum > rightNum;
      case '<': return leftNum < rightNum;
      case '>=': return leftNum >= rightNum;
      case '<=': return leftNum <= rightNum;
      case '==': return leftNum === rightNum;
      case '!=': return leftNum !== rightNum;
      case '=': return leftNum === rightNum;
    }
  }

  // 布尔比较
  if (typeof left === 'boolean' || typeof right === 'boolean') {
    const leftBool = left === true || left === 'true' || left === 1;
    const rightBool = right === true || right === 'true' || right === 1;
    switch (operator) {
      case '==': return leftBool === rightBool;
      case '!=': return leftBool !== rightBool;
      case '=': return leftBool === rightBool;
    }
  }

  // 字符串比较
  switch (operator) {
    case '==': return String(left) === String(right);
    case '!=': return String(left) !== String(right);
    case '=': return String(left) === String(right);
  }

  return false;
}

/**
 * 评估条件并返回详细信息
 * @param conditionFn 解析后的条件函数
 * @param dataSource 数据源
 * @returns 评估结果
 */
export function evaluateCondition(
  conditionFn: ConditionFunction,
  dataSource: DataSource
): EvaluationResult {
  try {
    // 构建评估上下文
    const context = buildContext(dataSource);
    const passed = conditionFn(context);

    return {
      passed,
      value: undefined,
      message: passed ? '条件满足' : '条件不满足',
    };
  } catch (error) {
    return {
      passed: false,
      value: undefined,
      message: `评估错误: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * 从数据源构建评估上下文
 * 将数据源中的数据映射到条件表达式可访问的结构
 */
function buildContext(dataSource: DataSource): any {
  return {
    orders: dataSource.queryOrders(),
    employees: dataSource.queryEmployees(),
    qualityRecords: dataSource.queryQualityRecords(),
    medicalRecords: dataSource.queryMedicalRecords(),
    criticalValues: dataSource.queryCriticalValues(),
    bloodTransfusions: dataSource.queryBloodTransfusions(),
    departments: dataSource.queryDepartments(),
    // 统计属性
    orderCount: dataSource.getOrderCount(),
    qualityRecordCount: dataSource.getQualityRecordCount(),
    medicalRecordCount: dataSource.getMedicalRecordCount(),
  };
}

export default {
  parseCondition,
  evaluateCondition,
};
