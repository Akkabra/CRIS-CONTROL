import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl =
  process.env['DATABASE_URL_UNPOOLED'] ||
  process.env['POSTGRES_URL_NON_POOLING'] ||
  process.env['DATABASE_URL'] ||
  process.env['POSTGRES_URL'] ||
  process.env['NEON_DATABASE_URL'];

const pgHost = process.env['PGHOST'] || process.env['POSTGRES_HOST'];
const pgUser = process.env['PGUSER'] || process.env['POSTGRES_USER'];
const pgPassword = process.env['PGPASSWORD'] || process.env['POSTGRES_PASSWORD'];
const pgDatabase = process.env['PGDATABASE'] || process.env['POSTGRES_DATABASE'];

const sqlHost = process.env['SQL_HOST'];
const sqlDbName = process.env['SQL_DB_NAME'];
const user = process.env['SQL_ADMIN_USER'];
const password = process.env['SQL_ADMIN_PASSWORD'];

if (
  !databaseUrl &&
  !(pgHost && pgUser && pgPassword && pgDatabase) &&
  (!sqlHost || !sqlDbName || !user || !password)
) {
  throw new Error(
    'Set DATABASE_URL (Neon PostgreSQL) or PGHOST/PGUSER/PGPASSWORD/PGDATABASE in environment variables.',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? { url: databaseUrl }
    : pgHost && pgUser && pgPassword && pgDatabase
      ? {
          host: pgHost,
          user: pgUser,
          password: pgPassword,
          database: pgDatabase,
          ssl: 'require',
        }
      : {
          host: sqlHost!,
          user: user!,
          password: password!,
          database: sqlDbName!,
          ssl: false,
        },
  verbose: true,
});
