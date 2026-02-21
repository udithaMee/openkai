/**
 * Kai Memory System V5 - Temporal Queries Module
 * Time-based memory retrieval: "What did we discuss last week?"
 */

import { query, queryOne, queryAll, transaction } from '../database/postgres.js';
import { logger } from '../utils/logger.js';

/**
 * Get memories from a specific date range
 */
export async function getMemoriesInRange(startDate, endDate, options = {}) {
  const { includeCore = true, includeLongTerm = true, includeShortTerm = true, includeEpisodic = true } = options;
  
  const results = {
    core: [],
    longTerm: [],
    shortTerm: [],
    episodic: [],
    summary: {}
  };

  if (includeCore) {
    results.core = await queryAll(`
      SELECT *, 'core' as memory_source FROM kai_core_memories
      WHERE created_at BETWEEN $1 AND $2
      ORDER BY created_at DESC
    `, [startDate, endDate]);
  }

  if (includeLongTerm) {
    results.longTerm = await queryAll(`
      SELECT *, 'long_term' as memory_source FROM kai_long_term_memories
      WHERE created_at BETWEEN $1 AND $2
      ORDER BY created_at DESC
    `, [startDate, endDate]);
  }

  if (includeShortTerm) {
    results.shortTerm = await queryAll(`
      SELECT *, 'short_term' as memory_source FROM kai_short_term_memories
      WHERE created_at BETWEEN $1 AND $2
      ORDER BY created_at DESC
    `, [startDate, endDate]);
  }

  if (includeEpisodic) {
    results.episodic = await queryAll(`
      SELECT *, 'episodic' as memory_source FROM kai_episodic_memories
      WHERE conversation_date BETWEEN $1 AND $2
      ORDER BY conversation_date DESC
    `, [startDate, endDate]);
  }

  results.summary = {
    totalMemories: results.core.length + results.longTerm.length + results.shortTerm.length,
    totalConversations: results.episodic.length,
    dateRange: { start: startDate, end: endDate }
  };

  return results;
}

/**
 * Get memories from the last N days
 */
export async function getRecentMemories(days = 7, options = {}) {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return await getMemoriesInRange(startDate.toISOString(), endDate.toISOString(), options);
}

/**
 * Get what happened on a specific date
 */
export async function getDateSummary(date) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  const memories = await getMemoriesInRange(startOfDay.toISOString(), endOfDay.toISOString());
  
  // Get goals worked on that day
  const goalsWorked = await queryAll(`
    SELECT DISTINCT ON (g.id) g.id, g.title, g.goal_type, ga.activity_type, ga.description, ga.created_at
    FROM kai_goals g
    JOIN kai_goal_activities ga ON g.id = ga.goal_id
    WHERE ga.created_at BETWEEN $1 AND $2
    ORDER BY g.id, ga.created_at DESC
  `, [startOfDay.toISOString(), endOfDay.toISOString()]);

  // Get or create temporal context
  let context = await queryOne(
    'SELECT * FROM kai_temporal_context WHERE context_date = $1',
    [startOfDay.toISOString().split('T')[0]]
  );

  return {
    date: date,
    memories,
    goalsWorked,
    context,
    summary: {
      newMemories: memories.summary.totalMemories,
      conversations: memories.summary.totalConversations,
      goalsProgressed: goalsWorked.length
    }
  };
}

/**
 * Get weekly summary
 */
export async function getWeeklySummary(weeksAgo = 0) {
  const now = new Date();
  const endDate = new Date(now);
  endDate.setDate(endDate.getDate() - (weeksAgo * 7));
  
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - 7);

  const memories = await getMemoriesInRange(startDate.toISOString(), endDate.toISOString());
  
  // Get emotion distribution
  const emotions = await queryAll(`
    SELECT emotion, COUNT(*) as count FROM (
      SELECT emotion FROM kai_core_memories WHERE created_at BETWEEN $1 AND $2 AND emotion IS NOT NULL
      UNION ALL
      SELECT emotion FROM kai_long_term_memories WHERE created_at BETWEEN $1 AND $2 AND emotion IS NOT NULL
      UNION ALL
      SELECT emotion FROM kai_short_term_memories WHERE created_at BETWEEN $1 AND $2 AND emotion IS NOT NULL
    ) combined
    GROUP BY emotion
    ORDER BY count DESC
  `, [startDate.toISOString(), endDate.toISOString()]);

  // Get goals progress
  const goalsProgress = await queryAll(`
    SELECT g.id, g.title, g.goal_type,
      SUM(ga.progress_delta) as total_progress,
      COUNT(ga.id) as activity_count
    FROM kai_goals g
    JOIN kai_goal_activities ga ON g.id = ga.goal_id
    WHERE ga.created_at BETWEEN $1 AND $2
    GROUP BY g.id, g.title, g.goal_type
    ORDER BY total_progress DESC
  `, [startDate.toISOString(), endDate.toISOString()]);

  // Get most accessed memories
  const mostAccessed = await queryAll(`
    SELECT key, access_count, memory_type, 'core' as source
    FROM kai_core_memories
    WHERE last_accessed BETWEEN $1 AND $2
    ORDER BY access_count DESC
    LIMIT 5
  `, [startDate.toISOString(), endDate.toISOString()]);

  return {
    weekOf: startDate.toISOString().split('T')[0],
    dateRange: { start: startDate, end: endDate },
    memories: memories.summary,
    emotionalTrend: emotions,
    goalsProgress,
    mostAccessed,
    highlights: {
      dominantEmotion: emotions[0]?.emotion || 'neutral',
      mostProductiveGoal: goalsProgress[0]?.title || null,
      newMemoriesCount: memories.summary.totalMemories
    }
  };
}

/**
 * Search memories by time expression
 * Parses natural language like "last week", "yesterday", "this month"
 */
export async function searchByTimeExpression(expression) {
  const now = new Date();
  let startDate, endDate;

  const expr = expression.toLowerCase().trim();

  if (expr === 'today') {
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);
    endDate = now;
  } else if (expr === 'yesterday') {
    startDate = new Date(now);
    startDate.setDate(startDate.getDate() - 1);
    startDate.setHours(0, 0, 0, 0);
    endDate = new Date(startDate);
    endDate.setHours(23, 59, 59, 999);
  } else if (expr === 'this week' || expr === 'this_week') {
    startDate = new Date(now);
    startDate.setDate(startDate.getDate() - startDate.getDay()); // Start of week (Sunday)
    startDate.setHours(0, 0, 0, 0);
    endDate = now;
  } else if (expr === 'last week' || expr === 'last_week') {
    endDate = new Date(now);
    endDate.setDate(endDate.getDate() - endDate.getDay()); // Start of this week
    endDate.setHours(0, 0, 0, 0);
    startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - 7);
  } else if (expr === 'this month' || expr === 'this_month') {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    endDate = now;
  } else if (expr === 'last month' || expr === 'last_month') {
    startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  } else {
    // Try to parse "N days ago" or "last N days"
    const daysMatch = expr.match(/(?:last\s+)?(\d+)\s*days?(?:\s+ago)?/);
    if (daysMatch) {
      const days = parseInt(daysMatch[1]);
      startDate = new Date(now);
      startDate.setDate(startDate.getDate() - days);
      endDate = now;
    } else {
      // Default to last 7 days
      startDate = new Date(now);
      startDate.setDate(startDate.getDate() - 7);
      endDate = now;
    }
  }

  return await getMemoriesInRange(startDate.toISOString(), endDate.toISOString());
}

/**
 * Update daily temporal context (call at end of each session)
 */
export async function updateDailyContext(summary = null, keyTopics = [], dominantEmotion = null) {
  const today = new Date().toISOString().split('T')[0];
  
  // Get counts for today
  const counts = await queryOne(`
    SELECT 
      (SELECT COUNT(*) FROM kai_core_memories WHERE DATE(created_at) = $1) +
      (SELECT COUNT(*) FROM kai_long_term_memories WHERE DATE(created_at) = $1) +
      (SELECT COUNT(*) FROM kai_short_term_memories WHERE DATE(created_at) = $1) as memory_count,
      (SELECT COUNT(*) FROM kai_episodic_memories WHERE DATE(conversation_date) = $1) as conversation_count
  `, [today]);

  // Get goals worked on today
  const goalsWorked = await queryAll(`
    SELECT DISTINCT goal_id FROM kai_goal_activities WHERE DATE(created_at) = $1
  `, [today]);

  const result = await queryOne(`
    INSERT INTO kai_temporal_context (
      context_date, summary, key_topics, dominant_emotion,
      memory_count, conversation_count, goals_worked_on
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (context_date) DO UPDATE SET
      summary = COALESCE(EXCLUDED.summary, kai_temporal_context.summary),
      key_topics = EXCLUDED.key_topics,
      dominant_emotion = COALESCE(EXCLUDED.dominant_emotion, kai_temporal_context.dominant_emotion),
      memory_count = EXCLUDED.memory_count,
      conversation_count = EXCLUDED.conversation_count,
      goals_worked_on = EXCLUDED.goals_worked_on,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `, [
    today,
    summary,
    JSON.stringify(keyTopics),
    dominantEmotion,
    counts?.memory_count || 0,
    counts?.conversation_count || 0,
    JSON.stringify(goalsWorked.map(g => g.goal_id))
  ]);

  return result;
}

/**
 * Get activity timeline
 */
export async function getActivityTimeline(days = 30) {
  return await queryAll(`
    SELECT 
      DATE(created_at) as date,
      'memory' as type,
      COUNT(*) as count
    FROM (
      SELECT created_at FROM kai_core_memories WHERE created_at >= CURRENT_DATE - CAST($1 || ' days' AS INTERVAL)
      UNION ALL
      SELECT created_at FROM kai_long_term_memories WHERE created_at >= CURRENT_DATE - CAST($1 || ' days' AS INTERVAL)
      UNION ALL
      SELECT created_at FROM kai_short_term_memories WHERE created_at >= CURRENT_DATE - CAST($1 || ' days' AS INTERVAL)
    ) memories
    GROUP BY DATE(created_at)
    
    UNION ALL
    
    SELECT 
      DATE(created_at) as date,
      'goal_activity' as type,
      COUNT(*) as count
    FROM kai_goal_activities
    WHERE created_at >= CURRENT_DATE - CAST($1 || ' days' AS INTERVAL)
    GROUP BY DATE(created_at)
    
    ORDER BY date DESC, type
  `, [days]);
}

export default {
  getMemoriesInRange,
  getRecentMemories,
  getDateSummary,
  getWeeklySummary,
  searchByTimeExpression,
  updateDailyContext,
  getActivityTimeline,
};
