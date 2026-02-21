/**
 * Kai Memory System V5 - Configuration Module
 * Centralized environment configuration with validation
 *
 * Note: Bun automatically loads .env files - no manual loading needed!
 */

/**
 * Get environment variable with default value
 */
function getEnv(key, defaultValue = undefined) {
  const value = process.env[key];
  if (value === undefined && defaultValue === undefined) {
    throw new Error(`Required environment variable ${key} is not set`);
  }
  return value !== undefined ? value : defaultValue;
}

/**
 * Parse boolean environment variable
 */
function getEnvBool(key, defaultValue = false) {
  const value = process.env[key];
  if (value === undefined) return defaultValue;
  return value.toLowerCase() === 'true' || value === '1';
}

/**
 * Parse integer environment variable
 */
function getEnvInt(key, defaultValue) {
  const value = process.env[key];
  if (value === undefined) return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Parse float environment variable
 */
function getEnvFloat(key, defaultValue) {
  const value = process.env[key];
  if (value === undefined) return defaultValue;
  const parsed = parseFloat(value);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Main configuration object
 */
export const config = {
  // Server identification
  server: {
    name: getEnv('SERVER_NAME', 'kai-memory-system'),
    version: getEnv('SERVER_VERSION', '5.0.0'),
    environment: getEnv('NODE_ENV', 'development'),
  },

  // PostgreSQL configuration
  postgres: {
    host: getEnv('POSTGRES_HOST', 'localhost'),
    port: getEnvInt('POSTGRES_PORT', 5433),
    database: getEnv('POSTGRES_DB', 'kai'),
    user: getEnv('POSTGRES_USER', 'postgres'),
    password: getEnv('POSTGRES_PASSWORD'), // REQUIRED - set in .env
    // Connection pool settings
    pool: {
      max: getEnvInt('POSTGRES_POOL_MAX', 10),
      min: getEnvInt('POSTGRES_POOL_MIN', 2),
      idleTimeoutMillis: getEnvInt('POSTGRES_IDLE_TIMEOUT', 30000),
      connectionTimeoutMillis: getEnvInt('POSTGRES_CONNECTION_TIMEOUT', 10000),
      acquireTimeoutMillis: getEnvInt('POSTGRES_ACQUIRE_TIMEOUT', 30000),
    },
  },

  // Redis configuration
  redis: {
    host: getEnv('REDIS_HOST', 'localhost'),
    port: getEnvInt('REDIS_PORT', 6380),
    url: getEnv('REDIS_URL', 'redis://localhost:6380'),
    password: getEnv('REDIS_PASSWORD', ''),
    optional: getEnvBool('REDIS_OPTIONAL', true),
    // Cache TTL settings
    ttl: {
      activation: getEnvInt('REDIS_TTL_ACTIVATION', 300), // 5 minutes
      memory: getEnvInt('REDIS_TTL_MEMORY', 60), // 1 minute
    },
  },

  // Cache configuration (NEW in Phase 2)
  cache: {
    backend: getEnv('CACHE_BACKEND', 'sqlite'), // 'sqlite' or 'redis'
    sqlitePath: getEnv('CACHE_SQLITE_PATH', ':memory:'), // ':memory:' or file path
  },

  // Logging configuration
  logging: {
    level: getEnv('LOG_LEVEL', 'info'),
    format: getEnv('LOG_FORMAT', 'text'), // 'text' or 'json'
  },

  // Memory system configuration
  memory: {
    cache: {
      ttl: getEnvInt('MEMORY_CACHE_TTL', 30000), // 30 seconds
      maxSize: getEnvInt('MEMORY_CACHE_MAX_SIZE', 1000),
    },
    defaults: {
      coreImportance: getEnvInt('MEMORY_DEFAULT_CORE_IMPORTANCE', 10),
      longTermImportance: getEnvInt('MEMORY_DEFAULT_LTM_IMPORTANCE', 5),
      shortTermImportance: getEnvInt('MEMORY_DEFAULT_STM_IMPORTANCE', 3),
      shortTermExpiryDays: getEnvInt('MEMORY_DEFAULT_STM_EXPIRY_DAYS', 7),
    },
    decay: {
      rate: getEnvFloat('MEMORY_DECAY_RATE', 0.1),
      minStrength: getEnvFloat('MEMORY_MIN_STRENGTH', 1.0),
    },
  },

  // Cognitive features
  cognition: {
    spreadActivation: {
      enabled: getEnvBool('SPREAD_ACTIVATION_ENABLED', true),
      decayFactor: getEnvFloat('SPREAD_ACTIVATION_DECAY', 0.7),
      maxDepth: getEnvInt('SPREAD_ACTIVATION_MAX_DEPTH', 3),
    },
    patternDiscovery: {
      enabled: getEnvBool('PATTERN_DISCOVERY_ENABLED', true),
      minCoOccurrences: getEnvInt('PATTERN_MIN_CO_OCCURRENCES', 3),
      confidenceThreshold: getEnvFloat('PATTERN_CONFIDENCE_THRESHOLD', 0.7),
    },
  },

  // Validation settings
  validation: {
    maxKeyLength: getEnvInt('VALIDATION_MAX_KEY_LENGTH', 100),
    maxValueLength: getEnvInt('VALIDATION_MAX_VALUE_LENGTH', 10000),
    maxCategoryLength: getEnvInt('VALIDATION_MAX_CATEGORY_LENGTH', 100),
  },

  // Feature flags
  features: {
    vectorSearch: getEnvBool('FEATURE_VECTOR_SEARCH', false),
    realTimeSync: getEnvBool('FEATURE_REALTIME_SYNC', false),
  },
};

/**
 * Validate configuration
 */
export function validateConfig() {
  const errors = [];

  // Required PostgreSQL settings
  if (!config.postgres.password) {
    errors.push('POSTGRES_PASSWORD is required');
  }

  // Port validations
  if (config.postgres.port < 1 || config.postgres.port > 65535) {
    errors.push('POSTGRES_PORT must be between 1 and 65535');
  }

  if (config.redis.port < 1 || config.redis.port > 65535) {
    errors.push('REDIS_PORT must be between 1 and 65535');
  }

  // Pool validations
  if (config.postgres.pool.min > config.postgres.pool.max) {
    errors.push('POSTGRES_POOL_MIN cannot be greater than POSTGRES_POOL_MAX');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }

  return true;
}

/**
 * Get PostgreSQL connection config
 */
export function getPostgresConfig() {
  return {
    host: config.postgres.host,
    port: config.postgres.port,
    database: config.postgres.database,
    user: config.postgres.user,
    password: config.postgres.password,
    max: config.postgres.pool.max,
    min: config.postgres.pool.min,
    idleTimeoutMillis: config.postgres.pool.idleTimeoutMillis,
    connectionTimeoutMillis: config.postgres.pool.connectionTimeoutMillis,
  };
}

/**
 * Get Redis connection config
 */
export function getRedisConfig() {
  return {
    url: config.redis.url,
    password: config.redis.password || undefined,
  };
}

/**
 * Check if running in development mode
 */
export function isDevelopment() {
  return config.server.environment === 'development';
}

/**
 * Check if running in production mode
 */
export function isProduction() {
  return config.server.environment === 'production';
}

export default config;
