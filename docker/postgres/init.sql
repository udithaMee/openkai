-- Kai Memory System V3 - PostgreSQL Initialization Script
-- This script runs automatically when the PostgreSQL container starts for the first time
-- It creates all required tables, indexes, and initial configuration

-- ============================================================================
-- CORE MEMORIES TABLE
-- Permanent memories that should never be forgotten
-- ============================================================================
CREATE TABLE IF NOT EXISTS kai_core_memories (
    id SERIAL PRIMARY KEY,
    key VARCHAR(255) UNIQUE NOT NULL,
    value JSONB NOT NULL,
    importance INTEGER DEFAULT 5 CHECK (importance >= 1 AND importance <= 10),
    memory_type VARCHAR(50) DEFAULT 'personal' CHECK (
        memory_type IN ('technical', 'personal', 'preference', 'project', 'relationship')
    ),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    access_count INTEGER DEFAULT 0,
    last_accessed TIMESTAMP
);

-- Indexes for core memories
CREATE INDEX IF NOT EXISTS idx_core_importance ON kai_core_memories(importance DESC);
CREATE INDEX IF NOT EXISTS idx_core_type ON kai_core_memories(memory_type);
CREATE INDEX IF NOT EXISTS idx_core_access ON kai_core_memories(access_count DESC);
CREATE INDEX IF NOT EXISTS idx_core_value ON kai_core_memories USING GIN(value);
CREATE INDEX IF NOT EXISTS idx_core_updated ON kai_core_memories(updated_at DESC);

-- ============================================================================
-- LONG-TERM MEMORIES TABLE
-- Categorized memories with strength ratings
-- ============================================================================
CREATE TABLE IF NOT EXISTS kai_long_term_memories (
    id SERIAL PRIMARY KEY,
    category VARCHAR(100) NOT NULL,
    key VARCHAR(255) NOT NULL,
    value JSONB NOT NULL,
    importance INTEGER DEFAULT 5 CHECK (importance >= 1 AND importance <= 10),
    memory_strength FLOAT DEFAULT 1.0 CHECK (memory_strength >= 0.0 AND memory_strength <= 1.0),
    memory_type VARCHAR(50) DEFAULT 'personal' CHECK (
        memory_type IN ('technical', 'personal', 'preference', 'project', 'relationship')
    ),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    access_count INTEGER DEFAULT 0,
    last_accessed TIMESTAMP,
    UNIQUE(category, key)
);

-- Indexes for long-term memories
CREATE INDEX IF NOT EXISTS idx_longterm_category ON kai_long_term_memories(category);
CREATE INDEX IF NOT EXISTS idx_longterm_importance ON kai_long_term_memories(importance DESC);
CREATE INDEX IF NOT EXISTS idx_longterm_strength ON kai_long_term_memories(memory_strength DESC);
CREATE INDEX IF NOT EXISTS idx_longterm_access ON kai_long_term_memories(access_count DESC);
CREATE INDEX IF NOT EXISTS idx_longterm_type ON kai_long_term_memories(memory_type);
CREATE INDEX IF NOT EXISTS idx_longterm_value ON kai_long_term_memories USING GIN(value);
CREATE INDEX IF NOT EXISTS idx_longterm_updated ON kai_long_term_memories(updated_at DESC);

-- ============================================================================
-- SHORT-TERM MEMORIES TABLE
-- Temporary memories with expiration dates
-- ============================================================================
CREATE TABLE IF NOT EXISTS kai_short_term_memories (
    id SERIAL PRIMARY KEY,
    key VARCHAR(255) UNIQUE NOT NULL,
    value JSONB NOT NULL,
    importance INTEGER DEFAULT 5 CHECK (importance >= 1 AND importance <= 10),
    memory_strength FLOAT DEFAULT 1.0 CHECK (memory_strength >= 0.0 AND memory_strength <= 1.0),
    memory_type VARCHAR(50) DEFAULT 'personal' CHECK (
        memory_type IN ('technical', 'personal', 'preference', 'project', 'relationship')
    ),
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_accessed TIMESTAMP,
    access_count INTEGER DEFAULT 0
);

-- Indexes for short-term memories
CREATE INDEX IF NOT EXISTS idx_shortterm_expires ON kai_short_term_memories(expires_at);
CREATE INDEX IF NOT EXISTS idx_shortterm_importance ON kai_short_term_memories(importance DESC);
CREATE INDEX IF NOT EXISTS idx_shortterm_strength ON kai_short_term_memories(memory_strength DESC);
CREATE INDEX IF NOT EXISTS idx_shortterm_type ON kai_short_term_memories(memory_type);
CREATE INDEX IF NOT EXISTS idx_shortterm_value ON kai_short_term_memories USING GIN(value);

-- ============================================================================
-- MEMORY CONNECTIONS TABLE (V3 Feature)
-- Neural-network-like connections between memories
-- ============================================================================
CREATE TABLE IF NOT EXISTS kai_memory_connections (
    id SERIAL PRIMARY KEY,
    source_type VARCHAR(20) NOT NULL CHECK (source_type IN ('core', 'long_term', 'short_term')),
    source_key VARCHAR(255) NOT NULL,
    target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('core', 'long_term', 'short_term')),
    target_key VARCHAR(255) NOT NULL,
    connection_strength FLOAT DEFAULT 0.5 CHECK (connection_strength >= 0.0 AND connection_strength <= 1.0),
    connection_type VARCHAR(50) DEFAULT 'semantic', -- semantic, temporal, causal, associative
    times_activated INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(source_type, source_key, target_type, target_key)
);

-- Indexes for memory connections
CREATE INDEX IF NOT EXISTS idx_connections_source ON kai_memory_connections(source_type, source_key);
CREATE INDEX IF NOT EXISTS idx_connections_target ON kai_memory_connections(target_type, target_key);
CREATE INDEX IF NOT EXISTS idx_connections_strength ON kai_memory_connections(connection_strength DESC);
CREATE INDEX IF NOT EXISTS idx_connections_type ON kai_memory_connections(connection_type);
CREATE INDEX IF NOT EXISTS idx_connections_activated ON kai_memory_connections(times_activated DESC);

-- ============================================================================
-- EMERGENT PATTERNS TABLE (V3 Feature)
-- Discovered patterns across multiple memories
-- ============================================================================
CREATE TABLE IF NOT EXISTS kai_emergent_patterns (
    id SERIAL PRIMARY KEY,
    pattern_name VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    constituent_memories JSONB NOT NULL, -- Array of {type, key, category?} objects
    strength FLOAT DEFAULT 0.0 CHECK (strength >= 0.0 AND strength <= 1.0),
    times_observed INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_observed TIMESTAMP
);

-- Indexes for emergent patterns
CREATE INDEX IF NOT EXISTS idx_patterns_strength ON kai_emergent_patterns(strength DESC);
CREATE INDEX IF NOT EXISTS idx_patterns_observed ON kai_emergent_patterns(times_observed DESC);
CREATE INDEX IF NOT EXISTS idx_patterns_last_observed ON kai_emergent_patterns(last_observed DESC);
CREATE INDEX IF NOT EXISTS idx_patterns_memories ON kai_emergent_patterns USING GIN(constituent_memories);

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for automatic updated_at updates
DROP TRIGGER IF EXISTS update_core_memories_updated_at ON kai_core_memories;
CREATE TRIGGER update_core_memories_updated_at
    BEFORE UPDATE ON kai_core_memories
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_longterm_memories_updated_at ON kai_long_term_memories;
CREATE TRIGGER update_longterm_memories_updated_at
    BEFORE UPDATE ON kai_long_term_memories
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_connections_updated_at ON kai_memory_connections;
CREATE TRIGGER update_connections_updated_at
    BEFORE UPDATE ON kai_memory_connections
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_patterns_updated_at ON kai_emergent_patterns;
CREATE TRIGGER update_patterns_updated_at
    BEFORE UPDATE ON kai_emergent_patterns
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- CLEANUP FUNCTION FOR EXPIRED SHORT-TERM MEMORIES
-- ============================================================================
CREATE OR REPLACE FUNCTION cleanup_expired_memories()
RETURNS TABLE(deleted_count INTEGER) AS $$
DECLARE
    count INTEGER;
BEGIN
    DELETE FROM kai_short_term_memories WHERE expires_at < CURRENT_TIMESTAMP;
    GET DIAGNOSTICS count = ROW_COUNT;
    RETURN QUERY SELECT count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- STATISTICS VIEWS
-- ============================================================================

-- View for memory statistics summary
CREATE OR REPLACE VIEW kai_memory_stats AS
SELECT
    'core' AS memory_table,
    COUNT(*) AS total_memories,
    AVG(importance) AS avg_importance,
    SUM(access_count) AS total_accesses,
    MAX(updated_at) AS last_update
FROM kai_core_memories
UNION ALL
SELECT
    'long_term' AS memory_table,
    COUNT(*) AS total_memories,
    AVG(importance) AS avg_importance,
    SUM(access_count) AS total_accesses,
    MAX(updated_at) AS last_update
FROM kai_long_term_memories
UNION ALL
SELECT
    'short_term' AS memory_table,
    COUNT(*) AS total_memories,
    AVG(importance) AS avg_importance,
    SUM(access_count) AS total_accesses,
    MAX(created_at) AS last_update
FROM kai_short_term_memories;

-- View for connection network statistics
CREATE OR REPLACE VIEW kai_connection_stats AS
SELECT
    COUNT(*) AS total_connections,
    AVG(connection_strength) AS avg_strength,
    SUM(times_activated) AS total_activations,
    COUNT(DISTINCT source_type || ':' || source_key) AS unique_sources,
    COUNT(DISTINCT target_type || ':' || target_key) AS unique_targets
FROM kai_memory_connections;

-- ============================================================================
-- INITIAL SETUP COMPLETE
-- ============================================================================
DO $$
BEGIN
    RAISE NOTICE 'Kai Memory System V3 database initialized successfully';
    RAISE NOTICE 'Tables created: kai_core_memories, kai_long_term_memories, kai_short_term_memories, kai_memory_connections, kai_emergent_patterns';
    RAISE NOTICE 'Views created: kai_memory_stats, kai_connection_stats';
    RAISE NOTICE 'Helper functions created: cleanup_expired_memories(), update_updated_at_column()';
END $$;
