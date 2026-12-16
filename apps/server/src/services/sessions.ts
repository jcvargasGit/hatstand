import type { HatstandApi } from '@hatstand/contract/api';
import type { AgentSignIn } from '../core/agent-status';
import type { SessionManager } from '../core/sessions';
import type { ServiceContext } from './context';
import { isWrittenByTheTerminal, TerminalSizes } from './terminal-sizes';

export type SessionService = Pick<
  HatstandApi,
  | 'startSession'
  | 'resumeSession'
  | 'stopSession'
  | 'writeSession'
  | 'sendDraft'
  | 'resizeSession'
  | 'readSessionBuffer'
  | 'readSessionOutput'
  | 'readSubagents'
  | 'refreshTaskSummary'
>;

export type SessionServiceDeps = {
  sessions: Pick<SessionManager, 'start' | 'resume' | 'stop' | 'write' | 'sendDraft' | 'resize' | 'readBuffer' | 'readOutput' | 'readSubagents' | 'refreshSummary'>;
  signIn: Pick<AgentSignIn, 'has' | 'write' | 'resize' | 'readBuffer' | 'readOutput'>;
};

/** The terminals of the interface. A terminal shows either a task session or an agent signing in, and each call goes to the one it shows. */
export function createSessionService({ callers, emit }: Pick<ServiceContext, 'callers' | 'emit'>, { sessions, signIn }: SessionServiceDeps): SessionService {
  const sizes = new TerminalSizes(callers.isConnected);
  const terminal = (sessionId: string) => (signIn.has(sessionId) ? signIn : sessions);
  return {
    startSession: async (taskId) => sessions.start(taskId),
    resumeSession: async (sessionId) => sessions.resume(sessionId),
    stopSession: async (sessionId) => sessions.stop(sessionId),
    writeSession: async (sessionId, data) => {
      const page = callers.page();
      if (page && isWrittenByTheTerminal(data)) {
        // Each page with this terminal answers the agent by itself, and the agent asked once.
        if (!sizes.leads(sessionId, page)) return;
      } else if (page) {
        const size = sizes.typed(sessionId, page);
        if (size) {
          terminal(sessionId).resize(sessionId, size.cols, size.rows);
          emit('session-size', { sessionId, ...size });
        }
      }
      terminal(sessionId).write(sessionId, data);
    },
    sendDraft: async (sessionId) => sessions.sendDraft(sessionId),
    resizeSession: async (sessionId, cols, rows) => {
      const page = callers.page();
      if (!page || sizes.asks(sessionId, page, { cols, rows })) terminal(sessionId).resize(sessionId, cols, rows);
      const now = page && sizes.now(sessionId);
      if (now) emit('session-size', { sessionId, ...now });
    },
    readSessionBuffer: async (sessionId) => terminal(sessionId).readBuffer(sessionId),
    readSessionOutput: async (sessionId, from) => terminal(sessionId).readOutput(sessionId, from),
    readSubagents: async (sessionId) => sessions.readSubagents(sessionId),
    refreshTaskSummary: async (taskId) => sessions.refreshSummary(taskId),
  };
}
