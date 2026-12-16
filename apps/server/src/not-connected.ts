// The methods whose phase has not arrived, from specs/003-first-version.md. Each phase takes its own out of here, and phase 6 leaves it empty.
import type { MethodName } from '@hatstand/contract/methods/index';

const PHASE_4B: MethodName[] = [
  'connectGitSource', 'downloadRepos', 'downloadRepoByLink', 'inspectBlockedFolder', 'trashBlockedFolder',
  'listSecretNames', 'listKeys', 'checkKey', 'setKeyNote', 'setSecret', 'deleteSecret', 'importEnvFile', 'syncTrackers',
];
const PHASE_5: MethodName[] = [
  'startSession', 'resumeSession', 'stopSession', 'writeSession', 'sendDraft', 'resizeSession', 'readSessionBuffer', 'readSessionOutput', 'readSubagents', 'refreshTaskSummary', 'giveFeedbackToAgent',
  'refreshReviews', 'checkAgent', 'startAgentSignIn',
  'askBacklogChat', 'cancelBacklogChat', 'suggestDescription', 'cancelDescriptionSuggestion', 'descriptionInstructions',
];
const PHASE_6: MethodName[] = [
  'detectEditor', 'openClientInEditor', 'openInEditor', 'openTaskInEditor', 'openClientFileInEditor', 'openTaskNotesInEditor', 'openTaskOutputInEditor', 'openAreaInEditor', 'openTaskChangedFile', 'openClientFolder', 'openTaskWorktree', 'openLink',
  'pickDirectory', 'pickFile',
  'openNewTaskWindow', 'readNewTaskDraft', 'saveNewTaskDraft', 'finishNewTaskWindow',
  'getStayAwake', 'setStayAwake', 'getReleaseStatus', 'startRelease',
];

export const NOT_CONNECTED: ReadonlySet<MethodName> = new Set([...PHASE_4B, ...PHASE_5, ...PHASE_6]);
