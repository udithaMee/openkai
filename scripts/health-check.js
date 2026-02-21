#!/usr/bin/env node
/**
 * Kai Memory System V3 - Health Check Script
 * Verifies that all components are running and accessible
 */

import pg from 'pg';
import { createClient } from 'redis';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from .env file
const envPath = join(__dirname, '..', '.env');
try {
  const envContent = readFileSync(envPath, 'utf-8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      const [, key, value] = match;
      process.env[key.trim()] = value.trim();
    }
  });
} catch (error) {
  console.warn('⚠ Could not load .env file, using environment variables');
}

const config = {
  postgres: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT) || 5432,
    database: process.env.POSTGRES_DB || 'kai',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD,
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    optional: process.env.REDIS_OPTIONAL === 'true',
  },
};

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

async function checkPostgreSQL() {
  log('\n📊 Checking PostgreSQL...', colors.blue);

  const pool = new pg.Pool(config.postgres);

  try {
    const start = Date.now();
    const client = await pool.connect();
    const latency = Date.now() - start;

    // Test query
    const result = await client.query('SELECT NOW() as current_time, version() as version');
    const version = result.rows[0].version.split(' ')[1];

    // Check tables exist
    const tables = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name LIKE 'kai_%'
      ORDER BY table_name
    `);

    client.release();
    await pool.end();

    log(`✓ PostgreSQL ${version} is accessible`, colors.green);
    log(`  Connection latency: ${latency}ms`, colors.green);
    log(`  Tables found: ${tables.rows.length}`, colors.green);
    tables.rows.forEach(row => {
      log(`    - ${row.table_name}`, colors.green);
    });

    return { status: 'healthy', latency, tables: tables.rows.length };
  } catch (error) {
    log(`✗ PostgreSQL connection failed: ${error.message}`, colors.red);
    await pool.end();
    return { status: 'unhealthy', error: error.message };
  }
}

async function checkRedis() {
  log('\n🔴 Checking Redis...', colors.blue);

  const client = createClient({ url: config.redis.url });

  try {
    const start = Date.now();
    await client.connect();
    const latency = Date.now() - start;

    // Test ping
    const pingResult = await client.ping();

    // Get info
    const info = await client.info();
    const version = info.match(/redis_version:([^\r\n]+)/)?.[1] || 'unknown';

    // Test set/get
    await client.set('health:check', 'ok', { EX: 10 });
    const testValue = await client.get('health:check');

    await client.quit();

    log(`✓ Redis ${version} is accessible`, colors.green);
    log(`  Connection latency: ${latency}ms`, colors.green);
    log(`  Ping: ${pingResult}`, colors.green);
    log(`  Set/Get test: ${testValue === 'ok' ? 'passed' : 'failed'}`, colors.green);

    return { status: 'healthy', latency, version };
  } catch (error) {
    if (config.redis.optional) {
      log(`⚠ Redis connection failed (optional): ${error.message}`, colors.yellow);
      log(`  System will run in degraded mode without caching`, colors.yellow);
      return { status: 'degraded', error: error.message };
    } else {
      log(`✗ Redis connection failed: ${error.message}`, colors.red);
      return { status: 'unhealthy', error: error.message };
    }
  }
}

async function checkDatabaseSchema() {
  log('\n📋 Checking Database Schema...', colors.blue);

  const pool = new pg.Pool(config.postgres);

  try {
    const client = await pool.connect();

    // Check required tables
    const requiredTables = [
      'kai_core_memories',
      'kai_long_term_memories',
      'kai_short_term_memories',
      'kai_memory_connections',
      'kai_emergent_patterns',
    ];

    const missingTables = [];

    for (const table of requiredTables) {
      const result = await client.query(
        `SELECT EXISTS (
          SELECT FROM information_schema.tables
          WHERE table_schema = 'public'
          AND table_name = $1
        )`,
        [table]
      );

      if (!result.rows[0].exists) {
        missingTables.push(table);
      }
    }

    client.release();
    await pool.end();

    if (missingTables.length === 0) {
      log(`✓ All required tables exist`, colors.green);
      return { status: 'healthy', tables: requiredTables.length };
    } else {
      log(`✗ Missing tables: ${missingTables.join(', ')}`, colors.red);
      log(`  Run migrations: npm run migrate`, colors.yellow);
      return { status: 'unhealthy', missing: missingTables };
    }
  } catch (error) {
    log(`✗ Schema check failed: ${error.message}`, colors.red);
    await pool.end();
    return { status: 'unhealthy', error: error.message };
  }
}

async function getMemoryStats() {
  log('\n📈 Memory Statistics...', colors.blue);

  const pool = new pg.Pool(config.postgres);

  try {
    const client = await pool.connect();

    // Get counts from each table
    const core = await client.query('SELECT COUNT(*) as count FROM kai_core_memories');
    const longterm = await client.query('SELECT COUNT(*) as count FROM kai_long_term_memories');
    const shortterm = await client.query('SELECT COUNT(*) as count FROM kai_short_term_memories');
    const connections = await client.query('SELECT COUNT(*) as count FROM kai_memory_connections');
    const patterns = await client.query('SELECT COUNT(*) as count FROM kai_emergent_patterns');

    client.release();
    await pool.end();

    const stats = {
      core: parseInt(core.rows[0].count),
      longterm: parseInt(longterm.rows[0].count),
      shortterm: parseInt(shortterm.rows[0].count),
      connections: parseInt(connections.rows[0].count),
      patterns: parseInt(patterns.rows[0].count),
    };

    log(`  Core memories: ${stats.core}`, colors.green);
    log(`  Long-term memories: ${stats.longterm}`, colors.green);
    log(`  Short-term memories: ${stats.shortterm}`, colors.green);
    log(`  Memory connections: ${stats.connections}`, colors.green);
    log(`  Emergent patterns: ${stats.patterns}`, colors.green);
    log(`  Total: ${Object.values(stats).reduce((a, b) => a + b, 0)}`, colors.green);

    return { status: 'healthy', stats };
  } catch (error) {
    log(`✗ Stats query failed: ${error.message}`, colors.red);
    await pool.end();
    return { status: 'unhealthy', error: error.message };
  }
}

async function main() {
  log('==================================================', colors.blue);
  log('  Kai Memory System V3 - Health Check', colors.blue);
  log('==================================================', colors.blue);

  const results = {
    postgres: await checkPostgreSQL(),
    redis: await checkRedis(),
    schema: await checkDatabaseSchema(),
    stats: await getMemoryStats(),
  };

  log('\n==================================================', colors.blue);
  log('  Health Check Summary', colors.blue);
  log('==================================================', colors.blue);

  const overallHealthy =
    results.postgres.status === 'healthy' &&
    results.schema.status === 'healthy' &&
    (results.redis.status === 'healthy' || results.redis.status === 'degraded');

  if (overallHealthy) {
    log('\n✓ System is HEALTHY', colors.green);
    if (results.redis.status === 'degraded') {
      log('  ⚠ Running in degraded mode (Redis unavailable)', colors.yellow);
    }
    process.exit(0);
  } else {
    log('\n✗ System is UNHEALTHY', colors.red);
    log('\nTroubleshooting:', colors.yellow);
    log('  1. Check Docker containers: docker-compose -f docker/docker-compose.yml ps', colors.yellow);
    log('  2. Check logs: docker-compose -f docker/docker-compose.yml logs', colors.yellow);
    log('  3. Verify .env configuration', colors.yellow);
    log('  4. Run migrations: npm run migrate', colors.yellow);
    process.exit(1);
  }
}

main().catch(error => {
  log(`\n✗ Health check failed: ${error.message}`, colors.red);
  log(error.stack, colors.red);
  process.exit(1);
});
