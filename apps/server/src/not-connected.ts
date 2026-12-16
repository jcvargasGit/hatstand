// The methods whose phase has not arrived, from specs/003-first-version.md. Each phase takes its own out of here, and phase 6 leaves it empty.
import type { MethodName } from '@hatstand/contract/methods/index';

const PHASE_6: MethodName[] = [
  'detectEditor', 'openClientInEditor', 'openInEditor', 'openTaskInEditor', 'openClientFileInEditor', 'openTaskNotesInEditor', 'openTaskOutputInEditor', 'openAreaInEditor', 'openTaskChangedFile', 'openClientFolder', 'openTaskWorktree', 'openLink',
  'pickDirectory', 'pickFile',
  'openNewTaskWindow', 'readNewTaskDraft', 'saveNewTaskDraft', 'finishNewTaskWindow',
  'getStayAwake', 'setStayAwake', 'getReleaseStatus', 'startRelease',
];

export const NOT_CONNECTED: ReadonlySet<MethodName> = new Set(PHASE_6);
