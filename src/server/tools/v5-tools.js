/**
 * Kai Memory System V5 - New MCP Tools
 * Goals, Temporal, Emotions, Consolidation
 */

import * as goals from '../memory/goals.js';
import * as temporal from '../memory/temporal.js';
import * as emotions from '../memory/emotions.js';
import * as consolidation from '../memory/consolidation.js';
import { logger } from '../utils/logger.js';

/**
 * V5 Tool Definitions
 */
export const v5ToolDefinitions = [
  // ============================================================================
  // GOALS & PROJECTS
  // ============================================================================
  {
    name: 'create_goal',
    description: 'Create a new goal or project to track. Use for ongoing endeavors, learning objectives, or dreams.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Goal title' },
        description: { type: 'string', description: 'Detailed description' },
        goalType: { 
          type: 'string', 
          enum: ['project', 'learning', 'habit', 'milestone', 'dream', 'task'],
          description: 'Type of goal'
        },
        priority: { type: 'integer', minimum: 1, maximum: 10, description: 'Priority 1-10' },
        targetDate: { type: 'string', description: 'Target completion date (ISO format)' },
        motivation: { type: 'string', description: 'Why this goal matters' },
        emotion: { 
          type: 'string',
          enum: ['joy', 'pride', 'curiosity', 'frustration', 'excitement', 'determination'],
          description: 'Emotional connection to this goal'
        },
        tags: { type: 'array', items: { type: 'string' }, description: 'Tags for categorization' }
      },
      required: ['title']
    }
  },
  {
    name: 'update_goal',
    description: 'Update an existing goal',
    inputSchema: {
      type: 'object',
      properties: {
        goalId: { type: 'integer', description: 'Goal ID to update' },
        title: { type: 'string' },
        description: { type: 'string' },
        status: { type: 'string', enum: ['active', 'paused', 'completed', 'abandoned', 'blocked'] },
        priority: { type: 'integer', minimum: 1, maximum: 10 },
        progress: { type: 'number', minimum: 0, maximum: 100 }
      },
      required: ['goalId']
    }
  },
  {
    name: 'update_goal_progress',
    description: 'Update progress on a goal with optional note',
    inputSchema: {
      type: 'object',
      properties: {
        goalId: { type: 'integer', description: 'Goal ID' },
        progress: { type: 'number', minimum: 0, maximum: 100, description: 'New progress percentage' },
        note: { type: 'string', description: 'What was accomplished' },
        emotion: { type: 'string', description: 'How it felt' }
      },
      required: ['goalId', 'progress']
    }
  },
  {
    name: 'get_active_goals',
    description: 'Get all active goals, sorted by priority',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Max goals to return' }
      }
    }
  },
  {
    name: 'get_goal_details',
    description: 'Get full details of a goal including milestones and activity',
    inputSchema: {
      type: 'object',
      properties: {
        goalId: { type: 'integer', description: 'Goal ID' }
      },
      required: ['goalId']
    }
  },
  {
    name: 'add_goal_milestone',
    description: 'Add a milestone/checkpoint to a goal',
    inputSchema: {
      type: 'object',
      properties: {
        goalId: { type: 'integer', description: 'Goal ID' },
        title: { type: 'string', description: 'Milestone title' },
        description: { type: 'string' },
        targetDate: { type: 'string', description: 'Target date (ISO format)' }
      },
      required: ['goalId', 'title']
    }
  },
  {
    name: 'complete_milestone',
    description: 'Mark a milestone as completed',
    inputSchema: {
      type: 'object',
      properties: {
        milestoneId: { type: 'integer', description: 'Milestone ID' },
        emotion: { type: 'string', description: 'How completing it felt' }
      },
      required: ['milestoneId']
    }
  },
  {
    name: 'log_goal_activity',
    description: 'Log an activity or note for a goal',
    inputSchema: {
      type: 'object',
      properties: {
        goalId: { type: 'integer' },
        activityType: { 
          type: 'string', 
          enum: ['progress_update', 'note', 'milestone_completed', 'status_change', 'blocker', 'breakthrough']
        },
        description: { type: 'string', description: 'What happened' },
        emotion: { type: 'string' }
      },
      required: ['goalId', 'activityType', 'description']
    }
  },
  {
    name: 'get_neglected_goals',
    description: 'Find active goals that haven\'t been worked on recently',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Days since last activity (default: 14)' },
        limit: { type: 'integer' }
      }
    }
  },
  {
    name: 'get_goal_stats',
    description: 'Get statistics about all goals',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },

  // ============================================================================
  // TEMPORAL QUERIES
  // ============================================================================
  {
    name: 'get_memories_by_time',
    description: 'Get memories from a time expression like "last week", "yesterday", "this month"',
    inputSchema: {
      type: 'object',
      properties: {
        timeExpression: { 
          type: 'string', 
          description: 'Time expression: "today", "yesterday", "last week", "this month", "last 3 days", etc.'
        }
      },
      required: ['timeExpression']
    }
  },
  {
    name: 'get_date_summary',
    description: 'Get a summary of what happened on a specific date',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Date in YYYY-MM-DD format' }
      },
      required: ['date']
    }
  },
  {
    name: 'get_weekly_summary',
    description: 'Get a summary of the week including emotions, goals progress, and highlights',
    inputSchema: {
      type: 'object',
      properties: {
        weeksAgo: { type: 'integer', description: '0 = this week, 1 = last week, etc.' }
      }
    }
  },
  {
    name: 'get_activity_timeline',
    description: 'Get a timeline of memory and goal activity',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Number of days to look back (default: 30)' }
      }
    }
  },

  // ============================================================================
  // EMOTIONAL INTELLIGENCE
  // ============================================================================
  {
    name: 'tag_memory_emotion',
    description: 'Tag a memory with an emotion',
    inputSchema: {
      type: 'object',
      properties: {
        memoryType: { type: 'string', enum: ['core', 'long_term', 'short_term'] },
        memoryId: { type: 'integer' },
        emotion: { 
          type: 'string',
          enum: ['joy', 'pride', 'curiosity', 'frustration', 'sadness', 'anxiety', 'neutral', 'excitement', 'gratitude', 'determination']
        },
        intensity: { type: 'number', minimum: 0, maximum: 1, description: 'Emotional intensity 0-1' }
      },
      required: ['memoryType', 'memoryId', 'emotion']
    }
  },
  {
    name: 'get_memories_by_emotion',
    description: 'Find memories associated with a specific emotion',
    inputSchema: {
      type: 'object',
      properties: {
        emotion: { 
          type: 'string',
          enum: ['joy', 'pride', 'curiosity', 'frustration', 'sadness', 'anxiety', 'neutral', 'excitement', 'gratitude', 'determination']
        },
        minIntensity: { type: 'number', minimum: 0, maximum: 1 },
        limit: { type: 'integer' }
      },
      required: ['emotion']
    }
  },
  {
    name: 'get_emotional_distribution',
    description: 'Get distribution of emotions across all memories',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'get_emotional_trend',
    description: 'Get emotional trend over time',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Number of days to analyze (default: 30)' }
      }
    }
  },
  {
    name: 'auto_tag_emotions',
    description: 'Automatically tag all untagged memories with inferred emotions',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },

  // ============================================================================
  // MEMORY CONSOLIDATION
  // ============================================================================
  {
    name: 'run_memory_consolidation',
    description: 'Run automatic memory consolidation - promotes worthy short-term memories to long-term',
    inputSchema: {
      type: 'object',
      properties: {
        maxPromotions: { type: 'integer', description: 'Max memories to promote (default: 5)' },
        dryRun: { type: 'boolean', description: 'Preview without making changes' }
      }
    }
  },
  {
    name: 'get_promotion_candidates',
    description: 'Get short-term memories that are candidates for promotion to long-term',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer' }
      }
    }
  },
  {
    name: 'promote_memory',
    description: 'Manually promote a specific short-term memory to long-term',
    inputSchema: {
      type: 'object',
      properties: {
        shortTermId: { type: 'integer', description: 'Short-term memory ID' },
        category: { type: 'string', description: 'Category for the long-term memory' }
      },
      required: ['shortTermId', 'category']
    }
  },
  {
    name: 'get_consolidation_stats',
    description: 'Get statistics about memory consolidation',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Days to look back (default: 30)' }
      }
    }
  },
  {
    name: 'strengthen_connections',
    description: 'Strengthen connections between frequently co-accessed memories (Hebbian learning)',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
];

/**
 * V5 Tool Handlers
 */
export const v5ToolHandlers = {
  // Goals
  create_goal: async (args) => {
    const result = await goals.createGoal(args);
    return {
      content: [{
        type: 'text',
        text: `🎯 Goal created!\n**${result.title}**\nID: ${result.id}\nType: ${result.goal_type}\nPriority: ${result.priority}/10\n\nI'll help you track progress on this goal.`
      }]
    };
  },

  update_goal: async (args) => {
    const { goalId, ...updates } = args;
    const result = await goals.updateGoal(goalId, updates);
    if (!result) {
      return { content: [{ type: 'text', text: `Goal ${goalId} not found.` }] };
    }
    return {
      content: [{
        type: 'text',
        text: `✅ Goal updated: **${result.title}**\nStatus: ${result.status}\nProgress: ${result.progress}%`
      }]
    };
  },

  update_goal_progress: async (args) => {
    const result = await goals.updateProgress(args.goalId, args.progress, args.note, args.emotion);
    if (!result) {
      return { content: [{ type: 'text', text: `Goal ${args.goalId} not found.` }] };
    }
    return {
      content: [{
        type: 'text',
        text: `📈 Progress updated!\nNew progress: ${result.progress}%\nChange: ${result.progressDelta > 0 ? '+' : ''}${result.progressDelta}%`
      }]
    };
  },

  get_active_goals: async (args) => {
    const goalsList = await goals.getActiveGoals(args.limit || 10);
    if (goalsList.length === 0) {
      return { content: [{ type: 'text', text: 'No active goals found. Create one with create_goal!' }] };
    }
    
    const formatted = goalsList.map(g => 
      `- **${g.title}** (${g.goal_type})\n  Priority: ${g.priority}/10 | Progress: ${g.progress}% | Milestones: ${g.completed_milestones}/${g.milestone_count}`
    ).join('\n');
    
    return {
      content: [{
        type: 'text',
        text: `# 🎯 Active Goals (${goalsList.length})\n\n${formatted}`
      }]
    };
  },

  get_goal_details: async (args) => {
    const details = await goals.getGoalDetails(args.goalId);
    if (!details) {
      return { content: [{ type: 'text', text: `Goal ${args.goalId} not found.` }] };
    }

    let text = `# 🎯 ${details.title}\n\n`;
    text += `**Type:** ${details.goal_type} | **Status:** ${details.status} | **Priority:** ${details.priority}/10\n`;
    text += `**Progress:** ${details.progress}%\n`;
    if (details.description) text += `**Description:** ${details.description}\n`;
    if (details.motivation) text += `**Motivation:** ${details.motivation}\n`;
    if (details.target_date) text += `**Target:** ${new Date(details.target_date).toLocaleDateString()}\n`;

    if (details.milestones.length > 0) {
      text += `\n## Milestones\n`;
      details.milestones.forEach(m => {
        text += `- ${m.is_completed ? '✅' : '⬜'} ${m.title}\n`;
      });
    }

    if (details.recentActivity.length > 0) {
      text += `\n## Recent Activity\n`;
      details.recentActivity.slice(0, 5).forEach(a => {
        text += `- [${a.activity_type}] ${a.description}\n`;
      });
    }

    return { content: [{ type: 'text', text }] };
  },

  add_goal_milestone: async (args) => {
    const result = await goals.addMilestone(args.goalId, args.title, args.description, args.targetDate);
    return {
      content: [{
        type: 'text',
        text: `✅ Milestone added: **${result.title}**`
      }]
    };
  },

  complete_milestone: async (args) => {
    const result = await goals.completeMilestone(args.milestoneId, args.emotion);
    if (!result) {
      return { content: [{ type: 'text', text: `Milestone ${args.milestoneId} not found.` }] };
    }
    return {
      content: [{
        type: 'text',
        text: `🎉 Milestone completed: **${result.title}**`
      }]
    };
  },

  log_goal_activity: async (args) => {
    const result = await goals.logActivity(args.goalId, args.activityType, args.description, args.emotion);
    return {
      content: [{
        type: 'text',
        text: `📝 Activity logged: ${args.activityType}`
      }]
    };
  },

  get_neglected_goals: async (args) => {
    const neglected = await goals.getNeglectedGoals(args.days || 14, args.limit || 5);
    if (neglected.length === 0) {
      return { content: [{ type: 'text', text: 'Great! No neglected goals found. You\'re staying on track!' }] };
    }

    const formatted = neglected.map(g => {
      const daysSince = Math.floor((Date.now() - new Date(g.last_worked_on)) / (1000 * 60 * 60 * 24));
      return `- **${g.title}** - ${daysSince} days since last activity (Priority: ${g.priority})`;
    }).join('\n');

    return {
      content: [{
        type: 'text',
        text: `# ⚠️ Neglected Goals\n\nThese goals haven't had activity recently:\n\n${formatted}`
      }]
    };
  },

  get_goal_stats: async () => {
    const stats = await goals.getGoalStats();
    
    let text = `# 📊 Goal Statistics\n\n`;
    text += `- **Active:** ${stats.active_count}\n`;
    text += `- **Completed:** ${stats.completed_count}\n`;
    text += `- **Paused:** ${stats.paused_count}\n`;
    text += `- **Blocked:** ${stats.blocked_count}\n`;
    text += `- **Avg Progress (active):** ${Math.round(stats.avg_progress || 0)}%\n`;
    text += `- **Worked on this week:** ${stats.worked_this_week}\n`;

    if (stats.byType.length > 0) {
      text += `\n## By Type\n`;
      stats.byType.forEach(t => {
        text += `- ${t.goal_type}: ${t.count} (avg ${Math.round(t.avg_progress || 0)}%)\n`;
      });
    }

    return { content: [{ type: 'text', text }] };
  },

  // Temporal
  get_memories_by_time: async (args) => {
    const results = await temporal.searchByTimeExpression(args.timeExpression);
    
    let text = `# 📅 Memories: "${args.timeExpression}"\n\n`;
    text += `Found ${results.summary.totalMemories} memories and ${results.summary.totalConversations} conversations.\n\n`;

    if (results.core.length > 0) {
      text += `## Core Memories (${results.core.length})\n`;
      results.core.slice(0, 5).forEach(m => {
        text += `- **${m.key}**: ${JSON.stringify(m.value).substring(0, 50)}...\n`;
      });
    }

    if (results.episodic.length > 0) {
      text += `\n## Conversations (${results.episodic.length})\n`;
      results.episodic.slice(0, 5).forEach(e => {
        text += `- **${e.title}** (${e.conversation_date})\n`;
      });
    }

    return { content: [{ type: 'text', text }] };
  },

  get_date_summary: async (args) => {
    const summary = await temporal.getDateSummary(args.date);
    
    let text = `# 📅 Summary for ${args.date}\n\n`;
    text += `- New memories: ${summary.summary.newMemories}\n`;
    text += `- Conversations: ${summary.summary.conversations}\n`;
    text += `- Goals progressed: ${summary.summary.goalsProgressed}\n`;

    if (summary.goalsWorked.length > 0) {
      text += `\n## Goals Worked On\n`;
      summary.goalsWorked.forEach(g => {
        text += `- ${g.title}: ${g.description}\n`;
      });
    }

    return { content: [{ type: 'text', text }] };
  },

  get_weekly_summary: async (args) => {
    const summary = await temporal.getWeeklySummary(args.weeksAgo || 0);
    
    let text = `# 📊 Week of ${summary.weekOf}\n\n`;
    text += `## Highlights\n`;
    text += `- Dominant emotion: ${summary.highlights.dominantEmotion}\n`;
    text += `- New memories: ${summary.highlights.newMemoriesCount}\n`;
    if (summary.highlights.mostProductiveGoal) {
      text += `- Most productive goal: ${summary.highlights.mostProductiveGoal}\n`;
    }

    if (summary.emotionalTrend.length > 0) {
      text += `\n## Emotional Distribution\n`;
      summary.emotionalTrend.slice(0, 5).forEach(e => {
        text += `- ${e.emotion}: ${e.count}\n`;
      });
    }

    return { content: [{ type: 'text', text }] };
  },

  get_activity_timeline: async (args) => {
    const timeline = await temporal.getActivityTimeline(args.days || 30);
    
    let text = `# 📈 Activity Timeline (${args.days || 30} days)\n\n`;
    
    // Group by date
    const byDate = {};
    timeline.forEach(t => {
      if (!byDate[t.date]) byDate[t.date] = {};
      byDate[t.date][t.type] = t.count;
    });

    Object.entries(byDate).slice(0, 14).forEach(([date, activity]) => {
      text += `**${date}**: `;
      if (activity.memory) text += `${activity.memory} memories `;
      if (activity.goal_activity) text += `${activity.goal_activity} goal activities`;
      text += '\n';
    });

    return { content: [{ type: 'text', text }] };
  },

  // Emotions
  tag_memory_emotion: async (args) => {
    const result = await emotions.tagMemoryEmotion(args.memoryType, args.memoryId, args.emotion, args.intensity || 0.5);
    if (!result) {
      return { content: [{ type: 'text', text: `Memory not found.` }] };
    }
    return {
      content: [{
        type: 'text',
        text: `💭 Tagged **${result.key}** with emotion: ${result.emotion} (intensity: ${result.emotional_intensity})`
      }]
    };
  },

  get_memories_by_emotion: async (args) => {
    const results = await emotions.getMemoriesByEmotion(args.emotion, { limit: args.limit, minIntensity: args.minIntensity });
    
    const total = results.core.length + results.longTerm.length + results.shortTerm.length;
    let text = `# 💭 Memories with "${args.emotion}" (${total})\n\n`;

    const all = [...results.core, ...results.longTerm, ...results.shortTerm]
      .sort((a, b) => b.emotional_intensity - a.emotional_intensity);

    all.slice(0, 10).forEach(m => {
      text += `- **${m.key}** [${m.source}] - intensity: ${m.emotional_intensity}\n`;
    });

    return { content: [{ type: 'text', text }] };
  },

  get_emotional_distribution: async () => {
    const dist = await emotions.getEmotionalDistribution();
    
    let text = `# 💭 Emotional Distribution\n\n`;
    dist.forEach(e => {
      const bar = '█'.repeat(Math.round(e.percentage / 5));
      text += `${e.emotion}: ${bar} ${e.percentage}% (${e.count} memories, avg intensity: ${e.avgIntensity})\n`;
    });

    return { content: [{ type: 'text', text }] };
  },

  get_emotional_trend: async (args) => {
    const trend = await emotions.getEmotionalTrend(args.days || 30);
    
    let text = `# 📈 Emotional Trend (${args.days || 30} days)\n\n`;
    
    // Group by date
    const byDate = {};
    trend.forEach(t => {
      if (!byDate[t.date]) byDate[t.date] = [];
      byDate[t.date].push({ emotion: t.emotion, count: t.count });
    });

    Object.entries(byDate).slice(0, 14).forEach(([date, emotions]) => {
      const dominant = emotions.sort((a, b) => b.count - a.count)[0];
      text += `**${date}**: ${dominant.emotion} (${dominant.count})\n`;
    });

    return { content: [{ type: 'text', text }] };
  },

  auto_tag_emotions: async () => {
    const result = await emotions.batchAutoTag();
    return {
      content: [{
        type: 'text',
        text: `🏷️ Auto-tagged ${result.tagged} memories with emotions based on content analysis.`
      }]
    };
  },

  // Consolidation
  run_memory_consolidation: async (args) => {
    const result = await consolidation.runAutoConsolidation({
      maxPromotions: args.maxPromotions || 5,
      dryRun: args.dryRun || false
    });

    let text = `# 🧠 Memory Consolidation ${args.dryRun ? '(Dry Run)' : ''}\n\n`;
    text += `Evaluated: ${result.evaluated} candidates\n`;
    text += `Promoted: ${result.promoted.length}\n`;
    text += `Skipped: ${result.skipped.length}\n\n`;

    if (result.promoted.length > 0) {
      text += `## Promoted Memories\n`;
      result.promoted.forEach(p => {
        text += `- ${p.source.key} → ${p.target.category}\n`;
      });
    }

    return { content: [{ type: 'text', text }] };
  },

  get_promotion_candidates: async (args) => {
    const candidates = await consolidation.getPromotionCandidates(args.limit || 10);
    
    if (candidates.length === 0) {
      return { content: [{ type: 'text', text: 'No memories ready for promotion yet.' }] };
    }

    let text = `# 📤 Promotion Candidates\n\n`;
    candidates.forEach(c => {
      text += `- **${c.key}** - Score: ${c.promotion_score} (importance: ${c.importance}, accesses: ${c.access_count})\n`;
    });

    return { content: [{ type: 'text', text }] };
  },

  promote_memory: async (args) => {
    const result = await consolidation.promoteMemory(args.shortTermId, args.category);
    return {
      content: [{
        type: 'text',
        text: `✅ Promoted **${result.source.key}** to long-term memory (category: ${args.category})`
      }]
    };
  },

  get_consolidation_stats: async (args) => {
    const stats = await consolidation.getConsolidationStats(args.days || 30);
    
    let text = `# 🧠 Consolidation Statistics\n\n`;
    text += `## Last ${args.days || 30} Days\n`;
    text += `- Promotions: ${stats.last30Days.promotions}\n`;
    text += `- Merges: ${stats.last30Days.merges}\n`;
    text += `- Decays: ${stats.last30Days.decays}\n\n`;
    
    text += `## Pending Promotions\n`;
    text += `- Candidates: ${stats.pendingPromotions.count}\n`;
    text += `- Avg Score: ${stats.pendingPromotions.avgScore}\n`;
    text += `- Threshold: ${stats.thresholds.promotionThreshold}\n`;

    return { content: [{ type: 'text', text }] };
  },

  strengthen_connections: async () => {
    const result = await consolidation.strengthenConnections();
    return {
      content: [{
        type: 'text',
        text: `🔗 Strengthened ${result.strengthened} memory connections based on co-access patterns.`
      }]
    };
  }
};

export default { v5ToolDefinitions, v5ToolHandlers };
