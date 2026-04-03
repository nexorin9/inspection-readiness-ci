# InspectionReadinessCI - Hospital Grade Review / Inspection Readiness System

Transforms grade review and inspection preparation into a CI Pipeline model: define check items (rules), run continuous data validation, and output pass rate trends, to-do lists, and gap reports. Departments can view their inspection readiness just like engineers view build status.

## Features

- **Rule Engine**: Supports 15 grade review check rules covering four major categories: Medical Quality, Nursing Management, Information Security, and Patient Safety
- **Continuous Checking**: Configurable scheduled check intervals with automatic rule execution
- **Trend Analysis**: Calculates pass rate trends based on historical check results, supports 7-day trend visualization
- **Department Readiness**: View inspection readiness by department with failed items and remediation suggestions highlighted
- **Report Generation**: Supports Markdown and HTML format report output
- **Alerting Mechanism**: Automatic alerts when high-priority rules fail
- **CLI Tool**: Run checks, generate reports, and view status from the command line
- **REST API**: Complete API interface for integration with existing systems

## Tech Stack

- **Backend**: Node.js / TypeScript + Express
- **View Engine**: EJS + Jinja2 style templates
- **Data**: YAML rule configuration + Mock data generator
- **Styles**: Native CSS (responsive layout)

## Quick Start

### Install Dependencies

```bash
npm install
```

### Development Mode

```bash
npm run dev
```

Access http://localhost:3000 after startup.

### Production Build

```bash
npm run build
npm start
```

### CLI Mode

```bash
# Run checks
npm run check

# Generate report
npm run report

# View status
npm run status
```

## Project Structure

```
inspection-readiness-ci/
├── data/                  # Rule configuration and data
├── templates/             # EJS templates
├── public/               # Static assets
├── logs/                  # Log output
├── src/
│   ├── types/            # TypeScript type definitions
│   ├── config/            # Configuration loading
│   ├── data/             # Data sources and Mock generation
│   ├── engine/            # Rule engine core
│   ├── reports/          # Report generation
│   ├── routes/           # Express routes
│   ├── alerts/           # Alert management
│   ├── scheduler/         # Scheduled tasks
│   └── cli/              # CLI entry point
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

## Check Rules

The system includes 15 built-in grade review check rules:

| Category | Rule Name | Priority |
|----------|-----------|----------|
| Medical Quality | Admission Record 24h Completion Rate ≥90% | HIGH |
| Medical Quality | Surgical Safety Checklist Execution Rate = 100% | HIGH |
| Nursing Management | Level-Based Nursing Compliance Rate ≥95% | MEDIUM |
| Nursing Management | Vital Signs Chart Completeness Rate ≥98% | MEDIUM |
| Antimicrobial Management | Unauthorized Use Rate = 0% | HIGH |
| Antimicrobial Management | Perioperative Prophylactic Antibiotics ≤24h Execution Rate ≥90% | MEDIUM |
| Medical Record Management | Required Field Completeness Rate = 100% | HIGH |
| Medical Record Management | Primary Diagnosis Code Accuracy Rate ≥95% | MEDIUM |
| Patient Safety | Pre-Medication Identity Verification Execution Rate = 100% | HIGH |
| Patient Safety | Fall Risk Assessment Rate ≥90% | MEDIUM |
| Critical Values Management | Critical Values 10min Response Rate ≥95% | HIGH |
| Blood Transfusion Safety | Pre-Transfusion Verification Execution Rate = 100% | HIGH |
| Information Security | Backup Success Rate ≥99% | MEDIUM |
| Information Interoperability | Electronic Medical Record Online Rate ≥99% | MEDIUM |
| Emergency Plans | Annual Drills ≥4 Times | LOW |

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | / | Dashboard homepage |
| GET | /api/checks | Get all check results |
| GET | /api/checks/:id | Get single check result |
| GET | /api/checks/by-department/:dept | Get check results by department |
| GET | /api/departments | Get department list and readiness |
| GET | /api/trend | Get trend data |
| POST | /api/admin/check | Manually trigger check |
| POST | /api/admin/report | Generate report |

## Configuration

### Environment Variables (.env)

```env
PORT=3000
HOST=localhost
CHECK_INTERVAL_MS=1800000
ALERT_ENABLED=true
```

### config.yaml

Department configuration, check intervals, and alert settings are defined in `config.yaml`.

## License

MIT License

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
