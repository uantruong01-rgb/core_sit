# GUIDE — Core SIT Test Automation Framework

## Overview

This framework automates SAP SimpleMDG Material Master (MM01) change request workflows on the **SIT** environment using **Playwright-SAP** (built on Playwright with UI5 enhancement support).

Two test suites are provided:
- **S4_SIT_AUTO_MM01** — 13 standard MM01 CR lifecycle scenarios (create, approve, reject, rework, cancel, activate, multi-approver, auto-approve)
- **S4_SIT_DUP_AUTO_MM01** — 13 duplication-detection scenarios (same flows + duplication check at submit/approve/activate phases)

---

## 1. Prerequisites

- Node.js 18+
- Access to an SAP SimpleMDG instance (SIT environment)
- Test user accounts with the following roles:
  - **Requestor** — creates and submits change requests
  - **Approver** — approves/rejects/reworks requests
  - **Approver2** — second-level approver (multi-approver scenarios)
  - **Steward** — activates approved requests
  - **Admin** — configures templates (approval levels, decision tables)

---

## 2. Installation

This project uses `@playwright-sap/test` (not plain `@playwright/test`) for SAP UI5 component support.

```bash
# Install dependencies (includes Playwright-SAP + Chromium browser)
npm install
npx playwright install chromium

# Verify installation
npx playwright --version
# Expected: <version> (@playwright-sap/test)
```

> **Note:** `@playwright/test` is aliased to `@playwright-sap/test` in `package.json` — all imports use `@playwright/test` as usual but run with SAP enhancements.

---

## 3. Environment Configuration

### 3.1 .env File

Copy `.env.example` to `.env` and fill in your SIT values:

```bash
copy .env.example .env
```

| Variable | Description |
|----------|-------------|
| `BASE_URL` | SimpleMDG SIT URL (e.g. `https://your-sit-instance.simplemdg.cfapps.region.hana.ondemand.com`) |
| `SAP_USER` | Requestor username (email format for SAP IAS) |
| `SAP_PASS` | Requestor password |
| `ADMIN_USER` | Admin username |
| `ADMIN_PASS` | Admin password |
| `APPROVER_USER` | Approver 1 username |
| `APPROVER_PASS` | Approver 1 password |
| `APPROVER2_USER` | Approver 2 username (multi-approver scenarios) |
| `APPROVER2_PASS` | Approver 2 password |
| `STEWARD_USER` | Steward username |
| `STEWARD_PASS` | Steward password |
| `CI` | Set to `true` in CI/CD (enables retries, parallel workers) |

### 3.2 SAP IAS Login

The framework uses **SAP IAS** (Identity Authentication Service) for login:

1. Navigate to BASE_URL
2. Enter email/username → click Continue
3. Enter password → click Continue
4. Click the Application link

**Important:** SAP IAS issues a session token that changes on every login. Do NOT reuse `storageState` across sessions — always create a fresh browser context per role.

---

## 4. Per-Suite Configuration

Each suite has a `suite.config.ts` that must be configured for your target environment.

### 4.1 Template Key & Source CR

```typescript
// suites/S4_SIT_AUTO_MM01/suite.config.ts
templates: {
  AUTO_MM01: { key: '<uuid>', name: 'AUTO_MM01', objectType: 'Product' },
},
sourceCRs: { default: 'CR00000xxxx' },

// suites/S4_SIT_DUP_AUTO_MM01/suite.config.ts
templates: {
  DUP_AUTO_MM01: { key: '<uuid>', name: 'DUP_AUTO_MM01', objectType: 'Product' },
},
sourceCRs: { default: 'CR00000xxxx' },
```

**How to find these values:**
1. Log into SimpleMDG SIT as Admin
2. Navigate to **Core Settings → Request Types**
3. Find the template (`AUTO_MM01` or `DUP_AUTO_MM01`)
4. Copy the **Template Key** (UUID) from the URL or details page
5. Copy a valid **Source CR number** that exists in SIT for that template

### 4.2 Decision Table Configuration (conditionType / accessSequence)

Each test case in `suite-data.json` references a decision table via `conditionType`. When migrating environments, the decision table name may differ:

```json
{
  "accessSequence": "AUTOMM",
  "conditionType": "AUTOA01"
}
```

- `accessSequence` — defines the approval routing sequence in the decision table
- `conditionType` — the decision table name assigned to the template

These must match what the Admin has configured under **Process Designer → [Template] → Approval Process**.

### 4.3 Test Data

Edit `suites/*/data/suite-data.json` to update:
- `description` — CR description prefix (change to match your naming convention)
- `priority` — default priority (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`)
- `reason` — reason code for the CR (`New Product`, etc.)
- `languageDescriptionPrefix` — product description prefix
- `notes` — notes text for the CR
- `masterDataProduct` — valid material number for copy-from-master-data scenarios
- `editData` — values used by approver edit scenarios
- `stewardChangePriority` — values used by steward change-priority scenarios
- `expectedStatuses` — workflow status names (may differ per environment)

---

## 5. Customization Points When Migrating Environments

### 5.1 Locator Strategy

The SAP UI5 HTML structure can change between environments. The following strategies are used (in order of preference):

| Strategy | Example | When to Use |
|----------|---------|-------------|
| ID suffix selector | `[id$="idRqDescInput"]` | Stable across UI5 versions, avoids label/state changes |
| Role-based | `getByRoleUI5('Select', ...)` | When ID is dynamic but role+properties are stable |
| Scoped DOM | `page.locator('.sapUiRespGrid [id*="vbox"]').filter(...)` | When parent containers cause ambiguous matches |
| Dialog-scoped | `dialog.locator('textarea').first()` | When dialogs contain a single target element |

**Known locator pitfalls (and fixes):**
- **Notes field:** Use `.sapUiRespGrid [id*="vbox"]` scoping to avoid the parent vbox matching before the child vbox
- **Cancel dialog:** The dialog has a Reason textarea + Confirm button (not "Yes"/"No")
- **Language Description dialog:** Scope textarea and Update button to the dialog
- **Priority field:** Use `[id$="idPriorityCombo"]` instead of role-based lookup
- **"No data" table:** Use `[id$="tableMyInbox-nodata-text"]` instead of `getByRoleUI5('Table', {noDataText: ...})`

### 5.2 Page-Load Verification

Before interacting with any CR detail page, wait for a content label to confirm the page is fully rendered:

```typescript
await expect(page.locator('bdi').filter({ hasText: 'Product Number' }).first()).toBeVisible({ timeout: 60000 });
```

This is already built into `MyInboxPage.openCRDetail()` as the `confirmLabel` parameter.

### 5.3 Timeout Adjustments

| Setting | File | Default | Notes |
|---------|------|---------|-------|
| Status wait | `helpers/workflow.ts:waitForCRStatus()` | 180s | Increase if the workflow engine is slow |
| Dialog textarea | `ApproverActions.approve()` | 60s | System may take time to show the approval dialog after clicking Approve |
| Action timeout | `playwright.config.ts` | 15s | Increase if UI5 interactions are sluggish |

### 5.4 Approval Flow

The `ApproverActions.approve()` method:
1. Waits for "Product Number" label (page fully loaded)
2. Clicks Approve button
3. Waits up to 60s for the comment dialog to appear
4. Fills comment textarea
5. Clicks Approve in footer
6. Clicks OK to confirm

No retry loop — the method waits once with sufficient timeout. If your environment is slower, increase the textarea timeout.

### 5.5 Headless / Headed Mode

By default, tests run **headless**. To run headed:

```bash
npm run test:auto:headed
npm run test:dup:headed
```

Or set `headless: false` in `playwright.config.ts`.

### 5.6 Console Output & Unicode

Console log messages use only ASCII characters (`=`, `->`, `[OK]`) to avoid font/encoding issues across terminals. Do not introduce Unicode box-drawing or special characters in log statements.

---

## 6. Running Tests

```bash
# All tests (headless)
npm test

# All tests (headed)
npm run test:headed

# Specific suite
npm run test:auto              # AUTO_MM01 (headless)
npm run test:dup               # DUP_AUTO_MM01 (headless)
npm run test:auto:headed       # AUTO_MM01 (headed)
npm run test:dup:headed        # DUP_AUTO_MM01 (headed)

# Single test file
npx playwright test suites/S4_SIT_AUTO_MM01/e2e/e2e-mm-01-create-approve-activate.spec.ts --headed

# Debug mode
npm run test:debug

# UI Mode (interactive)
npm run test:ui

# View report
npm run report
```

### Test Results

- HTML report: `playwright-report/`
- Screenshots on failure: `test-results/`
- Traces on first retry: embedded in report

---

## 7. Project Structure

```
core_sit/
├── pages/                        # Page Object Models
│   ├── MyRequestPage.ts          # Requestor — My Requests list & CR management
│   ├── CopyRequestForm.ts        # Copy CR form
│   ├── MyInboxPage.ts            # Approver — My Inbox
│   ├── ActivationPage.ts         # Steward — Activation queue
│   ├── AdminPage.ts              # Admin — Process Designer
│   ├── forms/
│   │   └── ProductRequestForm.ts # Product-specific fields (language desc, old material, etc.)
│   └── actions/
│       ├── AdminActions.ts       # Admin flows (configure approvers, decision tables)
│       ├── ApproverActions.ts    # Approve, reject, rework, accept duplication
│       ├── RequestorActions.ts   # Submit, cancel, copy from master data, accept duplication
│       └── StewardActions.ts     # Search, assign, activate, accept duplication
├── helpers/
│   ├── auth.ts                   # Re-exports
│   ├── login.ts                  # SAP IAS 2-step login
│   ├── ui5.ts                    # UI5 field helpers (getFieldByLabel, fillUI5Field)
│   ├── search.ts                 # Search helpers
│   ├── workflow.ts               # CR status polling (waitForCRStatus)
│   ├── dialog.ts                 # Dialog interaction helpers
│   └── dataFactory.ts            # Timestamp generators
├── suites/
│   ├── S4_SIT_AUTO_MM01/         # Standard MM01 (13 tests)
│   │   ├── suite.config.ts       # Template key, source CR, accounts
│   │   ├── data/suite-data.json  # Per-testcase data
│   │   └── e2e/                  # Test spec files
│   └── S4_SIT_DUP_AUTO_MM01/     # Duplicate detection MM01 (13 tests)
│       ├── suite.config.ts
│       ├── data/suite-data.json
│       └── e2e/
├── playwright.config.ts          # Global Playwright config
├── package.json                  # Dependencies & scripts
├── tsconfig.json                 # TypeScript config
├── .env.example                  # Environment variable template
├── GUIDE.md                      # This file
└── README.md                     # Quick-start overview
```

---

## 8. Environment Migration Checklist (QAS → SIT → Production)

- [ ] Update `BASE_URL` in `.env`
- [ ] Update all user credentials in `.env`
- [ ] Find and set the **Template Key** (UUID) in each `suite.config.ts`
- [ ] Find and set a valid **Source CR number** in each `suite.config.ts`
- [ ] Update `conditionType` in `suite-data.json` if the decision table name differs
- [ ] Verify `accessSequence` values match the target environment's routing setup
- [ ] Update test data (descriptions, master data product numbers, notes) in `suite-data.json`
- [ ] Verify expected status names match the target workflow engine
- [ ] Run a single test (e.g., mm-01) headed to confirm login, locators, and flow work
- [ ] If locators fail, inspect the HTML and update selectors in the affected page/action files
- [ ] If timeouts occur, increase the relevant timeout values (see Section 5.3)
- [ ] Run the full suite headless to confirm all tests pass

---

## 9. Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Login fails / stays on IAS page | Token expired or session issue | Clear cookies, create fresh browser context |
| Approve button not found | Page not fully loaded | Check "Product Number" label wait timeout |
| Dialog textarea not visible | System slow after clicking Approve | Increase 60s wait in `ApproverActions.approve()` |
| Notes written to Description field | Parent vbox matched before child vbox | Use `.sapUiRespGrid [id*="vbox"]` scoping |
| Sequence input finds hidden field | Wrong first() match | Scope to `[id$="approveSequence"] input[type="number"]` |
| CR status never reaches expected state | Workflow engine delay or wrong status name | Increase `waitForCRStatus` timeout (180s+), verify status names |
| Unicode/garbled console output | Box-drawing chars in source files | Use only ASCII (`=`, `->`, `[OK]`) in log messages |
