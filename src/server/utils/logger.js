/**
 * Kai Memory System V5 - Logger Utility
 * Simple structured logging with levels and formatting
 */

import { config } from '../config.js';

const LOG_LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

/**
 * Get current log level from config
 */
function getCurrentLevel() {
  return LOG_LEVELS[config.logging?.level || 'info'] || LOG_LEVELS.info;
}

/**
 * Format log message
 */
function formatMessage(level, message, ...args) {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [${level.toUpperCase()}]`;
  
  if (config.logging?.format === 'json') {
    return JSON.stringify({
      timestamp,
      level,
      message,
      data: args.length > 0 ? args : undefined,
    });
  }
  
  return `${prefix} ${message}`;
}

/**
 * Log to stderr (MCP servers must use stderr for logs)
 */
function log(level, message, ...args) {
  if (LOG_LEVELS[level] >= getCurrentLevel()) {
    const formatted = formatMessage(level, message, ...args);
    console.error(formatted, ...args);
  }
}

/**
 * Logger instance with level methods
 */
export const logger = {
  debug: (message, ...args) => log('debug', message, ...args),
  info: (message, ...args) => log('info', message, ...args),
  warn: (message, ...args) => log('warn', message, ...args),
  error: (message, ...args) => log('error', message, ...args),
  
  // Alias for backward compatibility
  log: (message, ...args) => log('info', message, ...args),
};

export default logger;
