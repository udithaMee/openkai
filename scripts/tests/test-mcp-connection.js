#!/usr/bin/env bun

/**
 * Test script to verify Kai Memory System MCP functionality
 * Tests PostgreSQL connection and basic memory operations
 * 
 * Usage: POSTGRES_PASSWORD=your_password bun run scripts/tests/test-mcp-connection.js
 */

import { initializePool, query, closePool } from './src/server/database/postgres.js';
import { initializeRedis, closeRedis } from './src/server/database/redis.js';
import * as coreMemory from './src/server/memory/core.js';
import { logger } from './src/server/utils/logger.js';

console.log('='.repeat(60));
console.log('  Kai Memory System - MCP Connection Test');
console.log('='.repeat(60));
console.log();

async function testConnection() {
  try {
    // Test 1: PostgreSQL Connection
    console.log('📊 Test 1: PostgreSQL Connection');
    initializePool();
    const result = await query('SELECT NOW() as timestamp, version() as version');
    console.log('✅ PostgreSQL connected successfully');
    console.log(`   Version: ${result.rows[0].version.split(' ')[1]}`);
    console.log(`   Timestamp: ${result.rows[0].timestamp}`);
    console.log();

    // Test 2: Database Schema Check
    console.log('📋 Test 2: Database Schema');
    const tables = await query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_name LIKE 'kai_%'
      ORDER BY table_name
    `);
    console.log(`✅ Found ${tables.rows.length} tables:`);
    tables.rows.forEach(row => console.log(`   - ${row.table_name}`));
    console.log();

    // Test 3: Memory Counts
    console.log('📈 Test 3: Memory Statistics');
    const stats = await query(`
      SELECT
        (SELECT COUNT(*) FROM kai_core_memories) as core,
        (SELECT COUNT(*) FROM kai_long_term_memories) as long_term,
        (SELECT COUNT(*) FROM kai_short_term_memories) as short_term
    `);
    const { core, long_term, short_term } = stats.rows[0];
    const total = parseInt(core) + parseInt(long_term) + parseInt(short_term);
    console.log(`✅ Memory counts:`);
    console.log(`   Core memories: ${core}`);
    console.log(`   Long-term memories: ${long_term}`);
    console.log(`   Short-term memories: ${short_term}`);
    console.log(`   Total: ${total}`);
    console.log();

    // Test 4: Read a Core Memory
    console.log('🧠 Test 4: Reading Core Memories');
    const memories = await coreMemory.getAll();
    console.log(`✅ Successfully read ${memories.length} core memories`);
    if (memories.length > 0) {
      const sample = memories[0];
      console.log(`   Sample: "${sample.key}" = "${typeof sample.value === 'string' ? sample.value.substring(0, 50) : JSON.stringify(sample.value).substring(0, 50)}..."`);
    }
    console.log();

    // Test 5: Write a Test Memory
    console.log('✍️  Test 5: Writing Test Memory');
    const testKey = 'mcp_test_' + Date.now();
    await coreMemory.save(testKey, 'MCP connection test successful!', 'technical');
    console.log(`✅ Created test memory: ${testKey}`);

    // Verify it was written
    const readBack = await coreMemory.getByKey(testKey);
    console.log(`✅ Verified: ${readBack.value}`);

    // Clean up
    await coreMemory.remove(testKey);
    console.log(`✅ Cleaned up test memory`);
    console.log();

    // Test 6: Redis Connection (optional)
    console.log('🔴 Test 6: Redis Connection');
    try {
      await initializeRedis();
      console.log('✅ Redis connected successfully');
    } catch (error) {
      console.log('⚠️  Redis connection failed (optional):', error.message);
    }
    console.log();

    // Summary
    console.log('='.repeat(60));
    console.log('  ✅ ALL TESTS PASSED - MCP Server is Ready!');
    console.log('='.repeat(60));
    console.log();
    console.log('📋 Summary:');
    console.log(`   ✅ PostgreSQL: Connected`);
    console.log(`   ✅ Database: ${tables.rows.length} tables found`);
    console.log(`   ✅ Memories: ${total} total memories accessible`);
    console.log(`   ✅ Read/Write: Working correctly`);
    console.log();
    console.log('🚀 Your Kai Memory System is ready for Claude Desktop!');
    console.log();

  } catch (error) {
    console.error('❌ TEST FAILED:', error.message);
    console.error('   Stack:', error.stack);
    process.exit(1);
  } finally {
    await closeRedis();
    await closePool();
  }
}

testConnection();
