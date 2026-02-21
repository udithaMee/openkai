/**
 * Kai Memory System V5 - Memory Reinforcement
 * Strengthens memories when accessed, applies decay
 */

import { getPool } from '../database/postgres.js';
import { logger } from '../utils/logger.js';

const pool = getPool();

/**
 * Reinforce a memory (boost importance/strength when accessed)
 */
export async function reinforceMemory(memoryType, key, boost = 0.1) {
  const tableMap = {
    'core': 'kai_core_memories',
    'long_term': 'kai_long_term_memories',
    'short_term': 'kai_short_term_memories'
  };

  const table = tableMap[memoryType];
  if (!table) {
    throw new Error(`Invalid memory type: ${memoryType}`);
  }

  // Different reinforcement strategy per type
  let query;
  if (memoryType === 'core' || memoryType === 'long_term') {
    query = `
      UPDATE ${table} SET
        access_count = access_count + 1,
        last_accessed = CURRENT_TIMESTAMP,
        reinforcement_score = LEAST(reinforcement_score + $2, 10.0)
      WHERE key = $1
      RETURNING *
    `;
  } else {
    // Short-term just tracks access
    query = `
      UPDATE ${table} SET
        access_count = access_count + 1,
        last_accessed = CURRENT_TIMESTAMP
      WHERE key = $1
      RETURNING *
    `;
  }

  try {
    const result = await pool.query(query, [key, boost]);
    if (result.rows.length > 0) {
      logger.debug(`Memory reinforced: ${memoryType}/${key}`);

      // Log access
      await logMemoryAccess(memoryType, key, 'reinforce');
    }
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to reinforce memory:', error);
    throw error;
  }
}

/**
 * Apply decay to reinforcement scores (run periodically)
 */
export async function applyReinforcementDecay(decayRate = 0.05) {
  const queries = [
    `UPDATE kai_core_memories SET
      reinforcement_score = GREATEST(reinforcement_score - $1, 1.0)
     WHERE last_accessed < CURRENT_TIMESTAMP - INTERVAL '7 days'`,
    `UPDATE kai_long_term_memories SET
      reinforcement_score = GREATEST(reinforcement_score - $1, 0.1)
     WHERE last_accessed < CURRENT_TIMESTAMP - INTERVAL '7 days'`
  ];

  try {
    let totalUpdated = 0;
    for (const query of queries) {
      const result = await pool.query(query, [decayRate]);
      totalUpdated += result.rowCount;
    }

    logger.info(`Reinforcement decay applied: ${totalUpdated} memories affected`);
    return { updated: totalUpdated, decayRate };
  } catch (error) {
    logger.error('Failed to apply reinforcement decay:', error);
    throw error;
  }
}

/**
 * Get most accessed memories
 */
export async function getMostAccessedMemories(limit = 10) {
  const query = `
    SELECT 'core' as type, key, value, importance, access_count, last_accessed, reinforcement_score
    FROM kai_core_memories
    WHERE access_count > 0
    UNION ALL
    SELECT 'long_term' as type, key, value, importance, access_count, last_accessed, reinforcement_score
    FROM kai_long_term_memories
    WHERE access_count > 0
    ORDER BY access_count DESC, reinforcement_score DESC
    LIMIT $1
  `;

  try {
    const result = await pool.query(query, [limit]);
    return result.rows;
  } catch (error) {
    logger.error('Failed to get most accessed memories:', error);
    throw error;
  }
}

/**
 * Get least accessed memories (candidates for cleanup)
 */
export async function getLeastAccessedMemories(limit = 10, minAge = 30) {
  const query = `
    SELECT 'long_term' as type, key, value, importance, access_count, last_accessed, reinforcement_score
    FROM kai_long_term_memories
    WHERE created_at < CURRENT_TIMESTAMP - ($2 || ' days')::INTERVAL
    AND (access_count = 0 OR access_count IS NULL)
    ORDER BY importance ASC, created_at ASC
    LIMIT $1
  `;

  try {
    const result = await pool.query(query, [limit, minAge]);
    return result.rows;
  } catch (error) {
    logger.error('Failed to get least accessed memories:', error);
    throw error;
  }
}

/**
 * Log memory access for analytics
 */
export async function logMemoryAccess(memoryType, memoryKey, accessType, context = null) {
  const query = `
    INSERT INTO kai_memory_access_log (memory_type, memory_key, access_type, context)
    VALUES ($1, $2, $3, $4)
  `;

  try {
    await pool.query(query, [memoryType, memoryKey, accessType, context]);
  } catch (error) {
    // Don't throw - logging failures shouldn't break main operations
    logger.warn('Failed to log memory access:', error.message);
  }
}

/**
 * Get memory access statistics
 */
export async function getAccessStatistics(days = 7) {
  const query = `
    SELECT
      memory_type,
      access_type,
      COUNT(*) as count,
      COUNT(DISTINCT memory_key) as unique_memories
    FROM kai_memory_access_log
    WHERE accessed_at >= CURRENT_TIMESTAMP - ($1 || ' days')::INTERVAL
    GROUP BY memory_type, access_type
    ORDER BY count DESC
  `;

  try {
    const result = await pool.query(query, [days]);
    return result.rows;
  } catch (error) {
    logger.error('Failed to get access statistics:', error);
    throw error;
  }
}
