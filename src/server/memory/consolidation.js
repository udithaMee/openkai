/**
 * Kai Memory System V5 - Memory Consolidation Module
 * Auto-promotes important short-term memories to long-term
 * Inspired by how human memory consolidation works during sleep
 */

import { query, queryOne, queryAll, transaction } from '../database/postgres.js';
import { logger } from '../utils/logger.js';

// Consolidation thresholds
const PROMOTION_THRESHOLD = 7.0;  // Score needed to promote to long-term
const ACCESS_WEIGHT = 0.3;        // Weight for access count
const IMPORTANCE_WEIGHT = 0.3;    // Weight for importance
const STRENGTH_WEIGHT = 0.2;      // Weight for memory strength
const EMOTION_WEIGHT = 0.2;       // Weight for emotional intensity

/**
 * Calculate promotion score for a short-term memory
 */
export function calculatePromotionScore(memory) {
  const accessScore = Math.min(memory.access_count / 5, 1) * 10; // Max at 5 accesses
  const importanceScore = memory.importance;
  const strengthScore = memory.memory_strength;
  const emotionScore = (memory.emotional_intensity || 0.5) * 10;

  const score = (
    accessScore * ACCESS_WEIGHT +
    importanceScore * IMPORTANCE_WEIGHT +
    strengthScore * STRENGTH_WEIGHT +
    emotionScore * EMOTION_WEIGHT
  );

  return Math.round(score * 100) / 100;
}

/**
 * Update promotion scores for all short-term memories
 */
export async function updatePromotionScores() {
  const memories = await queryAll(`
    SELECT id, access_count, importance, memory_strength, emotional_intensity
    FROM kai_short_term_memories
    WHERE expires_at > CURRENT_TIMESTAMP
  `);

  let updated = 0;
  for (const memory of memories) {
    const score = calculatePromotionScore(memory);
    await query(`
      UPDATE kai_short_term_memories 
      SET promotion_score = $1, consolidation_checked_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `, [score, memory.id]);
    updated++;
  }

  logger.info(`Updated promotion scores for ${updated} short-term memories`);
  return { updated };
}

/**
 * Get candidates for promotion (high-scoring short-term memories)
 */
export async function getPromotionCandidates(limit = 10) {
  return await queryAll(`
    SELECT * FROM kai_short_term_memories
    WHERE promotion_score >= $1
      AND expires_at > CURRENT_TIMESTAMP
    ORDER BY promotion_score DESC
    LIMIT $2
  `, [PROMOTION_THRESHOLD, limit]);
}

/**
 * Promote a short-term memory to long-term
 */
export async function promoteMemory(shortTermId, category, reason = 'auto_promotion') {
  return await transaction(async (client) => {
    // Get the short-term memory
    const stm = await client.query(
      'SELECT * FROM kai_short_term_memories WHERE id = $1',
      [shortTermId]
    );
    
    if (!stm.rows[0]) {
      throw new Error(`Short-term memory ${shortTermId} not found`);
    }

    const memory = stm.rows[0];

    // Insert into long-term memories
    const ltm = await client.query(`
      INSERT INTO kai_long_term_memories (
        category, key, value, importance, memory_strength, memory_type,
        emotion, emotional_intensity, access_count
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (category, key) DO UPDATE SET
        value = EXCLUDED.value,
        importance = GREATEST(kai_long_term_memories.importance, EXCLUDED.importance),
        memory_strength = GREATEST(kai_long_term_memories.memory_strength, EXCLUDED.memory_strength),
        updated_at = CURRENT_TIMESTAMP
      RETURNING *
    `, [
      category,
      memory.key,
      memory.value,
      Math.min(memory.importance + 1, 10), // Boost importance on promotion
      memory.memory_strength,
      memory.memory_type,
      memory.emotion,
      memory.emotional_intensity,
      memory.access_count
    ]);

    // Log the consolidation
    await client.query(`
      INSERT INTO kai_consolidation_log (
        source_type, source_id, target_type, target_id, consolidation_type, reason
      ) VALUES ('short_term', $1, 'long_term', $2, 'promotion', $3)
    `, [shortTermId, ltm.rows[0].id, reason]);

    // Delete the short-term memory
    await client.query('DELETE FROM kai_short_term_memories WHERE id = $1', [shortTermId]);

    logger.info(`Promoted memory "${memory.key}" from short-term to long-term (category: ${category})`);

    return {
      promoted: true,
      source: { type: 'short_term', id: shortTermId, key: memory.key },
      target: { type: 'long_term', id: ltm.rows[0].id, category }
    };
  });
}

/**
 * Run automatic consolidation (call periodically)
 */
export async function runAutoConsolidation(options = {}) {
  const { maxPromotions = 5, dryRun = false } = options;
  
  // First update scores
  await updatePromotionScores();

  // Get candidates
  const candidates = await getPromotionCandidates(maxPromotions);
  
  const results = {
    evaluated: candidates.length,
    promoted: [],
    skipped: []
  };

  for (const candidate of candidates) {
    // Determine category based on memory_type or content
    const category = inferCategory(candidate);
    
    if (dryRun) {
      results.skipped.push({
        id: candidate.id,
        key: candidate.key,
        score: candidate.promotion_score,
        reason: 'dry_run'
      });
      continue;
    }

    try {
      const result = await promoteMemory(
        candidate.id,
        category,
        `auto_promotion (score: ${candidate.promotion_score})`
      );
      results.promoted.push(result);
    } catch (error) {
      logger.error(`Failed to promote memory ${candidate.id}:`, error.message);
      results.skipped.push({
        id: candidate.id,
        key: candidate.key,
        reason: error.message
      });
    }
  }

  logger.info(`Consolidation complete: ${results.promoted.length} promoted, ${results.skipped.length} skipped`);
  return results;
}

/**
 * Infer category for a memory based on its content and type
 */
function inferCategory(memory) {
  const type = memory.memory_type || 'personal';
  const key = (memory.key || '').toLowerCase();
  const value = JSON.stringify(memory.value || '').toLowerCase();

  // Technical memories
  if (type === 'technical' || key.includes('code') || key.includes('programming') || 
      value.includes('function') || value.includes('api')) {
    return 'technical_knowledge';
  }

  // Project memories
  if (type === 'project' || key.includes('project') || key.includes('build')) {
    return 'projects';
  }

  // Preference memories
  if (type === 'preference' || key.includes('prefer') || key.includes('like') || key.includes('favorite')) {
    return 'preferences';
  }

  // Relationship memories
  if (type === 'relationship' || key.includes('friend') || key.includes('family')) {
    return 'relationships';
  }

  // Default to experiences
  return 'experiences';
}

/**
 * Strengthen connections between frequently co-accessed memories
 */
export async function strengthenConnections() {
  // Find memories accessed in same sessions (within 1 hour of each other)
  const coAccessed = await queryAll(`
    WITH recent_accesses AS (
      SELECT id, 'core' as type, last_accessed FROM kai_core_memories
      WHERE last_accessed >= CURRENT_TIMESTAMP - INTERVAL '7 days'
      UNION ALL
      SELECT id, 'long_term' as type, last_accessed FROM kai_long_term_memories  
      WHERE last_accessed >= CURRENT_TIMESTAMP - INTERVAL '7 days'
    )
    SELECT 
      a.type as source_type, a.id as source_id,
      b.type as target_type, b.id as target_id
    FROM recent_accesses a
    JOIN recent_accesses b ON 
      a.id < b.id AND 
      ABS(EXTRACT(EPOCH FROM (a.last_accessed - b.last_accessed))) < 3600
  `);

  let strengthened = 0;
  for (const pair of coAccessed) {
    await query(`
      INSERT INTO kai_memory_connections (
        source_type, source_id, target_type, target_id, connection_type, strength
      ) VALUES ($1, $2, $3, $4, 'co_accessed', 0.1)
      ON CONFLICT (source_type, source_id, target_type, target_id) DO UPDATE SET
        strength = LEAST(kai_memory_connections.strength + 0.1, 1.0),
        activation_count = kai_memory_connections.activation_count + 1,
        last_activated = CURRENT_TIMESTAMP
    `, [pair.source_type, pair.source_id, pair.target_type, pair.target_id]);
    strengthened++;
  }

  logger.info(`Strengthened ${strengthened} memory connections`);
  return { strengthened };
}

/**
 * Decay old, unused connections
 */
export async function decayConnections(decayRate = 0.05) {
  const result = await query(`
    UPDATE kai_memory_connections
    SET strength = GREATEST(strength - $1, 0)
    WHERE last_activated < CURRENT_TIMESTAMP - INTERVAL '30 days'
    RETURNING id
  `, [decayRate]);

  // Remove very weak connections
  const deleted = await query(`
    DELETE FROM kai_memory_connections WHERE strength <= 0.01 RETURNING id
  `);

  logger.info(`Decayed ${result.rowCount} connections, removed ${deleted.rowCount} weak connections`);
  return { decayed: result.rowCount, removed: deleted.rowCount };
}

/**
 * Get consolidation statistics
 */
export async function getConsolidationStats(days = 30) {
  const stats = await queryOne(`
    SELECT 
      COUNT(*) FILTER (WHERE consolidation_type = 'promotion') as promotions,
      COUNT(*) FILTER (WHERE consolidation_type = 'merge') as merges,
      COUNT(*) FILTER (WHERE consolidation_type = 'decay') as decays
    FROM kai_consolidation_log
    WHERE created_at >= CURRENT_TIMESTAMP - $1::INTEGER * INTERVAL '1 day'
  `, [days]);

  const pendingPromotions = await queryOne(`
    SELECT COUNT(*) as count, AVG(promotion_score) as avg_score
    FROM kai_short_term_memories
    WHERE promotion_score >= $1
  `, [PROMOTION_THRESHOLD]);

  return {
    last30Days: stats,
    pendingPromotions: {
      count: parseInt(pendingPromotions?.count || 0),
      avgScore: parseFloat(pendingPromotions?.avg_score || 0).toFixed(2)
    },
    thresholds: {
      promotionThreshold: PROMOTION_THRESHOLD,
      weights: { ACCESS_WEIGHT, IMPORTANCE_WEIGHT, STRENGTH_WEIGHT, EMOTION_WEIGHT }
    }
  };
}

export default {
  calculatePromotionScore,
  updatePromotionScores,
  getPromotionCandidates,
  promoteMemory,
  runAutoConsolidation,
  strengthenConnections,
  decayConnections,
  getConsolidationStats,
};
