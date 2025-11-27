#!/usr/bin/env node
/**
 * Xero CFO Reports Archiver
 * Main orchestrator script
 */

// Load .env file if running locally (not in GitHub Actions)
if (!process.env.GITHUB_ACTIONS) {
  const dotenv = await import('dotenv');
  dotenv.config();
}

import path from 'path';
import { format, startOfMonth } from 'date-fns';
import { XeroApiClient } from './services/xero-api.js';
import { StateManager } from './services/state-manager.js';
import { parseReport } from './parsers/report-parser.js';
import { generateReportMarkdown, generateIndexMarkdown } from './generators/markdown.js';
import { createDatePath, writeFile, writeJsonFile } from './utils/filesystem.js';
import { createReportFilename } from './utils/sanitize.js';
import { loadConfig } from './utils/config.js';
import { logger } from './utils/logger.js';
import type {
  ReportResult,
  ProcessedReport,
  ReportMetadata,
  XeroConfig,
} from './types/index.js';
import { REPORT_TYPES, REPORT_FOLDER_NAMES } from './types/index.js';

async function main() {
  logger.info('Xero CFO Reports Archiver started');

  try {
    // Load configuration
    const config = loadConfig();
    logger.info('Configuration loaded', {
      outputDir: config.outputDir,
    });

    // Initialize state manager
    const stateFilePath = path.join(config.workspaceDir, '.state.json');
    const stateManager = new StateManager(stateFilePath);
    await stateManager.load();

    // Determine the effective refresh token (from state if available, otherwise from config)
    const effectiveRefreshToken = stateManager.getRefreshToken() || config.xero.refreshToken;
    const xeroConfig: XeroConfig = {
      ...config.xero,
      refreshToken: effectiveRefreshToken,
    };

    // Initialize Xero API client with callback to update refresh token in state
    const xeroClient = new XeroApiClient(xeroConfig, (newToken: string) => {
      stateManager.updateRefreshToken(newToken);
    });

    // Determine date range
    const { fromDate, toDate } = getDateRange(config, stateManager);

    logger.info('Report date range', { fromDate, toDate });

    // Process all reports
    const results: ReportResult[] = [];
    let successCount = 0;
    let errorCount = 0;

    for (const reportType of REPORT_TYPES) {
      logger.group(`Processing ${reportType}`);

      try {
        // Check if already processed (for idempotence)
        if (stateManager.isProcessed(reportType, fromDate, toDate)) {
          logger.info(`Skipping ${reportType} - already processed for this date range`);
          results.push({
            reportType,
            success: true,
            filePath: '', // Already exists
          });
          logger.endGroup();
          continue;
        }

        // Fetch report from Xero
        const report = await xeroClient.getReport(reportType, fromDate, toDate);

        if (!report) {
          logger.warning(`No data returned for ${reportType}`);
          results.push({ reportType, success: false, error: 'No data returned' });
          errorCount++;
          logger.endGroup();
          continue;
        }

        // Parse the report to extract key metrics
        const summary = parseReport(reportType, report);

        // Prepare metadata
        const metadata: ReportMetadata = {
          reportId: reportType,
          reportName: report.ReportName || reportType,
          fromDate,
          toDate,
          generatedAt: new Date().toISOString(),
          organisationName: report.ReportTitles?.[0],
        };

        // Determine output paths
        const outputDir = path.join(config.workspaceDir, config.outputDir);
        const toDateObj = new Date(toDate);
        const datePath = createDatePath(toDateObj, outputDir);
        const reportFolder = REPORT_FOLDER_NAMES[reportType];
        const reportDir = path.join(datePath, reportFolder);

        // Generate filenames
        const jsonFilename = createReportFilename(reportType, fromDate, toDate, 'json');
        const mdFilename = createReportFilename(reportType, fromDate, toDate, 'md');

        const jsonPath = path.join(reportDir, jsonFilename);
        const mdPath = path.join(reportDir, mdFilename);

        // Write raw JSON
        await writeJsonFile(jsonPath, report);
        logger.info(`Saved raw JSON: ${jsonPath}`);

        // Generate and write Markdown summary
        const markdown = generateReportMarkdown(reportType, metadata, summary);
        await writeFile(mdPath, markdown);
        logger.info(`Saved Markdown summary: ${mdPath}`);

        // Track processed report
        const processedReport: ProcessedReport = {
          reportId: reportType,
          fromDate,
          toDate,
          processedAt: new Date().toISOString(),
          filePath: mdPath,
        };
        stateManager.addProcessedReport(processedReport);

        results.push({ reportType, success: true, filePath: mdPath });
        successCount++;
        logger.info(`Successfully processed ${reportType}`);
      } catch (error) {
        logger.error(`Failed to process ${reportType}`, error as Error);
        results.push({
          reportType,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        errorCount++;
      }

      logger.endGroup();

      // Small delay between API calls to be nice to the API
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    // Generate index.md for this run
    if (successCount > 0) {
      const outputDir = path.join(config.workspaceDir, config.outputDir);
      const toDateObj = new Date(toDate);
      const datePath = createDatePath(toDateObj, outputDir);
      const indexPath = path.join(datePath, 'index.md');

      const indexMarkdown = generateIndexMarkdown(toDate, results);
      await writeFile(indexPath, indexMarkdown);
      logger.info(`Generated index: ${indexPath}`);
    }

    // Update state
    if (successCount > 0) {
      stateManager.updateLastSuccessfulToDate(toDate);
    }

    const runStatus =
      errorCount === 0 ? 'success' : errorCount < successCount ? 'partial' : 'failure';
    stateManager.updateStatistics(runStatus);

    // Save state (including the rotated refresh token!)
    await stateManager.save();

    // Final summary
    logger.info('Processing Summary', {
      total: REPORT_TYPES.length,
      success: successCount,
      errors: errorCount,
      status: runStatus,
    });

    // Set output for GitHub Actions
    if (process.env.GITHUB_ACTIONS) {
      console.log(`::set-output name=reports_generated::${successCount}`);
      console.log(`::set-output name=reports_failed::${errorCount}`);
    }

    // Exit with error only on complete failure
    if (runStatus === 'failure') {
      process.exit(1);
    }
  } catch (error) {
    logger.error('Fatal error in main process', error as Error);
    process.exit(1);
  }
}

/**
 * Determine the date range for reports
 */
function getDateRange(
  config: ReturnType<typeof loadConfig>,
  stateManager: StateManager
): { fromDate: string; toDate: string } {
  // Use config values if provided
  if (config.fromDate && config.toDate) {
    return {
      fromDate: config.fromDate,
      toDate: config.toDate,
    };
  }

  // Default to_date is today
  const today = new Date();
  const toDate = config.toDate || format(today, 'yyyy-MM-dd');

  // Default from_date is start of current month or last successful date + 1
  let fromDate: string;

  if (config.fromDate) {
    fromDate = config.fromDate;
  } else {
    // Try to use state, otherwise fall back to start of month
    const lastSuccessful = stateManager.getLastSuccessfulToDate();
    if (lastSuccessful) {
      // Use start of month for simplicity (reports are typically monthly)
      fromDate = format(startOfMonth(new Date(toDate)), 'yyyy-MM-dd');
    } else {
      fromDate = format(startOfMonth(today), 'yyyy-MM-dd');
    }
  }

  return { fromDate, toDate };
}

// Run main function
main().catch((error) => {
  logger.error('Unhandled error', error);
  process.exit(1);
});
