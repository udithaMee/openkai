/**
 * Kai Memory System V5 - Long-term Memory Operations
 * CRUD operations for categorized long-term memories
 */

import { query, queryOne, queryAll } from '../database/postgres.js';
import { logger } from '../utils/logger.js';
import { NotFoundError, DatabaseError } from '../utils/errors.js';

/**
 * Get all long-term memories
 */
export async function getAll() {
  try {
    const result = await queryAll(`
      SELECT category, key, value, importance, memory_strength,
             COALESCE(memory_type, 'personal') as memory_type,
             access_count, last_accessed::text, created_at::text, updated_at::text
      FROM kai_long_term_memories
      ORDER BY category, importance DESC, memory_strength DESC
    `);
    
    return result.map(row => ({
      category: row.category,
      key: row.key,
      value: row.value,
      importance: row.importance,
      strength: row.memory_strength,
      memoryType: row.memory_type,
      accessCount: row.access_count,
      lastAccessed: row.last_accessed,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  } catch (error) {
    logger.error('Failed to get long-term memories:', error.message);
    throw new DatabaseError('Failed to retrieve long-term memories', error);
  }
}

/**
 * Get long-term memories by category
 */
export async function getByCategory(category) {
  try {
    const result = await queryAll(`
      SELECT category, key, value, importance, memory_strength,
             COALESCE(memory_type, 'personal') as memory_type,
             access_count, last_accessed::text
      FROM kai_long_term_memories
      WHERE category = $1
      ORDER BY importance DESC, memory_strength DESC
    `, [category]);
    
    return result.map(row => ({
      category: row.category,
      key: row.key,
      value: row.value,
      importance: row.importance,
      strength: row.memory_strength,
      memoryType: row.memory_type,
      accessCount: row.access_count,
      lastAccessed: row.last_accessed,
    }));
  } catch (error) {
    logger.error(`Failed to get long-term memories for category "${category}":`, error.message);
    throw new DatabaseError(`Failed to retrieve long-term memories for category "${category}"`, error);
  }
}

/**
 * Get a single long-term memory by category and key
 */
export async function getByKey(category, key) {
  try {
    // Update access stats
    const row = await queryOne(`
      UPDATE kai_long_term_memories
      SET access_count = access_count + 1, last_accessed = CURRENT_TIMESTAMP
      WHERE category = $1 AND key = $2
      RETURNING category, key, value, importance, memory_strength,
                COALESCE(memory_type, 'personal') as memory_type,
                access_count, last_accessed::text
    `, [category, key]);
    
    if (!row) {
      return null;
    }
    
    return {
      category: row.category,
      key: row.key,
      value: row.value,
      importance: row.importance,
      strength: row.memory_strength,
      memoryType: row.memory_type,
      accessCount: row.access_count,
      lastAccessed: row.last_accessed,
    };
  } catch (error) {
    logger.error(`Failed to get long-term memory "${category}/${key}":`, error.message);
    throw new DatabaseError(`Failed to retrieve long-term memory "${category}/${key}"`, error);
  }
}

/**
 * Save or update a long-term memory
 */
export async function save(category, key, value, importance = 5, memoryType = 'personal') {
  try {
    const result = await queryOne(`
      INSERT INTO kai_long_term_memories 
        (category, key, value, importance, memory_strength, memory_type, updated_at, access_count, last_accessed)
      VALUES ($1, $2, $3, $4, $4::real, $5, CURRENT_TIMESTAMP, 1, CURRENT_TIMESTAMP)
      ON CONFLICT (category, key) DO UPDATE SET
        value = $3, 
        importance = $4, 
        memory_strength = $4::real, 
        memory_type = $5, 
        updated_at = CURRENT_TIMESTAMP,
        access_count = kai_long_term_memories.access_count + 1,
        last_accessed = CURRENT_TIMESTAMP
      RETURNING id, category, key, value, importance, memory_type
    `, [category, key, JSON.stringify(value), importance, memoryType]);
    
    logger.debug(`Long-term memory saved: ${category}/${key}`);
    
    return {
      id: result.id,
      category: result.category,
      key: result.key,
      value: result.value,
      importance: result.importance,
      memoryType: result.memory_type,
    };
  } catch (error) {
    logger.error(`Failed to save long-term memory "${category}/${key}":`, error.message);
    throw new DatabaseError(`Failed to save long-term memory "${category}/${key}"`, error);
  }
}

/**
 * Update an existing long-term memory
 */
export async function update(category, key, value, importance = null, memoryType = null) {
  try {
    const updates = ['value = $3', 'updated_at = CURRENT_TIMESTAMP'];
    const params = [category, key, JSON.stringify(value)];
    let paramIndex = 4;

    if (importance !== null && importance !== undefined) {
      updates.push(`importance = $${paramIndex}`, `memory_strength = $${paramIndex}::real`);
      params.push(importance);
      paramIndex++;
    }

    if (memoryType) {
      updates.push(`memory_type = $${paramIndex}`);
      params.push(memoryType);
      paramIndex++;
    }

    const result = await queryOne(`
      UPDATE kai_long_term_memories 
      SET ${updates.join(', ')}
      WHERE category = $1 AND key = $2
      RETURNING id, category, key, value, importance, memory_type
    `, params);

    if (!result) {
      throw new NotFoundError('long-term', `${category}/${key}`);
    }

    logger.debug(`Long-term memory updated: ${category}/${key}`);
    
    return {
      id: result.id,
      category: result.category,
      key: result.key,
      value: result.value,
      importance: result.importance,
      memoryType: result.memory_type,
    };
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    logger.error(`Failed to update long-term memory "${category}/${key}":`, error.message);
    throw new DatabaseError(`Failed to update long-term memory "${category}/${key}"`, error);
  }
}

/**
 * Delete a long-term memory
 */
export async function remove(category, key) {
  try {
    const result = await queryOne(`
      DELETE FROM kai_long_term_memories 
      WHERE category = $1 AND key = $2
      RETURNING category, key, value
    `, [category, key]);

    if (!result) {
      throw new NotFoundError('long-term', `${category}/${key}`);
    }

    logger.debug(`Long-term memory deleted: ${category}/${key}`);
    
    return {
      category: result.category,
      key: result.key,
      value: result.value,
    };
  } catch (error) {
    if (error instanceof NotFoundError) throw error;
    logger.error(`Failed to delete long-term memory "${category}/${key}":`, error.message);
    throw new DatabaseError(`Failed to delete long-term memory "${category}/${key}"`, error);
  }
}

/**
 * Search long-term memories
 */
export async function search(keyword, memoryType = null, category = null) {
  try {
    const searchPattern = `%${keyword}%`;
    let sql = `
      SELECT category, key, value, importance, memory_strength,
             COALESCE(memory_type, 'personal') as memory_type,
             access_count
      FROM kai_long_term_memories
      WHERE (key ILIKE $1 OR value::text ILIKE $1 OR category ILIKE $1)
    `;
    const params = [searchPattern];
    let paramIndex = 2;

    if (memoryType) {
      sql += ` AND memory_type = $${paramIndex}`;
      params.push(memoryType);
      paramIndex++;
    }

    if (category) {
      sql += ` AND category ILIKE $${paramIndex}`;
      params.push(`%${category}%`);
    }

    sql += ' ORDER BY importance DESC, memory_strength DESC, access_count DESC';

    const result = await queryAll(sql, params);
    
    return result.map(row => ({
      category: row.category,
      key: row.key,
      value: row.value,
      importance: row.importance,
      strength: row.memory_strength,
      memoryType: row.memory_type,
      accessCount: row.access_count,
    }));
  } catch (error) {
    logger.error('Failed to search long-term memories:', error.message);
    throw new DatabaseError('Failed to search long-term memories', error);
  }
}

/**
 * Get long-term memory statistics
 */
export async function getStats() {
  try {
    const result = await queryOne(`
      SELECT
        COUNT(*) as total,
        COUNT(DISTINCT category) as categories,
        AVG(importance)::numeric(10,2) as avg_importance,
        AVG(memory_strength)::numeric(10,2) as avg_strength,
        AVG(access_count)::numeric(10,1) as avg_access
      FROM kai_long_term_memories
    `);

    const topCategories = await queryAll(`
      SELECT category, COUNT(*) as count
      FROM kai_long_term_memories
      GROUP BY category
      ORDER BY count DESC
      LIMIT 5
    `);

    const byType = await queryAll(`
      SELECT 
        COALESCE(memory_type, 'personal') as memory_type,
        COUNT(*) as count,
        AVG(importance)::numeric(10,2) as avg_importance,
        AVG(memory_strength)::numeric(10,2) as avg_strength
      FROM kai_long_term_memories
      GROUP BY memory_type
    `);

    return {
      total: parseInt(result.total || 0),
      categories: parseInt(result.categories || 0),
      avgImportance: parseFloat(result.avg_importance || 0),
      avgStrength: parseFloat(result.avg_strength || 0),
      avgAccess: parseFloat(result.avg_access || 0),
      topCategories: topCategories.map(row => ({
        category: row.category,
        count: parseInt(row.count),
      })),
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
    logger.error('Failed to get long-term memory stats:', error.message);
    throw new DatabaseError('Failed to get long-term memory statistics', error);
  }
}

/**
 * Get all categories
 */
export async function getCategories() {
  try {
    const result = await queryAll(`
      SELECT DISTINCT category, COUNT(*) as count
      FROM kai_long_term_memories
      GROUP BY category
      ORDER BY count DESC
    `);
    
    return result.map(row => ({
      category: row.category,
      count: parseInt(row.count),
    }));
  } catch (error) {
    logger.error('Failed to get categories:', error.message);
    throw new DatabaseError('Failed to get categories', error);
  }
}

export default {
  getAll,
  getByCategory,
  getByKey,
  save,
  update,
  remove,
  search,
  getStats,
  getCategories,
};
