/**
 * Kai Memory System V5 - Goals & Projects Module
 * Tracks ongoing goals, projects, and aspirations
 */

import { query, queryOne, queryAll, transaction } from '../database/postgres.js';
import { logger } from '../utils/logger.js';

// Valid goal types and statuses
export const GOAL_TYPES = ['project', 'learning', 'habit', 'milestone', 'dream', 'task'];
export const GOAL_STATUSES = ['active', 'paused', 'completed', 'abandoned', 'blocked'];
export const ACTIVITY_TYPES = ['progress_update', 'note', 'milestone_completed', 'status_change', 'blocker', 'breakthrough'];

/**
 * Create a new goal
 */
export async function createGoal({
  title,
  description = null,
  goalType = 'project',
  priority = 5,
  targetDate = null,
  motivation = null,
  emotion = null,
  emotionalIntensity = 0.5,
  parentGoalId = null,
  tags = []
}) {
  const result = await queryOne(`
    INSERT INTO kai_goals (
      title, description, goal_type, priority, target_date,
      motivation, emotion, emotional_intensity, parent_goal_id, tags
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *
  `, [
    title, description, goalType, priority, targetDate,
    motivation, emotion, emotionalIntensity, parentGoalId, JSON.stringify(tags)
  ]);

  logger.info(`Goal created: ${title} (ID: ${result.id})`);
  return result;
}

/**
 * Update a goal
 */
export async function updateGoal(goalId, updates) {
  const allowedFields = [
    'title', 'description', 'goal_type', 'status', 'priority', 'progress',
    'target_date', 'motivation', 'emotion', 'emotional_intensity', 'tags'
  ];
  
  const setClauses = [];
  const values = [];
  let paramIndex = 1;

  for (const [key, value] of Object.entries(updates)) {
    const dbField = key.replace(/([A-Z])/g, '_$1').toLowerCase(); // camelCase to snake_case
    if (allowedFields.includes(dbField)) {
      setClauses.push(`${dbField} = $${paramIndex}`);
      values.push(dbField === 'tags' ? JSON.stringify(value) : value);
      paramIndex++;
    }
  }

  if (setClauses.length === 0) return null;

  setClauses.push('updated_at = CURRENT_TIMESTAMP');
  
  // If status changed to completed, set completed_at
  if (updates.status === 'completed') {
    setClauses.push('completed_at = CURRENT_TIMESTAMP');
  }

  values.push(goalId);
  
  const result = await queryOne(`
    UPDATE kai_goals 
    SET ${setClauses.join(', ')}
    WHERE id = $${paramIndex}
    RETURNING *
  `, values);

  if (result) {
    logger.info(`Goal updated: ${result.title}`);
  }
  return result;
}

/**
 * Update goal progress with activity log
 */
export async function updateProgress(goalId, progress, note = null, emotion = null) {
  return await transaction(async (client) => {
    // Get current progress
    const current = await client.query(
      'SELECT progress, title FROM kai_goals WHERE id = $1',
      [goalId]
    );
    
    if (!current.rows[0]) return null;
    
    const progressDelta = progress - current.rows[0].progress;
    
    // Update goal
    await client.query(`
      UPDATE kai_goals 
      SET progress = $1, last_worked_on = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `, [progress, goalId]);

    // Log activity
    await client.query(`
      INSERT INTO kai_goal_activities (goal_id, activity_type, description, progress_delta, emotion)
      VALUES ($1, 'progress_update', $2, $3, $4)
    `, [goalId, note || `Progress updated to ${progress}%`, progressDelta, emotion]);

    logger.info(`Goal progress: ${current.rows[0].title} → ${progress}%`);
    
    return { goalId, progress, progressDelta };
  });
}

/**
 * Add a milestone to a goal
 */
export async function addMilestone(goalId, title, description = null, targetDate = null) {
  // Get max sort order
  const maxOrder = await queryOne(
    'SELECT COALESCE(MAX(sort_order), 0) as max_order FROM kai_goal_milestones WHERE goal_id = $1',
    [goalId]
  );

  const result = await queryOne(`
    INSERT INTO kai_goal_milestones (goal_id, title, description, target_date, sort_order)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
  `, [goalId, title, description, targetDate, (maxOrder?.max_order || 0) + 1]);

  logger.info(`Milestone added to goal ${goalId}: ${title}`);
  return result;
}

/**
 * Complete a milestone
 */
export async function completeMilestone(milestoneId, emotion = null, conversationId = null) {
  return await transaction(async (client) => {
    const milestone = await client.query(`
      UPDATE kai_goal_milestones 
      SET is_completed = TRUE, completed_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `, [milestoneId]);

    if (!milestone.rows[0]) return null;

    // Log activity
    await client.query(`
      INSERT INTO kai_goal_activities (goal_id, activity_type, description, emotion, conversation_id)
      VALUES ($1, 'milestone_completed', $2, $3, $4)
    `, [milestone.rows[0].goal_id, `Completed: ${milestone.rows[0].title}`, emotion, conversationId]);

    logger.info(`Milestone completed: ${milestone.rows[0].title}`);
    return milestone.rows[0];
  });
}

/**
 * Log an activity for a goal
 */
export async function logActivity(goalId, activityType, description, emotion = null, conversationId = null) {
  const result = await queryOne(`
    INSERT INTO kai_goal_activities (goal_id, activity_type, description, emotion, conversation_id)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
  `, [goalId, activityType, description, emotion, conversationId]);

  // Update last_worked_on
  await query('UPDATE kai_goals SET last_worked_on = CURRENT_TIMESTAMP WHERE id = $1', [goalId]);

  return result;
}

/**
 * Get active goals
 */
export async function getActiveGoals(limit = 10) {
  return await queryAll(`
    SELECT g.*, 
      (SELECT COUNT(*) FROM kai_goal_milestones WHERE goal_id = g.id) as milestone_count,
      (SELECT COUNT(*) FROM kai_goal_milestones WHERE goal_id = g.id AND is_completed = TRUE) as completed_milestones
    FROM kai_goals g
    WHERE g.status = 'active'
    ORDER BY g.priority DESC, g.last_worked_on DESC
    LIMIT $1
  `, [limit]);
}

/**
 * Get goal by ID with milestones and recent activity
 */
export async function getGoalDetails(goalId) {
  const goal = await queryOne('SELECT * FROM kai_goals WHERE id = $1', [goalId]);
  if (!goal) return null;

  const milestones = await queryAll(
    'SELECT * FROM kai_goal_milestones WHERE goal_id = $1 ORDER BY sort_order',
    [goalId]
  );

  const recentActivity = await queryAll(`
    SELECT * FROM kai_goal_activities 
    WHERE goal_id = $1 
    ORDER BY created_at DESC 
    LIMIT 10
  `, [goalId]);

  const subgoals = await queryAll(
    'SELECT id, title, status, progress FROM kai_goals WHERE parent_goal_id = $1',
    [goalId]
  );

  return { ...goal, milestones, recentActivity, subgoals };
}

/**
 * Get goals by type
 */
export async function getGoalsByType(goalType, includeCompleted = false) {
  const statusFilter = includeCompleted ? '' : "AND status = 'active'";
  return await queryAll(`
    SELECT * FROM kai_goals 
    WHERE goal_type = $1 ${statusFilter}
    ORDER BY priority DESC, last_worked_on DESC
  `, [goalType]);
}

/**
 * Search goals
 */
export async function searchGoals(searchTerm, limit = 10) {
  return await queryAll(`
    SELECT * FROM kai_goals
    WHERE title ILIKE $1 OR description ILIKE $1 OR motivation ILIKE $1
    ORDER BY 
      CASE WHEN status = 'active' THEN 0 ELSE 1 END,
      priority DESC
    LIMIT $2
  `, [`%${searchTerm}%`, limit]);
}

/**
 * Get goals worked on recently
 */
export async function getRecentlyWorkedGoals(days = 7, limit = 5) {
  return await queryAll(`
    SELECT * FROM kai_goals
    WHERE last_worked_on >= CURRENT_TIMESTAMP - $1::INTEGER * INTERVAL '1 day'
      AND status = 'active'
    ORDER BY last_worked_on DESC
    LIMIT $2
  `, [days, limit]);
}

/**
 * Get neglected goals (active but not worked on)
 */
export async function getNeglectedGoals(days = 14, limit = 5) {
  return await queryAll(`
    SELECT * FROM kai_goals
    WHERE last_worked_on < CURRENT_TIMESTAMP - $1::INTEGER * INTERVAL '1 day'
      AND status = 'active'
    ORDER BY priority DESC, last_worked_on ASC
    LIMIT $2
  `, [days, limit]);
}

/**
 * Link a memory to a goal
 */
export async function linkMemoryToGoal(goalId, memoryType, memoryId) {
  const goal = await queryOne('SELECT related_memory_ids FROM kai_goals WHERE id = $1', [goalId]);
  if (!goal) return null;

  const memoryRef = `${memoryType}:${memoryId}`;
  const currentIds = goal.related_memory_ids || [];
  
  if (!currentIds.includes(memoryRef)) {
    currentIds.push(memoryRef);
    await query(
      'UPDATE kai_goals SET related_memory_ids = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [JSON.stringify(currentIds), goalId]
    );
  }

  return { goalId, linkedMemory: memoryRef };
}

/**
 * Get goal statistics
 */
export async function getGoalStats() {
  const stats = await queryOne(`
    SELECT 
      COUNT(*) FILTER (WHERE status = 'active') as active_count,
      COUNT(*) FILTER (WHERE status = 'completed') as completed_count,
      COUNT(*) FILTER (WHERE status = 'paused') as paused_count,
      COUNT(*) FILTER (WHERE status = 'blocked') as blocked_count,
      AVG(progress) FILTER (WHERE status = 'active') as avg_progress,
      COUNT(*) FILTER (WHERE status = 'active' AND last_worked_on >= CURRENT_TIMESTAMP - INTERVAL '7 days') as worked_this_week
    FROM kai_goals
  `);

  const byType = await queryAll(`
    SELECT goal_type, COUNT(*) as count, AVG(progress) as avg_progress
    FROM kai_goals
    WHERE status = 'active'
    GROUP BY goal_type
  `);

  return { ...stats, byType };
}

export default {
  GOAL_TYPES,
  GOAL_STATUSES,
  ACTIVITY_TYPES,
  createGoal,
  updateGoal,
  updateProgress,
  addMilestone,
  completeMilestone,
  logActivity,
  getActiveGoals,
  getGoalDetails,
  getGoalsByType,
  searchGoals,
  getRecentlyWorkedGoals,
  getNeglectedGoals,
  linkMemoryToGoal,
  getGoalStats,
};
