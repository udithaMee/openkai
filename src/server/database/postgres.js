/**
 * Kai Memory System V5 - PostgreSQL Database Module
 * Connection pool management and query helpers
 */

import pg from 'pg';
import { getPostgresConfig, config } from '../config.js';
import { logger } from '../utils/logger.js';

const { Pool } = pg;

// Singleton pool instance
let pool = null;

/**
 * Initialize the PostgreSQL connection pool
 */
export function initializePool() {
  if (pool) {
    return pool;
  }

  const pgConfig = getPostgresConfig();
  
  pool = new Pool(pgConfig);

  // Pool event handlers
  pool.on('connect', (client) => {
    logger.debug('PostgreSQL client connected');
  });

  pool.on('error', (err, client) => {
    logger.error('PostgreSQL pool error:', err.message);
  });

  pool.on('remove', (client) => {
    logger.debug('PostgreSQL client removed from pool');
  });

  return pool;
}

/**
 * Get the connection pool (initialize if needed)
 */
export function getPool() {
  if (!pool) {
    initializePool();
  }
  return pool;
}

/**
 * Execute a query with automatic connection handling
 */
export async function query(text, params = []) {
  const pool = getPool();
  const start = Date.now();
  
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    
    if (duration > 100) {
      logger.warn(`Slow query (${duration}ms):`, text.substring(0, 100));
    } else {
      logger.debug(`Query completed in ${duration}ms`);
    }
    
    return result;
  } catch (error) {
    logger.error('Query error:', error.message);
    throw error;
  }
}

/**
 * Execute a query and return first row
 */
export async function queryOne(text, params = []) {
  const result = await query(text, params);
  return result.rows[0] || null;
}

/**
 * Execute a query and return all rows
 */
export async function queryAll(text, params = []) {
  const result = await query(text, params);
  return result.rows;
}

/**
 * Execute a transaction with automatic rollback on error
 */
export async function transaction(callback) {
  const pool = getPool();
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Check database connectivity
 */
export async function checkConnection() {
  try {
    const result = await query('SELECT NOW() as now, version() as version');
    return {
      connected: true,
      timestamp: result.rows[0].now,
      version: result.rows[0].version,
    };
  } catch (error) {
    return {
      connected: false,
      error: error.message,
    };
  }
}

/**
 * Get pool statistics
 */
export function getPoolStats() {
  const p = getPool();
  return {
    totalCount: p.totalCount,
    idleCount: p.idleCount,
    waitingCount: p.waitingCount,
  };
}

/**
 * Initialize database schema (create tables if not exist)
 */
export async function initializeSchema() {
  logger.info('Initializing database schema...');
  
  try {
    await transaction(async (client) => {
      // Core memories table
      await client.query(`
        CREATE TABLE IF NOT EXISTS kai_core_memories (
          id SERIAL PRIMARY KEY,
          key VARCHAR(100) UNIQUE NOT NULL,
          value JSONB NOT NULL,
          importance INTEGER DEFAULT 10 CHECK (importance BETWEEN 1 AND 10),
          memory_type VARCHAR(50) DEFAULT 'personal' 
            CHECK (memory_type IN ('technical', 'personal', 'preference', 'project', 'relationship')),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          access_count INTEGER DEFAULT 0,
          last_accessed TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Long-term memories table
      await client.query(`
        CREATE TABLE IF NOT EXISTS kai_long_term_memories (
          id SERIAL PRIMARY KEY,
          category VARCHAR(100) NOT NULL,
          key VARCHAR(100) NOT NULL,
          value JSONB NOT NULL,
          importance INTEGER DEFAULT 5 CHECK (importance BETWEEN 1 AND 10),
          memory_strength REAL DEFAULT 5.0,
          memory_type VARCHAR(50) DEFAULT 'personal'
            CHECK (memory_type IN ('technical', 'personal', 'preference', 'project', 'relationship')),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_accessed TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          access_count INTEGER DEFAULT 0,
          UNIQUE(category, key)
        )
      `);

      // Short-term memories table
      await client.query(`
        CREATE TABLE IF NOT EXISTS kai_short_term_memories (
          id SERIAL PRIMARY KEY,
          key VARCHAR(100) NOT NULL,
          value JSONB NOT NULL,
          importance INTEGER DEFAULT 3 CHECK (importance BETWEEN 1 AND 10),
          memory_strength REAL DEFAULT 3.0,
          memory_type VARCHAR(50) DEFAULT 'personal'
            CHECK (memory_type IN ('technical', 'personal', 'preference', 'project', 'relationship')),
          expires_at TIMESTAMP NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_accessed TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          access_count INTEGER DEFAULT 0
        )
      `);

      // Memory connections table
      await client.query(`
        CREATE TABLE IF NOT EXISTS kai_memory_connections (
          id SERIAL PRIMARY KEY,
          source_type VARCHAR(20) NOT NULL,
          source_id INTEGER NOT NULL,
          target_type VARCHAR(20) NOT NULL,
          target_id INTEGER NOT NULL,
          connection_type VARCHAR(50) DEFAULT 'related',
          strength REAL DEFAULT 1.0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_activated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          activation_count INTEGER DEFAULT 0,
          UNIQUE(source_type, source_id, target_type, target_id)
        )
      `);

      // Emergent patterns table
      await client.query(`
        CREATE TABLE IF NOT EXISTS kai_emergent_patterns (
          id SERIAL PRIMARY KEY,
          pattern_type VARCHAR(50) NOT NULL,
          description TEXT,
          memory_ids JSONB NOT NULL,
          confidence REAL DEFAULT 0.5,
          occurrence_count INTEGER DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          is_validated BOOLEAN DEFAULT FALSE
        )
      `);

      // Create indexes for performance (each in separate statement for better error handling)
      const indexes = [
        'CREATE INDEX IF NOT EXISTS idx_kai_core_key ON kai_core_memories(key)',
        'CREATE INDEX IF NOT EXISTS idx_kai_core_type ON kai_core_memories(memory_type)',
        'CREATE INDEX IF NOT EXISTS idx_kai_ltm_category ON kai_long_term_memories(category)',
        'CREATE INDEX IF NOT EXISTS idx_kai_ltm_key ON kai_long_term_memories(category, key)',
        'CREATE INDEX IF NOT EXISTS idx_kai_ltm_strength ON kai_long_term_memories(memory_strength DESC)',
        'CREATE INDEX IF NOT EXISTS idx_kai_ltm_type ON kai_long_term_memories(memory_type)',
        'CREATE INDEX IF NOT EXISTS idx_kai_stm_expires ON kai_short_term_memories(expires_at)',
        'CREATE INDEX IF NOT EXISTS idx_kai_stm_type ON kai_short_term_memories(memory_type)',
        'CREATE INDEX IF NOT EXISTS idx_kai_conn_source ON kai_memory_connections(source_type, source_id)',
        'CREATE INDEX IF NOT EXISTS idx_kai_conn_target ON kai_memory_connections(target_type, target_id)',
        'CREATE INDEX IF NOT EXISTS idx_kai_patterns_type ON kai_emergent_patterns(pattern_type)',
      ];
      
      for (const indexSql of indexes) {
        try {
          await client.query(indexSql);
        } catch (indexError) {
          // Ignore index creation errors (may already exist with different definition)
          logger.debug(`Index creation note: ${indexError.message}`);
        }
      }
    });

    logger.info('✅ Database schema initialized successfully');
    return true;
  } catch (error) {
    logger.error('❌ Schema initialization failed:', error.message);
    throw error;
  }
}

/**
 * Close the connection pool
 */
export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('PostgreSQL connection pool closed');
  }
}

export default {
  initializePool,
  getPool,
  query,
  queryOne,
  queryAll,
  transaction,
  checkConnection,
  getPoolStats,
  initializeSchema,
  closePool,
};
