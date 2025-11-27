/**
 * Utility functions for sanitizing strings
 */

/**
 * Sanitize report name for use in filenames
 * - Converts to lowercase
 * - Replaces spaces with hyphens
 * - Removes special characters
 */
export function sanitizeReportName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '') // Remove special chars except spaces and hyphens
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single
    .replace(/^-+|-+$/g, ''); // Remove leading/trailing hyphens
}

/**
 * Format date for filename (YYYY-MM-DD)
 */
export function formatDateForFilename(date: string | Date): string {
  if (typeof date === 'string') {
    // Already in YYYY-MM-DD format
    return date;
  }
  return date.toISOString().split('T')[0];
}

/**
 * Create report filename
 * Format: {ReportId}-{fromDate}-{toDate}.{ext}
 */
export function createReportFilename(
  reportId: string,
  fromDate: string,
  toDate: string,
  extension: 'json' | 'md'
): string {
  return `${reportId}-${fromDate}-${toDate}.${extension}`;
}
