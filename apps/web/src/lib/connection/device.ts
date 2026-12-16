// This browser as a device of the server: the token it keeps, and how it gets one.
import { pairAnswerSchema, ticketAnswerSchema, answerSchema } from '@hatstand/contract/protocol';
import { CallFailed, failureOf } from './call-failed';

const TOKEN_KEY = 'hatstand.device-token';

export const readToken = (): string | null => localStorage.getItem(TOKEN_KEY);
export const forgetToken = (): void => localStorage.removeItem(TOKEN_KEY);

async function post(path: string, body: unknown, token?: string): Promise<{ status: number; body: unknown }> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

/** A ticket to open the WebSocket once. Null when the server does not know this device. */
export async function askForTicket(): Promise<string | null> {
  const token = readToken();
  if (!token) return null;
  const { status, body } = await post('/api/auth/ticket', {}, token);
  if (status === 401) {
    forgetToken();
    return null;
  }
  return ticketAnswerSchema.parse(body).ticket;
}

export async function pairDevice(code: string, name: string): Promise<void> {
  const { status, body } = await post('/api/auth/pair', { code, name });
  if (status !== 200) {
    const answer = answerSchema.safeParse(body);
    throw answer.success && !answer.data.ok ? failureOf(answer.data.error) : new CallFailed('INTERNAL', 'This device could not be paired. Try again.');
  }
  localStorage.setItem(TOKEN_KEY, pairAnswerSchema.parse(body).token);
}

const BROWSERS: [RegExp, string][] = [[/Electron\//, 'Hatstand'], [/Edg\//, 'Edge'], [/Firefox\//, 'Firefox'], [/Chrome\//, 'Chrome'], [/Safari\//, 'Safari']];
const SYSTEMS: [RegExp, string][] = [[/iPhone|iPad/, 'iOS'], [/Android/, 'Android'], [/Mac OS X/, 'macOS'], [/Windows/, 'Windows'], [/Linux/, 'Linux']];
const nameIn = (names: [RegExp, string][], userAgent: string) => names.find(([pattern]) => pattern.test(userAgent))?.[1];

/** A first name for this device, such as "Chrome on macOS". The person can write another one. */
export const suggestedDeviceName = (userAgent: string): string => [nameIn(BROWSERS, userAgent) ?? 'Browser', nameIn(SYSTEMS, userAgent)].filter(Boolean).join(' on ');
