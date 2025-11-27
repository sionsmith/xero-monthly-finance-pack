# Xero CFO Reports Archiver

📊 **A GitHub Action to automatically archive Xero CFO reports as structured Markdown and JSON files**

Perfect for finance teams and CFOs who want to maintain a searchable archive of their Xero accounting reports - Profit & Loss, Balance Sheet, Bank Summary, Aged Receivables/Payables, and Executive Summary - all stored securely in their private GitHub repository.

<div align="center">

[![GitHub Release](https://img.shields.io/github/v/release/sionsmith/xero-monthly-finance-pack?label=version)](https://github.com/sionsmith/xero-monthly-finance-pack/releases)
[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-Xero%20CFO%20Reports-blue?logo=github)](https://github.com/marketplace/actions/xero-cfo-reports-archiver)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/sionsmith/xero-monthly-finance-pack?style=social)](https://github.com/sionsmith/xero-monthly-finance-pack)

</div>

## Features

- 📈 **6 Core CFO Reports**: Profit & Loss, Balance Sheet, Bank Summary, Aged Receivables, Aged Payables, Executive Summary
- 📝 **Dual Format Output**: Raw JSON for data processing + beautiful Markdown summaries for quick review
- 📁 **Organized Structure**: Date-based folders (`xero-reports/YYYY/MM/DD/report-type/`)
- 🔄 **Automated Sync**: Runs on schedule (default: daily at 2 AM UTC)
- 🔐 **Secure Token Rotation**: Automatically handles Xero OAuth 2.0 refresh token rotation
- 🔒 **Private & Secure**: All data stays in your private repository
- 🚀 **Zero Maintenance**: Set it and forget it
- 📊 **State Management**: Only processes new reports, prevents duplicates
- ⚡ **Rate Limit Handling**: Respects Xero API limits with automatic retry

## Quick Start

### 1. Create a Xero OAuth 2.0 App

1. Go to [Xero Developer Portal](https://developer.xero.com/app/manage)
2. Click **New app** → Select **Web app**
3. Fill in app details:
   - **App name**: `CFO Reports Archiver`
   - **Company or application URL**: Your company URL
   - **Redirect URI**: `https://localhost:3000/callback` (for initial token generation)
4. Click **Create app**
5. Copy these credentials (you'll need them later):
   - `Client ID`
   - `Client Secret`
6. **Note your Tenant ID**: Go to your Xero organization and copy the ID from the URL

### 2. Generate Initial Refresh Token

Use the Xero OAuth 2.0 authorization flow to obtain an initial refresh token:

1. Use a tool like [Xero OAuth 2.0 Postman Collection](https://developer.xero.com/documentation/tools/postman) or build a simple OAuth flow
2. Request authorization with scopes: `offline_access accounting.reports.read`
3. Exchange the authorization code for tokens
4. Save the `refresh_token` - you'll add it to GitHub Secrets

### 3. Create a Private GitHub Repository

```bash
# Create a new private repository for your reports
gh repo create my-xero-reports --private --clone
cd my-xero-reports

# Initialize with a README
echo "# Xero CFO Reports" > README.md
git add README.md
git commit -m "Initial commit"
git push -u origin main
```

### 4. Add GitHub Secrets

Go to your private repo's **Settings** → **Secrets and variables** → **Actions**, and add:

| Secret Name | Value | Description |
|-------------|-------|-------------|
| `XERO_CLIENT_ID` | `xxxxx` | From Xero OAuth app |
| `XERO_CLIENT_SECRET` | `xxxxx` | From Xero OAuth app |
| `XERO_REFRESH_TOKEN` | `xxxxx` | Initial OAuth refresh token |
| `XERO_TENANT_ID` | `xxxxx` | Your Xero organisation ID |

### 5. Create Workflow File

Create `.github/workflows/sync-xero.yml` in your private repo:

```yaml
name: Sync Xero Reports

on:
  # Run daily at 2 AM UTC
  schedule:
    - cron: '0 2 * * *'

  # Allow manual trigger with optional date range
  workflow_dispatch:
    inputs:
      from_date:
        description: 'Report start date (YYYY-MM-DD)'
        required: false
      to_date:
        description: 'Report end date (YYYY-MM-DD)'
        required: false

concurrency:
  group: xero-reports-archiver
  cancel-in-progress: false

jobs:
  sync:
    runs-on: ubuntu-latest
    permissions:
      contents: write

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Fetch Xero Reports
        uses: sionsmith/xero-monthly-finance-pack@v1
        with:
          xero-client-id: ${{ secrets.XERO_CLIENT_ID }}
          xero-client-secret: ${{ secrets.XERO_CLIENT_SECRET }}
          xero-refresh-token: ${{ secrets.XERO_REFRESH_TOKEN }}
          xero-tenant-id: ${{ secrets.XERO_TENANT_ID }}
          from-date: ${{ inputs.from_date }}
          to-date: ${{ inputs.to_date }}

      - name: Configure Git
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"

      - name: Commit and push reports
        run: |
          if [ -n "$(git status --porcelain)" ]; then
            NEW_FILES=$(git status --porcelain | grep -E "^\?\?" | grep -E "\.(md|json)$" | wc -l | tr -d ' ')
            git add xero-reports/ .state.json
            git commit -m "chore: sync xero reports - $(date -u +'%Y-%m-%d %H:%M UTC')

            📊 Added/updated ${NEW_FILES} report files
            🤖 Automated by Xero CFO Reports Archiver"
            git push
            echo "✅ Pushed ${NEW_FILES} report files"
          else
            echo "ℹ️ No new reports to commit"
          fi
```

### 6. Enable Workflow Permissions

In your private repo:
1. Go to **Settings** → **Actions** → **General**
2. Under **Workflow permissions**, select:
   - ✅ **Read and write permissions**
3. Click **Save**

### 7. Run the Workflow

**First run (manual):**
1. Go to **Actions** tab in your private repo
2. Select **Sync Xero Reports** workflow
3. Click **Run workflow** → **Run workflow**

**Automatic runs:**
- The workflow runs daily at 2 AM UTC by default
- Customize the schedule in your workflow file (see examples below)

## Output Example

Reports are saved with this structure:

```
my-xero-reports/
├── xero-reports/
│   └── 2025/
│       └── 11/
│           └── 27/
│               ├── index.md
│               ├── profit-and-loss/
│               │   ├── ProfitAndLoss-2025-11-01-2025-11-27.json
│               │   └── ProfitAndLoss-2025-11-01-2025-11-27.md
│               ├── balance-sheet/
│               │   ├── BalanceSheet-2025-11-27-2025-11-27.json
│               │   └── BalanceSheet-2025-11-27-2025-11-27.md
│               ├── bank-summary/
│               │   └── ...
│               ├── aged-receivables/
│               │   └── ...
│               ├── aged-payables/
│               │   └── ...
│               └── executive-summary/
│                   └── ...
└── .state.json
```

Each Markdown file contains:

```markdown
---
report_id: ProfitAndLoss
report_name: Profit and Loss
from_date: 2025-11-01
to_date: 2025-11-27
generated_at: 2025-11-27T02:00:00.000Z
organisation: My Company Pty Ltd
---

# Profit and Loss

**Period:** November 1, 2025 to November 27, 2025

## Summary

| Metric | Amount |
|--------|--------|
| Total Income | $125,000.00 |
| Cost of Sales | $45,000.00 |
| Gross Profit | $80,000.00 |
| Total Expenses | $35,000.00 |
| **Net Profit** | **$45,000.00** |

### Margins

- **Gross Margin:** 64.0%
- **Net Margin:** 36.0%

---

*This report was automatically generated from Xero.*
*Generated: November 27, 2025 2:00 AM UTC*
```

## Configuration Options

### Action Inputs

| Input | Required | Default | Description |
|-------|----------|---------|-------------|
| `xero-client-id` | ✅ Yes | - | Xero OAuth 2.0 Client ID |
| `xero-client-secret` | ✅ Yes | - | Xero OAuth 2.0 Client Secret |
| `xero-refresh-token` | ✅ Yes | - | Xero OAuth 2.0 Refresh Token |
| `xero-tenant-id` | ✅ Yes | - | Xero Tenant ID (organisation) |
| `from-date` | No | Start of month | Report start date (YYYY-MM-DD) |
| `to-date` | No | Today | Report end date (YYYY-MM-DD) |
| `output-dir` | No | `xero-reports` | Output directory |

### Schedule Customization

Customize when the action runs by editing the `schedule` section:

```yaml
# Daily at 2 AM UTC
schedule:
  - cron: '0 2 * * *'

# Weekly on Monday at 9 AM UTC
schedule:
  - cron: '0 9 * * 1'

# Monthly on the 1st at 6 AM UTC
schedule:
  - cron: '0 6 1 * *'

# Twice daily (9 AM and 5 PM UTC)
schedule:
  - cron: '0 9 * * *'
  - cron: '0 17 * * *'
```

Use [crontab.guru](https://crontab.guru/) to build custom schedules.

## Token Rotation

⚠️ **Important:** Xero OAuth 2.0 refresh tokens are **single-use**.

Each time the token is used to get a new access token, Xero issues a new refresh token. This action handles token rotation automatically:

1. The initial `XERO_REFRESH_TOKEN` secret is used on first run
2. The new refresh token is stored in `.state.json` (committed to the repo)
3. Subsequent runs use the token from `.state.json`

**Security Note:** The refresh token in `.state.json` is useless without the `XERO_CLIENT_SECRET`, which remains safely in GitHub Secrets.

## Requirements

- ✅ Xero account with API access
- ✅ Xero OAuth 2.0 app with `accounting.reports.read` scope
- ✅ GitHub repository (private recommended)
- ✅ GitHub Actions enabled

## Troubleshooting

### No reports are generated

**Check:**
1. Xero OAuth app has required scope: `accounting.reports.read`
2. Refresh token is valid and not expired
3. Tenant ID matches your Xero organisation
4. Review workflow logs in GitHub Actions tab

### Token refresh fails

**Check:**
1. Initial refresh token was generated with `offline_access` scope
2. Token hasn't been used elsewhere (tokens are single-use)
3. Generate a new refresh token if needed

### GitHub Actions failing

**Check:**
1. All 4 GitHub secrets are set correctly
2. Workflow permissions are set to "Read and write permissions"
3. Review workflow logs for specific error messages

## Local Development

Want to test locally before setting up GitHub Actions?

```bash
# Clone this repo
git clone https://github.com/sionsmith/xero-monthly-finance-pack.git
cd xero-monthly-finance-pack

# Install dependencies
npm install

# Create .env file (copy from .env.example)
cp .env.example .env

# Edit .env with your Xero credentials
nano .env

# Build and run
npm run build
npm start
```

## Security & Privacy

- ✅ All financial data stays in YOUR private GitHub repository
- ✅ No data is sent to third parties
- ✅ Secrets are stored securely in GitHub Secrets
- ✅ Open source code - audit it yourself!
- ✅ Uses OAuth 2.0 for Xero authentication (no password storage)
- ✅ Refresh tokens are rotated automatically for enhanced security

## Reports Included

| Report | Description | Use Case |
|--------|-------------|----------|
| **Profit and Loss** | Income, expenses, and net profit | Monthly/quarterly financial review |
| **Balance Sheet** | Assets, liabilities, and equity | Point-in-time financial position |
| **Bank Summary** | Bank account balances and movements | Cash management |
| **Aged Receivables** | Outstanding customer invoices by age | Collections management |
| **Aged Payables** | Outstanding supplier bills by age | Payment planning |
| **Executive Summary** | Key financial KPIs | Quick financial health check |

## Contributing

Contributions welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT License - see [LICENSE](LICENSE) file for details

## Support

- 📖 [Documentation](https://github.com/sionsmith/xero-monthly-finance-pack/wiki)
- 🐛 [Report Issues](https://github.com/sionsmith/xero-monthly-finance-pack/issues)
- 💬 [Discussions](https://github.com/sionsmith/xero-monthly-finance-pack/discussions)

## Credits

Built with ❤️ by [Sion Smith](https://github.com/sionsmith)

Powered by:
- [Xero API](https://developer.xero.com/)
- [GitHub Actions](https://github.com/features/actions)
- [TypeScript](https://www.typescriptlang.org/)
