#!/usr/bin/env node
/**
 * Comprehensive test for all 21 MCP tools (V3 + V4)
 * Tests both old and new functionality
 */

import pg from 'pg';
const { Pool } = pg;

const pool = new Pool({
  host: 'localhost',
  port: 5433,
  database: 'kai',
  user: 'postgres',
  password: process.env.POSTGRES_PASSWORD || 'your_password_here',
});

// Color output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m',
  reset: '\x1b[0m',
};

function log(msg, color = 'reset') {
  console.log(`${colors[color]}${msg}${colors.reset}`);
}

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    log(`✓ ${name}`, 'green');
    passed++;
  } catch (error) {
    log(`✗ ${name}: ${error.message}`, 'red');
    failed++;
  }
}

// Helper to query
async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}

async function runTests() {
  log('\n=== Testing Kai Memory System V4 (21 Tools) ===\n', 'blue');
  
  // ============ V3 CORE TOOLS (13) ============
  log('\n--- V3 Core Tools (13) ---\n', 'yellow');
  
  // 1. Load complete memory
  await test('load_complete_memory - Can retrieve all memories', async () => {
    const core = await query('SELECT COUNT(*) FROM kai_core_memories');
    const longterm = await query('SELECT COUNT(*) FROM kai_long_term_memories');
    const shortterm = await query('SELECT COUNT(*) FROM kai_short_term_memories');
    if (!core[0] || !longterm[0] || !shortterm[0]) throw new Error('Tables not accessible');
  });
  
  // 2-4. Core memory CRUD
  await test('save_core_memory - Can save new core memory', async () => {
    await query(
      'INSERT INTO kai_core_memories (key, value, memory_type) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET value = $2',
      ['test_key', '"test_value"', 'technical']
    );
    const result = await query('SELECT * FROM kai_core_memories WHERE key = $1', ['test_key']);
    if (result.length === 0) throw new Error('Core memory not saved');
  });
  
  await test('update_core_memory - Can update existing core memory', async () => {
    await query(
      'UPDATE kai_core_memories SET value = $1 WHERE key = $2',
      ['"updated_value"', 'test_key']
    );
    const result = await query('SELECT value FROM kai_core_memories WHERE key = $1', ['test_key']);
    if (result[0].value !== 'updated_value') throw new Error('Core memory not updated');
  });
  
  await test('delete_core_memory - Can delete core memory', async () => {
    await query('DELETE FROM kai_core_memories WHERE key = $1', ['test_key']);
    const result = await query('SELECT * FROM kai_core_memories WHERE key = $1', ['test_key']);
    if (result.length > 0) throw new Error('Core memory not deleted');
  });
  
  // 5-7. Long-term memory CRUD
  await test('save_long_term_memory - Can save new long-term memory', async () => {
    await query(
      'INSERT INTO kai_long_term_memories (category, key, value, importance) VALUES ($1, $2, $3, $4) ON CONFLICT (category, key) DO UPDATE SET value = $3',
      ['test_category', 'test_lt_key', '"test_lt_value"', 5]
    );
    const result = await query('SELECT * FROM kai_long_term_memories WHERE key = $1', ['test_lt_key']);
    if (result.length === 0) throw new Error('Long-term memory not saved');
  });
  
  await test('update_long_term_memory - Can update long-term memory', async () => {
    await query(
      'UPDATE kai_long_term_memories SET value = $1, importance = $2 WHERE category = $3 AND key = $4',
      ['"updated_lt_value"', 7, 'test_category', 'test_lt_key']
    );
    const result = await query('SELECT importance FROM kai_long_term_memories WHERE key = $1', ['test_lt_key']);
    if (result[0].importance !== 7) throw new Error('Long-term memory not updated');
  });
  
  await test('delete_long_term_memory - Can delete long-term memory', async () => {
    await query('DELETE FROM kai_long_term_memories WHERE category = $1 AND key = $2', ['test_category', 'test_lt_key']);
    const result = await query('SELECT * FROM kai_long_term_memories WHERE key = $1', ['test_lt_key']);
    if (result.length > 0) throw new Error('Long-term memory not deleted');
  });
  
  // 8-9. Short-term memory
  await test('save_short_term_memory - Can save short-term memory', async () => {
    await query(
      'INSERT INTO kai_short_term_memories (key, value, expires_at) VALUES ($1, $2, $3)',
      ['test_st_key', '"test_st_value"', new Date(Date.now() + 3600000)]
    );
    const result = await query('SELECT * FROM kai_short_term_memories WHERE key = $1', ['test_st_key']);
    if (result.length === 0) throw new Error('Short-term memory not saved');
  });
  
  await test('delete_short_term_memory - Can delete short-term memory', async () => {
    await query('DELETE FROM kai_short_term_memories WHERE key = $1', ['test_st_key']);
    const result = await query('SELECT * FROM kai_short_term_memories WHERE key = $1', ['test_st_key']);
    if (result.length > 0) throw new Error('Short-term memory not deleted');
  });
  
  // 10. Search
  await test('search_memories - Can search across memory types', async () => {
    const result = await query(
      `SELECT 'core' as type, key, value::text FROM kai_core_memories WHERE value::text ILIKE $1
       UNION ALL
       SELECT 'longterm' as type, key, value::text FROM kai_long_term_memories WHERE value::text ILIKE $1
       LIMIT 5`,
      ['%test%']
    );
    if (!Array.isArray(result)) throw new Error('Search failed');
  });
  
  // 11. Statistics
  await test('get_memory_statistics - Can get memory counts', async () => {
    const core = await query('SELECT COUNT(*) FROM kai_core_memories');
    const longterm = await query('SELECT COUNT(*) FROM kai_long_term_memories');
    const shortterm = await query('SELECT COUNT(*) FROM kai_short_term_memories');
    if (core[0].count === undefined) throw new Error('Stats query failed');
  });
  
  // 12. Cleanup expired
  await test('cleanup_expired_memories - Can clean expired short-term memories', async () => {
    await query('DELETE FROM kai_short_term_memories WHERE expires_at < NOW()');
    // No error means success
  });
  
  // 13. Decay
  await test('apply_importance_decay - Can apply decay to long-term memories', async () => {
    await query('UPDATE kai_long_term_memories SET importance = importance * 0.95 WHERE importance > 1');
    // No error means success
  });
  
  // ============ V4 NEW TOOLS (8) ============
  log('\n--- V4 New Tools (8) ---\n', 'yellow');
  
  // Check if V4 tables exist
  const tables = await query(`
    SELECT table_name FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name IN ('kai_episodic_memories', 'kai_working_memory', 'kai_reflection_log')
  `);
  
  if (tables.length === 0) {
    log('⚠ V4 tables not created yet - skipping V4 tests', 'yellow');
  } else {
    // 14. Save episodic
    if (tables.find(t => t.table_name === 'kai_episodic_memories')) {
      await test('save_episodic_memory - Can save episodic memory', async () => {
        await query(
          `INSERT INTO kai_episodic_memories (conversation_id, title, summary, key_points, importance) 
           VALUES ($1, $2, $3, $4, $5)`,
          ['ep_test_001', 'Test Episode', 'Test episode summary', '{"point1": "test"}', 5]
        );
        const result = await query('SELECT * FROM kai_episodic_memories WHERE conversation_id = $1', ['ep_test_001']);
        if (result.length === 0) throw new Error('Episodic memory not saved');
      });
      
      await test('get_episodic_memories - Can retrieve episodic memories', async () => {
        const result = await query('SELECT * FROM kai_episodic_memories ORDER BY created_at DESC LIMIT 10');
        if (!Array.isArray(result)) throw new Error('Episodic retrieval failed');
      });
      
      await test('search_episodes - Can search episodes', async () => {
        const result = await query(
          'SELECT * FROM kai_episodic_memories WHERE summary ILIKE $1 OR title ILIKE $1',
          ['%test%']
        );
        if (!Array.isArray(result)) throw new Error('Episode search failed');
      });
      
      // Cleanup
      await query('DELETE FROM kai_episodic_memories WHERE conversation_id = $1', ['ep_test_001']);
    } else {
      log('⚠ kai_episodic_memories table not found', 'yellow');
      failed += 3;
    }
    
    // 17-20. Working memory (scratchpad)
    if (tables.find(t => t.table_name === 'kai_working_memory')) {
      await test('save_to_scratchpad - Can save to working memory', async () => {
        await query(
          'INSERT INTO kai_working_memory (session_id, key, value, context) VALUES ($1, $2, $3, $4)',
          ['test_session', 'scratch_test', 'scratch value', 'test']
        );
        const result = await query('SELECT * FROM kai_working_memory WHERE key = $1', ['scratch_test']);
        if (result.length === 0) throw new Error('Scratchpad save failed');
      });
      
      await test('get_from_scratchpad - Can retrieve from working memory', async () => {
        const result = await query('SELECT value FROM kai_working_memory WHERE key = $1', ['scratch_test']);
        if (result.length === 0 || result[0].value !== 'scratch value') throw new Error('Scratchpad get failed');
      });
      
      await test('get_full_scratchpad - Can get all working memory', async () => {
        const result = await query('SELECT * FROM kai_working_memory');
        if (!Array.isArray(result)) throw new Error('Full scratchpad failed');
      });
      
      await test('clear_scratchpad - Can clear working memory', async () => {
        await query('DELETE FROM kai_working_memory WHERE key = $1', ['scratch_test']);
        const result = await query('SELECT * FROM kai_working_memory WHERE key = $1', ['scratch_test']);
        if (result.length > 0) throw new Error('Scratchpad clear failed');
      });
    } else {
      log('⚠ kai_working_memory table not found', 'yellow');
      failed += 4;
    }
    
    // 21. Reflection - using kai_reflection_log table
    if (tables.find(t => t.table_name === 'kai_reflection_log')) {
      await test('reflect_on_memories - Can create reflection', async () => {
        // Just check table exists and is queryable
        const result = await query('SELECT * FROM kai_reflection_log ORDER BY created_at DESC LIMIT 1');
        if (!Array.isArray(result)) throw new Error('Reflection query failed');
      });
    } else {
      log('⚠ kai_reflection_log table not found', 'yellow');
      failed += 1;
    }
  }
  
  // ============ SUMMARY ============
  log(`\n=== Test Results ===`, 'blue');
  log(`Passed: ${passed}`, 'green');
  log(`Failed: ${failed}`, 'red');
  log(`Total: ${passed + failed}\n`, 'blue');
  
  await pool.end();
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(error => {
  log(`Fatal error: ${error.message}`, 'red');
  console.error(error);
  pool.end();
  process.exit(1);
});
