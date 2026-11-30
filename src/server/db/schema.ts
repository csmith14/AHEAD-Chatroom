// Drizzle table definitions. After changing this file, run `npm run db:generate` to create a
// migration, then `npm run db:migrate` to apply it.
import { integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
  /** Display name, as first entered (after trimming). */
  name: text('name').notNull(),
  /** Lowercased name; the unique constraint makes name matching case-insensitive and race-free. */
  nameKey: text('name_key').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
