#!/usr/bin/env bun

/**
 * Kai Memory System V5 - Main MCP Server Entry Point
 * PostgreSQL + SQLite hybrid memory system for Claude Desktop
 * Running on Bun runtime for 20x faster performance
 */

// Ensure .env is loaded from the project directory (for Claude Desktop compatibility)
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = join(__dirname, '..', '..');
process.chdir(PROJECT_ROOT); // Change to project root so Bun loads .env correctly

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';

import { config, validateConfig } from './config.js';
import { initializePool, initializeSchema, closePool, checkConnection as checkPostgres } from './database/postgres.js';
import { initializeRedis, closeRedis, checkConnection as checkRedis, isAvailable as isRedisAvailable } from './database/redis.js';
import { initializeSQLiteCache, closeSQLiteCache, checkConnection as checkSQLite, isAvailable as isSQLiteAvailable } from './database/sqlite-cache.js';
import { cache } from './database/index.js';
import { toolDefinitions, handleToolCall } from './tools/index.js';
import { logger } from './utils/logger.js';
import { toMcpError } from './utils/errors.js';

/**
 * Kai Memory System MCP Server
 */
class KaiMemoryServer {
  constructor() {
    this.server = new Server(
      {
        name: config.server.name,
        version: config.server.version,
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.isInitialized = false;
    this.setupHandlers();
    this.setupErrorHandling();
  }

  /**
   * Set up MCP request handlers
   */
  setupHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return { tools: toolDefinitions };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      
      try {
        return await handleToolCall(name, args);
      } catch (error) {
        logger.error(`Tool execution error (${name}):`, error.message);
        if (error instanceof McpError) throw error;
        throw toMcpError(error);
      }
    });
  }

  /**
   * Set up error handling and graceful shutdown
   */
  setupErrorHandling() {
    this.server.onerror = (error) => {
      logger.error('[MCP Server Error]', error);
    };

    // Graceful shutdown
    const shutdown = async (signal) => {
      logger.info(`Received ${signal}, shutting down...`);

      try {
        await this.server.close();
        closeSQLiteCache(); // Close SQLite cache
        await closeRedis();  // Close Redis (if used)
        await closePool();   // Close PostgreSQL
        logger.info('Shutdown complete');
        process.exit(0);
      } catch (error) {
        logger.error('Error during shutdown:', error);
        process.exit(1);
      }
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    
    // Handle uncaught errors
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught exception:', error);
      shutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled rejection:', reason);
    });
  }

  /**
   * Initialize database connections
   */
  async initializeDatabases() {
    logger.info('Initializing databases...');

    // Initialize PostgreSQL
    try {
      initializePool();
      const pgStatus = await checkPostgres();
      
      if (!pgStatus.connected) {
        throw new Error(`PostgreSQL connection failed: ${pgStatus.error}`);
      }
      
      logger.info(`✅ PostgreSQL connected (${pgStatus.version?.split(' ')[1] || 'unknown'})`);
      
      // Initialize schema (non-blocking - runs in background)
      setImmediate(async () => {
        try {
          await initializeSchema();
        } catch (error) {
          logger.error('Schema initialization failed:', error.message);
        }
      });
    } catch (error) {
      logger.error('❌ PostgreSQL initialization failed:', error.message);
      throw error;
    }

    // Initialize Cache (SQLite or Redis based on config)
    const cacheBackend = config.cache?.backend || 'sqlite';

    if (cacheBackend === 'sqlite') {
      try {
        initializeSQLiteCache();
        const sqliteStatus = await checkSQLite();
        logger.info(`✅ SQLite cache initialized (${sqliteStatus.mode}, ${sqliteStatus.stats?.validEntries || 0} entries)`);
      } catch (error) {
        logger.warn(`⚠️ SQLite cache initialization failed: ${error.message}`);
      }
    } else {
      // Initialize Redis (legacy/optional)
      try {
        await initializeRedis();

        if (isRedisAvailable()) {
          const redisStatus = await checkRedis();
          logger.info(`✅ Redis connected (v${redisStatus.version || 'unknown'})`);
        } else if (config.redis.optional) {
          logger.warn('⚠️ Redis not available - falling back to no caching');
        }
      } catch (error) {
        if (config.redis.optional) {
          logger.warn(`⚠️ Redis connection failed (optional): ${error.message}`);
        } else {
          logger.error('❌ Redis initialization failed:', error.message);
          throw error;
        }
      }
    }

    this.isInitialized = true;
  }

  /**
   * Start the MCP server
   */
  async run() {
    try {
      // Validate configuration
      validateConfig();
      logger.info(`Starting ${config.server.name} v${config.server.version}...`);

      // Initialize databases
      await this.initializeDatabases();

      // Start MCP server with stdio transport
      const transport = new StdioServerTransport();
      await this.server.connect(transport);

      logger.info('🧠 Kai Memory System V5 running!');
      logger.info(`📊 Environment: ${config.server.environment}`);
      logger.info(`🗄️ PostgreSQL: ${config.postgres.host}:${config.postgres.port}/${config.postgres.database}`);

      const cacheBackend = config.cache?.backend || 'sqlite';
      if (cacheBackend === 'sqlite' && isSQLiteAvailable()) {
        logger.info(`⚡ Cache: SQLite (in-memory, ultra-fast)`);
      } else if (isRedisAvailable()) {
        logger.info(`⚡ Cache: Redis ${config.redis.host}:${config.redis.port}`);
      } else {
        logger.info('⚡ Cache: disabled');
      }
      
      logger.info('✅ Ready to serve memory requests');
      
    } catch (error) {
      logger.error('Failed to start Kai Memory Server:', error);
      process.exit(1);
    }
  }
}

// Start the server
const server = new KaiMemoryServer();
server.run().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
