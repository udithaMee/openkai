/**
 * Kai Memory System V5 - Core Memory Operations
 * CRUD operations for permanent core memories
 */

import { query, queryOne, queryAll } from '../database/postgres.js';
import { logger } from '../utils/logger.js';
import { NotFoundError, DatabaseError } from '../utils/errors.js';

/**
 * Get all core memories
 */
export async function getAll() {
  try {
    const result = await queryAll(`
      SELECT key, value, importance, 
             COALESCE(memory_type, 'personal') as memory_type,
             access_count, last_accessed::text, created_at::text, updated_at::text
      FROM kai_core_memories
      ORDER BY importance DESC, last_accessed DESC
    `);
    
    return result.map(row => ({
      key: row.key,
      value: row.value,
      importance: row.importance,
      memoryType: row.memory_type,
      accessCount: row.access_count,
      lastAccessed: row.last_accessed,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  } catch (error) {
    logger.error('Failed to get core memories:', error.message);
    throw new DatabaseError('Failed to retrieve core memories', error);
  }
}

/**
 * Get a single core memory by key
 */
export async function getByKey(key) {
  try {
    // Update access stats
    const row = await queryOne(`
      UPDATE kai_core_memories
      SET access_count = access_count + 1, last_accessed = CURRENT_TIMESTAMP
      WHERE key = $1
      RETURNING key, value, importance, 
                COALESCE(memory_type, 'personal') as memory_type,
                access_count, last_accessed::text
    `, [key]);
    
    if (!row) {
      return null;
    }
    
    return {
      key: row.key,
      value: row.value,
      importance: row.importance,
      memoryType: row.memory_type,
      accessCount: row.access_count,
      lastAccessed: row.last_accessed,
    };
  } catch (error) {
    logger.error(`Failed to get core memory "${key}":`, error.message);
    throw new DatabaseError(`Failed to retrieve core memory "${key}"`, error);
  }
}

/**
 * Save or update a core memory
 */
export async function save(key, value, memoryType = 'personal') {
  try {
    const result = await queryOne(`
      INSERT INTO kai_core_memories (key, value, memory_type, updated_at, access_count, last_accessed)
      VALUES ($1, $2, $3, CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP)
      ON CONFLICT (key) DO UPDATE SET
        value = $2, 
        memory_type = $3, 
        updated_at = CURRENT_TIMESTAMP,
        access_count = kai_core_memories.access_count + 1,
        last_accessed = CURRENT_TIMESTAMP
      RETURNING id, key, value, memory_type
    `, [key, JSON.stringify(value), memoryType]);
    
    logger.debug(`Core memory saved: ${key}`);
    
    return {
      id: result.id,
      key: result.key,
      value: result.value,
      memoryType: result.memory_type,
    };
  } catch (error) {
    logger.error(`Failed to save core memory "${key}":`, error.message);
    throw new DatabaseError(`Failed to save core memory "${key}"`, error);
  }
}

/**
 * Update an existing core memory
 */
export async function update(key, value, memoryType = null) {
  try {
    const updates = ['value = $2', 'updated_at = CURRENT_TIMESTAMP'];
    const params = [key, JSON.stringify(value)];
    let paramIndex = 3;

    if (memoryType) {
      updates.push(`memory_type = $${paramIndex}`);
      params.push(memoryType);
      paramIndex++;
    }

    const result = await queryOne(`
      UPDATE kai_core_memories 
      SET ${updates.join(', ')}
      WHERE key = $1
      RETURNING id, key, value, memory_type
    `, params);

    if (!result) {
      throw new NotFoundError('core', key);
    }

    logger.debug(`Core memory updated: ${key}`);
    
    return {
      id: result.id,
      key: result.key,
      value: result.value,
      memoryType: result.memory_type,
    };
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    logger.error(`Failed to update core memory "${key}":`, error.message);
    throw new DatabaseError(`Failed to update core memory "${key}"`, error);
  }
}

/**
 * Delete a core memory
 */
export async function remove(key) {
  try {
    const result = await queryOne(`
      DELETE FROM kai_core_memories 
      WHERE key = $1
      RETURNING key, value
    `, [key]);

    if (!result) {
      throw new NotFoundError('core', key);
    }

    logger.debug(`Core memory deleted: ${key}`);
    
    return {
      key: result.key,
      value: result.value,
    };
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    logger.error(`Failed to delete core memory "${key}":`, error.message);
    throw new DatabaseError(`Failed to delete core memory "${key}"`, error);
  }
}

/**
 * Search core memories
 */
export async function search(keyword, memoryType = null) {
  try {
    const searchPattern = `%${keyword}%`;
    let sql = `
      SELECT key, value, importance, 
             COALESCE(memory_type, 'personal') as memory_type,
             access_count
      FROM kai_core_memories
      WHERE (key ILIKE $1 OR value::text ILIKE $1)
    `;
    const params = [searchPattern];

    if (memoryType) {
      sql += ' AND memory_type = $2';
      params.push(memoryType);
    }

    sql += ' ORDER BY importance DESC, access_count DESC';

    const result = await queryAll(sql, params);
    
    return result.map(row => ({
      key: row.key,
      value: row.value,
      importance: row.importance,
      memoryType: row.memory_type,
      accessCount: row.access_count,
    }));
  } catch (error) {
    logger.error('Failed to search core memories:', error.message);
    throw new DatabaseError('Failed to search core memories', error);
  }
}

/**
 * Get core memory statistics
 */
export async function getStats() {
  try {
    const result = await queryOne(`
      SELECT
        COUNT(*) as total,
        AVG(importance)::numeric(10,2) as avg_importance,
        AVG(access_count)::numeric(10,1) as avg_access,
        MAX(last_accessed) as most_recent
      FROM kai_core_memories
    `);

    const byType = await queryAll(`
      SELECT 
        COALESCE(memory_type, 'personal') as memory_type,
        COUNT(*) as count,
        AVG(importance)::numeric(10,2) as avg_importance
      FROM kai_core_memories
      GROUP BY memory_type
    `);

    return {
      total: parseInt(result.total || 0),
      avgImportance: parseFloat(result.avg_importance || 0),
      avgAccess: parseFloat(result.avg_access || 0),
      mostRecent: result.most_recent,
      byType: byType.reduce((acc, row) => {
        acc[row.memory_type] = {
          count: parseInt(row.count),
          avgImportance: parseFloat(row.avg_importance),
        };
        return acc;
      }, {}),
    };
  } catch (error) {
    logger.error('Failed to get core memory stats:', error.message);
    throw new DatabaseError('Failed to get core memory statistics', error);
  }
}

export default {
  getAll,
  getByKey,
  save,
  update,
  remove,
  search,
  getStats,
};
