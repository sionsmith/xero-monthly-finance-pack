Product Requirements Document: Xero CFO Reports Archiver
Objective
Build an automated GitHub Action that calls the Xero Accounting Reports API on a schedule, retrieves core CFO reports for a software consultancy (P&L, Balance Sheet, Cash/Bank Summary, Aged AR/AP, Executive Summary), writes them as structured files into a date-based folder hierarchy in the same Git repo, and commits the changes.​

Functional Requirements
1. Xero Authentication & Configuration
Use Xero OAuth 2.0 with a “web app”/machine client pattern suitable for server-side scripts.​

Store credentials in GitHub Secrets:

XERO_CLIENT_ID

XERO_CLIENT_SECRET

XERO_REFRESH_TOKEN (long‑lived, rotated by the Action)

XERO_TENANT_ID (organisation ID)

Action inputs (via action.yml and workflow with: block):

from_date (optional; default: start of current month)

to_date (optional; default: today)

periods and timeframe for P&L (e.g. monthly columns).​

tracking_category_id (optional) to slice P&L by practice/region.​

The Action must handle access token refresh using the stored refresh token and update the refreshed token in a state file or GitHub Actions secret rotation pattern.​

2. Reports to Retrieve
Use the Xero Accounting API Reports endpoints.​

Mandatory reports for each run:

Profit and Loss

Endpoint: GET /api.xro/2.0/Reports/ProfitAndLoss​

Parameters: fromDate, toDate, periods, timeframe, trackingCategoryID (optional), standardLayout.​

Use JSON response and extract key sections (Income, Cost of Sales, Expenses, Net Profit).​

Balance Sheet

Endpoint: GET /api.xro/2.0/Reports/BalanceSheet.​

Bank Summary (proxy for short-term cash position)

Endpoint: GET /api.xro/2.0/Reports/BankSummary.​

Aged Receivables

Endpoint: GET /api.xro/2.0/Reports/AgedReceivablesByContact.​

Aged Payables

Endpoint: GET /api.xro/2.0/Reports/AgedPayablesByContact.​

Executive Summary (high-level KPI snapshot)

Endpoint: GET /api.xro/2.0/Reports/ExecutiveSummary.​

Optional extensions:

GET /api.xro/2.0/Reports/BudgetSummary when budgets are configured.​

Revenue by contact via Finance API, if needed later for customer concentration analysis.​

3. Data Formatting & File Generation
For each report type and run:

Persist the raw JSON returned by Xero to allow downstream processing.​

Generate a human-friendly Markdown or CSV summary for quick browsing in GitHub.​

3.1 Raw JSON
For each report, save a raw JSON file:

raw/{report-id}.json under the date-based folder (see Folder Organisation).​

Do not transform keys; store exactly as returned from Xero (subject to redacting any sensitive fields if needed).​

3.2 Summary Markdown
For each report, generate a Markdown file with YAML frontmatter and a concise summary of key metrics.​

Example fields in frontmatter (per report file):

report_id (e.g. ProfitAndLoss)

report_name

from_date, to_date

generated_at (UTC timestamp)

tracking_category_id (if used)

For P&L summary: include total income, total expenses, gross margin (if available), net profit, and any tracking splits.​

For Balance Sheet summary: include total assets, total liabilities, equity.​

For Bank Summary: list each bank account and closing balance.​

For Aged AR/AP: include total outstanding, overdue buckets (e.g. 0–30, 31–60, etc.), and top 5 contacts by balance.​

For Executive Summary: surface revenue growth, margin, return on investment style KPIs where present.​

Folder Organisation
4. Date- and Period-Based Structure
Root directory: /xero-reports/.

For each run, derive a logical reporting period folder from to_date (or today’s date when omitted):

/xero-reports/YYYY/MM/DD/ for each run snapshot (e.g. 2025/11/27).

Within each date folder, create subfolders by report type:

/xero-reports/2025/11/27/profit-and-loss/

/xero-reports/2025/11/27/balance-sheet/

/xero-reports/2025/11/27/bank-summary/

/xero-reports/2025/11/27/aged-receivables/

/xero-reports/2025/11/27/aged-payables/

/xero-reports/2025/11/27/executive-summary/

5. File Naming Conventions
JSON raw: {report-id}-{fromDate}-{toDate}.json

Example: ProfitAndLoss-2025-11-01-2025-11-30.json.

Markdown summary: {report-id}-{fromDate}-{toDate}.md.

If tracking categories are used for P&L (e.g. practice): append -tc-{trackingCategoryId}.​

Provide a top-level index file per run:

/xero-reports/2025/11/27/index.md

Contains links to each report summary and basic metadata for that run.

GitHub Action Behaviour
6. Workflow Triggers
Primary trigger: schedule: cron (e.g. run daily at 02:00 UTC).

Optional manual trigger: workflow_dispatch with from_date and to_date inputs for ad-hoc backfills.

Optional push trigger is not required (Action is primarily pull‑only).

7. State Management
Maintain a .github/workflows/xero-state.json (or similar) storing:

last_successful_to_date

last_run_at

When from_date is not provided by the workflow, use last_successful_to_date + 1 day as default start; when missing, fall back to a reasonable default (e.g. first day of current month).​

Ensure idempotence: if a given {report-id, fromDate, toDate, trackingCategoryId} combination already exists, skip re‑creating it or overwrite in-place but avoid duplicate filenames.​

8. Git Integration & Commits
Implement Action as a TypeScript/Node.js project, installed via uses: <org>/xero-reports-archiver@v1.

Each run must:

Pull latest repository state.

Write report files into the folder structure.

git add new/updated files.

Commit with a message like:

chore: add xero reports for {to_date}

Push using GITHUB_TOKEN provided by Actions.

Use workflow concurrency to prevent overlapping runs:

concurrency: group: xero-reports-archiver

Error Handling and Edge Cases
Auth failures (401/403):

Attempt one token refresh, then fail with clear logs and do not write partial files.​

Rate limits (429):

Respect Retry-After header, simple backoff retry up to N attempts.​

Report parameter errors (400):

Validate dates and parameters before calling; fail fast with clear diagnostic messages.​

Partial report failures:

If one report endpoint fails, still process others; overall workflow marked failed but partial outputs remain for debugging.​

API format changes:

Keep parsing logic defensive, using report ReportID and Rows structure with null/field checks.​

Non-functional Requirements
Language & Runtime: TypeScript on Node.js 20 LTS.

Security:

All Xero secrets in GitHub Secrets; never log tokens or full headers.​

Performance:

Single organisation; the full report pack must complete within the default GitHub Actions job time limit (typically < 2–3 minutes).​

Reliability:

Re‑running for the same period should not create duplicate files; updates are safe.​

Documentation:

README covering Xero app setup, scopes (accounting.reports.read at minimum), installing the Action, configuring the workflow YAML, and sample folder structure.​

Example Output Structure
text
/xero-reports/
  2025/
    11/
      27/
        index.md
        profit-and-loss/
          ProfitAndLoss-2025-11-01-2025-11-30.json
          ProfitAndLoss-2025-11-01-2025-11-30.md
        balance-sheet/
          BalanceSheet-2025-11-30-2025-11-30.json
          BalanceSheet-2025-11-30-2025-11-30.md
        bank-summary/
          BankSummary-2025-11-30-2025-11-30.json
          BankSummary-2025-11-30-2025-11-30.md
        aged-receivables/
          AgedReceivablesByContact-2025-11-30-2025-11-30.json
          AgedReceivablesByContact-2025-11-30-2025-11-30.md
        aged-payables/
          AgedPayablesByContact-2025-11-30-2025-11-30.json
          AgedPayablesByContact-2025-11-30-2025-11-30.md
        executive-summary/
          ExecutiveSummary-2025-11-30-2025-11-30.json
          ExecutiveSummary-2025-11-30-2025-11-30.md
If you like this shape, the next step can be a concrete action.yml and a skeleton index.ts to wire up the Xero SDK and file writes.
