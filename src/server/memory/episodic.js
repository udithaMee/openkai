/**
 * Kai Memory System V5 - Episodic Memory Module
 * Stores conversation summaries and key events
 */

import { getPool } from '../database/postgres.js';
import { logger } from '../utils/logger.js';

const pool = getPool();

/**
 * Save an episodic memory (conversation summary)
 */
export async function saveEpisodicMemory({
  conversationId,
  title,
  summary,
  keyPoints = [],
  decisionsMade = [],
  actionItems = [],
  unresolvedQuestions = [],
  relatedMemories = [],
  sentiment = 'neutral',
  importance = 5,
  tags = [],
  tokenCount = 0
}) {
  const query = `
    INSERT INTO kai_episodic_memories (
      conversation_id, title, summary, key_points, decisions_made,
      action_items, unresolved_questions, related_memories,
      sentiment, importance, tags, token_count
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    ON CONFLICT (conversation_id) DO UPDATE SET
      title = EXCLUDED.title,
      summary = EXCLUDED.summary,
      key_points = EXCLUDED.key_points,
      decisions_made = EXCLUDED.decisions_made,
      action_items = EXCLUDED.action_items,
      unresolved_questions = EXCLUDED.unresolved_questions,
      related_memories = EXCLUDED.related_memories,
      sentiment = EXCLUDED.sentiment,
      importance = EXCLUDED.importance,
      tags = EXCLUDED.tags,
      token_count = EXCLUDED.token_count,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `;

  try {
    const result = await pool.query(query, [
      conversationId,
      title,
      summary,
      JSON.stringify(keyPoints),
      JSON.stringify(decisionsMade),
      JSON.stringify(actionItems),
      JSON.stringify(unresolvedQuestions),
      JSON.stringify(relatedMemories),
      sentiment,
      importance,
      JSON.stringify(tags),
      tokenCount
    ]);

    logger.info(`Episodic memory saved: ${conversationId}`);
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to save episodic memory:', error);
    throw error;
  }
}

/**
 * Get episodic memories with optional filters
 */
export async function getEpisodicMemories({
  limit = 10,
  offset = 0,
  minImportance = 1,
  tags = [],
  startDate = null,
  endDate = null
} = {}) {
  let query = `
    SELECT * FROM kai_episodic_memories
    WHERE importance >= $1
  `;
  const params = [minImportance];
  let paramIndex = 2;

  if (tags.length > 0) {
    query += ` AND tags ?| $${paramIndex}`;
    params.push(tags);
    paramIndex++;
  }

  if (startDate) {
    query += ` AND conversation_date >= $${paramIndex}`;
    params.push(startDate);
    paramIndex++;
  }

  if (endDate) {
    query += ` AND conversation_date <= $${paramIndex}`;
    params.push(endDate);
    paramIndex++;
  }

  query += ` ORDER BY conversation_date DESC, importance DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
  params.push(limit, offset);

  try {
    const result = await pool.query(query, params);
    return result.rows;
  } catch (error) {
    logger.error('Failed to get episodic memories:', error);
    throw error;
  }
}

/**
 * Search episodic memories by content
 */
export async function searchEpisodicMemories(searchTerm, limit = 10) {
  const query = `
    SELECT *,
      ts_rank(
        to_tsvector('english', title || ' ' || summary),
        plainto_tsquery('english', $1)
      ) as rank
    FROM kai_episodic_memories
    WHERE
      to_tsvector('english', title || ' ' || summary) @@ plainto_tsquery('english', $1)
      OR title ILIKE $2
      OR summary ILIKE $2
    ORDER BY rank DESC, importance DESC
    LIMIT $3
  `;

  try {
    const result = await pool.query(query, [searchTerm, `%${searchTerm}%`, limit]);
    return result.rows;
  } catch (error) {
    logger.error('Failed to search episodic memories:', error);
    throw error;
  }
}

/**
 * Get recent conversation summaries
 */
export async function getRecentEpisodes(days = 7, limit = 10) {
  const query = `
    SELECT * FROM kai_episodic_memories
    WHERE conversation_date >= CURRENT_DATE - $1::INTEGER
    ORDER BY conversation_date DESC, created_at DESC
    LIMIT $2
  `;

  try {
    const result = await pool.query(query, [days, limit]);
    return result.rows;
  } catch (error) {
    logger.error('Failed to get recent episodes:', error);
    throw error;
  }
}

/**
 * Delete an episodic memory
 */
export async function deleteEpisodicMemory(conversationId) {
  const query = `DELETE FROM kai_episodic_memories WHERE conversation_id = $1 RETURNING *`;

  try {
    const result = await pool.query(query, [conversationId]);
    if (result.rows.length > 0) {
      logger.info(`Episodic memory deleted: ${conversationId}`);
    }
    return result.rows[0];
  } catch (error) {
    logger.error('Failed to delete episodic memory:', error);
    throw error;
  }
}
