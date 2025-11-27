/**
 * State management for tracking processed reports and refresh token
 */

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { format, startOfMonth } from 'date-fns';
import { logger } from '../utils/logger.js';
import type { State, ProcessedReport, ReportType } from '../types/index.js';

export class StateManager {
  private stateFilePath: string;
  private state: State;

  constructor(stateFilePath = '.state.json') {
    this.stateFilePath = stateFilePath;
    this.state = this.getDefaultState();
  }

  /**
   * Load state from disk
   */
  async load(): Promise<void> {
    try {
      if (existsSync(this.stateFilePath)) {
        const content = await fs.readFile(this.stateFilePath, 'utf-8');
        this.state = JSON.parse(content);
        logger.info('Loaded state', {
          totalReports: this.state.statistics.totalReports,
          lastRun: this.state.statistics.lastRunAt,
        });
      } else {
        logger.info('No existing state file found, starting fresh');
        this.state = this.getDefaultState();
      }
    } catch (error) {
      logger.error('Failed to load state file, starting with default state', error as Error);
      this.state = this.getDefaultState();
    }
  }

  /**
   * Save state to disk
   */
  async save(): Promise<void> {
    try {
      const content = JSON.stringify(this.state, null, 2);
      await fs.writeFile(this.stateFilePath, content, 'utf-8');
      logger.debug('Saved state to disk');
    } catch (error) {
      logger.error('Failed to save state file', error as Error);
      throw error;
    }
  }

  /**
   * Generate a unique key for a report
   */
  private getReportKey(reportType: ReportType, fromDate: string, toDate: string): string {
    return `${reportType}-${fromDate}-${toDate}`;
  }

  /**
   * Check if report has been processed
   */
  isProcessed(reportType: ReportType, fromDate: string, toDate: string): boolean {
    const key = this.getReportKey(reportType, fromDate, toDate);
    return key in this.state.processedReports;
  }

  /**
   * Add processed report to state
   */
  addProcessedReport(report: ProcessedReport): void {
    const key = this.getReportKey(report.reportId, report.fromDate, report.toDate);
    this.state.processedReports[key] = report;
    this.state.statistics.totalReports++;
  }

  /**
   * Get last successful to_date
   */
  getLastSuccessfulToDate(): string {
    return this.state.lastSuccessfulToDate;
  }

  /**
   * Update last successful to_date
   */
  updateLastSuccessfulToDate(date: string): void {
    this.state.lastSuccessfulToDate = date;
  }

  /**
   * Get current refresh token from state
   */
  getRefreshToken(): string {
    return this.state.lastRefreshToken;
  }

  /**
   * Update refresh token in state (called when token is rotated)
   */
  updateRefreshToken(token: string): void {
    this.state.lastRefreshToken = token;
    logger.debug('Updated refresh token in state');
  }

  /**
   * Update statistics after a run
   */
  updateStatistics(status: 'success' | 'failure' | 'partial'): void {
    this.state.statistics.lastRunStatus = status;
    this.state.statistics.lastRunAt = new Date().toISOString();

    if (status === 'failure') {
      this.state.statistics.consecutiveFailures++;
    } else {
      this.state.statistics.consecutiveFailures = 0;
    }
  }

  /**
   * Get current state (for debugging/reporting)
   */
  getState(): State {
    return { ...this.state };
  }

  /**
   * Get default/initial state
   */
  private getDefaultState(): State {
    // Default to start of current month
    const startOfCurrentMonth = startOfMonth(new Date());
    const defaultDate = format(startOfCurrentMonth, 'yyyy-MM-dd');

    return {
      lastSuccessfulToDate: defaultDate,
      lastRefreshToken: '', // Will be set from config on first run
      processedReports: {},
      statistics: {
        totalReports: 0,
        lastRunStatus: 'success',
        lastRunAt: new Date().toISOString(),
        consecutiveFailures: 0,
      },
    };
  }
}
