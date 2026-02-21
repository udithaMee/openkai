/**
 * Kai Memory System V5 - Custom Error Classes
 * Structured error handling for the memory system
 */

import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';

/**
 * Base error for Kai Memory System
 */
export class KaiError extends Error {
  constructor(message, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'KaiError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }

  toMcpError() {
    return new McpError(ErrorCode.InternalError, this.message);
  }
}

/**
 * Database-related errors
 */
export class DatabaseError extends KaiError {
  constructor(message, details = null) {
    super(message, 'DATABASE_ERROR', details);
    this.name = 'DatabaseError';
  }
}

/**
 * Validation errors
 */
export class ValidationError extends KaiError {
  constructor(message, field = null, details = null) {
    super(message, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
    this.field = field;
  }

  toMcpError() {
    return new McpError(ErrorCode.InvalidParams, this.message);
  }
}

/**
 * Memory not found errors
 */
export class NotFoundError extends KaiError {
  constructor(memoryType, key, details = null) {
    super(`${memoryType} memory with key "${key}" not found`, 'NOT_FOUND', details);
    this.name = 'NotFoundError';
    this.memoryType = memoryType;
    this.key = key;
  }

  toMcpError() {
    return new McpError(ErrorCode.InvalidRequest, this.message);
  }
}

/**
 * Connection errors
 */
export class ConnectionError extends KaiError {
  constructor(service, message, details = null) {
    super(`${service} connection error: ${message}`, 'CONNECTION_ERROR', details);
    this.name = 'ConnectionError';
    this.service = service;
  }
}

/**
 * Configuration errors
 */
export class ConfigError extends KaiError {
  constructor(message, details = null) {
    super(message, 'CONFIG_ERROR', details);
    this.name = 'ConfigError';
  }
}

/**
 * Convert any error to MCP error
 */
export function toMcpError(error) {
  if (error instanceof McpError) {
    return error;
  }
  
  if (error instanceof KaiError) {
    return error.toMcpError();
  }
  
  // Generic error conversion
  return new McpError(ErrorCode.InternalError, error.message || 'Unknown error');
}

/**
 * Error code constants
 */
export const ErrorCodes = {
  // Database
  DB_CONNECTION_FAILED: 'DB_CONNECTION_FAILED',
  DB_QUERY_FAILED: 'DB_QUERY_FAILED',
  DB_TRANSACTION_FAILED: 'DB_TRANSACTION_FAILED',
  
  // Validation
  INVALID_KEY: 'INVALID_KEY',
  INVALID_VALUE: 'INVALID_VALUE',
  INVALID_CATEGORY: 'INVALID_CATEGORY',
  INVALID_IMPORTANCE: 'INVALID_IMPORTANCE',
  INVALID_MEMORY_TYPE: 'INVALID_MEMORY_TYPE',
  
  // Memory operations
  MEMORY_NOT_FOUND: 'MEMORY_NOT_FOUND',
  MEMORY_SAVE_FAILED: 'MEMORY_SAVE_FAILED',
  MEMORY_DELETE_FAILED: 'MEMORY_DELETE_FAILED',
  
  // Cache
  CACHE_ERROR: 'CACHE_ERROR',
  
  // Config
  CONFIG_INVALID: 'CONFIG_INVALID',
  CONFIG_MISSING: 'CONFIG_MISSING',
};

export default {
  KaiError,
  DatabaseError,
  ValidationError,
  NotFoundError,
  ConnectionError,
  ConfigError,
  toMcpError,
  ErrorCodes,
};
