import { z } from 'zod';

export const MESSAGE_MAX_LENGTH = 2000;

/**
 * A message body: surrounding whitespace (including line breaks) is trimmed, then it must be
 * 1–2,000 characters. Line breaks inside the message are kept. Used by both the composer and the
 * server; the database also checks the length.
 */
export const messageBodySchema = z
  .string()
  .trim()
  .min(1, "Message can't be empty.")
  .max(MESSAGE_MAX_LENGTH, 'Message must be at most 2,000 characters.');

/** `message:send` payload. `clientId` makes retries idempotent (one stored message per id). */
export const sendMessageSchema = z.object({
  clientId: z.uuid('Invalid message id.'),
  body: messageBodySchema,
});

export type SendMessagePayload = z.infer<typeof sendMessageSchema>;

const messageIdSchema = z.int('Invalid message id.').positive('Invalid message id.');

/**
 * `messages:history` payload: `{}` for the newest page, `{ before }` for the page before a message,
 * or `{ after }` for messages after one. Only one cursor at a time.
 */
export const historyCursorSchema = z
  .object({ before: messageIdSchema.optional(), after: messageIdSchema.optional() })
  .refine((cursor) => cursor.before === undefined || cursor.after === undefined, {
    message: 'Use either before or after, not both.',
  });

export type HistoryCursor = z.infer<typeof historyCursorSchema>;
