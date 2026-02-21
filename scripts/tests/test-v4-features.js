#!/usr/bin/env bun
/**
 * Kai Memory System V4 - Feature Test Script
 * 
 * Usage: POSTGRES_PASSWORD=your_password bun run scripts/tests/test-v4-features.js
 */

import { getPool } from './src/server/database/postgres.js';

const pool = getPool();
import * as episodic from './src/server/memory/episodic.js';
import * as working from './src/server/memory/working.js';
import * as reflection from './src/server/memory/reflection.js';
import * as reinforcement from './src/server/memory/reinforcement.js';

async function runTests() {
  console.log('🧪 Kai V4 Feature Tests\n');

  try {
    // Test 1: Episodic Memory
    console.log('1️⃣ Testing Episodic Memory...');
    const episode = await episodic.saveEpisodicMemory({
      conversationId: 'test-v4-' + Date.now(),
      title: 'V4 Test Conversation',
      summary: 'Testing the new V4 episodic memory feature',
      keyPoints: ['Testing save', 'Testing retrieval'],
      importance: 7,
      tags: ['test', 'v4']
    });
    console.log('   ✅ Episodic save:', episode.conversation_id);

    const episodes = await episodic.getRecentEpisodes(1, 5);
    console.log('   ✅ Episodic retrieval:', episodes.length, 'episodes found');

    // Test 2: Working Memory
    console.log('\n2️⃣ Testing Working Memory...');
    await working.saveToScratchpad({
      key: 'test_key',
      value: 'Test value for V4',
      context: 'testing'
    });
    console.log('   ✅ Scratchpad save successful');

    const scratch = await working.getFromScratchpad('test_key');
    console.log('   ✅ Scratchpad retrieval:', scratch?.value);

    // Test 3: Reflection
    console.log('\n3️⃣ Testing Reflection Engine...');
    const analysis = await reflection.runReflectionAnalysis();
    console.log('   ✅ Reflection analysis complete');
    console.log('      Contradictions:', analysis.contradictions.length);
    console.log('      Consolidation candidates:', analysis.consolidationCandidates.length);

    // Test 4: Reinforcement
    console.log('\n4️⃣ Testing Reinforcement...');
    // Get a core memory key to test
    const coreMemory = await pool.query('SELECT key FROM kai_core_memories LIMIT 1');
    if (coreMemory.rows.length > 0) {
      const key = coreMemory.rows[0].key;
      const reinforced = await reinforcement.reinforceMemory('core', key, 0.1);
      console.log('   ✅ Memory reinforced:', key);
      console.log('      Access count:', reinforced?.access_count);
      console.log('      Reinforcement score:', reinforced?.reinforcement_score);
    }

    // Test 5: Access Stats
    console.log('\n5️⃣ Testing Access Statistics...');
    const mostAccessed = await reinforcement.getMostAccessedMemories(3);
    console.log('   ✅ Most accessed memories:', mostAccessed.length);

    // Cleanup test data
    console.log('\n🧹 Cleaning up test data...');
    await working.deleteFromScratchpad('test_key');
    await episodic.deleteEpisodicMemory(episode.conversation_id);

    console.log('\n✅ All V4 tests passed!');

  } catch (error) {
    console.error('\n❌ Test failed:', error);
    process.exit(1);
  }

  await pool.end();
}

runTests();
