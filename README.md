# Core SIT — SimpleMDG Test Automation

Automated testing framework for SAP SimpleMDG Material Master (MM01) change request workflows on **SIT** environment, built on **Playwright-SAP**.

## Test Suites

| Suite | Description | Tests |
|-------|-------------|-------|
| `S4_SIT_AUTO_MM01` | Standard MM01 CR lifecycle — create, approve, reject, rework, cancel, activate, multi-approver, auto-approve | 13 |
| `S4_SIT_DUP_AUTO_MM01` | MM01 with duplication detection — same flows + duplication check at requestor, approver, and steward phases | 13 |

## Quick Start

```bash
npm install
npx playwright install chromium
copy .env.example .env
# Edit .env with your SIT credentials and BASE_URL
# Then configure template keys & source CRs in each suite.config.ts

npm run test:auto    # AUTO suite (headless)
npm run test:dup     # DUP suite (headless)
```

## Key Features

- **Playwright-SAP** — UI5-aware selectors (`getByRoleUI5`) and SAP IAS login support
- **Two test suites** — standard and duplication-detection workflows
- **Multi-role testing** — Requestor, Approver (1 & 2), Steward, Admin in isolated browser contexts
- **Data-driven** — per-testcase configuration via `suite-data.json` (no spec file changes needed)
- **Environment-agnostic** — template keys, source CRs, and test data are configurable per environment
- **Automatic retry on CI** — screenshots, traces, and video on first retry

## Documentation

See [GUIDE.md](./GUIDE.md) for detailed setup instructions, environment migration checklist, locator strategy guide, and troubleshooting.
