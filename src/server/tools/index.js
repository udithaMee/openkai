/**
 * Kai Memory System V5 - MCP Tools Registry
 * Defines all available tools and their handlers
 */

import * as coreMemory from '../memory/core.js';
import * as longTermMemory from '../memory/longterm.js';
import * as shortTermMemory from '../memory/shortterm.js';
import * as episodic from '../memory/episodic.js';
import * as working from '../memory/working.js';
import * as reflection from '../memory/reflection.js';
import * as reinforcement from '../memory/reinforcement.js';
import * as redis from '../database/redis.js';
import { v5ToolDefinitions, v5ToolHandlers } from './v5-tools.js';
import { logger } from '../utils/logger.js';
import { toMcpError } from '../utils/errors.js';
import {
  validateCoreSaveInput,
  validateLongTermSaveInput,
  validateShortTermSaveInput,
  validateSearchInput,
  validateKey,
  validateCategory,
  validateDecayRate,
} from '../utils/validation.js';

/**
 * Tool definitions for MCP ListTools
 */
const baseToolDefinitions = [
  // Load complete memory
  {
    name: 'load_complete_memory',
    description: 'Load complete memory profile from PostgreSQL',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  
  // Core memory tools
  {
    name: 'save_core_memory',
    description: 'Save core memory that should never be forgotten',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Memory key (e.g., "name", "essence")' },
        value: { type: 'string', description: 'Memory value' },
        memoryType: {
          type: 'string',
          description: 'Type: technical, personal, preference, project, or relationship',
          enum: ['technical', 'personal', 'preference', 'project', 'relationship'],
        },
      },
      required: ['key', 'value'],
    },
  },
  {
    name: 'update_core_memory',
    description: 'Update an existing core memory',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Memory key to update' },
        value: { type: 'string', description: 'New memory value' },
        memoryType: {
          type: 'string',
          description: 'Type: technical, personal, preference, project, or relationship',
          enum: ['technical', 'personal', 'preference', 'project', 'relationship'],
        },
      },
      required: ['key', 'value'],
    },
  },
  {
    name: 'delete_core_memory',
    description: 'Delete a core memory (use with caution)',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Memory key to delete' },
      },
      required: ['key'],
    },
  },
  
  // Long-term memory tools
  {
    name: 'save_long_term_memory',
    description: 'Save important long-term memory',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Memory category' },
        key: { type: 'string', description: 'Memory key' },
        value: { type: 'string', description: 'Memory value' },
        importance: {
          type: 'integer',
          description: 'Importance level 1-10 (default: 5)',
          minimum: 1,
          maximum: 10,
        },
        memoryType: {
          type: 'string',
          description: 'Type: technical, personal, preference, project, or relationship',
          enum: ['technical', 'personal', 'preference', 'project', 'relationship'],
        },
      },
      required: ['category', 'key', 'value'],
    },
  },
  {
    name: 'update_long_term_memory',
    description: 'Update an existing long-term memory',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Memory category' },
        key: { type: 'string', description: 'Memory key to update' },
        value: { type: 'string', description: 'New memory value' },
        importance: {
          type: 'integer',
          description: 'New importance level 1-10',
          minimum: 1,
          maximum: 10,
        },
        memoryType: {
          type: 'string',
          description: 'Type: technical, personal, preference, project, or relationship',
          enum: ['technical', 'personal', 'preference', 'project', 'relationship'],
        },
      },
      required: ['category', 'key', 'value'],
    },
  },
  {
    name: 'delete_long_term_memory',
    description: 'Delete a long-term memory',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', description: 'Memory category' },
        key: { type: 'string', description: 'Memory key to delete' },
      },
      required: ['category', 'key'],
    },
  },
  
  // Short-term memory tools
  {
    name: 'save_short_term_memory',
    description: 'Save temporary memory that may fade over time',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Memory key' },
        value: { type: 'string', description: 'Memory value' },
        expiresInDays: {
          type: 'integer',
          description: 'Days until expiration (default: 7)',
          minimum: 1,
          maximum: 365,
        },
        memoryType: {
          type: 'string',
          description: 'Type: technical, personal, preference, project, or relationship',
          enum: ['technical', 'personal', 'preference', 'project', 'relationship'],
        },
      },
      required: ['key', 'value'],
    },
  },
  {
    name: 'delete_short_term_memory',
    description: 'Delete a short-term memory by key',
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Memory key to delete' },
      },
      required: ['key'],
    },
  },
  
  // Search and statistics
  {
    name: 'search_memories',
    description: 'Search memories by keyword across all memory types',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Search keyword or phrase' },
        memoryType: {
          type: 'string',
          description: 'Filter by type (optional)',
          enum: ['technical', 'personal', 'preference', 'project', 'relationship'],
        },
        category: { type: 'string', description: 'Filter by category (long-term only)' },
      },
      required: ['keyword'],
    },
  },
  {
    name: 'get_memory_statistics',
    description: 'Get comprehensive statistics about stored memories',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  
  // Maintenance tools
  {
    name: 'cleanup_expired_memories',
    description: 'Remove expired short-term memories',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'apply_importance_decay',
    description: 'Apply importance decay to short-term memories based on age',
    inputSchema: {
      type: 'object',
      properties: {
        decayRate: {
          type: 'number',
          description: 'Decay rate per day (default: 0.1)',
          minimum: 0.01,
          maximum: 1.0,
        },
      },
      required: [],
    },
  },

  // Episodic Memory Tools
  {
    name: 'save_episodic_memory',
    description: 'Save a conversation summary as an episodic memory. Use this at the end of significant conversations to preserve key points, decisions, and outcomes.',
    inputSchema: {
      type: 'object',
      properties: {
        conversationId: {
          type: 'string',
          description: 'Unique identifier for this conversation (e.g., date-topic)'
        },
        title: {
          type: 'string',
          description: 'Brief title summarizing the conversation'
        },
        summary: {
          type: 'string',
          description: 'Comprehensive summary of the conversation'
        },
        keyPoints: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of key points discussed'
        },
        decisionsMade: {
          type: 'array',
          items: { type: 'string' },
          description: 'Decisions made during the conversation'
        },
        actionItems: {
          type: 'array',
          items: { type: 'string' },
          description: 'Action items or todos that came up'
        },
        unresolvedQuestions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Questions left unanswered'
        },
        relatedMemories: {
          type: 'array',
          items: { type: 'string' },
          description: 'Keys of related core/long-term memories'
        },
        sentiment: {
          type: 'string',
          enum: ['positive', 'neutral', 'negative', 'mixed'],
          description: 'Overall sentiment of the conversation'
        },
        importance: {
          type: 'integer',
          minimum: 1,
          maximum: 10,
          description: 'Importance level (1-10)'
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Tags for categorization'
        }
      },
      required: ['conversationId', 'title', 'summary']
    }
  },

  {
    name: 'get_episodic_memories',
    description: 'Retrieve episodic memories (conversation summaries) with optional filters',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          description: 'Maximum number of episodes to return'
        },
        minImportance: {
          type: 'integer',
          minimum: 1,
          maximum: 10,
          description: 'Minimum importance level'
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Filter by tags'
        },
        days: {
          type: 'integer',
          description: 'Get episodes from the last N days'
        }
      }
    }
  },

  {
    name: 'search_episodes',
    description: 'Search episodic memories by content',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search term to find in episode titles and summaries'
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 20,
          description: 'Maximum results to return'
        }
      },
      required: ['query']
    }
  },

  // Working Memory / Scratchpad Tools
  {
    name: 'save_to_scratchpad',
    description: 'Save a temporary note to working memory. Use for intermediate thoughts, calculations, or session-specific data that does not need to persist permanently.',
    inputSchema: {
      type: 'object',
      properties: {
        key: {
          type: 'string',
          description: 'Unique key for this scratchpad entry'
        },
        value: {
          type: 'string',
          description: 'Content to save'
        },
        context: {
          type: 'string',
          description: 'Context label (e.g., "research", "calculation", "draft")'
        },
        expiresInHours: {
          type: 'integer',
          minimum: 1,
          maximum: 168,
          description: 'Hours until expiration (default: 24)'
        }
      },
      required: ['key', 'value']
    }
  },

  {
    name: 'get_from_scratchpad',
    description: 'Retrieve a specific item from working memory',
    inputSchema: {
      type: 'object',
      properties: {
        key: {
          type: 'string',
          description: 'Key of the scratchpad entry to retrieve'
        }
      },
      required: ['key']
    }
  },

  {
    name: 'get_full_scratchpad',
    description: 'Get all current working memory items for the session',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },

  {
    name: 'clear_scratchpad',
    description: 'Clear all working memory items for the current session',
    inputSchema: {
      type: 'object',
      properties: {
        confirm: {
          type: 'boolean',
          description: 'Confirm clearing all scratchpad items'
        }
      },
      required: ['confirm']
    }
  },

  // Reflection Tools
  {
    name: 'reflect_on_memories',
    description: 'Run a reflection analysis to find contradictions, consolidation opportunities, and memory health insights',
    inputSchema: {
      type: 'object',
      properties: {
        includeContradictions: {
          type: 'boolean',
          description: 'Check for contradicting memories'
        },
        includeConsolidation: {
          type: 'boolean',
          description: 'Find memories that could be consolidated'
        }
      }
    }
  },

  {
    name: 'get_unresolved_findings',
    description: 'Get reflection findings that have not been resolved yet',
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          description: 'Maximum findings to return'
        }
      }
    }
  },

  {
    name: 'resolve_finding',
    description: 'Mark a reflection finding as resolved',
    inputSchema: {
      type: 'object',
      properties: {
        findingId: {
          type: 'integer',
          description: 'ID of the finding to resolve'
        }
      },
      required: ['findingId']
    }
  },

  // Reinforcement Tools
  {
    name: 'reinforce_memory',
    description: 'Manually reinforce a memory to boost its importance/strength. Memories are automatically reinforced when accessed, but this allows explicit boosting.',
    inputSchema: {
      type: 'object',
      properties: {
        memoryType: {
          type: 'string',
          enum: ['core', 'long_term'],
          description: 'Type of memory to reinforce'
        },
        key: {
          type: 'string',
          description: 'Key of the memory to reinforce'
        },
        boost: {
          type: 'number',
          minimum: 0.1,
          maximum: 1.0,
          description: 'Amount to boost reinforcement score (default: 0.1)'
        }
      },
      required: ['memoryType', 'key']
    }
  },

  {
    name: 'get_memory_health',
    description: 'Get memory system health including most/least accessed memories, reinforcement stats, and recommendations',
    inputSchema: {
      type: 'object',
      properties: {
        includeAccessStats: {
          type: 'boolean',
          description: 'Include access statistics'
        },
        includeStaleMemories: {
          type: 'boolean',
          description: 'Include list of potentially stale memories'
        }
      }
    }
  },

  {
    name: 'apply_memory_maintenance',
    description: 'Run maintenance tasks: decay old reinforcements, cleanup expired items, log statistics',
    inputSchema: {
      type: 'object',
      properties: {
        decayRate: {
          type: 'number',
          minimum: 0.01,
          maximum: 0.5,
          description: 'Decay rate for reinforcement scores (default: 0.05)'
        },
        cleanupExpired: {
          type: 'boolean',
          description: 'Also cleanup expired short-term and working memories'
        }
      }
    }
  },
];

/**
 * Format memories for display
 */
function formatMemories(memories, type) {
  if (type === 'longTerm') {
    let text = '';
    Object.entries(memories).forEach(([category, items]) => {
      text += `\n### ${category.toUpperCase()}\n`;
      Object.entries(items).forEach(([key, data]) => {
        const strength = data.strength ? ` (Strength: ${data.strength.toFixed(1)}/10)` : '';
        const memType = data.memoryType ? ` [${data.memoryType}]` : '';
        text += `- **${key}:** ${JSON.stringify(data.value)}${strength}${memType}\n`;
      });
    });
    return text || 'No long-term memories yet.';
  } else {
    let text = '';
    Object.entries(memories).forEach(([key, data]) => {
      const importance = data.importance ? ` (${data.importance}/10)` : '';
      const expires = data.expiresAt ? ` (Expires: ${new Date(data.expiresAt).toLocaleDateString()})` : '';
      const memType = data.memoryType ? ` [${data.memoryType}]` : '';
      text += `- **${key}:** ${JSON.stringify(data.value)}${importance}${expires}${memType}\n`;
    });
    return text || (type === 'core' ? 'No core memories yet.' : 'No short-term memories.');
  }
}

/**
 * Load complete memory with caching
 */
async function loadCompleteMemory() {
  // Try Redis cache first
  const cached = await redis.getCachedMemory();
  if (cached) {
    logger.debug('Returning cached memory');
    return cached;
  }

  // Load from database
  const [coreList, longTermList, shortTermList] = await Promise.all([
    coreMemory.getAll(),
    longTermMemory.getAll(),
    shortTermMemory.getAll(),
  ]);

  // Organize memories
  const memory = {
    core: {},
    longTerm: {},
    shortTerm: {},
  };

  coreList.forEach(m => {
    memory.core[m.key] = {
      value: m.value,
      importance: m.importance,
      memoryType: m.memoryType,
      accessCount: m.accessCount,
      lastAccessed: m.lastAccessed,
    };
  });

  longTermList.forEach(m => {
    if (!memory.longTerm[m.category]) {
      memory.longTerm[m.category] = {};
    }
    memory.longTerm[m.category][m.key] = {
      value: m.value,
      importance: m.importance,
      memoryType: m.memoryType,
      strength: m.strength,
      accessCount: m.accessCount,
    };
  });

  shortTermList.forEach(m => {
    memory.shortTerm[m.key] = {
      value: m.value,
      importance: m.importance,
      memoryType: m.memoryType,
      strength: m.strength,
      expiresAt: m.expiresAt,
      accessCount: m.accessCount,
    };
  });

  const response = {
    content: [{
      type: 'text',
      text: `# OpenKai Memory Profile

## 💎 Core Memories (Never Forget)
${formatMemories(memory.core, 'core')}

## 🏛️ Long-term Memories
${formatMemories(memory.longTerm, 'longTerm')}

## ⚡ Current Short-term Memories
${formatMemories(memory.shortTerm, 'shortTerm')}

---
*🗄️ Kai Memory System V5 - PostgreSQL + SQLite powered*`
    }]
  };

  // Cache in Redis
  await redis.cacheMemory(response);

  return response;
}

/**
 * Invalidate caches when memory changes
 */
async function invalidateCache() {
  await redis.invalidateMemoryCache();
}

/**
 * Tool handlers map
 */
export const toolHandlers = {
  // Load memory
  load_complete_memory: async () => {
    return await loadCompleteMemory();
  },

  // Core memory operations
  save_core_memory: async (args) => {
    const { key, value, memoryType } = validateCoreSaveInput(args);
    await coreMemory.save(key, value, memoryType);
    await invalidateCache();
    
    return {
      content: [{
        type: 'text',
        text: `✅ Core memory saved in PostgreSQL:\n**${key}** = ${JSON.stringify(value)}\n**Type:** ${memoryType}\n\nThis is now permanently stored in your memory profile.`
      }]
    };
  },

  update_core_memory: async (args) => {
    const key = validateKey(args.key);
    const result = await coreMemory.update(key, args.value, args.memoryType);
    await invalidateCache();
    
    return {
      content: [{
        type: 'text',
        text: `✅ Core memory updated:\n**${key}** = ${JSON.stringify(args.value)}${args.memoryType ? `\n**Type:** ${args.memoryType}` : ''}`
      }]
    };
  },

  delete_core_memory: async (args) => {
    const key = validateKey(args.key);
    await coreMemory.remove(key);
    await invalidateCache();
    
    return {
      content: [{
        type: 'text',
        text: `🗑️ Core memory deleted: **${key}**\n\n⚠️ This was a permanent memory. Please be careful with deletions.`
      }]
    };
  },

  // Long-term memory operations
  save_long_term_memory: async (args) => {
    const { category, key, value, importance, memoryType } = validateLongTermSaveInput(args);
    await longTermMemory.save(category, key, value, importance, memoryType);
    await invalidateCache();
    
    return {
      content: [{
        type: 'text',
        text: `✅ Long-term memory saved in PostgreSQL:\n**Category:** ${category}\n**Key:** ${key}\n**Importance:** ${importance}/10\n**Type:** ${memoryType}\n\nThis memory will help me understand you better over time.`
      }]
    };
  },

  update_long_term_memory: async (args) => {
    const category = validateCategory(args.category);
    const key = validateKey(args.key);
    await longTermMemory.update(category, key, args.value, args.importance, args.memoryType);
    await invalidateCache();
    
    return {
      content: [{
        type: 'text',
        text: `✅ Long-term memory updated:\n**Category:** ${category}\n**Key:** ${key}\n**Value:** ${JSON.stringify(args.value)}${args.importance ? `\n**Importance:** ${args.importance}/10` : ''}${args.memoryType ? `\n**Type:** ${args.memoryType}` : ''}`
      }]
    };
  },

  delete_long_term_memory: async (args) => {
    const category = validateCategory(args.category);
    const key = validateKey(args.key);
    await longTermMemory.remove(category, key);
    await invalidateCache();
    
    return {
      content: [{
        type: 'text',
        text: `🗑️ Long-term memory deleted:\n**Category:** ${category}\n**Key:** ${key}`
      }]
    };
  },

  // Short-term memory operations
  save_short_term_memory: async (args) => {
    const { key, value, expiresInDays, memoryType } = validateShortTermSaveInput(args);
    await shortTermMemory.save(key, value, expiresInDays, memoryType);
    await invalidateCache();
    
    return {
      content: [{
        type: 'text',
        text: `✅ Short-term memory saved in PostgreSQL:\n**${key}** (expires in ${expiresInDays} days)\n**Type:** ${memoryType}\n\nI'll remember this for now, and it may naturally fade or become long-term memory if it stays important.`
      }]
    };
  },

  delete_short_term_memory: async (args) => {
    const key = validateKey(args.key);
    await shortTermMemory.remove(key);
    await invalidateCache();
    
    return {
      content: [{
        type: 'text',
        text: `🗑️ Short-term memory deleted: **${key}**`
      }]
    };
  },

  // Search
  search_memories: async (args) => {
    const { keyword, memoryType, category } = validateSearchInput(args);
    
    const [coreResults, longTermResults, shortTermResults] = await Promise.all([
      coreMemory.search(keyword, memoryType),
      longTermMemory.search(keyword, memoryType, category),
      shortTermMemory.search(keyword, memoryType),
    ]);

    const totalResults = coreResults.length + longTermResults.length + shortTermResults.length;

    let text = `# 🔍 Memory Search Results for "${keyword}"\n\n`;
    text += `Found ${totalResults} matching memories\n\n`;

    if (coreResults.length > 0) {
      text += `## 💎 Core Memories (${coreResults.length})\n`;
      coreResults.forEach(row => {
        text += `- **${row.key}:** ${JSON.stringify(row.value)} (${row.importance}/10) [${row.memoryType}]\n`;
      });
      text += '\n';
    }

    if (longTermResults.length > 0) {
      text += `## 🏛️ Long-term Memories (${longTermResults.length})\n`;
      longTermResults.forEach(row => {
        text += `- **${row.category} / ${row.key}:** ${JSON.stringify(row.value)} (${row.importance}/10, Strength: ${row.strength?.toFixed(1) || 'N/A'}) [${row.memoryType}]\n`;
      });
      text += '\n';
    }

    if (shortTermResults.length > 0) {
      text += `## ⚡ Short-term Memories (${shortTermResults.length})\n`;
      shortTermResults.forEach(row => {
        const expires = new Date(row.expiresAt).toLocaleDateString();
        text += `- **${row.key}:** ${JSON.stringify(row.value)} (${row.importance}/10, Expires: ${expires}) [${row.memoryType}]\n`;
      });
    }

    if (totalResults === 0) {
      text += 'No memories found matching your search criteria.';
    }

    return { content: [{ type: 'text', text }] };
  },

  // Statistics
  get_memory_statistics: async () => {
    const [coreStats, longTermStats, shortTermStats] = await Promise.all([
      coreMemory.getStats(),
      longTermMemory.getStats(),
      shortTermMemory.getStats(),
    ]);

    let text = `# 📊 Kai Memory System Statistics\n\n`;
    
    text += `## 💎 Core Memories\n`;
    text += `- Total: ${coreStats.total}\n`;
    Object.entries(coreStats.byType).forEach(([type, data]) => {
      text += `- ${type}: ${data.count} (Avg Importance: ${data.avgImportance})\n`;
    });

    text += `\n## 🏛️ Long-term Memories\n`;
    text += `- Total: ${longTermStats.total}\n`;
    text += `- Categories: ${longTermStats.categories}\n`;
    if (longTermStats.topCategories.length > 0) {
      text += `- Top Categories:\n`;
      longTermStats.topCategories.forEach(cat => {
        text += `  - ${cat.category}: ${cat.count} memories\n`;
      });
    }
    Object.entries(longTermStats.byType).forEach(([type, data]) => {
      text += `- ${type}: ${data.count} (Avg Importance: ${data.avgImportance}, Avg Strength: ${data.avgStrength})\n`;
    });

    text += `\n## ⚡ Short-term Memories\n`;
    text += `- Total Active: ${shortTermStats.total}\n`;
    text += `- Expiring Soon (7 days): ${shortTermStats.expiringSoon}\n`;
    Object.entries(shortTermStats.byType).forEach(([type, data]) => {
      text += `- ${type}: ${data.count} (Avg Importance: ${data.avgImportance}, Avg Strength: ${data.avgStrength})\n`;
    });

    const totalMemories = coreStats.total + longTermStats.total + shortTermStats.total;
    text += `\n---\n*Total Memories: ${totalMemories}*`;

    return { content: [{ type: 'text', text }] };
  },

  // Maintenance
  cleanup_expired_memories: async () => {
    const result = await shortTermMemory.cleanupExpired();
    
    return {
      content: [{
        type: 'text',
        text: `🧹 Memory cleanup completed!\nRemoved ${result.deletedCount} expired memories from PostgreSQL.\n\nJust like human memory, I've let go of things that are no longer current while keeping what matters.`
      }]
    };
  },

  apply_importance_decay: async (args) => {
    const decayRate = validateDecayRate(args.decayRate);
    const result = await shortTermMemory.applyDecay(decayRate);

    let text = `⏱️ Applied importance decay (rate: ${decayRate}/day)\n\n`;
    text += `Updated ${result.updatedCount} short-term memories:\n\n`;

    if (result.memories.length > 0) {
      result.memories.forEach(m => {
        text += `- **${m.key}**: Strength ${m.strength?.toFixed(1) || 'N/A'}, Importance ${m.importance}/10\n`;
      });
    } else {
      text += 'No short-term memories to decay.';
    }

    await invalidateCache();

    return { content: [{ type: 'text', text }] };
  },

  // Episodic Memory Handlers
  save_episodic_memory: async (args) => {
    const result = await episodic.saveEpisodicMemory(args);
    return {
      content: [{
        type: 'text',
        text: `✅ Episodic memory saved:\n**${result.title}**\nID: ${result.conversation_id}\nImportance: ${result.importance}/10\n\nThis conversation summary is now preserved in Kai's episodic memory.`
      }]
    };
  },

  get_episodic_memories: async (args) => {
    const { limit = 10, minImportance = 1, tags = [], days } = args;
    const options = { limit, minImportance, tags };

    let results;
    if (days) {
      results = await episodic.getRecentEpisodes(days, limit);
    } else {
      results = await episodic.getEpisodicMemories(options);
    }

    if (results.length === 0) {
      return {
        content: [{
          type: 'text',
          text: 'No episodic memories found matching the criteria.'
        }]
      };
    }

    const formatted = results.map(ep =>
      `### ${ep.title}\n` +
      `**Date:** ${ep.conversation_date} | **Importance:** ${ep.importance}/10\n` +
      `**Summary:** ${ep.summary}\n` +
      (ep.key_points?.length ? `**Key Points:** ${ep.key_points.join(', ')}\n` : '') +
      (ep.tags?.length ? `**Tags:** ${ep.tags.join(', ')}\n` : '')
    ).join('\n---\n');

    return {
      content: [{
        type: 'text',
        text: `# Episodic Memories (${results.length})\n\n${formatted}`
      }]
    };
  },

  search_episodes: async (args) => {
    const results = await episodic.searchEpisodicMemories(args.query, args.limit || 10);

    if (results.length === 0) {
      return {
        content: [{
          type: 'text',
          text: `No episodes found matching "${args.query}"`
        }]
      };
    }

    const formatted = results.map(ep =>
      `- **${ep.title}** (${ep.conversation_date}): ${ep.summary.substring(0, 100)}...`
    ).join('\n');

    return {
      content: [{
        type: 'text',
        text: `# Search Results for "${args.query}"\n\n${formatted}`
      }]
    };
  },

  // Working Memory Handlers
  save_to_scratchpad: async (args) => {
    const result = await working.saveToScratchpad({
      key: args.key,
      value: args.value,
      context: args.context || 'general',
      expiresInHours: args.expiresInHours || 24
    });

    return {
      content: [{
        type: 'text',
        text: `📝 Saved to scratchpad:\n**${args.key}** = "${args.value.substring(0, 100)}${args.value.length > 100 ? '...' : ''}"\nContext: ${result.context}\nExpires: ${result.expires_at}`
      }]
    };
  },

  get_from_scratchpad: async (args) => {
    const result = await working.getFromScratchpad(args.key);

    if (!result) {
      return {
        content: [{
          type: 'text',
          text: `No scratchpad entry found for key: ${args.key}`
        }]
      };
    }

    return {
      content: [{
        type: 'text',
        text: `📝 **${args.key}:**\n${result.value}\n\n(Source: ${result.source})`
      }]
    };
  },

  get_full_scratchpad: async () => {
    const results = await working.getSessionScratchpad();

    if (results.length === 0) {
      return {
        content: [{
          type: 'text',
          text: '📝 Scratchpad is empty.'
        }]
      };
    }

    const formatted = results.map(item =>
      `- **${item.key}** [${item.context}]: ${item.value.substring(0, 50)}...`
    ).join('\n');

    return {
      content: [{
        type: 'text',
        text: `# 📝 Current Scratchpad (${results.length} items)\n\n${formatted}`
      }]
    };
  },

  clear_scratchpad: async (args) => {
    if (!args.confirm) {
      return {
        content: [{
          type: 'text',
          text: '⚠️ Please confirm by setting confirm: true'
        }]
      };
    }

    const result = await working.clearScratchpad();
    return {
      content: [{
        type: 'text',
        text: `🗑️ Scratchpad cleared: ${result.cleared} items removed.`
      }]
    };
  },

  // Reflection Handlers
  reflect_on_memories: async (args) => {
    const results = await reflection.runReflectionAnalysis();

    let output = '# 🔍 Memory Reflection Analysis\n\n';

    if (args.includeContradictions !== false && results.contradictions.length > 0) {
      output += `## ⚠️ Potential Contradictions (${results.contradictions.length})\n`;
      results.contradictions.slice(0, 5).forEach(c => {
        output += `- **${c.memory1.key}** vs **${c.memory2.key}**\n`;
      });
      output += '\n';
    }

    if (args.includeConsolidation !== false && results.consolidationCandidates.length > 0) {
      output += `## 📦 Consolidation Suggestions (${results.consolidationCandidates.length})\n`;
      results.consolidationCandidates.forEach(c => {
        output += `- ${c.suggestion}\n`;
      });
    }

    if (results.contradictions.length === 0 && results.consolidationCandidates.length === 0) {
      output += '✅ Memory system looks healthy! No issues found.';
    }

    return {
      content: [{
        type: 'text',
        text: output
      }]
    };
  },

  get_unresolved_findings: async (args) => {
    const findings = await reflection.getUnresolvedFindings(args.limit || 10);

    if (findings.length === 0) {
      return {
        content: [{
          type: 'text',
          text: '✅ No unresolved reflection findings.'
        }]
      };
    }

    const formatted = findings.map(f =>
      `- [${f.id}] **${f.reflection_type}**: ${f.finding}\n  Recommendation: ${f.recommendation || 'None'}`
    ).join('\n');

    return {
      content: [{
        type: 'text',
        text: `# Unresolved Findings\n\n${formatted}`
      }]
    };
  },

  resolve_finding: async (args) => {
    const result = await reflection.resolveReflection(args.findingId);

    if (!result) {
      return {
        content: [{
          type: 'text',
          text: `Finding ${args.findingId} not found.`
        }]
      };
    }

    return {
      content: [{
        type: 'text',
        text: `✅ Finding ${args.findingId} marked as resolved.`
      }]
    };
  },

  // Reinforcement Handlers
  reinforce_memory: async (args) => {
    const result = await reinforcement.reinforceMemory(
      args.memoryType,
      args.key,
      args.boost || 0.1
    );

    if (!result) {
      return {
        content: [{
          type: 'text',
          text: `Memory not found: ${args.memoryType}/${args.key}`
        }]
      };
    }

    return {
      content: [{
        type: 'text',
        text: `💪 Memory reinforced:\n**${args.key}**\nAccess count: ${result.access_count}\nReinforcement score: ${result.reinforcement_score?.toFixed(2) || 'N/A'}`
      }]
    };
  },

  get_memory_health: async (args) => {
    const health = {
      mostAccessed: [],
      leastAccessed: [],
      accessStats: []
    };

    health.mostAccessed = await reinforcement.getMostAccessedMemories(5);

    if (args.includeStaleMemories) {
      health.leastAccessed = await reinforcement.getLeastAccessedMemories(5);
    }

    if (args.includeAccessStats) {
      health.accessStats = await reinforcement.getAccessStatistics(7);
    }

    let output = '# 🏥 Memory Health Report\n\n';

    output += '## 🔥 Most Accessed Memories\n';
    health.mostAccessed.forEach(m => {
      output += `- **${m.key}** (${m.type}): ${m.access_count} accesses, score: ${m.reinforcement_score?.toFixed(2) || 'N/A'}\n`;
    });

    if (health.leastAccessed.length > 0) {
      output += '\n## 💤 Potentially Stale Memories\n';
      health.leastAccessed.forEach(m => {
        output += `- **${m.key}**: Never accessed, importance: ${m.importance}\n`;
      });
    }

    if (health.accessStats.length > 0) {
      output += '\n## 📊 Access Statistics (Last 7 Days)\n';
      health.accessStats.forEach(s => {
        output += `- ${s.memory_type}/${s.access_type}: ${s.count} (${s.unique_memories} unique)\n`;
      });
    }

    return {
      content: [{
        type: 'text',
        text: output
      }]
    };
  },

  apply_memory_maintenance: async (args) => {
    const results = {
      decay: null,
      shortTermCleanup: null,
      workingCleanup: null
    };

    results.decay = await reinforcement.applyReinforcementDecay(args.decayRate || 0.05);

    if (args.cleanupExpired) {
      results.shortTermCleanup = await shortTermMemory.cleanupExpired();
      results.workingCleanup = await working.cleanupExpiredWorkingMemory();
    }

    let output = '# 🔧 Memory Maintenance Complete\n\n';
    output += `- Reinforcement decay applied: ${results.decay.updated} memories (rate: ${results.decay.decayRate})\n`;

    if (results.shortTermCleanup) {
      output += `- Short-term cleanup: ${results.shortTermCleanup.deletedCount || 0} expired items\n`;
    }
    if (results.workingCleanup) {
      output += `- Working memory cleanup: ${results.workingCleanup.cleaned} expired items\n`;
    }

    return {
      content: [{
        type: 'text',
        text: output
      }]
    };
  },
};

// Merge V5 tools into the main definitions
const allToolDefinitions = [...baseToolDefinitions, ...v5ToolDefinitions];
const allToolHandlers = { ...toolHandlers, ...v5ToolHandlers };

/**
 * Handle a tool call
 */
export async function handleToolCall(name, args) {
  logger.debug(`[Tool Call] ${name}`, JSON.stringify(args));
  
  const handler = allToolHandlers[name];
  if (!handler) {
    throw new Error(`Unknown tool: ${name}`);
  }

  try {
    return await handler(args || {});
  } catch (error) {
    logger.error(`[Tool Error] ${name}:`, error.message);
    throw toMcpError(error);
  }
}

// Export merged definitions
export { allToolDefinitions as toolDefinitions };

export default {
  toolDefinitions: allToolDefinitions,
  toolHandlers: allToolHandlers,
  handleToolCall,
};
