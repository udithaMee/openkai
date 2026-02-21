/**
 * Kai Memory System V5 - Emotional Intelligence Module
 * Tags memories with emotional context for richer understanding
 */

import { query, queryOne, queryAll } from '../database/postgres.js';
import { logger } from '../utils/logger.js';

// Valid emotions (based on research-backed emotional categories)
export const EMOTIONS = [
  'joy',           // Happiness, delight, satisfaction
  'pride',         // Achievement, accomplishment
  'curiosity',     // Interest, wonder, exploration
  'frustration',   // Annoyance, difficulty, obstacles
  'sadness',       // Loss, disappointment
  'anxiety',       // Worry, stress, uncertainty
  'neutral',       // No strong emotion
  'excitement',    // Anticipation, enthusiasm
  'gratitude',     // Thankfulness, appreciation
  'determination'  // Resolve, persistence
];

// Emotion inference keywords
const EMOTION_KEYWORDS = {
  joy: ['happy', 'great', 'awesome', 'love', 'amazing', 'wonderful', 'excited', 'fun', 'enjoy', 'pleased'],
  pride: ['proud', 'achieved', 'accomplished', 'succeeded', 'built', 'created', 'finished', 'completed', 'mastered'],
  curiosity: ['interesting', 'wonder', 'curious', 'explore', 'learn', 'discover', 'research', 'question', 'how', 'why'],
  frustration: ['frustrated', 'annoyed', 'stuck', 'difficult', 'problem', 'issue', 'bug', 'error', 'failed', 'broken'],
  sadness: ['sad', 'miss', 'lost', 'disappointed', 'unfortunately', 'regret', 'wish', 'gone'],
  anxiety: ['worried', 'anxious', 'stressed', 'nervous', 'uncertain', 'overwhelmed', 'deadline', 'pressure'],
  excitement: ['excited', 'can\'t wait', 'looking forward', 'thrilled', 'eager', 'pumped', 'stoked'],
  gratitude: ['thankful', 'grateful', 'appreciate', 'thanks', 'blessed', 'fortunate'],
  determination: ['determined', 'will', 'must', 'going to', 'commit', 'focus', 'persist', 'push through']
};

/**
 * Infer emotion from text content
 */
export function inferEmotion(text) {
  if (!text) return { emotion: 'neutral', intensity: 0.5 };
  
  const lowerText = text.toLowerCase();
  const emotionScores = {};

  for (const [emotion, keywords] of Object.entries(EMOTION_KEYWORDS)) {
    emotionScores[emotion] = 0;
    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        emotionScores[emotion]++;
      }
    }
  }

  // Find the dominant emotion
  let maxScore = 0;
  let dominantEmotion = 'neutral';
  
  for (const [emotion, score] of Object.entries(emotionScores)) {
    if (score > maxScore) {
      maxScore = score;
      dominantEmotion = emotion;
    }
  }

  // Calculate intensity based on keyword density
  const wordCount = text.split(/\s+/).length;
  const intensity = Math.min(0.3 + (maxScore / Math.max(wordCount / 10, 1)) * 0.5, 1.0);

  return {
    emotion: dominantEmotion,
    intensity: Math.round(intensity * 100) / 100
  };
}

/**
 * Tag a memory with emotion
 */
export async function tagMemoryEmotion(memoryType, memoryId, emotion, intensity = 0.5) {
  if (!EMOTIONS.includes(emotion)) {
    throw new Error(`Invalid emotion: ${emotion}. Valid emotions: ${EMOTIONS.join(', ')}`);
  }

  let table;
  switch (memoryType) {
    case 'core': table = 'kai_core_memories'; break;
    case 'long_term': table = 'kai_long_term_memories'; break;
    case 'short_term': table = 'kai_short_term_memories'; break;
    default: throw new Error(`Invalid memory type: ${memoryType}`);
  }

  const result = await queryOne(`
    UPDATE ${table}
    SET emotion = $1, emotional_intensity = $2, updated_at = CURRENT_TIMESTAMP
    WHERE id = $3
    RETURNING id, key, emotion, emotional_intensity
  `, [emotion, intensity, memoryId]);

  if (result) {
    logger.info(`Tagged ${memoryType} memory ${memoryId} with emotion: ${emotion} (${intensity})`);
  }
  return result;
}

/**
 * Auto-tag a memory based on its content
 */
export async function autoTagMemory(memoryType, memoryId) {
  let table;
  switch (memoryType) {
    case 'core': table = 'kai_core_memories'; break;
    case 'long_term': table = 'kai_long_term_memories'; break;
    case 'short_term': table = 'kai_short_term_memories'; break;
    default: throw new Error(`Invalid memory type: ${memoryType}`);
  }

  const memory = await queryOne(`SELECT * FROM ${table} WHERE id = $1`, [memoryId]);
  if (!memory) return null;

  const text = `${memory.key} ${JSON.stringify(memory.value)}`;
  const { emotion, intensity } = inferEmotion(text);

  return await tagMemoryEmotion(memoryType, memoryId, emotion, intensity);
}

/**
 * Get memories by emotion
 */
export async function getMemoriesByEmotion(emotion, options = {}) {
  const { limit = 20, minIntensity = 0 } = options;

  if (!EMOTIONS.includes(emotion)) {
    throw new Error(`Invalid emotion: ${emotion}`);
  }

  const results = {
    core: [],
    longTerm: [],
    shortTerm: []
  };

  results.core = await queryAll(`
    SELECT *, 'core' as source FROM kai_core_memories
    WHERE emotion = $1 AND emotional_intensity >= $2
    ORDER BY emotional_intensity DESC, updated_at DESC
    LIMIT $3
  `, [emotion, minIntensity, limit]);

  results.longTerm = await queryAll(`
    SELECT *, 'long_term' as source FROM kai_long_term_memories
    WHERE emotion = $1 AND emotional_intensity >= $2
    ORDER BY emotional_intensity DESC, updated_at DESC
    LIMIT $3
  `, [emotion, minIntensity, limit]);

  results.shortTerm = await queryAll(`
    SELECT *, 'short_term' as source FROM kai_short_term_memories
    WHERE emotion = $1 AND emotional_intensity >= $2
    ORDER BY emotional_intensity DESC, created_at DESC
    LIMIT $3
  `, [emotion, minIntensity, limit]);

  return results;
}

/**
 * Get emotional distribution across all memories
 */
export async function getEmotionalDistribution() {
  const distribution = await queryAll(`
    SELECT emotion, COUNT(*) as count, AVG(emotional_intensity) as avg_intensity
    FROM (
      SELECT emotion, emotional_intensity FROM kai_core_memories WHERE emotion IS NOT NULL
      UNION ALL
      SELECT emotion, emotional_intensity FROM kai_long_term_memories WHERE emotion IS NOT NULL
      UNION ALL
      SELECT emotion, emotional_intensity FROM kai_short_term_memories WHERE emotion IS NOT NULL
    ) all_emotions
    GROUP BY emotion
    ORDER BY count DESC
  `);

  const total = distribution.reduce((sum, e) => sum + parseInt(e.count), 0);

  return distribution.map(e => ({
    emotion: e.emotion,
    count: parseInt(e.count),
    percentage: Math.round((parseInt(e.count) / total) * 100),
    avgIntensity: parseFloat(e.avg_intensity).toFixed(2)
  }));
}

/**
 * Get emotional trend over time
 */
export async function getEmotionalTrend(days = 30) {
  return await queryAll(`
    SELECT 
      DATE(created_at) as date,
      emotion,
      COUNT(*) as count,
      AVG(emotional_intensity) as avg_intensity
    FROM (
      SELECT created_at, emotion, emotional_intensity FROM kai_core_memories 
      WHERE emotion IS NOT NULL AND created_at >= CURRENT_DATE - $1
      UNION ALL
      SELECT created_at, emotion, emotional_intensity FROM kai_long_term_memories
      WHERE emotion IS NOT NULL AND created_at >= CURRENT_DATE - $1
      UNION ALL
      SELECT created_at, emotion, emotional_intensity FROM kai_short_term_memories
      WHERE emotion IS NOT NULL AND created_at >= CURRENT_DATE - $1
    ) all_emotions
    GROUP BY DATE(created_at), emotion
    ORDER BY date DESC, count DESC
  `, [days]);
}

/**
 * Find emotionally similar memories
 */
export async function findSimilarEmotionalMemories(emotion, intensity, tolerance = 0.2) {
  const minIntensity = Math.max(0, intensity - tolerance);
  const maxIntensity = Math.min(1, intensity + tolerance);

  return await queryAll(`
    SELECT *, 'core' as source FROM kai_core_memories
    WHERE emotion = $1 AND emotional_intensity BETWEEN $2 AND $3
    UNION ALL
    SELECT *, 'long_term' as source FROM kai_long_term_memories
    WHERE emotion = $1 AND emotional_intensity BETWEEN $2 AND $3
    ORDER BY emotional_intensity DESC
    LIMIT 10
  `, [emotion, minIntensity, maxIntensity]);
}

/**
 * Auto-tag all untagged memories
 */
export async function batchAutoTag() {
  const tables = [
    { name: 'kai_core_memories', type: 'core' },
    { name: 'kai_long_term_memories', type: 'long_term' },
    { name: 'kai_short_term_memories', type: 'short_term' }
  ];

  let totalTagged = 0;

  for (const { name, type } of tables) {
    const untagged = await queryAll(`
      SELECT id, key, value FROM ${name} WHERE emotion IS NULL
    `);

    for (const memory of untagged) {
      const text = `${memory.key} ${JSON.stringify(memory.value)}`;
      const { emotion, intensity } = inferEmotion(text);
      
      await query(`
        UPDATE ${name} SET emotion = $1, emotional_intensity = $2 WHERE id = $3
      `, [emotion, intensity, memory.id]);
      
      totalTagged++;
    }
  }

  logger.info(`Auto-tagged ${totalTagged} memories with emotions`);
  return { tagged: totalTagged };
}

export default {
  EMOTIONS,
  inferEmotion,
  tagMemoryEmotion,
  autoTagMemory,
  getMemoriesByEmotion,
  getEmotionalDistribution,
  getEmotionalTrend,
  findSimilarEmotionalMemories,
  batchAutoTag,
};
