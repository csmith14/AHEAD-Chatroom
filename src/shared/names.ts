import { z } from 'zod';

export const NAME_MAX_LENGTH = 32;

/**
 * A user's name: surrounding whitespace is trimmed, then it must be 1–32 ASCII letters, digits,
 * `-` or `_`. Used by both the join form and the server's join handler.
 */
export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required.')
  .max(NAME_MAX_LENGTH, `Name must be at most ${NAME_MAX_LENGTH} characters.`)
  .regex(/^[A-Za-z0-9_-]+$/, 'Name may only contain letters, digits, - and _.');

/** The case-insensitive key two names are matched on (`dj`, `DJ` and `" DJ "` share one). */
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}
