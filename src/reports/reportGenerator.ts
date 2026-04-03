/**
 * 报告生成器
 * 基于检查结果生成 Markdown 和 HTML 格式报告
 */

import * as fs from 'fs';
import * as path from 'path';
import { CheckResult, CheckRule, TrendData, Priority, Department } from '../types';

// 报告输出目录
const REPORTS_DIR = path.join(process.cwd(), 'logs', 'reports');

/**
 * 格式化日期时间为 YYYY-MM-DD HH:mm:ss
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
 * 格式化日期为 YYYYMMDD-HHMMSS
 */
function formatDateTimeFile(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${year}${month}${day}-${hours}${minutes}${seconds}`;
}

/**
 * 计算通过率百分比
 */
function calcPassRate(passed: number, total: number): string {
  if (total === 0) return '0%';
  return ((passed / total) * 100).toFixed(1) + '%';
}

/**
 * 获取状态emoji
 */
function getStatusEmoji(passed: boolean): string {
  return passed ? '✅' : '❌';
}

/**
 * 获取优先级颜色标签（Markdown用）
 */
function getPriorityLabel(priority: Priority): string {
  switch (priority) {
    case 'HIGH': return '🔴 高';
    case 'MEDIUM': return '🟡 中';
    case 'LOW': return '🟢 低';
  }
}

/**
 * 生成分组统计信息（按科室和按优先级）
 */
interface GroupStats {
  total: number;
  passed: number;
  failed: number;
  passRate: number;
}

function calcByDepartment(results: CheckResult[], rules: CheckRule[]): {
  departmentId: string;
  departmentName: string;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
  rules: CheckRule[];
  results: CheckResult[];
}[] {
  const deptMap = new Map<string, {
    departmentId: string;
    departmentName: string;
    total: number;
    passed: number;
    failed: number;
    rules: CheckRule[];
    results: CheckResult[];
  }>();

  // 按科室分组
  for (const result of results) {
    const rule = rules.find(r => r.id === result.ruleId);
    if (!rule) continue;

    const deptName = rule.department;
    if (!deptMap.has(deptName)) {
      deptMap.set(deptName, {
        departmentId: deptName,
        departmentName: deptName,
        total: 0,
        passed: 0,
        failed: 0,
        rules: [],
        results: [],
      });
    }

    const dept = deptMap.get(deptName)!;
    dept.total++;
    dept.rules.push(rule);
    dept.results.push(result);
    if (result.passed) {
      dept.passed++;
    } else {
      dept.failed++;
    }
  }

  return Array.from(deptMap.values()).map(d => ({
    ...d,
    passRate: d.total > 0 ? d.passed / d.total : 0,
  }));
}

function calcByPriority(results: CheckResult[], rules: CheckRule[]): {
  priority: Priority;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
}[] {
  const priorityMap = new Map<Priority, GroupStats>();

  for (const priority of ['HIGH', 'MEDIUM', 'LOW'] as Priority[]) {
    priorityMap.set(priority, { total: 0, passed: 0, failed: 0, passRate: 0 });
  }

  for (const result of results) {
    const rule = rules.find(r => r.id === result.ruleId);
    if (!rule) continue;

    const stats = priorityMap.get(rule.priority)!;
    stats.total++;
    if (result.passed) {
      stats.passed++;
    } else {
      stats.failed++;
    }
  }

  for (const [priority, stats] of priorityMap) {
    stats.passRate = stats.total > 0 ? stats.passed / stats.total : 0;
  }

  return Array.from(priorityMap.entries()).map(([priority, stats]) => ({
    priority,
    ...stats,
  }));
}

/**
 * 生成 Markdown 格式报告
 */
export function generateMarkdownReport(
  results: CheckResult[],
  trend: TrendData,
  rules: CheckRule[],
  departments: Department[]
): string {
  const now = new Date();
  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const failed = total - passed;
  const passRate = calcPassRate(passed, total);

  const byDept = calcByDepartment(results, rules);
  const byPriority = calcByPriority(results, rules);

  // 失败规则列表
  const failedResults = results.filter(r => !r.passed);

  let md = `# 等级评审检查就绪度报告

**生成时间**: ${formatDateTime(now)}
**检查周期**: 最近7天

---

## 📊 总体概览

| 指标 | 数值 |
|------|------|
| 规则总数 | ${total} |
| 通过数 | ${passed} |
| 失败数 | ${failed} |
| **总体通过率** | **${passRate}** |

### 趋势分析

- **趋势方向**: ${trend.trend === 'up' ? '📈 上升' : trend.trend === 'down' ? '📉 下降' : '➡️ 稳定'}
- **改进率**: ${trend.improvementRate >= 0 ? '+' : ''}${trend.improvementRate.toFixed(1)}%
- **7日通过率趋势**: ${trend.passRateTrend.map(r => isNaN(r) ? 'N/A' : (r * 100).toFixed(0) + '%').join(' → ')}

---

## 🏥 按科室分组

`;

  for (const dept of byDept) {
    const status = dept.passRate >= 0.9 ? '🟢 良好' : dept.passRate >= 0.7 ? '🟡 需改进' : '🔴 严重';
    md += `### ${dept.departmentName} ${status}

| 指标 | 数值 |
|------|------|
| 规则数 | ${dept.total} |
| 通过 | ${dept.passed} |
| 失败 | ${dept.failed} |
| 通过率 | ${calcPassRate(dept.passed, dept.total)} |

`;
  }

  md += `---

## �Priorities 按优先级分组

| 优先级 | 总数 | 通过 | 失败 | 通过率 |
|--------|------|------|------|--------|
`;

  for (const p of byPriority) {
    md += `| ${getPriorityLabel(p.priority)} | ${p.total} | ${p.passed} | ${p.failed} | ${calcPassRate(p.passed, p.total)} |\n`;
  }

  md += `

---

## ❌ 失败规则详情

`;

  if (failedResults.length === 0) {
    md += `**所有规则均已通过！** 🎉

`;
  } else {
    md += `| 规则ID | 规则名称 | 科室 | 优先级 | 失败原因 |
|--------|----------|------|--------|----------|
`;
    for (const result of failedResults) {
      const rule = rules.find(r => r.id === result.ruleId);
      if (!rule) continue;
      const msg = result.message || '检查失败';
      md += `| ${rule.id} | ${rule.name} | ${rule.department} | ${getPriorityLabel(rule.priority)} | ${msg} |\n`;
    }

    md += `

### 连续失败告警

`;
    for (const [ruleId, count] of Object.entries(trend.consecutiveFailures)) {
      if (count >= 3) {
        const rule = rules.find(r => r.id === ruleId);
        md += `- ⚠️ **${rule?.name || ruleId}**: 已连续失败 ${count} 次\n`;
      }
    }
  }

  md += `

---

## 📋 整改建议

`;

  if (failedResults.length === 0) {
    md += `继续保持！建议定期运行检查，确保持续符合评审要求。
`;
  } else {
    md += `以下事项需要优先整改：

`;
    const highPriorityFails = failedResults.filter(r => {
      const rule = rules.find(rule => rule.id === r.ruleId);
      return rule?.priority === 'HIGH';
    });

    for (const result of highPriorityFails) {
      const rule = rules.find(r => r.id === result.ruleId);
      if (!rule) continue;
      md += `1. **[${rule.priority === 'HIGH' ? '高优先级' : '中优先级'}] ${rule.name}** (${rule.department})
   - 规则说明: ${rule.description}
   - 当前状态: ${result.message}
   - 整改建议: 请检查 ${rule.source.name} 相关数据

`;
    }
  }

  md += `---

*本报告由 InspectionReadiness CI 自动生成*
`;

  return md;
}

/**
 * 生成 HTML 格式报告
 */
export function generateHTMLReport(
  results: CheckResult[],
  trend: TrendData,
  rules: CheckRule[],
  departments: Department[]
): string {
  const now = new Date();
  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const failed = total - passed;
  const passRate = total > 0 ? (passed / total) * 100 : 0;

  const byDept = calcByDepartment(results, rules);
  const byPriority = calcByPriority(results, rules);

  const failedResults = results.filter(r => !r.passed);

  const trendLabels = trend.passRateTrend.map((_, i) => `Day ${i + 1}`);
  const trendData = trend.passRateTrend.map(r => isNaN(r) ? 0 : (r * 100).toFixed(1));

  const getDeptStatusClass = (passRate: number) => {
    if (passRate >= 0.9) return 'status-good';
    if (passRate >= 0.7) return 'status-warning';
    return 'status-danger';
  };

  const getPriorityClass = (priority: Priority) => {
    switch (priority) {
      case 'HIGH': return 'priority-high';
      case 'MEDIUM': return 'priority-medium';
      case 'LOW': return 'priority-low';
    }
  };

  let html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>等级评审检查就绪度报告</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  <style>
    :root {
      --pass: #22c55e;
      --fail: #ef4444;
      --warn: #eab308;
      --bg: #f8fafc;
      --card: #ffffff;
      --text: #1e293b;
      --text-secondary: #64748b;
      --border: #e2e8f0;
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.6; }
    .container { max-width: 1200px; margin: 0 auto; padding: 24px; }
    h1 { font-size: 24px; margin-bottom: 8px; }
    .subtitle { color: var(--text-secondary); margin-bottom: 24px; }

    .card { background: var(--card); border-radius: 12px; padding: 24px; margin-bottom: 24px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .card h2 { font-size: 18px; margin-bottom: 16px; border-left: 4px solid var(--pass); padding-left: 12px; }

    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .stat-card { background: var(--card); border-radius: 12px; padding: 20px; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .stat-value { font-size: 36px; font-weight: bold; }
    .stat-value.pass { color: var(--pass); }
    .stat-value.fail { color: var(--fail); }
    .stat-label { color: var(--text-secondary); font-size: 14px; }

    .pass-rate-circle { width: 120px; height: 120px; border-radius: 50%; background: conic-gradient(var(--pass) ${passRate}%, var(--border) 0%); display: flex; align-items: center; justify-content: center; margin: 0 auto 16px; }
    .pass-rate-inner { width: 90px; height: 90px; background: var(--card); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: bold; }

    .dept-table, .rules-table { width: 100%; border-collapse: collapse; }
    .dept-table th, .dept-table td, .rules-table th, .rules-table td { padding: 12px; text-align: left; border-bottom: 1px solid var(--border); }
    .dept-table th, .rules-table th { background: var(--bg); font-weight: 600; }
    .status-badge { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; }
    .status-good { background: #dcfce7; color: #166534; }
    .status-warning { background: #fef9c3; color: #854d0e; }
    .status-danger { background: #fee2e2; color: #991b1b; }
    .priority-high { color: #dc2626; }
    .priority-medium { color: #ca8a04; }
    .priority-low { color: #16a34a; }

    .trend-section { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
    .chart-container { height: 200px; }

    .fail-list { list-style: none; }
    .fail-list li { padding: 12px; border-bottom: 1px solid var(--border); }
    .fail-list li:last-child { border-bottom: none; }
    .fail-rule { font-weight: 600; }
    .fail-detail { color: var(--text-secondary); font-size: 14px; margin-top: 4px; }

    .footer { text-align: center; color: var(--text-secondary); font-size: 12px; margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--border); }
  </style>
</head>
<body>
  <div class="container">
    <h1>🏥 等级评审检查就绪度报告</h1>
    <p class="subtitle">生成时间: ${formatDateTime(now)} | 检查周期: 最近7天</p>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="pass-rate-circle">
          <div class="pass-rate-inner">${passRate.toFixed(1)}%</div>
        </div>
        <div class="stat-label">总体通过率</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${total}</div>
        <div class="stat-label">规则总数</div>
      </div>
      <div class="stat-card">
        <div class="stat-value pass">${passed}</div>
        <div class="stat-label">通过</div>
      </div>
      <div class="stat-card">
        <div class="stat-value fail">${failed}</div>
        <div class="stat-label">失败</div>
      </div>
    </div>

    <div class="card">
      <h2>📈 趋势分析</h2>
      <div class="trend-section">
        <div>
          <p><strong>趋势方向</strong>: ${trend.trend === 'up' ? '📈 上升' : trend.trend === 'down' ? '📉 下降' : '➡️ 稳定'}</p>
          <p><strong>改进率</strong>: ${trend.improvementRate >= 0 ? '+' : ''}${trend.improvementRate.toFixed(1)}%</p>
        </div>
        <div class="chart-container">
          <canvas id="trendChart"></canvas>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>🏥 按科室分组</h2>
      <table class="dept-table">
        <thead>
          <tr>
            <th>科室</th>
            <th>规则数</th>
            <th>通过</th>
            <th>失败</th>
            <th>通过率</th>
            <th>状态</th>
          </tr>
        </thead>
        <tbody>
`;

  for (const dept of byDept) {
    const statusClass = getDeptStatusClass(dept.passRate);
    const statusText = dept.passRate >= 0.9 ? '良好' : dept.passRate >= 0.7 ? '需改进' : '严重';
    html += `          <tr>
            <td>${dept.departmentName}</td>
            <td>${dept.total}</td>
            <td>${dept.passed}</td>
            <td>${dept.failed}</td>
            <td>${calcPassRate(dept.passed, dept.total)}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
          </tr>\n`;
  }

  html += `        </tbody>
      </table>
    </div>

    <div class="card">
      <h2>�Priorities 按优先级分组</h2>
      <table class="dept-table">
        <thead>
          <tr>
            <th>优先级</th>
            <th>总数</th>
            <th>通过</th>
            <th>失败</th>
            <th>通过率</th>
          </tr>
        </thead>
        <tbody>
`;

  for (const p of byPriority) {
    html += `          <tr>
            <td class="${getPriorityClass(p.priority)}">${p.priority === 'HIGH' ? '🔴 高' : p.priority === 'MEDIUM' ? '🟡 中' : '🟢 低'}</td>
            <td>${p.total}</td>
            <td>${p.passed}</td>
            <td>${p.failed}</td>
            <td>${calcPassRate(p.passed, p.total)}</td>
          </tr>\n`;
  }

  html += `        </tbody>
      </table>
    </div>

    <div class="card">
      <h2>❌ 失败规则详情</h2>
`;

  if (failedResults.length === 0) {
    html += `      <p style="text-align:center; color: var(--pass); font-size: 18px;">🎉 所有规则均已通过！</p>\n`;
  } else {
    html += `      <ul class="fail-list">
`;
    for (const result of failedResults) {
      const rule = rules.find(r => r.id === result.ruleId);
      if (!rule) continue;
      html += `        <li>
          <div class="fail-rule">${rule.name} <span class="${getPriorityClass(rule.priority)}">(${rule.priority === 'HIGH' ? '高优先级' : rule.priority === 'MEDIUM' ? '中优先级' : '低优先级'})</span></div>
          <div class="fail-detail">${rule.department} | ${result.message}</div>
        </li>\n`;
    }
    html += `      </ul>\n`;
  }

  html += `    </div>

    <div class="footer">
      <p>本报告由 <strong>InspectionReadiness CI</strong> 自动生成</p>
      <p>检查就绪度持续监控 | 等级评审准备利器</p>
    </div>
  </div>

  <script>
    // 趋势图
    const ctx = document.getElementById('trendChart').getContext('2d');
    new Chart(ctx, {
      type: 'line',
      data: {
        labels: ${JSON.stringify(trendLabels)},
        datasets: [{
          label: '通过率 (%)',
          data: ${JSON.stringify(trendData)},
          borderColor: '#22c55e',
          backgroundColor: 'rgba(34, 197, 94, 0.1)',
          fill: true,
          tension: 0.3,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { min: 0, max: 100, title: { display: true, text: '通过率 %' } }
        }
      }
    });
  </script>
</body>
</html>`;

  return html;
}

/**
 * 保存报告到文件
 */
export function saveReport(
  markdown: string,
  html: string
): { markdownPath: string; htmlPath: string } {
  // 确保目录存在
  if (!fs.existsSync(REPORTS_DIR)) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
  }

  const now = new Date();
  const timestamp = formatDateTimeFile(now);

  const markdownPath = path.join(REPORTS_DIR, `report-${timestamp}.md`);
  const htmlPath = path.join(REPORTS_DIR, `report-${timestamp}.html`);

  fs.writeFileSync(markdownPath, markdown, 'utf8');
  fs.writeFileSync(htmlPath, html, 'utf8');

  return { markdownPath, htmlPath };
}

/**
 * 生成并保存完整报告
 */
export function generateAndSaveReport(
  results: CheckResult[],
  trend: TrendData,
  rules: CheckRule[],
  departments: Department[]
): { markdownPath: string; htmlPath: string } {
  const markdown = generateMarkdownReport(results, trend, rules, departments);
  const html = generateHTMLReport(results, trend, rules, departments);
  return saveReport(markdown, html);
}

export default {
  generateMarkdownReport,
  generateHTMLReport,
  saveReport,
  generateAndSaveReport,
};
