/**
 * Kai Memory System V5 - Short-term Memory Operations
 * CRUD operations for temporary memories with expiration
 */

import { query, queryOne, queryAll } from '../database/postgres.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { NotFoundError, DatabaseError } from '../utils/errors.js';

/**
 * Get all active short-term memories (not expired)
 */
export async function getAll() {
  try {
    const result = await queryAll(`
      SELECT key, value, importance, memory_strength,
             COALESCE(memory_type, 'personal') as memory_type,
             access_count, last_accessed::text, 
             created_at::text, expires_at::text
      FROM kai_short_term_memories
      WHERE expires_at > NOW()
      ORDER BY importance DESC, memory_strength DESC
    `);
    
    return result.map(row => ({
      key: row.key,
      value: row.value,
      importance: row.importance,
      strength: row.memory_strength,
      memoryType: row.memory_type,
      accessCount: row.access_count,
      lastAccessed: row.last_accessed,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    }));
  } catch (error) {
    logger.error('Failed to get short-term memories:', error.message);
    throw new DatabaseError('Failed to retrieve short-term memories', error);
  }
}

/**
 * Get a single short-term memory by key
 */
export async function getByKey(key) {
  try {
    // Update access stats
    const row = await queryOne(`
      UPDATE kai_short_term_memories
      SET access_count = access_count + 1, last_accessed = CURRENT_TIMESTAMP
      WHERE key = $1 AND expires_at > NOW()
      RETURNING key, value, importance, memory_strength,
                COALESCE(memory_type, 'personal') as memory_type,
                access_count, last_accessed::text, expires_at::text
    `, [key]);
    
    if (!row) {
      return null;
    }
    
    return {
      key: row.key,
      value: row.value,
      importance: row.importance,
      strength: row.memory_strength,
      memoryType: row.memory_type,
      accessCount: row.access_count,
      lastAccessed: row.last_accessed,
      expiresAt: row.expires_at,
    };
  } catch (error) {
    logger.error(`Failed to get short-term memory "${key}":`, error.message);
    throw new DatabaseError(`Failed to retrieve short-term memory "${key}"`, error);
  }
}

/**
 * Save a new short-term memory
 * Note: Short-term memories don't use upsert - each save creates a new memory
 */
export async function save(key, value, expiresInDays = 7, memoryType = 'personal', emotion = null, emotionalIntensity = 0.5) {
  try {
    const importance = config.memory.defaults.shortTermImportance;
    
    const result = await queryOne(`
      INSERT INTO kai_short_term_memories 
        (key, value, importance, memory_strength, memory_type, expires_at, access_count, last_accessed, emotion, emotional_intensity)
      VALUES ($1, $2::jsonb, $3::integer, $3::real, $4, NOW() + INTERVAL '1 day' * $5::integer, 1, CURRENT_TIMESTAMP, $6, $7)
      RETURNING id, key, value, importance, memory_type, expires_at::text, emotion, emotional_intensity
    `, [key, JSON.stringify(value), importance, memoryType, expiresInDays, emotion, emotionalIntensity]);
    
    logger.debug(`Short-term memory saved: ${key} (expires in ${expiresInDays} days)`);
    
    return {
      id: result.id,
      key: result.key,
      value: result.value,
      importance: result.importance,
      memoryType: result.memory_type,
      expiresAt: result.expires_at,
      emotion: result.emotion,
      emotionalIntensity: result.emotional_intensity,
    };
  } catch (error) {
    logger.error(`Failed to save short-term memory "${key}":`, error.message);
    throw new DatabaseError(`Failed to save short-term memory "${key}"`, error);
  }
}

/**
 * Delete a short-term memory by key
 */
export async function remove(key) {
  try {
    const result = await queryOne(`
      DELETE FROM kai_short_term_memories 
      WHERE key = $1
      RETURNING key, value
    `, [key]);

    if (!result) {
      throw new NotFoundError('short-term', key);
    }

    logger.debug(`Short-term memory deleted: ${key}`);
    
    return {
      key: result.key,
      value: result.value,
    };
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    logger.error(`Failed to delete short-term memory "${key}":`, error.message);
    throw new DatabaseError(`Failed to delete short-term memory "${key}"`, error);
  }
}

/**
 * Cleanup expired memories
 */
export async function cleanupExpired() {
  try {
    const result = await query(`
      DELETE FROM kai_short_term_memories 
      WHERE expires_at <= NOW()
    `);

    const count = result.rowCount;
    logger.info(`Cleaned up ${count} expired short-term memories`);
    
    return {
      deletedCount: count,
    };
  } catch (error) {
    logger.error('Failed to cleanup expired memories:', error.message);
    throw new DatabaseError('Failed to cleanup expired memories', error);
  }
}

/**
 * Apply importance decay based on age
 */
export async function applyDecay(decayRate = null) {
  try {
    const rate = decayRate || config.memory.decay.rate;
    const minStrength = config.memory.decay.minStrength;

    const result = await queryAll(`
      UPDATE kai_short_term_memories
      SET
        memory_strength = GREATEST($2, memory_strength - ($1 * EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400)),
        importance = GREATEST(1, FLOOR(memory_strength - ($1 * EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400)))
      WHERE expires_at > NOW()
      RETURNING key, memory_strength, importance
    `, [rate, minStrength]);

    logger.info(`Applied decay to ${result.length} short-term memories`);
    
    return {
      updatedCount: result.length,
      memories: result.map(row => ({
        key: row.key,
        strength: row.memory_strength,
        importance: row.importance,
      })),
    };
  } catch (error) {
    logger.error('Failed to apply importance decay:', error.message);
    throw new DatabaseError('Failed to apply importance decay', error);
  }
}

/**
 * Search short-term memories
 */
export async function search(keyword, memoryType = null) {
  try {
    const searchPattern = `%${keyword}%`;
    let sql = `
      SELECT key, value, importance, memory_strength,
             COALESCE(memory_type, 'personal') as memory_type,
             access_count, expires_at::text
      FROM kai_short_term_memories
      WHERE (key ILIKE $1 OR value::text ILIKE $1) AND expires_at > NOW()
    `;
    const params = [searchPattern];

    if (memoryType) {
      sql += ' AND memory_type = $2';
      params.push(memoryType);
    }

    sql += ' ORDER BY importance DESC, memory_strength DESC';

    const result = await queryAll(sql, params);
    
    return result.map(row => ({
      key: row.key,
      value: row.value,
      importance: row.importance,
      strength: row.memory_strength,
      memoryType: row.memory_type,
      accessCount: row.access_count,
      expiresAt: row.expires_at,
    }));
  } catch (error) {
    logger.error('Failed to search short-term memories:', error.message);
    throw new DatabaseError('Failed to search short-term memories', error);
  }
}

/**
 * Get short-term memory statistics
 */
export async function getStats() {
  try {
    const result = await queryOne(`
      SELECT
        COUNT(*) as total,
        AVG(importance)::numeric(10,2) as avg_importance,
        AVG(memory_strength)::numeric(10,2) as avg_strength,
        AVG(access_count)::numeric(10,1) as avg_access
      FROM kai_short_term_memories
      WHERE expires_at > NOW()
    `);

    const expiringSoon = await queryOne(`
      SELECT COUNT(*) as count
      FROM kai_short_term_memories
      WHERE expires_at > NOW() AND expires_at <= NOW() + INTERVAL '7 days'
    `);

    const byType = await queryAll(`
      SELECT 
        COALESCE(memory_type, 'personal') as memory_type,
        COUNT(*) as count,
        AVG(importance)::numeric(10,2) as avg_importance,
        AVG(memory_strength)::numeric(10,2) as avg_strength
      FROM kai_short_term_memories
      WHERE expires_at > NOW()
      GROUP BY memory_type
    `);

    return {
      total: parseInt(result.total || 0),
      avgImportance: parseFloat(result.avg_importance || 0),
      avgStrength: parseFloat(result.avg_strength || 0),
      avgAccess: parseFloat(result.avg_access || 0),
      expiringSoon: parseInt(expiringSoon.count || 0),
      byType: byType.reduce((acc, row) => {
        acc[row.memory_type] = {
          count: parseInt(row.count),
          avgImportance: parseFloat(row.avg_importance),
          avgStrength: parseFloat(row.avg_strength),
        };
        return acc;
      }, {}),
    };
  } catch (error) {
    logger.error('Failed to get short-term memory stats:', error.message);
    throw new DatabaseError('Failed to get short-term memory statistics', error);
  }
}

/**
 * Extend expiration for a memory
 */
export async function extendExpiration(key, additionalDays) {
  try {
    const result = await queryOne(`
      UPDATE kai_short_term_memories
      SET expires_at = expires_at + INTERVAL '1 day' * $2
      WHERE key = $1 AND expires_at > NOW()
      RETURNING key, expires_at::text
    `, [key, additionalDays]);

    if (!result) {
      throw new NotFoundError('short-term', key);
    }

    logger.debug(`Extended expiration for ${key} by ${additionalDays} days`);
    
    return {
      key: result.key,
      newExpiresAt: result.expires_at,
    };
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    logger.error(`Failed to extend expiration for "${key}":`, error.message);
    throw new DatabaseError(`Failed to extend expiration for "${key}"`, error);
  }
}

export default {
  getAll,
  getByKey,
  save,
  remove,
  cleanupExpired,
  applyDecay,
  search,
  getStats,
  extendExpiration,
};
