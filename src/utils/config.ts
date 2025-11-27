/**
 * Configuration loader and validator
 */

import { z } from 'zod';
import type { Config } from '../types/index.js';

const ConfigSchema = z.object({
  xero: z.object({
    clientId: z.string().min(1, 'XERO_CLIENT_ID is required'),
    clientSecret: z.string().min(1, 'XERO_CLIENT_SECRET is required'),
    refreshToken: z.string().min(1, 'XERO_REFRESH_TOKEN is required'),
    tenantId: z.string().min(1, 'XERO_TENANT_ID is required'),
  }),
  workspaceDir: z.string().default(process.cwd()),
  outputDir: z.string().default('xero-reports'),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
});

/**
 * Load and validate configuration from environment variables
 */
export function loadConfig(): Config {
  const config: Config = {
    xero: {
      clientId: process.env.XERO_CLIENT_ID || '',
      clientSecret: process.env.XERO_CLIENT_SECRET || '',
      refreshToken: process.env.XERO_REFRESH_TOKEN || '',
      tenantId: process.env.XERO_TENANT_ID || '',
    },
    workspaceDir: process.env.WORKSPACE_DIR || process.cwd(),
    outputDir: process.env.OUTPUT_DIR || 'xero-reports',
    fromDate: process.env.FROM_DATE,
    toDate: process.env.TO_DATE,
  };

  try {
    return ConfigSchema.parse(config);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missingFields = error.errors.map((e) => e.path.join('.')).join(', ');
      throw new Error(`Configuration validation failed: ${missingFields}`);
    }
    throw error;
  }
}
