/**
 * Xero Reports API client
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import { logger } from '../utils/logger.js';
import { XeroAuthClient } from './xero-auth.js';
import type {
  XeroConfig,
  XeroReportsResponse,
  XeroReport,
  ReportType,
} from '../types/index.js';

export class XeroApiClient {
  private authClient: XeroAuthClient;
  private axiosInstance: AxiosInstance;
  private tenantId: string;

  constructor(
    config: XeroConfig,
    onRefreshTokenUpdate?: (newToken: string) => void
  ) {
    this.authClient = new XeroAuthClient(config, onRefreshTokenUpdate);
    this.tenantId = config.tenantId;

    this.axiosInstance = axios.create({
      baseURL: 'https://api.xero.com/api.xro/2.0',
      timeout: 30000,
    });

    // Add request interceptor to include OAuth token and tenant ID
    this.axiosInstance.interceptors.request.use(async (config) => {
      const token = await this.authClient.getAccessToken();
      config.headers.Authorization = `Bearer ${token}`;
      config.headers['Xero-tenant-id'] = this.tenantId;
      config.headers['Accept'] = 'application/json';
      return config;
    });

    // Add response interceptor for retry on 401 and rate limiting
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const config = error.config;
        if (!config) return Promise.reject(error);

        // Use a type assertion via unknown to add custom property
        const configWithRetry = config as unknown as { _retry?: boolean };

        // Handle 401 - token expired
        if (error.response?.status === 401 && !configWithRetry._retry) {
          configWithRetry._retry = true;
          this.authClient.clearCache();
          const token = await this.authClient.getAccessToken();
          config.headers.Authorization = `Bearer ${token}`;
          return this.axiosInstance.request(config);
        }

        // Handle 429 - rate limiting
        if (error.response?.status === 429) {
          const retryAfter = parseInt(error.response.headers['retry-after'] || '60', 10);
          logger.warning(`Rate limited. Waiting ${retryAfter} seconds...`);
          await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
          return this.axiosInstance.request(config);
        }

        return Promise.reject(error);
      }
    );
  }

  /**
   * Get the current refresh token from the auth client
   */
  getCurrentRefreshToken(): string {
    return this.authClient.getCurrentRefreshToken();
  }

  /**
   * Profit and Loss Report
   */
  async getProfitAndLoss(
    fromDate: string,
    toDate: string,
    options: {
      periods?: number;
      timeframe?: 'MONTH' | 'QUARTER' | 'YEAR';
      standardLayout?: boolean;
    } = {}
  ): Promise<XeroReport> {
    logger.info('Fetching Profit and Loss report', { fromDate, toDate });

    try {
      const params: Record<string, string | number | boolean> = {
        fromDate,
        toDate,
      };

      if (options.periods) params.periods = options.periods;
      if (options.timeframe) params.timeframe = options.timeframe;
      if (options.standardLayout !== undefined) params.standardLayout = options.standardLayout;

      const response = await this.axiosInstance.get<XeroReportsResponse>(
        '/Reports/ProfitAndLoss',
        { params }
      );

      return response.data.Reports[0];
    } catch (error) {
      this.handleApiError(error, 'ProfitAndLoss');
      throw error;
    }
  }

  /**
   * Balance Sheet Report
   */
  async getBalanceSheet(date: string): Promise<XeroReport> {
    logger.info('Fetching Balance Sheet report', { date });

    try {
      const response = await this.axiosInstance.get<XeroReportsResponse>(
        '/Reports/BalanceSheet',
        { params: { date } }
      );

      return response.data.Reports[0];
    } catch (error) {
      this.handleApiError(error, 'BalanceSheet');
      throw error;
    }
  }

  /**
   * Bank Summary Report
   */
  async getBankSummary(fromDate: string, toDate: string): Promise<XeroReport> {
    logger.info('Fetching Bank Summary report', { fromDate, toDate });

    try {
      const response = await this.axiosInstance.get<XeroReportsResponse>(
        '/Reports/BankSummary',
        { params: { fromDate, toDate } }
      );

      return response.data.Reports[0];
    } catch (error) {
      this.handleApiError(error, 'BankSummary');
      throw error;
    }
  }

  /**
   * Aged Receivables by Contact Report
   */
  async getAgedReceivables(date: string): Promise<XeroReport> {
    logger.info('Fetching Aged Receivables report', { date });

    try {
      const response = await this.axiosInstance.get<XeroReportsResponse>(
        '/Reports/AgedReceivablesByContact',
        { params: { date } }
      );

      return response.data.Reports[0];
    } catch (error) {
      this.handleApiError(error, 'AgedReceivablesByContact');
      throw error;
    }
  }

  /**
   * Aged Payables by Contact Report
   */
  async getAgedPayables(date: string): Promise<XeroReport> {
    logger.info('Fetching Aged Payables report', { date });

    try {
      const response = await this.axiosInstance.get<XeroReportsResponse>(
        '/Reports/AgedPayablesByContact',
        { params: { date } }
      );

      return response.data.Reports[0];
    } catch (error) {
      this.handleApiError(error, 'AgedPayablesByContact');
      throw error;
    }
  }

  /**
   * Executive Summary Report
   */
  async getExecutiveSummary(date: string): Promise<XeroReport> {
    logger.info('Fetching Executive Summary report', { date });

    try {
      const response = await this.axiosInstance.get<XeroReportsResponse>(
        '/Reports/ExecutiveSummary',
        { params: { date } }
      );

      return response.data.Reports[0];
    } catch (error) {
      this.handleApiError(error, 'ExecutiveSummary');
      throw error;
    }
  }

  /**
   * Fetch a report by type
   */
  async getReport(
    reportType: ReportType,
    fromDate: string,
    toDate: string
  ): Promise<XeroReport> {
    switch (reportType) {
      case 'ProfitAndLoss':
        return this.getProfitAndLoss(fromDate, toDate);
      case 'BalanceSheet':
        return this.getBalanceSheet(toDate);
      case 'BankSummary':
        return this.getBankSummary(fromDate, toDate);
      case 'AgedReceivablesByContact':
        return this.getAgedReceivables(toDate);
      case 'AgedPayablesByContact':
        return this.getAgedPayables(toDate);
      case 'ExecutiveSummary':
        return this.getExecutiveSummary(toDate);
      default:
        throw new Error(`Unknown report type: ${reportType}`);
    }
  }

  /**
   * Handle API errors with specific messages
   */
  private handleApiError(error: unknown, reportType: string): void {
    if (axios.isAxiosError(error)) {
      const errorDetails = {
        reportType,
        status: error.response?.status,
        statusText: error.response?.statusText,
        message: error.response?.data?.Message || error.message,
      };
      logger.error(`Failed to fetch ${reportType} report`, errorDetails);

      if (error.response?.status === 404) {
        logger.error('Report endpoint not found. Check API version and endpoint.');
      } else if (error.response?.status === 401) {
        logger.error('Authentication failed. Check Xero OAuth credentials.');
      } else if (error.response?.status === 403) {
        logger.error('Permission denied. Check Xero app scopes include: accounting.reports.read');
      }
    }
  }
}
