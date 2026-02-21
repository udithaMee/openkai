# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repository contains **OpenKai** - a PostgreSQL + SQLite hybrid MCP (Model Context Protocol) server that provides persistent memory capabilities for AI interactions. The system features modular architecture, episodic memory, working memory scratchpad, reflection engine, memory reinforcement, goals tracking, emotional intelligence, temporal queries, and memory consolidation.

## Architecture

### Directory Structure

```
openkai/
├── src/server/                    # Main server code
│   ├── index.js                   # MCP server entry point
│   ├── config.js                  # Environment configuration
│   ├── database/                  # Database layer
│   │   ├── index.js               # Database exports
│   │   ├── postgres.js            # PostgreSQL connection & queries
│   │   ├── redis.js               # Redis (legacy fallback)
│   │   └── sqlite-cache.js        # SQLite cache (active)
│   ├── memory/                    # Memory operations
│   │   ├── index.js               # Memory exports
│   │   ├── core.js                # Core memory CRUD
│   │   ├── longterm.js            # Long-term memory CRUD
│   │   ├── shortterm.js           # Short-term memory CRUD
│   │   ├── episodic.js            # Episodic memories (conversation summaries)
│   │   ├── working.js             # Working memory (scratchpad)
│   │   ├── reflection.js          # Reflection engine
│   │   ├── reinforcement.js       # Memory reinforcement
│   │   ├── goals.js               # Goals & projects tracking
│   │   ├── emotions.js            # Emotional intelligence
│   │   ├── consolidation.js       # Memory consolidation & promotion
│   │   └── temporal.js            # Temporal queries
│   ├── tools/                     # MCP tool definitions
│   │   ├── index.js               # Base tool registry & handlers
│   │   └── v5-tools.js            # Goals, temporal, emotions, consolidation tools
│   └── utils/                     # Utilities
│       ├── index.js               # Utils exports
│       ├── logger.js              # Logging
│       ├── errors.js              # Custom errors
│       └── validation.js          # Input validation
├── docker/                        # Docker infrastructure
│   ├── docker-compose.yml         # PostgreSQL container
│   ├── postgres/init.sql          # Database schema
│   └── redis/redis.conf           # Redis configuration (legacy)
├── scripts/                       # Operational scripts
├── config/                        # Configuration templates
├── .env                           # Environment configuration (not committed)
├── .env.example                   # Environment template
├── package.json                   # Bun dependencies
├── bun.lock                       # Bun lockfile
└── README.md                      # Full documentation
```

### Core Components

- **src/server/index.js**: Main MCP server entry point
- **src/server/config.js**: Environment-based configuration with validation
- **src/server/database/**: Database connection layer (PostgreSQL + SQLite cache)
- **src/server/memory/**: Memory CRUD operations separated by type
- **src/server/tools/**: MCP tool definitions and handlers

### Database Schema

The system uses PostgreSQL tables:
- `kai_core_memories`: Permanent memories that should never be forgotten
- `kai_long_term_memories`: Important memories organized by category with strength ratings
- `kai_short_term_memories`: Temporary memories with expiration dates
- `kai_episodic_memories`: Conversation summaries with key points and decisions
- `kai_working_memory`: Session-based scratchpad for temporary notes
- `kai_reflection_log`: Reflection findings for memory health
- `kai_memory_access_log`: Access analytics for reinforcement
- `kai_memory_connections`: Memory relationship graph
- `kai_emergent_patterns`: Pattern discovery
- `kai_goals`: Goals and projects tracking
- `kai_goal_milestones`: Goal milestones/checkpoints
- `kai_goal_activities`: Goal activity log
- `kai_consolidation_log`: Memory consolidation history
- `kai_temporal_context`: Daily context summaries
- `kai_system_metadata`: Schema version and system state

### Memory Types

1. **Core Memories**: Permanent, high-importance memories (never expire)
2. **Long-term Memories**: Categorized memories with importance and strength ratings
3. **Short-term Memories**: Temporary memories with configurable expiration
4. **Episodic Memories**: Conversation summaries capturing context and outcomes
5. **Working Memory**: Session-based temporary scratchpad for active work

## Runtime

OpenKai uses **Bun** runtime instead of Node.js for significantly better performance:
- 20x faster startup (~60ms vs ~1200ms)
- 20x faster package installation
- Built-in hot reload for development
- Full Node.js compatibility

## Development Commands

### Starting the MCP Server
```bash
bun start
# or with hot reload:
bun run dev
```

### Starting Docker Infrastructure
```bash
bun run docker:up
```

### Health Check
```bash
bun run health
```

### Running Tests
```bash
bun test
```

## Database Configuration

Configuration is via environment variables (`.env` file):
- `POSTGRES_HOST`: localhost
- `POSTGRES_PORT`: 5433 (Docker)
- `POSTGRES_DB`: kai
- `POSTGRES_USER`: postgres
- `POSTGRES_PASSWORD`: (set in .env - do not commit)
- `CACHE_BACKEND`: sqlite (default)

## MCP Tools Available (51 tools)

**Core Memory Operations:**
- `save_core_memory`, `update_core_memory`, `delete_core_memory`

**Long-term Memory Operations:**
- `save_long_term_memory`, `update_long_term_memory`, `delete_long_term_memory`

**Short-term Memory Operations:**
- `save_short_term_memory`, `delete_short_term_memory`

**Utility Operations:**
- `load_complete_memory`, `search_memories`, `get_memory_statistics`
- `cleanup_expired_memories`, `apply_importance_decay`

**Episodic Memory (Conversation Summaries):**
- `save_episodic_memory`, `get_episodic_memories`, `search_episodes`

**Working Memory (Scratchpad):**
- `save_to_scratchpad`, `get_from_scratchpad`, `get_full_scratchpad`, `clear_scratchpad`

**Reflection Engine:**
- `reflect_on_memories`, `get_unresolved_findings`, `resolve_finding`

**Memory Reinforcement:**
- `reinforce_memory`, `get_memory_health`, `apply_memory_maintenance`

**Goals & Projects:**
- `create_goal`, `update_goal`, `update_goal_progress`
- `get_active_goals`, `get_goal_details`, `add_goal_milestone`
- `complete_milestone`, `log_goal_activity`, `get_neglected_goals`, `get_goal_stats`

**Temporal Queries:**
- `get_memories_by_time`, `get_date_summary`, `get_weekly_summary`, `get_activity_timeline`

**Emotional Intelligence:**
- `tag_memory_emotion`, `get_memories_by_emotion`, `get_emotional_distribution`
- `get_emotional_trend`, `auto_tag_emotions`

**Memory Consolidation:**
- `run_memory_consolidation`, `get_promotion_candidates`, `promote_memory`
- `get_consolidation_stats`, `strengthen_connections`

## Claude Desktop Configuration

Update your MCP client configuration:
```json
{
  "mcpServers": {
    "openkai": {
      "command": "bun",
      "args": ["/path/to/openkai/src/server/index.js"],
      "env": {
        "POSTGRES_PASSWORD": "your-password-here"
      }
    }
  }
}
```

**Note:** Replace `/path/to/openkai/src/server/index.js` with your actual path.

## Security Considerations

- Database credentials are in `.env` (not committed)
- Input sanitization prevents SQL injection
- Data validation includes size limits and character filtering
- Checksum verification for data integrity

## Development Notes

- **Runtime:** Bun (20x faster than Node.js, full compatibility)
- Uses ES modules (`"type": "module"` in package.json)
- Built on @modelcontextprotocol/sdk for MCP compliance
- PostgreSQL connection pooling with timeout handling
- SQLite in-memory cache for ultra-fast reads
- Hot reload available with `bun --hot` for development
