/**
 * Kai Memory System V5 - Redis Cache Module
 * Optional Redis connection for caching (legacy fallback)
 */

import { createClient } from 'redis';
import { getRedisConfig, config } from '../config.js';
import { logger } from '../utils/logger.js';

// Singleton client instance
let client = null;
let isConnected = false;

/**
 * Initialize Redis connection
 */
export async function initializeRedis() {
  if (client && isConnected) {
    return client;
  }

  const redisConfig = getRedisConfig();
  
  try {
    client = createClient({
      url: redisConfig.url,
      password: redisConfig.password,
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > 3) {
            logger.warn('Redis reconnect failed, will operate without cache');
            return false; // Stop reconnecting
          }
          return Math.min(retries * 100, 3000);
        },
      },
    });

    client.on('error', (err) => {
      logger.warn('Redis error:', err.message);
      isConnected = false;
    });

    client.on('connect', () => {
      logger.debug('Redis connecting...');
    });

    client.on('ready', () => {
      logger.info('✅ Redis connected');
      isConnected = true;
    });

    client.on('end', () => {
      logger.debug('Redis connection ended');
      isConnected = false;
    });

    await client.connect();
    isConnected = true;
    
    return client;
  } catch (error) {
    if (config.redis.optional) {
      logger.warn(`Redis connection failed (optional mode): ${error.message}`);
      isConnected = false;
      return null;
    }
    throw error;
  }
}

/**
 * Get the Redis client (may be null if Redis is optional and unavailable)
 */
export function getClient() {
  return isConnected ? client : null;
}

/**
 * Check if Redis is available
 */
export function isAvailable() {
  return isConnected && client !== null;
}

/**
 * Get a value from cache
 */
export async function get(key) {
  if (!isAvailable()) return null;
  
  try {
    const value = await client.get(key);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    logger.warn(`Redis get error for ${key}:`, error.message);
    return null;
  }
}

/**
 * Set a value in cache with optional TTL
 */
export async function set(key, value, ttlSeconds = null) {
  if (!isAvailable()) return false;
  
  try {
    const serialized = JSON.stringify(value);
    if (ttlSeconds) {
      await client.setEx(key, ttlSeconds, serialized);
    } else {
      await client.set(key, serialized);
    }
    return true;
  } catch (error) {
    logger.warn(`Redis set error for ${key}:`, error.message);
    return false;
  }
}

/**
 * Delete a key from cache
 */
export async function del(key) {
  if (!isAvailable()) return false;
  
  try {
    await client.del(key);
    return true;
  } catch (error) {
    logger.warn(`Redis del error for ${key}:`, error.message);
    return false;
  }
}

/**
 * Delete all keys matching a pattern
 */
export async function delPattern(pattern) {
  if (!isAvailable()) return 0;
  
  try {
    const keys = await client.keys(pattern);
    if (keys.length > 0) {
      await client.del(keys);
    }
    return keys.length;
  } catch (error) {
    logger.warn(`Redis delPattern error for ${pattern}:`, error.message);
    return 0;
  }
}

/**
 * Get memory activation from cache
 */
export async function getActivation(memoryType, memoryId) {
  const key = `kai:activation:${memoryType}:${memoryId}`;
  return await get(key);
}

/**
 * Set memory activation in cache
 */
export async function setActivation(memoryType, memoryId, level, ttl = null) {
  const key = `kai:activation:${memoryType}:${memoryId}`;
  const ttlSeconds = ttl || config.redis.ttl.activation;
  return await set(key, { level, timestamp: Date.now() }, ttlSeconds);
}

/**
 * Invalidate memory cache
 */
export async function invalidateMemoryCache() {
  return await delPattern('kai:memory:*');
}

/**
 * Cache complete memory snapshot
 */
export async function cacheMemory(memory) {
  const key = 'kai:memory:complete';
  return await set(key, memory, config.redis.ttl.memory);
}

/**
 * Get cached memory snapshot
 */
export async function getCachedMemory() {
  return await get('kai:memory:complete');
}

/**
 * Check Redis connectivity
 */
export async function checkConnection() {
  if (!isAvailable()) {
    return {
      connected: false,
      optional: config.redis.optional,
      message: 'Redis not connected',
    };
  }
  
  try {
    const pong = await client.ping();
    const info = await client.info('server');
    const versionMatch = info.match(/redis_version:(\S+)/);
    
    return {
      connected: true,
      pong: pong === 'PONG',
      version: versionMatch ? versionMatch[1] : 'unknown',
    };
  } catch (error) {
    return {
      connected: false,
      error: error.message,
    };
  }
}

/**
 * Close Redis connection
 */
export async function closeRedis() {
  if (client) {
    try {
      await client.quit();
    } catch (error) {
      logger.warn('Error closing Redis:', error.message);
    }
    client = null;
    isConnected = false;
    logger.info('Redis connection closed');
  }
}

export default {
  initializeRedis,
  getClient,
  isAvailable,
  get,
  set,
  del,
  delPattern,
  getActivation,
  setActivation,
  invalidateMemoryCache,
  cacheMemory,
  getCachedMemory,
  checkConnection,
  closeRedis,
};
