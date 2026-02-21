/**
 * Kai Memory System V5 - Reflection Engine
 * Checks for contradictions and suggests consolidations
 */

import { getPool } from '../database/postgres.js';
import { logger } from '../utils/logger.js';

const pool = getPool();

/**
 * Find potential contradictions in memories
 */
export async function findContradictions() {
  // Look for memories with similar keys but different values
  const query = `
    WITH all_memories AS (
      SELECT 'core' as type, key, value::text, importance, created_at FROM kai_core_memories
      UNION ALL
      SELECT 'long_term' as type, key, value::text, importance, created_at FROM kai_long_term_memories
    )
    SELECT
      a.type as type_a, a.key as key_a, a.value as value_a,
      b.type as type_b, b.key as key_b, b.value as value_b
    FROM all_memories a
    JOIN all_memories b ON (
      a.key ILIKE '%' || b.key || '%' OR b.key ILIKE '%' || a.key || '%'
    )
    WHERE a.type || a.key < b.type || b.key
    AND a.value != b.value
    LIMIT 20
  `;

  try {
    const result = await pool.query(query);
    return result.rows.map(row => ({
      memory1: { type: row.type_a, key: row.key_a, value: row.value_a },
      memory2: { type: row.type_b, key: row.key_b, value: row.value_b },
      potentialConflict: true
    }));
  } catch (error) {
    logger.error('Failed to find contradictions:', error);
    throw error;
  }
}

/**
 * Find memories that could be consolidated
 */
export async function findConsolidationCandidates() {
  const query = `
    SELECT
      type, category,
      array_agg(key) as keys,
      array_agg(value::text) as values,
      COUNT(*) as count
    FROM (
      SELECT 'core' as type, 'core' as category, key, value FROM kai_core_memories
      UNION ALL
      SELECT 'long_term' as type, category, key, value FROM kai_long_term_memories
    ) combined
    GROUP BY type, category
    HAVING COUNT(*) > 1
    ORDER BY count DESC
    LIMIT 10
  `;

  try {
    const result = await pool.query(query);
    return result.rows.map(row => ({
      type: row.type,
      category: row.category,
      relatedKeys: row.keys,
      count: row.count,
      suggestion: `Consider consolidating ${row.count} related memories in ${row.category}`
    }));
  } catch (error) {
    logger.error('Failed to find consolidation candidates:', error);
    throw error;
  }
}

/**
 * Log a reflection finding
 */
export async function logReflection({
  reflectionType,
  sourceMemoryType,
  sourceMemoryKey,
  targetMemoryType = null,
  targetMemoryKey = null,
  finding,
  recommendation = null
}) {
  const query = `
    INSERT INTO kai_reflection_log (
      reflection_type, source_memory_type, source_memory_key,
      target_memory_type, target_memory_key, finding, recommendation
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *
  `;

  try {
    const result = await pool.query(query, [
      reflectionType, sourceMemoryType, sourceMemoryKey,
      targetMemoryType, targetMemoryKey, finding, recommendation
    ]);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to log reflection:', error);
    throw error;
  }
}

/**
 * Get unresolved reflection findings
 */
export async function getUnresolvedFindings(limit = 10) {
  const query = `
    SELECT * FROM kai_reflection_log
    WHERE resolved = FALSE
    ORDER BY created_at DESC
    LIMIT $1
  `;

  try {
    const result = await pool.query(query, [limit]);
    return result.rows;
  } catch (error) {
    logger.error('Failed to get unresolved findings:', error);
    throw error;
  }
}

/**
 * Mark a reflection as resolved
 */
export async function resolveReflection(id) {
  const query = `
    UPDATE kai_reflection_log
    SET resolved = TRUE, resolved_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING *
  `;

  try {
    const result = await pool.query(query, [id]);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to resolve reflection:', error);
    throw error;
  }
}

/**
 * Run full reflection analysis
 */
export async function runReflectionAnalysis() {
  const results = {
    contradictions: [],
    consolidationCandidates: [],
    timestamp: new Date().toISOString()
  };

  try {
    results.contradictions = await findContradictions();
    results.consolidationCandidates = await findConsolidationCandidates();

    // Log significant findings
    for (const contradiction of results.contradictions.slice(0, 5)) {
      await logReflection({
        reflectionType: 'contradiction',
        sourceMemoryType: contradiction.memory1.type,
        sourceMemoryKey: contradiction.memory1.key,
        targetMemoryType: contradiction.memory2.type,
        targetMemoryKey: contradiction.memory2.key,
        finding: `Potential conflict between ${contradiction.memory1.key} and ${contradiction.memory2.key}`,
        recommendation: 'Review and reconcile these memories'
      });
    }

    logger.info(`Reflection analysis complete: ${results.contradictions.length} contradictions, ${results.consolidationCandidates.length} consolidation candidates`);
    return results;
  } catch (error) {
    logger.error('Failed to run reflection analysis:', error);
    throw error;
  }
}
