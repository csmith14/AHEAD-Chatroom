import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from './schema';

/**
 * Any Drizzle Postgres database with this app's schema: node-postgres in the app, PGlite in tests.
 * Services take this as a parameter instead of importing the app's connection.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;
