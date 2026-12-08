import { logger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';
import { isProductionDeployment } from '@/lib/platform/runtime';

/**
 * Wall-clock ceiling for a rate-limit round trip. This call runs before every
 * sign-in, so a database that accepts the request and never answers would hang
 * them all; a timeout turns that into an error, and `failClosed` then decides.
 */
const RATE_LIMIT_STORE_TIMEOUT_MS = 5_000;

/**
 * Distributed rate limiting: a fixed window per key, counted in Supabase
 * Postgres so it holds across Worker isolates. Without a Supabase service key
 * (local development) it falls back to memory.
 */

// ============================================================================
// TYPES
// ============================================================================

export interface RateLimitConfig {
  /** Time window in milliseconds */
  windowMs: number;
  /** Maximum requests allowed in the window */
  maxRequests: number;
  /** Identifier prefix for this limiter (e.g., 'signup', 'api') */
  prefix?: string;
  /**
   * SECURITY: If true, deny requests when the rate limit store fails.
   * Set to true for security-critical endpoints (login, signup, password reset).
   * Set to false for non-critical endpoints where availability is more important.
   * Default: false (fail-open for backwards compatibility)
   */
  failClosed?: boolean;
}

export interface RateLimitResult {
  /** Whether the request is allowed */
  allowed: boolean;
  /** Remaining requests in current window */
  remaining: number;
  /** Seconds until the limit resets */
  resetIn: number;
  /** Maximum requests allowed */
  limit: number;
}

// ============================================================================
// STORAGE BACKENDS
// ============================================================================

interface RateLimitStore {
  get(key: string): Promise<{ count: number; resetTime: number } | null>;
  set(key: string, data: { count: number; resetTime: number }, ttlMs: number): Promise<void>;
  increment(key: string, windowMs: number): Promise<{ count: number; resetTime: number }>;
}

/**
 * In-memory store for development/testing
 * WARNING: This does NOT work across serverless instances!
 */
class MemoryStore implements RateLimitStore {
  private store = new Map<string, { count: number; resetTime: number }>();

  async get(key: string) {
    const data = this.store.get(key);
    if (!data || data.resetTime < Date.now()) {
      return null;
    }
    return data;
  }

  async set(key: string, data: { count: number; resetTime: number }, _ttlMs: number) {
    this.store.set(key, data);
    // Clean up expired entries periodically
    if (Math.random() < 0.1) {
      const now = Date.now();
      for (const [k, v] of this.store.entries()) {
        if (v.resetTime < now) this.store.delete(k);
      }
    }
  }

  async increment(key: string, windowMs: number) {
    const now = Date.now();
    const existing = await this.get(key);

    if (!existing) {
      const data = { count: 1, resetTime: now + windowMs };
      await this.set(key, data, windowMs);
      return data;
    }

    existing.count++;
    await this.set(key, existing, existing.resetTime - now);
    return existing;
  }
}

/**
 * Supabase Postgres store (distributed) using the service role key.
 *
 * Counts are shared by every serverless instance. Intended for low/medium traffic.
 */
class SupabasePostgresStore implements RateLimitStore {
  private admin;

  constructor() {
    const admin = createAdminClient();
    if (!admin) {
      throw new Error('supabase admin client not configured');
    }
    this.admin = admin;
  }

  async get(key: string) {
    try {
      const { data, error } = await this.admin.rpc('ratelimit_get', {
        rl_key: key,
      });
      if (error) return null;

      const row = Array.isArray(data) ? data[0] : data;
      if (!row || typeof row.count !== 'number' || typeof row.reset_time_ms !== 'number')
        return null;

      return { count: row.count, resetTime: row.reset_time_ms };
    } catch {
      return null;
    }
  }

  async set(key: string, data: { count: number; resetTime: number }, ttlMs: number) {
    try {
      await this.admin.rpc('ratelimit_set', {
        rl_key: key,
        rl_count: data.count,
        rl_reset_time_ms: data.resetTime,
        rl_ttl_ms: ttlMs,
      });
    } catch {
      // Ignore set failures; caller decides fail-open/closed.
    }
  }

  async increment(key: string, windowMs: number) {
    const { data, error } = await this.admin
      .rpc('ratelimit_increment', {
        rl_key: key,
        rl_window_ms: windowMs,
      })
      .abortSignal(AbortSignal.timeout(RATE_LIMIT_STORE_TIMEOUT_MS));

    if (error) {
      throw new Error(error.message || 'ratelimit_increment failed');
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row.count !== 'number' || typeof row.reset_time_ms !== 'number') {
      throw new Error('ratelimit_increment returned invalid data');
    }

    return { count: row.count, resetTime: row.reset_time_ms };
  }
}

// ============================================================================
// RATE LIMITER
// ============================================================================

/**
 * Get appropriate store based on environment configuration
 */
function getStore(): RateLimitStore {
  try {
    return new SupabasePostgresStore();
  } catch {
    // fall through
  }

  // SECURITY: In production, require a distributed store - don't silently rely on memory.
  // Memory store is useless in serverless environments (each instance has its own memory)
  const isRealProduction = isProductionDeployment();

  // SECURITY: Check for explicit override to allow memory store in production
  // This should only be used for testing/demo deployments
  const allowMemoryStore = process.env.ALLOW_MEMORY_RATE_LIMIT === 'true';

  if (isRealProduction && !allowMemoryStore) {
    logger.error(
      '🚨 CRITICAL SECURITY WARNING: No distributed rate limiting configured in production!\n' +
        'In-memory rate limiting does NOT work across serverless instances.\n' +
        'Configure SUPABASE_SERVICE_ROLE_KEY to use the Postgres rate limit store.\n' +
        'Security-critical endpoints (login, signup, password reset) will fail-closed.\n' +
        'For testing/demo only, set ALLOW_MEMORY_RATE_LIMIT=true to bypass this check.',
    );
  }

  // Fall back to memory store with clear warnings
  if (isRealProduction && allowMemoryStore) {
    console.warn(
      '⚠️ PRODUCTION WARNING: Using in-memory rate limiting by explicit override.\n' +
        'This provides NO real protection in serverless environments. Use only for testing.',
    );
  } else {
    console.warn('⚠️ DEV MODE: Using in-memory rate limiting. This is fine for local development.');
  }

  return new MemoryStore();
}

// Singleton store instance
let storeInstance: RateLimitStore | null = null;
let memoryOverrideWarningShown = false;

function getStoreInstance(): RateLimitStore {
  if (!storeInstance) {
    storeInstance = getStore();
  }
  return storeInstance;
}

/**
 * Check rate limit for a given identifier
 *
 * @param identifier - Unique identifier (e.g., IP address, user ID)
 * @param config - Rate limit configuration
 * @returns Rate limit result with allowed status and metadata
 */
export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  const store = getStoreInstance();
  const key = config.prefix
    ? `ratelimit:${config.prefix}:${identifier}`
    : `ratelimit:${identifier}`;
  const now = Date.now();
  const isProduction = isProductionDeployment();
  const isMemoryStore = store instanceof MemoryStore;
  const allowMemoryStore = process.env.ALLOW_MEMORY_RATE_LIMIT === 'true';

  // SECURITY: In production with memory store, fail-closed for security-critical endpoints
  // This prevents bypass attacks when no shared store is configured
  if (isProduction && isMemoryStore && config.failClosed && !allowMemoryStore) {
    logger.error(
      `SECURITY: Blocking ${config.prefix} request - no distributed rate limiting in production`,
    );
    return {
      allowed: false,
      remaining: 0,
      resetIn: 60,
      limit: config.maxRequests,
    };
  }

  if (
    isProduction &&
    isMemoryStore &&
    config.failClosed &&
    allowMemoryStore &&
    !memoryOverrideWarningShown
  ) {
    // Explicit operator override: allow memory rate limiting in production for demos/testing.
    // This is NOT a security boundary in serverless environments.
    logger.warn(
      'SECURITY WARNING: ALLOW_MEMORY_RATE_LIMIT=true in production. ' +
        'In-memory rate limiting does not protect across serverless instances; use the Postgres store for real protection.',
      { prefix: config.prefix ?? 'unknown' },
    );
    memoryOverrideWarningShown = true;
  }

  try {
    const data = await store.increment(key, config.windowMs);

    const allowed = data.count <= config.maxRequests;
    const remaining = Math.max(0, config.maxRequests - data.count);
    const resetIn = Math.ceil((data.resetTime - now) / 1000);

    return {
      allowed,
      remaining,
      resetIn,
      limit: config.maxRequests,
    };
  } catch (error) {
    // SECURITY: Behavior on store failure depends on endpoint criticality
    logger.error('Rate limit store error:', error);

    if (config.failClosed) {
      // For security-critical endpoints, deny the request when we can't verify the rate limit
      console.warn('Rate limit store unavailable - denying request (fail-closed mode)');
      return {
        allowed: false,
        remaining: 0,
        resetIn: 60, // Suggest retry in 1 minute
        limit: config.maxRequests,
      };
    }

    // For non-critical endpoints, allow the request but log the error
    return {
      allowed: true,
      remaining: config.maxRequests,
      resetIn: Math.ceil(config.windowMs / 1000),
      limit: config.maxRequests,
    };
  }
}

/**
 * Create a rate limiter with preset configuration
 */
export function createRateLimiter(config: RateLimitConfig) {
  return (identifier: string) => checkRateLimit(identifier, config);
}

// ============================================================================
// PRESET LIMITERS
// ============================================================================

/** Rate limiter for signup endpoint - strict limits, fail-closed for security */
export const signupLimiter = createRateLimiter({
  prefix: 'signup',
  windowMs: 60 * 60 * 1000, // 1 hour
  // BA-0038: was 20, a testing-only value that was never restored before shipping to
  // production. 5 new accounts per hour per IP is ample for genuine use.
  maxRequests: 5,
  failClosed: true, // SECURITY: Deny on store failure
});

/** Rate limiter for login endpoint - fail-closed to prevent brute force */
export const loginLimiter = createRateLimiter({
  prefix: 'login',
  windowMs: 15 * 60 * 1000, // 15 minutes
  // BA-0038: was 50, a testing-only value that was never restored before shipping to
  // production — roughly 4,800 password guesses per day per account from a
  // single IP. 10 per 15 min still absorbs typos and password-manager retries.
  maxRequests: 10,
  failClosed: true, // SECURITY: Deny on store failure
});

/** Rate limiter for general API endpoints - fail-open for availability */
export const apiLimiter = createRateLimiter({
  prefix: 'api',
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 200, // Max 200 requests per minute
  failClosed: false, // Prioritize availability for general API
});

/** Rate limiter for password reset - fail-closed for security */
export const passwordResetLimiter = createRateLimiter({
  prefix: 'reset',
  windowMs: 60 * 60 * 1000, // 1 hour
  maxRequests: 10, // Max 10 reset requests per hour
  failClosed: true, // SECURITY: Deny on store failure
});

/** Rate limiter for mutation endpoints (POST, PUT, DELETE) - moderate limits */
export const mutationLimiter = createRateLimiter({
  prefix: 'mutation',
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 60, // Max 60 mutations per minute per user/IP
  failClosed: false, // Prioritize availability
});

/** Rate limiter for bulk operations - stricter limits */
export const bulkOperationLimiter = createRateLimiter({
  prefix: 'bulk',
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 10, // Max 10 bulk operations per minute
  failClosed: false,
});

/** Rate limiter for password breach lookups */
export const passwordBreachLimiter = createRateLimiter({
  prefix: 'password_breach',
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 50, // Max 50 checks per minute per IP
  failClosed: true,
});

/** Rate limiter for security header scans */
export const securityScanLimiter = createRateLimiter({
  prefix: 'security_scan',
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 20, // Max 20 scans per minute per user/IP
  failClosed: true,
});

/** Rate limiter for passkey status checks - more permissive than login since it's read-only */
export const passkeyStatusLimiter = createRateLimiter({
  prefix: 'passkey_status',
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 100, // Max 100 status checks per minute (allows for email typing/autocomplete)
  failClosed: false, // Prioritize UX - status check is not security-critical
});

/** Rate limiter for passkey authentication (options + verify) - slightly more permissive than login */
export const passkeyAuthLimiter = createRateLimiter({
  prefix: 'passkey_auth',
  windowMs: 15 * 60 * 1000, // 15 minutes
  // BA-0038: was 50, a testing-only value that was never restored before shipping to
  // production. Kept in step with loginLimiter — these are two routes to the
  // same account, so a loose limit on one undoes the other.
  maxRequests: 10,
  failClosed: true, // SECURITY: Deny on store failure
});

/** Rate limiter for email verification token consumption - prevents brute force */
export const emailVerifyTokenLimiter = createRateLimiter({
  prefix: 'email_verify_token',
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 20, // Max 20 token attempts per 15 min per IP
  failClosed: true, // SECURITY: Deny on store failure
});

/** Rate limiter for password reset token consumption - prevents brute force */
export const passwordResetTokenLimiter = createRateLimiter({
  prefix: 'password_reset_token',
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 10, // Max 10 token attempts per 15 min per IP
  failClosed: true, // SECURITY: Deny on store failure
});
