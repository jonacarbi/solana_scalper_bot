// Time utility functions for Suriname timezone (UTC-3)

/**
 * Get current time in Suriname timezone (UTC-3)
 * @returns Formatted Suriname time string
 */
export function getSurinameTime(): string {
  const now = new Date();
  const surinameTime = new Date(now.getTime() - (3 * 60 * 60 * 1000)); // UTC-3
  return surinameTime.toISOString().replace('T', ' ').replace('Z', '');
}

/**
 * Get current time in Suriname timezone with custom format
 * @param format - Time format ('iso', 'local', 'readable')
 * @returns Formatted time string
 */
export function getSurinameTimeFormatted(format: 'iso' | 'local' | 'readable' = 'readable'): string {
  const now = new Date();
  const surinameTime = new Date(now.getTime() - (3 * 60 * 60 * 1000)); // UTC-3
  
  switch (format) {
    case 'iso':
      return surinameTime.toISOString();
    case 'local':
      return surinameTime.toLocaleString('en-US', { timeZone: 'America/Paramaribo' });
    case 'readable':
    default:
      return surinameTime.toISOString().replace('T', ' ').replace('Z', '');
  }
}
