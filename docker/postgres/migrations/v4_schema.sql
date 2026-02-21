-- ============================================================
-- KAI MEMORY SYSTEM V4 - DATABASE MIGRATIONS
-- ============================================================

-- 1. Add access tracking columns to existing tables
ALTER TABLE kai_core_memories
ADD COLUMN IF NOT EXISTS access_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_accessed TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS reinforcement_score FLOAT DEFAULT 1.0;

ALTER TABLE kai_long_term_memories
ADD COLUMN IF NOT EXISTS access_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_accessed TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN IF NOT EXISTS reinforcement_score FLOAT DEFAULT 1.0;

ALTER TABLE kai_short_term_memories
ADD COLUMN IF NOT EXISTS access_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_accessed TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- 2. Create Episodic Memory Table (NEW)
CREATE TABLE IF NOT EXISTS kai_episodic_memories (
    id SERIAL PRIMARY KEY,
    conversation_id VARCHAR(255) NOT NULL,
    title VARCHAR(500),
    summary TEXT NOT NULL,
    key_points JSONB DEFAULT '[]',
    decisions_made JSONB DEFAULT '[]',
    action_items JSONB DEFAULT '[]',
    unresolved_questions JSONB DEFAULT '[]',
    related_memories JSONB DEFAULT '[]',
    participants JSONB DEFAULT '["user", "assistant"]',
    sentiment VARCHAR(50) DEFAULT 'neutral',
    importance INTEGER DEFAULT 5 CHECK (importance >= 1 AND importance <= 10),
    tags JSONB DEFAULT '[]',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    conversation_date DATE DEFAULT CURRENT_DATE,
    token_count INTEGER DEFAULT 0,
    UNIQUE(conversation_id)
);

-- 3. Create Working Memory Table (Session Scratchpad)
CREATE TABLE IF NOT EXISTS kai_working_memory (
    id SERIAL PRIMARY KEY,
    session_id VARCHAR(255) NOT NULL,
    key VARCHAR(255) NOT NULL,
    value TEXT NOT NULL,
    context VARCHAR(255) DEFAULT 'general',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE DEFAULT (CURRENT_TIMESTAMP + INTERVAL '24 hours'),
    UNIQUE(session_id, key)
);

-- 4. Create Memory Reflection Log Table
CREATE TABLE IF NOT EXISTS kai_reflection_log (
    id SERIAL PRIMARY KEY,
    reflection_type VARCHAR(50) NOT NULL, -- 'contradiction', 'consolidation', 'validation'
    source_memory_type VARCHAR(50) NOT NULL,
    source_memory_key VARCHAR(255) NOT NULL,
    target_memory_type VARCHAR(50),
    target_memory_key VARCHAR(255),
    finding TEXT NOT NULL,
    recommendation TEXT,
    resolved BOOLEAN DEFAULT FALSE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Create Memory Access Log (for analytics)
CREATE TABLE IF NOT EXISTS kai_memory_access_log (
    id SERIAL PRIMARY KEY,
    memory_type VARCHAR(50) NOT NULL,
    memory_key VARCHAR(255) NOT NULL,
    access_type VARCHAR(50) NOT NULL, -- 'read', 'write', 'search', 'activate'
    context VARCHAR(255),
    accessed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_episodic_conversation_date ON kai_episodic_memories(conversation_date);
CREATE INDEX IF NOT EXISTS idx_episodic_importance ON kai_episodic_memories(importance);
CREATE INDEX IF NOT EXISTS idx_episodic_tags ON kai_episodic_memories USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_working_session ON kai_working_memory(session_id);
CREATE INDEX IF NOT EXISTS idx_working_expires ON kai_working_memory(expires_at);
CREATE INDEX IF NOT EXISTS idx_reflection_type ON kai_reflection_log(reflection_type);
CREATE INDEX IF NOT EXISTS idx_access_log_type ON kai_memory_access_log(memory_type, memory_key);
CREATE INDEX IF NOT EXISTS idx_access_log_time ON kai_memory_access_log(accessed_at);

-- 7. Create function to auto-update timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 8. Create triggers for updated_at
DROP TRIGGER IF EXISTS update_episodic_updated_at ON kai_episodic_memories;
CREATE TRIGGER update_episodic_updated_at
    BEFORE UPDATE ON kai_episodic_memories
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_working_updated_at ON kai_working_memory;
CREATE TRIGGER update_working_updated_at
    BEFORE UPDATE ON kai_working_memory
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 9. Create function for memory reinforcement
CREATE OR REPLACE FUNCTION reinforce_memory(
    p_table_name TEXT,
    p_key TEXT,
    p_boost FLOAT DEFAULT 0.1
)
RETURNS VOID AS $$
BEGIN
    EXECUTE format(
        'UPDATE %I SET
            access_count = access_count + 1,
            last_accessed = CURRENT_TIMESTAMP,
            reinforcement_score = LEAST(reinforcement_score + %s, 10.0)
        WHERE key = %L',
        p_table_name, p_boost, p_key
    );
END;
$$ LANGUAGE plpgsql;

-- 10. Create view for memory statistics
CREATE OR REPLACE VIEW kai_memory_stats_v4 AS
SELECT
    'core' as memory_type,
    COUNT(*) as count,
    AVG(importance) as avg_importance,
    AVG(access_count) as avg_access_count,
    AVG(reinforcement_score) as avg_reinforcement
FROM kai_core_memories
UNION ALL
SELECT
    'long_term' as memory_type,
    COUNT(*) as count,
    AVG(importance) as avg_importance,
    AVG(access_count) as avg_access_count,
    AVG(reinforcement_score) as avg_reinforcement
FROM kai_long_term_memories
UNION ALL
SELECT
    'short_term' as memory_type,
    COUNT(*) as count,
    AVG(importance) as avg_importance,
    AVG(access_count) as avg_access_count,
    NULL as avg_reinforcement
FROM kai_short_term_memories
UNION ALL
SELECT
    'episodic' as memory_type,
    COUNT(*) as count,
    AVG(importance) as avg_importance,
    NULL as avg_access_count,
    NULL as avg_reinforcement
FROM kai_episodic_memories
UNION ALL
SELECT
    'working' as memory_type,
    COUNT(*) as count,
    NULL as avg_importance,
    NULL as avg_access_count,
    NULL as avg_reinforcement
FROM kai_working_memory
WHERE expires_at > CURRENT_TIMESTAMP;
