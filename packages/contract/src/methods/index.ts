// Every method of the API with its arguments, in the groups of specs/001-methods.md.
import { z } from 'zod';
import { chatRequestSchema } from '../backlog-chat';
import { backlogPlanSchema } from '../backlog-plan';
import { suggestionRequestSchema } from '../description-suggestion';
import { newTaskDraftSchema } from '../new-task-draft';
import {
  accountSchema,
  flagChoiceSchema,
  gitIdentityInputSchema,
  gitSourceSchema,
  ideaSchema,
  newTaskSchema,
  secretNameSchema,
  stayAwakeModeSchema,
  taskPatchSchema,
  taskSetupSchema,
  todayLayoutSchema,
} from '../schemas';
import { arg, defineMethods, read, write } from './define';
import { absPath, clientId, company, fileName, ref, relPath, sessionId, taskId, text, userPath, uuid, webLink, wholeNumber } from './rules';

const ofClient = arg('companyId', clientId);
const ofTask = arg('taskId', taskId);
const ofSession = arg('sessionId', sessionId);
const ofAccount = arg('accountId', ref);
const ofKey = arg('name', secretNameSchema);
const passphrase = text(1, 1000);
const onOrOff = arg('enabled', z.boolean());
const section = z.enum(['knowledge', 'llm-config', 'planning']);
const withoutRepeats = (ids: string[]) => new Set(ids).size === ids.length;

/** A question to an agent. Its key says which place of which screen asked, so a new question takes the place of the one before. */
const askingKey = text(1, 200);
const isRequestOf = (request: { key: string; companyId: string }) => askingKey.safeParse(request.key).success && clientId.safeParse(request.companyId).success;
const NOT_A_REQUEST = 'This is not a question of a client.';

export const methods = defineMethods({
  // Workspace and search
  getSnapshot: read(),
  // The search box has no limit, so a long text is cut and not refused.
  searchEverything: read(arg('query', z.string().transform((query) => query.slice(0, 200)))),

  // Clients and areas
  createCompany: write(arg('name', text(1, 100)), arg('color', z.string().regex(/^#[0-9a-f]{6}$/i, 'Write a color such as #3b82f6.')), arg('origin', z.enum(['scratch', 'existing']).optional())),
  saveCompany: write(arg('company', company)),
  setClientPhoto: write(ofClient, arg('link', text(1, 2048))),
  removeClientPhoto: write(ofClient),
  readClientPhoto: read(ofClient),
  resetClientFolder: write(ofClient),
  archiveClient: write(ofClient),
  restoreClient: write(ofClient),
  removeClient: write(ofClient, arg('deleteFiles', z.boolean())),
  createArea: write(ofClient, arg('name', text(1, 100))),
  deleteArea: write(ofClient, arg('areaId', ref)),

  // Tasks and notes
  createTask: write(arg('input', newTaskSchema)),
  makeTask: write(ofTask, arg('setup', taskSetupSchema)),
  saveTaskDraft: write(arg('draftId', taskId.nullable()), arg('form', newTaskDraftSchema)),
  updateTask: write(ofTask, arg('patch', taskPatchSchema)),
  changeTaskClient: write(ofTask, ofClient),
  linkTaskIssue: write(ofTask, arg('reference', text(1, 2048))),
  unlinkTaskIssue: write(ofTask),
  deleteTask: write(ofTask),
  reorderTasks: write(arg('taskIds', z.array(taskId).max(5000).refine(withoutRepeats, 'A task is twice in the list.'))),
  readNotes: read(ofTask),
  readTaskNote: read(ofTask),
  saveTaskNote: write(ofTask, arg('note', text(0, 200_000)), arg('expected', text(0, 200_000).optional())),
  listTaskOutputs: read(ofTask),
  readTaskOutput: read(ofTask, arg('name', fileName)),
  removeTaskCopies: write(ofTask),

  // Backlog
  addIdeas: write(ofClient, arg('ideas', z.array(ideaSchema).min(1).max(2000))),
  planBacklog: write(ofClient, arg('taskIds', z.array(taskId).min(1).max(200))),
  readBacklogPlan: read(ofTask),
  saveBacklogPlan: write(ofTask, arg('plan', backlogPlanSchema)),
  setBacklogPlanApproval: write(ofTask, arg('approved', z.boolean())),

  // Task guides
  listPlaybooks: read(ofClient),
  customizePlaybook: write(ofClient, arg('playbookId', ref)),
  createPlaybook: write(ofClient, arg('name', text(1, 100))),
  removePlaybook: write(ofClient, arg('playbookId', ref)),
  setTaskGuide: write(ofTask, arg('playbookId', ref.nullable())),
  moveGuideStep: write(ofTask, arg('index', wholeNumber(0, 29))),
  setGuideAutoContinue: write(ofTask, onOrOff),

  // Client files
  listClientFiles: read(ofClient),
  readClientFile: read(ofClient, arg('path', absPath)),
  createDocument: write(ofClient, arg('where', text(1, 500)), arg('name', text(1, 200))),
  folderSwitchImpact: read(ofClient, arg('section', section)),
  listPastFolders: read(ofClient, arg('section', section)),
  isPluginFolder: read(arg('path', absPath)),

  // Preferences
  setClientOrder: write(arg('companyIds', z.array(clientId).max(1000))),
  setTodayLayout: write(arg('layout', todayLayoutSchema)),
  setGuideNewTasks: write(onOrOff),
  setAutoSendPrompt: write(onOrOff),
  setFlags: write(arg('flags', z.array(flagChoiceSchema).max(100))),

  // Agent accounts. An empty id means a new account.
  saveAccount: write(arg('account', accountSchema.extend({ id: z.string().max(200) }))),
  removeAccount: write(ofAccount),
  setDefaultAccount: write(ofAccount),

  // Keys
  listSecretNames: read(ofClient),
  listKeys: read(ofClient),
  checkKey: write(ofClient, ofKey),
  setKeyNote: write(ofClient, ofKey, arg('note', text(0, 2000))),
  setSecret: write(ofClient, ofKey, arg('value', text(0, 20_000))),
  deleteSecret: write(ofClient, ofKey),
  importEnvFile: write(ofClient, arg('text', text(0, 1_000_000))),
  keyProtection: read(),
  unlockKeys: write(arg('passphrase', passphrase)),
  chooseKeyProtection: write(arg('protection', z.enum(['keychain', 'passphrase', 'key-file'])), arg('passphrase', passphrase.optional())),

  // Repositories
  connectGitSource: write(ofClient, arg('source', gitSourceSchema), arg('token', text(0, 500).optional())),
  downloadRepos: write(ofClient, arg('baseDir', userPath), arg('repoPaths', z.array(text(1, 500)).min(1).max(500))),
  downloadRepoByLink: write(ofClient, arg('link', text(1, 2048)), arg('baseDir', userPath)),
  inspectBlockedFolder: read(ofClient, arg('baseDir', userPath), arg('repoPath', relPath)),
  trashBlockedFolder: write(ofClient, arg('baseDir', userPath), arg('repoPath', relPath), arg('typedName', text(1, 200))),
  inspectRepoLayout: read(ofClient, arg('projectId', ref)),
  repositoryLinks: read(ofClient),
  scanRepos: read(arg('dir', absPath)),
  isInsideGitRepo: read(arg('path', absPath)),
  resolvePath: read(arg('path', userPath), arg('kind', z.enum(['directory', 'file']))),

  // Planning
  setPlanningRepo: write(ofClient, arg('path', absPath)),
  createPlanningRepo: write(ofClient, arg('path', userPath)),
  defaultPlanningFolder: read(ofClient),
  listPlanningFolders: read(ofClient),

  // Commit protection and git identity
  guardStatus: read(ofClient),
  installGuard: write(ofClient, arg('keepExistingHooks', z.array(absPath).max(1000).optional())),
  gitIdentityStatus: read(ofClient),
  previewGitIdentity: read(ofClient, arg('identity', gitIdentityInputSchema)),
  applyGitIdentity: write(ofClient, arg('identity', gitIdentityInputSchema)),
  refreshProtection: write(),

  // Code changes
  planningStatus: read(ofClient),
  taskChanges: read(ofTask),
  taskFileDiff: read(ofTask, arg('projectId', ref), arg('file', relPath)),
  taskOutsideChanges: read(ofTask),
  taskOutsideFile: read(ofTask, arg('path', absPath)),

  // Trackers and reviews
  syncTrackers: write(ofClient),
  refreshReviews: write(arg('taskId', taskId.optional())),

  // Sessions and terminals
  startSession: write(ofTask),
  resumeSession: write(ofSession),
  stopSession: write(ofSession),
  writeSession: write(ofSession, arg('data', text(0, 1_000_000))),
  sendDraft: write(ofSession),
  resizeSession: write(ofSession, arg('cols', wholeNumber(2, 1000)), arg('rows', wholeNumber(1, 1000))),
  readSessionBuffer: read(ofSession),
  readSessionOutput: read(ofSession, arg('from', wholeNumber(0, Number.MAX_SAFE_INTEGER).optional())),
  readSubagents: read(ofSession),
  refreshTaskSummary: write(ofTask),
  giveFeedbackToAgent: write(ofTask),

  // Agent sign-in
  checkAgent: read(ofAccount),
  startAgentSignIn: write(ofAccount),

  // One-question agent runs
  askBacklogChat: write(arg('request', chatRequestSchema.refine(isRequestOf, NOT_A_REQUEST))),
  cancelBacklogChat: write(arg('key', askingKey)),
  suggestDescription: write(arg('request', suggestionRequestSchema.refine(isRequestOf, NOT_A_REQUEST))),
  cancelDescriptionSuggestion: write(arg('key', askingKey)),
  descriptionInstructions: read(ofClient, arg('subdomainId', ref.optional())),

  // Open on the computer of the server
  detectEditor: read(),
  openClientInEditor: write(ofClient),
  openInEditor: write(ofClient, arg('path', absPath)),
  openTaskInEditor: write(ofTask),
  openClientFileInEditor: write(ofClient, arg('path', absPath)),
  openTaskNotesInEditor: write(ofTask),
  openTaskOutputInEditor: write(ofTask, arg('name', fileName)),
  openAreaInEditor: write(ofClient, arg('areaId', ref)),
  openTaskChangedFile: write(ofTask, arg('path', absPath)),
  openClientFolder: write(ofClient, arg('folder', z.enum(['knowledge', 'llm-config', 'planning', 'instructions']))),
  openTaskWorktree: write(ofTask, arg('projectId', ref)),
  openLink: write(arg('url', webLink)),

  // File choosers
  pickDirectory: write(arg('title', text(0, 200))),
  pickFile: write(arg('title', text(0, 200))),
  listFolder: read(arg('kind', z.enum(['directory', 'file'])), arg('path', absPath.optional())),

  // New task window
  openNewTaskWindow: write(arg('draft', newTaskDraftSchema)),
  readNewTaskDraft: read(arg('draftId', uuid)),
  saveNewTaskDraft: write(arg('draftId', uuid), arg('draft', newTaskDraftSchema)),
  finishNewTaskWindow: write(arg('draftId', uuid), ofTask),

  // Computer and release
  getStayAwake: read(),
  setStayAwake: write(arg('mode', stayAwakeModeSchema)),
  getReleaseStatus: read(),
  startRelease: write(),
  computerFeatures: read(),

  // Devices that can use the server
  listDevices: read(),
  createPairingCode: write(arg('appWindow', z.boolean().optional())),
  removeDevice: write(arg('deviceId', uuid)),
});

export type MethodName = keyof typeof methods;
export const METHOD_NAMES = Object.keys(methods) as MethodName[];
export const isMethodName = (name: string): name is MethodName => Object.hasOwn(methods, name);
