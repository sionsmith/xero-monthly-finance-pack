/**
 * Markdown file generator with YAML frontmatter for Xero reports
 */

import matter from 'gray-matter';
import { format } from 'date-fns';
import type {
  ReportType,
  ReportMetadata,
  ReportSummary,
  ProfitAndLossSummary,
  BalanceSheetSummary,
  BankSummarySummary,
  AgedSummary,
  ExecutiveSummarySummary,
} from '../types/index.js';

/**
 * Format currency for display
 */
function formatCurrency(value: number): string {
  const absValue = Math.abs(value);
  const formatted = new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: 2,
  }).format(absValue);

  return value < 0 ? `(${formatted})` : formatted;
}

/**
 * Generate P&L summary section
 */
function generateProfitAndLossSection(summary: ProfitAndLossSummary): string[] {
  const sections: string[] = [];

  sections.push('## Summary');
  sections.push('');
  sections.push('| Metric | Amount |');
  sections.push('|--------|--------|');
  sections.push(`| Total Income | ${formatCurrency(summary.totalIncome)} |`);
  sections.push(`| Cost of Sales | ${formatCurrency(summary.costOfSales)} |`);
  sections.push(`| Gross Profit | ${formatCurrency(summary.grossProfit)} |`);
  sections.push(`| Total Expenses | ${formatCurrency(summary.totalExpenses)} |`);
  sections.push(`| **Net Profit** | **${formatCurrency(summary.netProfit)}** |`);
  sections.push('');

  // Add gross margin if we have income
  if (summary.totalIncome !== 0) {
    const grossMargin = ((summary.grossProfit / summary.totalIncome) * 100).toFixed(1);
    const netMargin = ((summary.netProfit / summary.totalIncome) * 100).toFixed(1);
    sections.push('### Margins');
    sections.push('');
    sections.push(`- **Gross Margin:** ${grossMargin}%`);
    sections.push(`- **Net Margin:** ${netMargin}%`);
    sections.push('');
  }

  return sections;
}

/**
 * Generate Balance Sheet summary section
 */
function generateBalanceSheetSection(summary: BalanceSheetSummary): string[] {
  const sections: string[] = [];

  sections.push('## Summary');
  sections.push('');
  sections.push('| Metric | Amount |');
  sections.push('|--------|--------|');
  sections.push(`| Total Assets | ${formatCurrency(summary.totalAssets)} |`);
  sections.push(`| Total Liabilities | ${formatCurrency(summary.totalLiabilities)} |`);
  sections.push(`| **Net Assets** | **${formatCurrency(summary.netAssets)}** |`);
  sections.push('');

  return sections;
}

/**
 * Generate Bank Summary section
 */
function generateBankSummarySection(summary: BankSummarySummary): string[] {
  const sections: string[] = [];

  sections.push('## Bank Accounts');
  sections.push('');
  sections.push('| Account | Opening Balance | Closing Balance |');
  sections.push('|---------|-----------------|-----------------|');

  for (const account of summary.accounts) {
    sections.push(
      `| ${account.accountName} | ${formatCurrency(account.openingBalance)} | ${formatCurrency(account.closingBalance)} |`
    );
  }

  sections.push(`| **Total** | | **${formatCurrency(summary.totalClosingBalance)}** |`);
  sections.push('');

  return sections;
}

/**
 * Generate Aged AR/AP summary section
 */
function generateAgedSection(summary: AgedSummary, reportType: ReportType): string[] {
  const sections: string[] = [];
  const isReceivables = reportType === 'AgedReceivablesByContact';

  sections.push('## Summary');
  sections.push('');
  sections.push(`**Total ${isReceivables ? 'Receivables' : 'Payables'} Outstanding:** ${formatCurrency(summary.totalOutstanding)}`);
  sections.push('');

  // Aging buckets
  if (summary.buckets.length > 0) {
    sections.push('### Aging Breakdown');
    sections.push('');
    sections.push('| Period | Amount |');
    sections.push('|--------|--------|');

    for (const bucket of summary.buckets) {
      sections.push(`| ${bucket.label} | ${formatCurrency(bucket.amount)} |`);
    }
    sections.push('');
  }

  // Top contacts
  if (summary.topContacts.length > 0) {
    sections.push(`### Top ${isReceivables ? 'Debtors' : 'Creditors'}`);
    sections.push('');
    sections.push('| Contact | Amount |');
    sections.push('|---------|--------|');

    for (const contact of summary.topContacts) {
      sections.push(`| ${contact.name} | ${formatCurrency(contact.total)} |`);
    }
    sections.push('');
  }

  return sections;
}

/**
 * Generate Executive Summary section
 */
function generateExecutiveSummarySection(summary: ExecutiveSummarySummary): string[] {
  const sections: string[] = [];

  sections.push('## Key Metrics');
  sections.push('');
  sections.push('| Metric | Value |');
  sections.push('|--------|-------|');

  for (const [key, value] of Object.entries(summary.metrics)) {
    const displayValue = typeof value === 'number' ? formatCurrency(value) : value;
    sections.push(`| ${key} | ${displayValue} |`);
  }
  sections.push('');

  return sections;
}

/**
 * Get human-readable report name
 */
function getReportDisplayName(reportType: ReportType): string {
  const names: Record<ReportType, string> = {
    ProfitAndLoss: 'Profit and Loss',
    BalanceSheet: 'Balance Sheet',
    BankSummary: 'Bank Summary',
    AgedReceivablesByContact: 'Aged Receivables',
    AgedPayablesByContact: 'Aged Payables',
    ExecutiveSummary: 'Executive Summary',
  };
  return names[reportType] || reportType;
}

/**
 * Generate Markdown content for a report
 */
export function generateReportMarkdown(
  reportType: ReportType,
  metadata: ReportMetadata,
  summary: ReportSummary
): string {
  // Prepare frontmatter
  const frontmatter = {
    report_id: metadata.reportId,
    report_name: metadata.reportName,
    from_date: metadata.fromDate,
    to_date: metadata.toDate,
    generated_at: metadata.generatedAt,
    organisation: metadata.organisationName,
  };

  // Build markdown body
  const sections: string[] = [];

  // Title
  const displayName = getReportDisplayName(reportType);
  sections.push(`# ${displayName}`);
  sections.push('');

  // Date range
  const fromFormatted = format(new Date(metadata.fromDate), 'MMMM d, yyyy');
  const toFormatted = format(new Date(metadata.toDate), 'MMMM d, yyyy');

  if (metadata.fromDate === metadata.toDate) {
    sections.push(`**As at:** ${toFormatted}`);
  } else {
    sections.push(`**Period:** ${fromFormatted} to ${toFormatted}`);
  }
  sections.push('');

  // Report-specific content
  switch (reportType) {
    case 'ProfitAndLoss':
      sections.push(...generateProfitAndLossSection(summary as ProfitAndLossSummary));
      break;
    case 'BalanceSheet':
      sections.push(...generateBalanceSheetSection(summary as BalanceSheetSummary));
      break;
    case 'BankSummary':
      sections.push(...generateBankSummarySection(summary as BankSummarySummary));
      break;
    case 'AgedReceivablesByContact':
    case 'AgedPayablesByContact':
      sections.push(...generateAgedSection(summary as AgedSummary, reportType));
      break;
    case 'ExecutiveSummary':
      sections.push(...generateExecutiveSummarySection(summary as ExecutiveSummarySummary));
      break;
  }

  // Footer
  sections.push('---');
  sections.push('');
  sections.push('*This report was automatically generated from Xero.*');
  sections.push(`*Generated: ${format(new Date(metadata.generatedAt), 'MMMM d, yyyy h:mm a')} UTC*`);

  const body = sections.join('\n');

  // Combine frontmatter and body using gray-matter
  return matter.stringify(body, frontmatter);
}

/**
 * Generate index.md for a run (links to all reports)
 */
export function generateIndexMarkdown(
  toDate: string,
  reports: Array<{ reportType: ReportType; filePath?: string; success: boolean }>
): string {
  const frontmatter = {
    type: 'index',
    date: toDate,
    generated_at: new Date().toISOString(),
    reports_count: reports.filter((r) => r.success).length,
  };

  const sections: string[] = [];

  sections.push('# Xero CFO Reports');
  sections.push('');
  sections.push(`**Report Date:** ${format(new Date(toDate), 'MMMM d, yyyy')}`);
  sections.push('');
  sections.push('## Reports');
  sections.push('');

  for (const report of reports) {
    const displayName = getReportDisplayName(report.reportType);
    const status = report.success ? '✅' : '❌';

    if (report.success && report.filePath) {
      const fileName = report.filePath.split('/').pop() || '';
      sections.push(`- ${status} [${displayName}](./${report.reportType.toLowerCase()}/${fileName})`);
    } else {
      sections.push(`- ${status} ${displayName} (failed)`);
    }
  }
  sections.push('');

  sections.push('---');
  sections.push('');
  sections.push('*Generated by Xero CFO Reports Archiver*');

  const body = sections.join('\n');
  return matter.stringify(body, frontmatter);
}
