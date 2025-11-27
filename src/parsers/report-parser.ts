/**
 * Parse Xero report JSON responses and extract key metrics
 */

import type {
  XeroReport,
  XeroReportRow,
  ReportType,
  ProfitAndLossSummary,
  BalanceSheetSummary,
  BankSummarySummary,
  BankAccountSummary,
  AgedSummary,
  AgedBucket,
  AgedContact,
  ExecutiveSummarySummary,
  ReportSummary,
} from '../types/index.js';

/**
 * Safely parse a currency value from Xero report cell
 */
function parseCurrencyValue(value: string | undefined): number {
  if (!value) return 0;
  // Remove currency symbols and commas, handle negative values in parentheses
  const cleaned = value
    .replace(/[$£€,]/g, '')
    .replace(/\((.+)\)/, '-$1')
    .trim();
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Find a row by title in a section
 */
function findRowByTitle(rows: XeroReportRow[], title: string): XeroReportRow | undefined {
  for (const row of rows) {
    if (row.Title?.toLowerCase().includes(title.toLowerCase())) {
      return row;
    }
    if (row.Rows) {
      const found = findRowByTitle(row.Rows, title);
      if (found) return found;
    }
  }
  return undefined;
}

/**
 * Get value from a summary row (usually the last cell contains the total)
 */
function getSummaryValue(row: XeroReportRow | undefined): number {
  if (!row?.Cells || row.Cells.length === 0) return 0;
  // The value is typically in the last cell for summary rows
  const lastCell = row.Cells[row.Cells.length - 1];
  return parseCurrencyValue(lastCell?.Value);
}

/**
 * Parse Profit and Loss report
 */
export function parseProfitAndLoss(report: XeroReport): ProfitAndLossSummary {
  const rows = report.Rows || [];

  // Find key sections
  const incomeRow = findRowByTitle(rows, 'Total Income') ||
                    findRowByTitle(rows, 'Total Operating Income');
  const cosRow = findRowByTitle(rows, 'Total Cost of Sales') ||
                 findRowByTitle(rows, 'Cost of Sales');
  const grossProfitRow = findRowByTitle(rows, 'Gross Profit');
  const expensesRow = findRowByTitle(rows, 'Total Operating Expenses') ||
                      findRowByTitle(rows, 'Total Expenses');
  const netProfitRow = findRowByTitle(rows, 'Net Profit') ||
                       findRowByTitle(rows, 'Net Income');

  return {
    totalIncome: getSummaryValue(incomeRow),
    costOfSales: getSummaryValue(cosRow),
    grossProfit: getSummaryValue(grossProfitRow),
    totalExpenses: getSummaryValue(expensesRow),
    netProfit: getSummaryValue(netProfitRow),
  };
}

/**
 * Parse Balance Sheet report
 */
export function parseBalanceSheet(report: XeroReport): BalanceSheetSummary {
  const rows = report.Rows || [];

  const assetsRow = findRowByTitle(rows, 'Total Assets');
  const liabilitiesRow = findRowByTitle(rows, 'Total Liabilities');
  const netAssetsRow = findRowByTitle(rows, 'Net Assets') ||
                       findRowByTitle(rows, 'Total Equity');

  return {
    totalAssets: getSummaryValue(assetsRow),
    totalLiabilities: getSummaryValue(liabilitiesRow),
    netAssets: getSummaryValue(netAssetsRow),
  };
}

/**
 * Parse Bank Summary report
 */
export function parseBankSummary(report: XeroReport): BankSummarySummary {
  const rows = report.Rows || [];
  const accounts: BankAccountSummary[] = [];

  // Find the section with bank accounts
  for (const section of rows) {
    if (section.RowType === 'Section' && section.Rows) {
      for (const row of section.Rows) {
        if (row.RowType === 'Row' && row.Cells && row.Cells.length >= 3) {
          const accountName = row.Cells[0]?.Value || '';
          const accountCode = row.Cells[0]?.Attributes?.[0]?.Value || '';

          // Skip header rows
          if (!accountName || accountName === 'Account') continue;

          accounts.push({
            accountName,
            accountCode,
            openingBalance: parseCurrencyValue(row.Cells[1]?.Value),
            closingBalance: parseCurrencyValue(row.Cells[row.Cells.length - 1]?.Value),
          });
        }
      }
    }
  }

  const totalClosingBalance = accounts.reduce(
    (sum, acc) => sum + acc.closingBalance,
    0
  );

  return {
    accounts,
    totalClosingBalance,
  };
}

/**
 * Parse Aged Receivables/Payables report
 */
export function parseAgedReport(report: XeroReport): AgedSummary {
  const rows = report.Rows || [];
  const buckets: AgedBucket[] = [];
  const contacts: AgedContact[] = [];
  let totalOutstanding = 0;

  // Get bucket labels from header row
  const headerRow = rows.find((r) => r.RowType === 'Header');
  const bucketLabels = headerRow?.Cells?.slice(1).map((c) => c.Value) || [];

  // Find contact rows and totals
  for (const section of rows) {
    if (section.RowType === 'Section' && section.Rows) {
      for (const row of section.Rows) {
        if (row.RowType === 'Row' && row.Cells && row.Cells.length >= 2) {
          const contactName = row.Cells[0]?.Value || '';
          if (!contactName || contactName === 'Contact') continue;

          const total = parseCurrencyValue(row.Cells[row.Cells.length - 1]?.Value);
          if (total !== 0) {
            contacts.push({ name: contactName, total });
          }
        } else if (row.RowType === 'SummaryRow' && row.Cells) {
          // This is the totals row
          totalOutstanding = parseCurrencyValue(row.Cells[row.Cells.length - 1]?.Value);

          // Extract bucket totals
          for (let i = 1; i < row.Cells.length - 1 && i - 1 < bucketLabels.length; i++) {
            buckets.push({
              label: bucketLabels[i - 1] || `Bucket ${i}`,
              amount: parseCurrencyValue(row.Cells[i]?.Value),
            });
          }
        }
      }
    }
  }

  // Sort contacts by total (descending) and take top 5
  const topContacts = contacts
    .sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
    .slice(0, 5);

  return {
    totalOutstanding,
    buckets,
    topContacts,
  };
}

/**
 * Parse Executive Summary report
 */
export function parseExecutiveSummary(report: XeroReport): ExecutiveSummarySummary {
  const rows = report.Rows || [];
  const metrics: Record<string, string | number> = {};

  // Executive Summary has a different structure - typically Row type with label/value pairs
  for (const section of rows) {
    if (section.RowType === 'Section' && section.Rows) {
      for (const row of section.Rows) {
        if (row.RowType === 'Row' && row.Cells && row.Cells.length >= 2) {
          const label = row.Cells[0]?.Value;
          const value = row.Cells[1]?.Value;

          if (label && value) {
            // Try to parse as number, otherwise keep as string
            const numValue = parseCurrencyValue(value);
            metrics[label] = numValue !== 0 ? numValue : value;
          }
        }
      }
    }
  }

  return { metrics };
}

/**
 * Parse any report type and return appropriate summary
 */
export function parseReport(
  reportType: ReportType,
  report: XeroReport
): ReportSummary {
  switch (reportType) {
    case 'ProfitAndLoss':
      return parseProfitAndLoss(report);
    case 'BalanceSheet':
      return parseBalanceSheet(report);
    case 'BankSummary':
      return parseBankSummary(report);
    case 'AgedReceivablesByContact':
    case 'AgedPayablesByContact':
      return parseAgedReport(report);
    case 'ExecutiveSummary':
      return parseExecutiveSummary(report);
    default:
      throw new Error(`Unknown report type: ${reportType}`);
  }
}
