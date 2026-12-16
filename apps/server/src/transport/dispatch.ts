// The one way into the services, for the WebSocket and for HTTP.
import type { z } from 'zod';
import type { HatstandApi } from '@hatstand/contract/api';
import { isMethodName, methods, type MethodName } from '@hatstand/contract/methods/index';
import type { Answer, CallError } from '@hatstand/contract/protocol';
import { runAs, type Caller } from './caller';
import { toCallError } from './errors';
import { findMissing, type Exists } from './missing';

export type LogLine = { method: string; outcome: string; ms: number };

export type DispatchDeps = {
  api: Partial<HatstandApi>;
  /** The methods whose phase has not arrived. */
  notConnected: ReadonlySet<MethodName>;
  exists: Exists;
  /** Called after a call that changed something. */
  onWrite(): void;
  log(line: LogLine): void;
  logBug(incident: string, error: unknown): void;
};

export type Dispatch = (method: string, args: unknown, caller: Caller) => Promise<Answer>;

/** Calls that change nothing the screens show, or that tell it themselves. Sending an event for each key typed would make every screen read everything again. */
const TELLS_NOBODY: ReadonlySet<MethodName> = new Set<MethodName>([
  'writeSession',
  'resizeSession',
  'sendDraft',
  'saveNewTaskDraft',
  'openNewTaskWindow',
  'askBacklogChat',
  'cancelBacklogChat',
  'suggestDescription',
  'cancelDescriptionSuggestion',
  'refreshReviews',
  'refreshProtection',
  'pickDirectory',
  'pickFile',
  'openClientInEditor',
  'openInEditor',
  'openTaskInEditor',
  'openClientFileInEditor',
  'openTaskNotesInEditor',
  'openTaskOutputInEditor',
  'openAreaInEditor',
  'openTaskChangedFile',
  'openClientFolder',
  'openTaskWorktree',
  'openLink',
]);

/** One line for each key would hide the rest of the log. */
const QUIET_IN_LOG: ReadonlySet<MethodName> = new Set<MethodName>(['writeSession', 'resizeSession']);

type Parsed = { ok: true; values: unknown[]; named: Record<string, unknown> } | { ok: false; error: CallError };
type Issue = { path: string; message: string };

const issuesOf = (name: string, error: z.ZodError): Issue[] => error.issues.map((issue) => ({ path: [name, ...issue.path].join('.'), message: issue.message }));

export function parseArguments(method: MethodName, input: unknown): Parsed {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: { code: 'INVALID_PARAMS', message: 'Send the arguments as an object with names.' } };
  }
  const given = input as Record<string, unknown>;
  const expected = methods[method].args;
  const known = new Set<string>(expected.map((item) => item.name));
  const unknown: Issue[] = Object.keys(given).filter((name) => !known.has(name)).map((name) => ({ path: name, message: 'This method has no argument with this name.' }));
  const results = expected.map(({ name, schema }) => ({ name, result: schema.safeParse(Object.hasOwn(given, name) ? given[name] : undefined) }));
  const issues = [...unknown, ...results.flatMap(({ name, result }) => (result.success ? [] : issuesOf(name, result.error)))];
  const [first] = issues;
  if (first) return { ok: false, error: { code: 'INVALID_PARAMS', message: `${first.path}: ${first.message}`, issues } };
  const named = Object.fromEntries(results.map(({ name, result }) => [name, result.data]));
  return { ok: true, values: results.map(({ result }) => result.data), named };
}

export function createDispatch({ api, notConnected, exists, onWrite, log, logBug }: DispatchDeps): Dispatch {
  const refuse = (error: CallError): Answer => ({ ok: false, error });

  // Everything before the handler is synchronous, so the calls of one connection start in the order they arrived.
  const run = (method: string, args: unknown, caller: Caller): Answer | Promise<Answer> => {
    if (!isMethodName(method)) return refuse({ code: 'UNKNOWN_METHOD', message: 'There is no method with this name.' });
    const parsed = parseArguments(method, args);
    if (!parsed.ok) return refuse(parsed.error);
    const handler = api[method] as ((...values: unknown[]) => Promise<unknown>) | undefined;
    if (!handler || notConnected.has(method)) return refuse({ code: 'NOT_MIGRATED', message: `The server does not answer ${method} yet.` });
    const missing = findMissing(method, parsed.named, exists);
    if (missing) return refuse({ code: 'NOT_FOUND', message: missing });

    const tell = () => {
      if (!methods[method].repeat && !TELLS_NOBODY.has(method)) onWrite();
    };
    return runAs(caller, () => handler(...parsed.values)).then(
      (result): Answer => {
        tell();
        return { ok: true, result };
      },
      (error: unknown): Answer => {
        // A call that failed halfway can have changed something.
        tell();
        return refuse(toCallError(error, logBug));
      },
    );
  };

  return async (method, args, caller) => {
    const started = performance.now();
    let answer: Answer;
    try {
      answer = await run(method, args, caller);
    } catch (error) {
      answer = refuse(toCallError(error, logBug));
    }
    if (!answer.ok || !isMethodName(method) || !QUIET_IN_LOG.has(method)) {
      log({ method: isMethodName(method) ? method : 'unknown', outcome: answer.ok ? 'ok' : answer.error.code, ms: Math.round(performance.now() - started) });
    }
    return answer;
  };
}
