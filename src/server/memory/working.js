/**
 * Kai Memory System V5 - Working Memory Module
 * Session-based scratchpad for temporary notes
 */

import { getPool } from '../database/postgres.js';
import { cache } from '../database/index.js';
import { logger } from '../utils/logger.js';

const pool = getPool();

// Default session ID when not provided
const DEFAULT_SESSION = 'default';

/**
 * Save to working memory (scratchpad)
 */
export async function saveToScratchpad({
  key,
  value,
  sessionId = DEFAULT_SESSION,
  context = 'general',
  expiresInHours = 24
}) {
  // Also save to SQLite cache for ultra-fast access
  const cacheKey = `working:${sessionId}:${key}`;
  await cache.set(cacheKey, value, expiresInHours * 3600);

  const query = `
    INSERT INTO kai_working_memory (session_id, key, value, context, expires_at)
    VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP + ($5 || ' hours')::INTERVAL)
    ON CONFLICT (session_id, key) DO UPDATE SET
      value = EXCLUDED.value,
      context = EXCLUDED.context,
      expires_at = EXCLUDED.expires_at,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `;

  try {
    const result = await pool.query(query, [sessionId, key, value, context, expiresInHours]);
    logger.info(`Working memory saved: ${key} (session: ${sessionId})`);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to save working memory:', error);
    throw error;
  }
}

/**
 * Get from working memory
 */
export async function getFromScratchpad(key, sessionId = DEFAULT_SESSION) {
  // Try cache first
  const cacheKey = `working:${sessionId}:${key}`;
  const cached = await cache.get(cacheKey);
  if (cached) {
    return { key, value: cached, source: 'cache' };
  }

  const query = `
    SELECT * FROM kai_working_memory
    WHERE session_id = $1 AND key = $2 AND expires_at > CURRENT_TIMESTAMP
  `;

  try {
    const result = await pool.query(query, [sessionId, key]);
    if (result.rows.length > 0) {
      // Refresh cache
      await cache.set(cacheKey, result.rows[0].value, 3600);
      return { ...result.rows[0], source: 'database' };
    }
    return null;
  } catch (error) {
    logger.error('Failed to get working memory:', error);
    throw error;
  }
}

/**
 * Get all working memory for a session
 */
export async function getSessionScratchpad(sessionId = DEFAULT_SESSION) {
  const query = `
    SELECT * FROM kai_working_memory
    WHERE session_id = $1 AND expires_at > CURRENT_TIMESTAMP
    ORDER BY updated_at DESC
  `;

  try {
    const result = await pool.query(query, [sessionId]);
    return result.rows;
  } catch (error) {
    logger.error('Failed to get session scratchpad:', error);
    throw error;
  }
}

/**
 * Clear working memory for a session
 */
export async function clearScratchpad(sessionId = DEFAULT_SESSION) {
  // Clear from cache
  const cachePattern = `working:${sessionId}:*`;
  await cache.delPattern(cachePattern);

  const query = `DELETE FROM kai_working_memory WHERE session_id = $1 RETURNING *`;

  try {
    const result = await pool.query(query, [sessionId]);
    logger.info(`Working memory cleared for session: ${sessionId} (${result.rowCount} items)`);
    return { cleared: result.rowCount };
  } catch (error) {
    logger.error('Failed to clear working memory:', error);
    throw error;
  }
}

/**
 * Delete specific working memory item
 */
export async function deleteFromScratchpad(key, sessionId = DEFAULT_SESSION) {
  const cacheKey = `working:${sessionId}:${key}`;
  await cache.del(cacheKey);

  const query = `DELETE FROM kai_working_memory WHERE session_id = $1 AND key = $2 RETURNING *`;

  try {
    const result = await pool.query(query, [sessionId, key]);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to delete working memory:', error);
    throw error;
  }
}

/**
 * Cleanup expired working memory
 */
export async function cleanupExpiredWorkingMemory() {
  const query = `DELETE FROM kai_working_memory WHERE expires_at <= CURRENT_TIMESTAMP RETURNING *`;

  try {
    const result = await pool.query(query);
    if (result.rowCount > 0) {
      logger.info(`Cleaned up ${result.rowCount} expired working memory items`);
    }
    return { cleaned: result.rowCount };
  } catch (error) {
    logger.error('Failed to cleanup working memory:', error);
    throw error;
  }
}
