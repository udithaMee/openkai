#!/usr/bin/env bun

/**
 * Phase 2 Performance Benchmark
 * Compare SQLite vs Redis cache performance
 * 
 * Usage: POSTGRES_PASSWORD=your_password bun run scripts/tests/benchmark-phase2.js
 */

import { performance } from 'perf_hooks';
import { initializeSQLiteCache, get as sqliteGet, set as sqliteSet, closeSQLiteCache } from './src/server/database/sqlite-cache.js';
import { initializeRedis, get as redisGet, set as redisSet, closeRedis, isAvailable as isRedisAvailable } from './src/server/database/redis.js';

console.log('='.repeat(70));
console.log('  Kai Memory System - Phase 2 Performance Benchmark');
console.log('='.repeat(70));
console.log();

async function benchmarkSQLite() {
  console.log('📊 Benchmarking SQLite Cache...');

  initializeSQLiteCache();

  const iterations = 10000;
  const testData = { user: 'TestUser', memory: 'Test memory content', timestamp: Date.now() };

  // Write benchmark
  const writeStart = performance.now();
  for (let i = 0; i < iterations; i++) {
    sqliteSet(`test_key_${i}`, testData, 300);
  }
  const writeTime = performance.now() - writeStart;

  // Read benchmark
  const readStart = performance.now();
  for (let i = 0; i < iterations; i++) {
    sqliteGet(`test_key_${i}`);
  }
  const readTime = performance.now() - readStart;

  closeSQLiteCache();

  return {
    backend: 'SQLite',
    writes: iterations,
    writeTime: writeTime.toFixed(2),
    writeOpsPerSec: (iterations / (writeTime / 1000)).toFixed(0),
    avgWriteMs: (writeTime / iterations).toFixed(4),
    reads: iterations,
    readTime: readTime.toFixed(2),
    readOpsPerSec: (iterations / (readTime / 1000)).toFixed(0),
    avgReadMs: (readTime / iterations).toFixed(4),
  };
}

async function benchmarkRedis() {
  console.log('📊 Benchmarking Redis Cache...');

  await initializeRedis();

  if (!isRedisAvailable()) {
    console.log('⚠️  Redis not available, skipping benchmark');
    return null;
  }

  const iterations = 10000;
  const testData = { user: 'TestUser', memory: 'Test memory content', timestamp: Date.now() };

  // Write benchmark
  const writeStart = performance.now();
  for (let i = 0; i < iterations; i++) {
    await redisSet(`test_key_${i}`, testData, 300);
  }
  const writeTime = performance.now() - writeStart;

  // Read benchmark
  const readStart = performance.now();
  for (let i = 0; i < iterations; i++) {
    await redisGet(`test_key_${i}`);
  }
  const readTime = performance.now() - readStart;

  await closeRedis();

  return {
    backend: 'Redis',
    writes: iterations,
    writeTime: writeTime.toFixed(2),
    writeOpsPerSec: (iterations / (writeTime / 1000)).toFixed(0),
    avgWriteMs: (writeTime / iterations).toFixed(4),
    reads: iterations,
    readTime: readTime.toFixed(2),
    readOpsPerSec: (iterations / (readTime / 1000)).toFixed(0),
    avgReadMs: (readTime / iterations).toFixed(4),
  };
}

async function runBenchmarks() {
  const results = [];

  // Benchmark SQLite
  const sqliteResults = await benchmarkSQLite();
  results.push(sqliteResults);

  console.log();

  // Benchmark Redis (if available)
  try {
    const redisResults = await benchmarkRedis();
    if (redisResults) {
      results.push(redisResults);
    }
  } catch (error) {
    console.log(`⚠️  Redis benchmark failed: ${error.message}`);
  }

  console.log();
  console.log('='.repeat(70));
  console.log('  Results Summary');
  console.log('='.repeat(70));
  console.log();

  results.forEach(result => {
    console.log(`${result.backend} Cache Performance:`);
    console.log(`  Write: ${result.writeOpsPerSec} ops/sec (avg: ${result.avgWriteMs}ms)`);
    console.log(`  Read:  ${result.readOpsPerSec} ops/sec (avg: ${result.avgReadMs}ms)`);
    console.log();
  });

  if (results.length === 2) {
    const sqlite = results[0];
    const redis = results[1];

    const writeSpeedup = (redis.avgWriteMs / sqlite.avgWriteMs).toFixed(1);
    const readSpeedup = (redis.avgReadMs / sqlite.avgReadMs).toFixed(1);

    console.log('Performance Comparison:');
    console.log(`  SQLite is ${writeSpeedup}x faster for writes`);
    console.log(`  SQLite is ${readSpeedup}x faster for reads`);
    console.log();
  }

  console.log('='.repeat(70));
  console.log('✅ Benchmark complete!');
  console.log('='.repeat(70));
}

runBenchmarks().catch(console.error);
