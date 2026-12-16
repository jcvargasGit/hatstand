// The messages of the WebSocket, and the errors both doors answer with. See specs/001-monorepo-and-server.md.
import { z } from 'zod';

export const ERROR_STATUS = {
  INVALID_PARAMS: 400,
  UNAUTHORIZED: 401,
  UNKNOWN_METHOD: 404,
  NOT_FOUND: 404,
  REFUSED: 409,
  CONFLICT: 409,
  KEYS_LOCKED: 423,
  INTERNAL: 500,
  NOT_MIGRATED: 501,
  NEEDS_INTERFACE: 501,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;
const errorCodes = Object.keys(ERROR_STATUS) as [ErrorCode, ...ErrorCode[]];

export const callErrorSchema = z.object({
  code: z.enum(errorCodes),
  message: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  /** The number to look for in the log of the server. */
  incident: z.string().optional(),
});
export type CallError = z.infer<typeof callErrorSchema>;

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('call'), id: z.number().int().nonnegative(), method: z.string().max(100), args: z.record(z.string(), z.unknown()).default({}) }),
  z.object({ type: z.literal('unwatch') }),
]);
export type ClientMessage = z.input<typeof clientMessageSchema>;

export const answerSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), result: z.unknown().optional() }),
  z.object({ ok: z.literal(false), error: callErrorSchema }),
]);
export type Answer = z.infer<typeof answerSchema>;

export const serverMessageSchema = z.union([
  z.object({ type: z.literal('welcome'), version: z.string(), local: z.boolean() }),
  z.object({ type: z.literal('result'), id: z.number() }).and(answerSchema),
  z.object({ type: z.literal('event'), event: z.string(), payload: z.unknown() }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;

/** The server closes a connection with this code when its device was removed. */
export const DEVICE_REMOVED = 4001;
export const MAX_MESSAGE_BYTES = 8 * 1024 * 1024;

export const pairRequestSchema = z.object({ code: z.string().trim().min(1).max(100), name: z.string().trim().min(1, 'Name this device.').max(60) });
export const pairAnswerSchema = z.object({ token: z.string(), deviceId: z.string() });
export const ticketAnswerSchema = z.object({ ticket: z.string() });
