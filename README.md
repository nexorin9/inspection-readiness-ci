# InspectionReadinessCI - 等级评审/飞检准备就绪度系统

将等级评审/飞检准备抽象为 CI Pipeline 模式：定义检查项（规则），持续运行数据验证，输出通过率趋势、待办清单和差距报告。科室可像工程师看 build status 一样看本部门的检查就绪度。

## 功能特性

- **规则引擎**：支持 15 条等级评审检查规则，覆盖医疗质量、护理管理、信息安全、患者安全四大类
- **持续检查**：可配置定时检查间隔，自动运行所有规则
- **趋势分析**：基于历史检查结果计算通过率趋势，支持 7 天趋势可视化
- **科室就绪度**：按科室分组查看检查就绪度，高亮失败项及整改建议
- **报告生成**：支持 Markdown 和 HTML 格式报告输出
- **告警机制**：高优先级规则失败时自动告警
- **CLI 工具**：支持命令行运行检查、生成报告、查看状态
- **REST API**：提供完整的 API 接口，支持与现有系统集成

## 技术栈

- **后端**：Node.js / TypeScript + Express
- **视图引擎**：EJS + Jinja2 风格模板
- **数据**：YAML 规则配置 + Mock 数据生成器
- **样式**：原生 CSS（响应式布局）

## 快速开始

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

启动后访问 http://localhost:3000

### 生产构建

```bash
npm run build
npm start
```

### CLI 模式

```bash
# 运行检查
npm run check

# 生成报告
npm run report

# 查看状态
npm run status
```

## 项目结构

```
inspection-readiness-ci/
├── data/                  # 规则配置和数据
├── templates/             # EJS 模板
├── public/               # 静态资源
├── logs/                  # 日志输出
├── src/
│   ├── types/            # TypeScript 类型定义
│   ├── config/            # 配置加载
│   ├── data/             # 数据源和 Mock 生成
│   ├── engine/            # 规则引擎核心
│   ├── reports/          # 报告生成
│   ├── routes/           # Express 路由
│   ├── alerts/           # 告警管理
│   ├── scheduler/         # 定时任务
│   └── cli/              # CLI 入口
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

## 检查规则

系统内置 15 条等级评审检查规则：

| 类别 | 规则名称 | 优先级 |
|------|----------|--------|
| 医疗质量 | 入院记录24h完成率≥90% | HIGH |
| 医疗质量 | 手术安全核查执行率=100% | HIGH |
| 护理管理 | 分级护理符合率≥95% | MEDIUM |
| 护理管理 | 体温单完整率≥98% | MEDIUM |
| 抗菌药物管理 | 越权使用率=0% | HIGH |
| 抗菌药物管理 | 围手术期预防用药≤24h执行率≥90% | MEDIUM |
| 病案管理 | 必填字段完整率=100% | HIGH |
| 病案管理 | 主要诊断编码准确率≥95% | MEDIUM |
| 患者安全 | 用药前身份核对执行率=100% | HIGH |
| 患者安全 | 跌倒风险评估率≥90% | MEDIUM |
| 危急值管理 | 危急值10min内回复率≥95% | HIGH |
| 输血安全 | 输血前核查执行率=100% | HIGH |
| 信息安全 | 备份成功率≥99% | MEDIUM |
| 信息互通 | 电子病历在线率≥99% | MEDIUM |
| 应急预案 | 年度演练≥4次 | LOW |

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | / | 仪表盘主页 |
| GET | /api/checks | 获取所有检查结果 |
| GET | /api/checks/:id | 获取单条检查结果 |
| GET | /api/checks/by-department/:dept | 按科室获取检查结果 |
| GET | /api/departments | 获取科室列表及就绪度 |
| GET | /api/trend | 获取趋势数据 |
| POST | /api/admin/check | 手动触发检查 |
| POST | /api/admin/report | 生成报告 |

## 配置说明

### 环境变量 (.env)

```env
PORT=3000
HOST=localhost
CHECK_INTERVAL_MS=1800000
ALERT_ENABLED=true
```

### config.yaml

在 `config.yaml` 中定义科室配置、检查间隔、告警配置等。

## License

MIT License

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAUqvbWW92zabJdCmN3CSwpsVM6sd` |
