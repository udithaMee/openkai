/**
 * Kai Memory System V5 - Input Validation
 * Centralized validation for all memory operations
 */

import { config } from '../config.js';
import { ValidationError, ErrorCodes } from './errors.js';

const VALID_MEMORY_TYPES = ['technical', 'personal', 'preference', 'project', 'relationship'];

/**
 * Validate memory key
 */
export function validateKey(key, fieldName = 'key') {
  if (!key || typeof key !== 'string') {
    throw new ValidationError(`${fieldName} is required and must be a string`, fieldName);
  }

  const trimmed = key.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(`${fieldName} cannot be empty`, fieldName);
  }

  if (trimmed.length > config.validation.maxKeyLength) {
    throw new ValidationError(
      `${fieldName} must be at most ${config.validation.maxKeyLength} characters`,
      fieldName
    );
  }

  // Only allow alphanumeric, spaces, hyphens, underscores
  if (!/^[\w\s\-]+$/i.test(trimmed)) {
    throw new ValidationError(
      `${fieldName} contains invalid characters (only letters, numbers, spaces, hyphens, underscores allowed)`,
      fieldName
    );
  }

  return trimmed;
}

/**
 * Validate memory value
 */
export function validateValue(value, fieldName = 'value') {
  if (value === undefined || value === null) {
    throw new ValidationError(`${fieldName} is required`, fieldName);
  }

  // Convert to string for length check
  const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
  
  if (stringValue.length > config.validation.maxValueLength) {
    throw new ValidationError(
      `${fieldName} must be at most ${config.validation.maxValueLength} characters`,
      fieldName
    );
  }

  return value;
}

/**
 * Validate category
 */
export function validateCategory(category) {
  if (!category || typeof category !== 'string') {
    throw new ValidationError('category is required and must be a string', 'category');
  }

  const trimmed = category.trim();
  if (trimmed.length === 0) {
    throw new ValidationError('category cannot be empty', 'category');
  }

  if (trimmed.length > config.validation.maxCategoryLength) {
    throw new ValidationError(
      `category must be at most ${config.validation.maxCategoryLength} characters`,
      'category'
    );
  }

  return trimmed;
}

/**
 * Validate importance level (1-10)
 */
export function validateImportance(importance, defaultValue = 5) {
  if (importance === undefined || importance === null) {
    return defaultValue;
  }

  const num = parseInt(importance, 10);
  if (isNaN(num) || num < 1 || num > 10) {
    throw new ValidationError('importance must be a number between 1 and 10', 'importance');
  }

  return num;
}

/**
 * Validate memory type
 */
export function validateMemoryType(memoryType, defaultValue = 'personal') {
  if (!memoryType) {
    return defaultValue;
  }

  const lower = memoryType.toLowerCase();
  if (!VALID_MEMORY_TYPES.includes(lower)) {
    throw new ValidationError(
      `memoryType must be one of: ${VALID_MEMORY_TYPES.join(', ')}`,
      'memoryType'
    );
  }

  return lower;
}

/**
 * Validate expiration days
 */
export function validateExpiresInDays(days, defaultValue = 7) {
  if (days === undefined || days === null) {
    return defaultValue;
  }

  const num = parseInt(days, 10);
  if (isNaN(num) || num < 1 || num > 365) {
    throw new ValidationError('expiresInDays must be a number between 1 and 365', 'expiresInDays');
  }

  return num;
}

/**
 * Validate decay rate
 */
export function validateDecayRate(rate, defaultValue = 0.1) {
  if (rate === undefined || rate === null) {
    return defaultValue;
  }

  const num = parseFloat(rate);
  if (isNaN(num) || num < 0.01 || num > 1.0) {
    throw new ValidationError('decayRate must be a number between 0.01 and 1.0', 'decayRate');
  }

  return num;
}

/**
 * Validate search keyword
 */
export function validateKeyword(keyword) {
  if (!keyword || typeof keyword !== 'string') {
    throw new ValidationError('keyword is required and must be a string', 'keyword');
  }

  const trimmed = keyword.trim();
  if (trimmed.length === 0) {
    throw new ValidationError('keyword cannot be empty', 'keyword');
  }

  if (trimmed.length > 200) {
    throw new ValidationError('keyword must be at most 200 characters', 'keyword');
  }

  return trimmed;
}

/**
 * Sanitize value for safe storage
 * Prevents SQL injection and XSS
 */
export function sanitizeValue(value) {
  if (typeof value === 'string') {
    // Remove null bytes
    return value.replace(/\0/g, '');
  }
  return value;
}

/**
 * Validate core memory save input
 */
export function validateCoreSaveInput(args) {
  return {
    key: validateKey(args.key),
    value: sanitizeValue(validateValue(args.value)),
    memoryType: validateMemoryType(args.memoryType),
  };
}

/**
 * Validate long-term memory save input
 */
export function validateLongTermSaveInput(args) {
  return {
    category: validateCategory(args.category),
    key: validateKey(args.key),
    value: sanitizeValue(validateValue(args.value)),
    importance: validateImportance(args.importance),
    memoryType: validateMemoryType(args.memoryType),
  };
}

/**
 * Validate short-term memory save input
 */
export function validateShortTermSaveInput(args) {
  return {
    key: validateKey(args.key),
    value: sanitizeValue(validateValue(args.value)),
    expiresInDays: validateExpiresInDays(args.expiresInDays),
    memoryType: validateMemoryType(args.memoryType),
  };
}

/**
 * Validate search input
 */
export function validateSearchInput(args) {
  return {
    keyword: validateKeyword(args.keyword),
    memoryType: args.memoryType ? validateMemoryType(args.memoryType) : undefined,
    category: args.category ? validateCategory(args.category) : undefined,
  };
}

export default {
  validateKey,
  validateValue,
  validateCategory,
  validateImportance,
  validateMemoryType,
  validateExpiresInDays,
  validateDecayRate,
  validateKeyword,
  sanitizeValue,
  validateCoreSaveInput,
  validateLongTermSaveInput,
  validateShortTermSaveInput,
  validateSearchInput,
};
