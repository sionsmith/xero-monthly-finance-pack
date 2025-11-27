/**
 * Xero OAuth 2.0 authentication with refresh token rotation
 *
 * IMPORTANT: Xero refresh tokens are single-use!
 * Each token refresh returns a new refresh token that must be persisted.
 */

import axios from 'axios';
import { logger } from '../utils/logger.js';
import type { XeroConfig, XeroTokenResponse } from '../types/index.js';

interface TokenCache {
  accessToken: string;
  expiresAt: number;
}

export class XeroAuthClient {
  private config: XeroConfig;
  private tokenCache: TokenCache | null = null;
  private currentRefreshToken: string;
  private onRefreshTokenUpdate?: (newToken: string) => void;

  constructor(
    config: XeroConfig,
    onRefreshTokenUpdate?: (newToken: string) => void
  ) {
    this.config = config;
    this.currentRefreshToken = config.refreshToken;
    this.onRefreshTokenUpdate = onRefreshTokenUpdate;
  }

  /**
   * Get a valid access token (from cache or by refreshing)
   */
  async getAccessToken(): Promise<string> {
    // Check if we have a valid cached token
    if (this.tokenCache && Date.now() < this.tokenCache.expiresAt) {
      logger.debug('Using cached access token');
      return this.tokenCache.accessToken;
    }

    logger.debug('Refreshing access token');
    const tokenResponse = await this.refreshAccessToken();

    // Cache the token (subtract 60 seconds for safety margin)
    this.tokenCache = {
      accessToken: tokenResponse.access_token,
      expiresAt: Date.now() + (tokenResponse.expires_in - 60) * 1000,
    };

    return tokenResponse.access_token;
  }

  /**
   * Refresh the access token using the current refresh token
   * IMPORTANT: This updates the refresh token as Xero tokens are single-use
   */
  private async refreshAccessToken(): Promise<XeroTokenResponse> {
    const url = 'https://identity.xero.com/connect/token';

    const auth = Buffer.from(
      `${this.config.clientId}:${this.config.clientSecret}`
    ).toString('base64');

    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: this.currentRefreshToken,
    });

    try {
      const response = await axios.post<XeroTokenResponse>(url, params.toString(), {
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });

      // Update the refresh token (Xero tokens are single-use!)
      if (response.data.refresh_token) {
        this.currentRefreshToken = response.data.refresh_token;
        logger.info('Refresh token rotated successfully');

        // Notify callback to persist the new token
        if (this.onRefreshTokenUpdate) {
          this.onRefreshTokenUpdate(response.data.refresh_token);
        }
      }

      logger.info('Successfully obtained access token');
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const errorData = {
          status: error.response?.status,
          error: error.response?.data?.error,
          errorDescription: error.response?.data?.error_description,
        };
        logger.error('Failed to refresh Xero token', errorData);

        if (error.response?.status === 400) {
          throw new Error(
            'Xero token refresh failed. The refresh token may be expired or already used. ' +
            'Please generate a new refresh token.'
          );
        }
      }
      throw new Error('Failed to authenticate with Xero API');
    }
  }

  /**
   * Get the current refresh token (for persisting to state)
   */
  getCurrentRefreshToken(): string {
    return this.currentRefreshToken;
  }

  /**
   * Clear cached token (useful for error recovery)
   */
  clearCache(): void {
    this.tokenCache = null;
  }
}
