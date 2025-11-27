/**
 * Type definitions for Xero CFO Reports Archiver
 */

// ============================================================================
// Xero Configuration
// ============================================================================

export interface XeroConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  tenantId: string;
}

export interface Config {
  xero: XeroConfig;
  workspaceDir: string;
  outputDir: string;
  fromDate?: string; // YYYY-MM-DD
  toDate?: string; // YYYY-MM-DD
}

// ============================================================================
// Xero OAuth Types
// ============================================================================

export interface XeroTokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
  refresh_token: string;
  scope: string;
}

// ============================================================================
// Xero Report API Response Types
// ============================================================================

export interface XeroReportCell {
  Value: string;
  Attributes?: Array<{
    Value: string;
    Id: string;
  }>;
}

export interface XeroReportRow {
  RowType: 'Header' | 'Section' | 'Row' | 'SummaryRow';
  Title?: string;
  Cells?: XeroReportCell[];
  Rows?: XeroReportRow[];
}

export interface XeroReport {
  ReportID: string;
  ReportName: string;
  ReportType: string;
  ReportTitles: string[];
  ReportDate: string;
  UpdatedDateUTC: string;
  Rows: XeroReportRow[];
}

export interface XeroReportsResponse {
  Reports: XeroReport[];
}

// ============================================================================
// Report Types Enum
// ============================================================================

export type ReportType =
  | 'ProfitAndLoss'
  | 'BalanceSheet'
  | 'BankSummary'
  | 'AgedReceivablesByContact'
  | 'AgedPayablesByContact'
  | 'ExecutiveSummary';

export const REPORT_TYPES: ReportType[] = [
  'ProfitAndLoss',
  'BalanceSheet',
  'BankSummary',
  'AgedReceivablesByContact',
  'AgedPayablesByContact',
  'ExecutiveSummary',
];

export const REPORT_FOLDER_NAMES: Record<ReportType, string> = {
  ProfitAndLoss: 'profit-and-loss',
  BalanceSheet: 'balance-sheet',
  BankSummary: 'bank-summary',
  AgedReceivablesByContact: 'aged-receivables',
  AgedPayablesByContact: 'aged-payables',
  ExecutiveSummary: 'executive-summary',
};

// ============================================================================
// Parsed Report Data
// ============================================================================

export interface ProfitAndLossSummary {
  totalIncome: number;
  costOfSales: number;
  grossProfit: number;
  totalExpenses: number;
  netProfit: number;
}

export interface BalanceSheetSummary {
  totalAssets: number;
  totalLiabilities: number;
  netAssets: number;
}

export interface BankAccountSummary {
  accountName: string;
  accountCode: string;
  openingBalance: number;
  closingBalance: number;
}

export interface BankSummarySummary {
  accounts: BankAccountSummary[];
  totalClosingBalance: number;
}

export interface AgedBucket {
  label: string; // e.g., "Current", "1-30 days", "31-60 days"
  amount: number;
}

export interface AgedContact {
  name: string;
  total: number;
}

export interface AgedSummary {
  totalOutstanding: number;
  buckets: AgedBucket[];
  topContacts: AgedContact[];
}

export interface ExecutiveSummarySummary {
  metrics: Record<string, string | number>;
}

export type ReportSummary =
  | ProfitAndLossSummary
  | BalanceSheetSummary
  | BankSummarySummary
  | AgedSummary
  | ExecutiveSummarySummary;

// ============================================================================
// Report Metadata for Markdown Frontmatter
// ============================================================================

export interface ReportMetadata {
  reportId: ReportType;
  reportName: string;
  fromDate: string;
  toDate: string;
  generatedAt: string;
  organisationName?: string;
}

// ============================================================================
// Processed Report Tracking
// ============================================================================

export interface ProcessedReport {
  reportId: ReportType;
  fromDate: string;
  toDate: string;
  processedAt: string;
  filePath: string;
}

// ============================================================================
// State Management
// ============================================================================

export interface State {
  lastSuccessfulToDate: string;
  lastRefreshToken: string;
  processedReports: Record<string, ProcessedReport>;
  statistics: {
    totalReports: number;
    lastRunStatus: 'success' | 'failure' | 'partial';
    lastRunAt: string;
    consecutiveFailures: number;
  };
}

// ============================================================================
// Run Result
// ============================================================================

export interface ReportResult {
  reportType: ReportType;
  success: boolean;
  filePath?: string;
  error?: string;
}

export interface RunResult {
  success: boolean;
  reportsGenerated: number;
  reportsFailed: number;
  results: ReportResult[];
}
