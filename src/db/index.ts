import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const NEON_URL_ENV_KEYS = [
  'DATABASE_URL',
  'POSTGRES_URL',
  'POSTGRES_PRISMA_URL',
  'NEON_DATABASE_URL',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL_NON_POOLING',
] as const;

export function getDatabaseConnectionString(): string | null {
  for (const key of NEON_URL_ENV_KEYS) {
    const val = process.env[key]?.trim();
    if (val) return val;
  }
  return null;
}

export function getDiscretePgConfig(): {
  host: string;
  user: string;
  password: string;
  database: string;
  port: number;
  ssl: boolean | { rejectUnauthorized: boolean };
} | null {
  const host = (process.env['PGHOST'] || process.env['POSTGRES_HOST'] || '').trim();
  const user = (process.env['PGUSER'] || process.env['POSTGRES_USER'] || '').trim();
  const password = (process.env['PGPASSWORD'] || process.env['POSTGRES_PASSWORD'] || '').trim();
  const database = (process.env['PGDATABASE'] || process.env['POSTGRES_DATABASE'] || '').trim();
  if (!host || !user || !password || !database) {
    return null;
  }
  const portRaw = Number(process.env['PGPORT'] || process.env['POSTGRES_PORT'] || 5432);
  const port = Number.isInteger(portRaw) && portRaw > 0 ? portRaw : 5432;
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  const sslMode = (process.env['PGSSLMODE'] || '').trim().toLowerCase();
  const disableSsl = isLocal || sslMode === 'disable';

  return {
    host,
    user,
    password,
    database,
    port,
    ssl: disableSsl ? false : { rejectUnauthorized: false },
  };
}

export function getDatabaseProvider(): 'neon' | 'cloudsql' | 'unconfigured' {
  if (getDatabaseConnectionString() || getDiscretePgConfig()) {
    return 'neon';
  }
  if (
    process.env['SQL_HOST'] &&
    process.env['SQL_USER'] &&
    process.env['SQL_PASSWORD'] &&
    process.env['SQL_DB_NAME']
  ) {
    return 'cloudsql';
  }
  return 'unconfigured';
}

export function hasDatabaseConfig(): boolean {
  return getDatabaseProvider() !== 'unconfigured';
}

export const createPool = () => {
  if (!global._postgresPool) {
    const isServerless = Boolean(process.env['VERCEL'] || process.env['AWS_LAMBDA_FUNCTION_NAME']);
    const maxConnections = isServerless ? 3 : 10;
    const connectionString = getDatabaseConnectionString();
    const discretePg = getDiscretePgConfig();

    if (connectionString) {
      const isLocal =
        connectionString.includes('localhost') ||
        connectionString.includes('127.0.0.1') ||
        connectionString.includes('sslmode=disable');

      global._postgresPool = new Pool({
        connectionString,
        ssl: isLocal ? false : { rejectUnauthorized: false },
        max: maxConnections,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 15000,
      });
    } else if (discretePg) {
      global._postgresPool = new Pool({
        host: discretePg.host,
        user: discretePg.user,
        password: discretePg.password,
        database: discretePg.database,
        port: discretePg.port,
        ssl: discretePg.ssl,
        max: maxConnections,
        idleTimeoutMillis: 20000,
        connectionTimeoutMillis: 15000,
      });
    } else {
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: maxConnections,
        connectionTimeoutMillis: 15000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
