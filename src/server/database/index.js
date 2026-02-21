/**
 * Kai Memory System V5 - Database Index Module
 * Exports all database modules for easy importing
 */

import { config } from '../config.js';
import * as redisCache from './redis.js';
import * as sqliteCache from './sqlite-cache.js';

export * from './postgres.js';
export * as postgres from './postgres.js';
export * as redis from './redis.js';
export * as sqlite from './sqlite-cache.js';

/**
 * Auto-select cache backend based on configuration
 * Defaults to SQLite for better performance
 */
export const cache = config.cache?.backend === 'redis' ? redisCache : sqliteCache;
