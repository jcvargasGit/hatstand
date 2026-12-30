import type { PastFolderRecord } from './schemas';
import type { ReleaseState } from './schemas';
import type { ChatAnswer, ChatRequest } from './backlog-chat';
import type { BacklogPlan, BacklogPlanInput } from './backlog-plan';
import type { DescriptionSuggestion, SuggestionRequest } from './description-suggestion';
import type { NewTaskDraft } from './new-task-draft';
import type { ClientChange } from './task-client';
import type { Account, AccountsFile, Company, FlagChoice, GitSource, Idea, KeyInfo, NewTask, OutsideChanges, Playbook, Session, StayAwakeMode, SubagentRun, Task, TaskPatch, TaskReview, TaskSetup, TodayLayout, Subdomain, GitIdentityInput } from './schemas';

export type Snapshot = {
  companies: Company[];
  accounts: AccountsFile;
  tasks: Task[];
  sessions: Session[];
  reviews: Record<string, TaskReview>;
  todayLayout: TodayLayout;
  guideNewTasks: boolean;
  /** How many tasks used each guide, by guide id. */
  guideUsage: Record<string, number>;
  autoSendPrompt: boolean;
  /** The flags the menu of a task offers, in order. */
  flags: FlagChoice[];
  localKnowledge: string[];
  localPlugin: string[];
  starterInstructions: string[];
  clientFolders: Record<string, { knowledge: string; llmConfig: string; planning: string; defaultRoot: string }>;
};

/** `parent` is null at the top of the disk. */
export type FolderEntry = { name: string; kind: 'directory' | 'file' };
export type FolderListing = { path: string; parent: string | null; entries: FolderEntry[] };

/** Something the computer of the server has, or why it does not. */
export type Feature = { ok: true; detail?: string } | { ok: false; reason: string };
export type ComputerFeatures = {
  platform: 'macos' | 'linux';
  keychain: Feature;
  desktopSession: Feature;
  editor: Feature;
  agents: Record<Account['type'], Feature>;
  git: Feature;
  safeMode: boolean;
};

/** What opens the keys of the clients in the server. */
export type KeyProtection = 'keychain' | 'passphrase' | 'key-file';
/** `protection` is null before the first key. `reason` says why the keys are closed. */
export type KeyProtectionStatus = { protection: KeyProtection | null; open: boolean; canUseKeychain: boolean; reason?: string };

export type RepoCandidate = { name: string; path: string };

export type RemoteRepo = {
  path: string;
  description: string;
  cloneUrl: string;
  archived: boolean;
};

/** Why a folder that is already there stops a download. */
export type CloneBlocker = 'other-repository' | 'not-a-repository';

export type CloneProgress = {
  path: string;
  state: 'cloning' | 'cloned' | 'existing' | 'failed';
  error?: string;
  /** Set when the folder of the repository is taken, so the person can move it to the trash and download again. */
  blocker?: CloneBlocker;
};

/** A folder that stops a download, and the work in it that is only on this computer. */
export type BlockedFolder = {
  target: string;
  blocker: CloneBlocker;
  /** Where the repository in the folder comes from, when it is one and says so. */
  origin?: string;
  /** Files and folders at the top of a folder that is not a repository. */
  entries: number;
  uncommitted: number;
  unpushed: number;
};

export type AgentStatus = {
  installed: boolean;
  signedIn: boolean;
  email?: string;
  plan?: string;
};

export type HookState = 'protected' | 'missing' | 'existing-hook' | 'managed-elsewhere' | 'not-git';

export type RepoGuardStatus = {
  name: string;
  path: string;
  state: HookState;
  reason?: string;
};

export type GuardReport = {
  installed: string[];
  skipped: { path: string; reason: string }[];
  knowledgeLines: number;
  secrets: number;
};

export type ClientFileScope = 'llm-config' | 'knowledge' | 'guides' | 'planning' | 'areas';
export type ClientFolderSection = PastFolderRecord['section'];

export type PastFolder = {
  path: string;
  leftAt: string;
  exists: boolean;
};

export type FolderSwitchImpact = {
  from: string;
  files: number;
  openTasks: number;
};

export type GitIdentityPreview = {
  folder: string;
  file: string;
  preview: string;
  addsRule: boolean;
  existingFile?: string;
};

export type GitIdentityRepoCheck = {
  name: string;
  path: string;
  email: string | null;
  covered: boolean;
  matches: boolean;
};

export type GitIdentityStatus = {
  suggested: { name: string; email: string; githubUser: string; folder: string };
  repos: GitIdentityRepoCheck[];
};

export type StayAwakeStatus = { mode: StayAwakeMode; active: boolean };

export type ReleaseStatus = {
  state: ReleaseState['state'] | 'idle';
  version?: string;
  message?: string;
  installedVersion: string | null;
  mainVersion: string | null;
  commitsOutsideMain: number;
};

export type FileChange = { path: string; status: 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked' };

export type RepoChanges = {
  projectId: string;
  name: string;
  path: string;
  isRepo: boolean;
  branch: string | null;
  changes: FileChange[];
  before: FileChange[];
  committed: FileChange[];
  commits: number;
  truncated: boolean;
};

export type SearchResult =
  | { kind: 'task'; taskId: string; companyId: string; title: string; client: string; snippet?: string; path?: undefined }
  | { kind: 'client'; companyId: string; title: string; client: string; snippet?: undefined; path?: undefined }
  | { kind: 'repo'; companyId: string; title: string; client: string; path: string; snippet?: undefined }
  | { kind: 'file'; companyId: string; title: string; client: string; path: string; scope: ClientFileScope; snippet?: string };

export type SearchReport = { results: SearchResult[]; partial: boolean };

/** A browser, or another program, that can use the server. */
export type DeviceInfo = { id: string; name: string; createdAt: string; lastUsedAt: string; current: boolean; appWindow?: boolean };
export type PairingInvite = { code: string; link: string; expiresAt: string };

/**
 * Positions count every character the terminal wrote since the server started. `text` goes from `start` to `end`.
 * `run` changes when the server starts again, and then the positions of before mean nothing.
 */
export type SessionOutput = { text: string; start: number; end: number; run: string };

export type ClientFile = {
  path: string;
  name: string;
  folder: string;
  scope: ClientFileScope;
};

export type TaskOutput = {
  name: string;
  /** Absolute, to open the document in the editor. */
  path: string;
  updatedAt: string;
};

export type ClientFileContent = {
  content: string;
};

export type PlaybookSummary = Playbook & {
  id: string;
  origin: 'built-in' | 'customized' | 'client';
  file?: string;
};

export type PlaybookList = {
  playbooks: PlaybookSummary[];
  problems: string[];
};

export type RepoLayout = {
  tool: string | null;
  isMonorepo: boolean;
  folders: string[];
};

export type ClientRemovalReport = {
  keptFilesIn?: string;
  protectionRemoved: string[];
  protectionKept: string[];
};

export type TrackerSyncReport = {
  added: number;
  updated: number;
  checked: string[];
  errors: string[];
};

export type BacklogPlanReport =
  | { state: 'missing' }
  | { state: 'invalid'; problems: string[] }
  | { state: 'valid'; plan: BacklogPlan; approvedAt: string | null; changedAfterApproval: boolean };

export type HatstandApi = {
  getSnapshot(): Promise<Snapshot>;
  createCompany(name: string, color: string, origin?: Company['origin']): Promise<Company>;
  connectGitSource(companyId: string, source: GitSource, token?: string): Promise<RemoteRepo[]>;
  downloadRepos(companyId: string, baseDir: string, repoPaths: string[]): Promise<CloneProgress[]>;
  downloadRepoByLink(companyId: string, link: string, baseDir: string): Promise<CloneProgress>;
  inspectBlockedFolder(companyId: string, baseDir: string, repoPath: string): Promise<BlockedFolder>;
  trashBlockedFolder(companyId: string, baseDir: string, repoPath: string, typedName: string): Promise<void>;
  checkAgent(accountId: string): Promise<AgentStatus>;
  startAgentSignIn(accountId: string): Promise<string>;
  saveCompany(company: Company): Promise<Company>;
  resetClientFolder(companyId: string): Promise<void>;
  inspectRepoLayout(companyId: string, projectId: string): Promise<RepoLayout>;
  /** The web page of each repository of a client that has one, by repository id. */
  repositoryLinks(companyId: string): Promise<Record<string, string>>;
  setPlanningRepo(companyId: string, path: string): Promise<void>;
  createPlanningRepo(companyId: string, path: string): Promise<void>;
  defaultPlanningFolder(companyId: string): Promise<string>;
  listPlanningFolders(companyId: string): Promise<string[]>;
  archiveClient(companyId: string): Promise<void>;
  restoreClient(companyId: string): Promise<void>;
  removeClient(companyId: string, deleteFiles: boolean): Promise<ClientRemovalReport>;
  setClientPhoto(companyId: string, link: string): Promise<void>;
  removeClientPhoto(companyId: string): Promise<void>;
  readClientPhoto(companyId: string): Promise<string | null>;
  saveAccount(account: Account): Promise<void>;
  removeAccount(accountId: string): Promise<void>;
  setDefaultAccount(accountId: string): Promise<void>;
  createTask(input: NewTask): Promise<Task>;
  /** Turns a backlog item into a task, with the same choices as a new one. The task keeps its id. */
  makeTask(taskId: string, setup: TaskSetup): Promise<Task>;
  /** Moves a task being written to a window of its own. Returns the id the window reads the draft with. */
  openNewTaskWindow(draft: NewTaskDraft): Promise<string>;
  readNewTaskDraft(draftId: string): Promise<NewTaskDraft | null>;
  saveNewTaskDraft(draftId: string, draft: NewTaskDraft): Promise<void>;
  /** The window created its task: the main window selects it, and this window closes. */
  finishNewTaskWindow(draftId: string, taskId: string): Promise<void>;
  /**
   * Saves the New task form as a draft in the backlog, and gives the id of the draft to save it again.
   * Null when the form has no text, so there is nothing to keep.
   */
  saveTaskDraft(draftId: string | null, form: NewTaskDraft): Promise<string | null>;
  updateTask(taskId: string, patch: TaskPatch): Promise<Task>;
  /** Moves a task that was not started to another client. A started one stays, and a copy of it is created there. */
  changeTaskClient(taskId: string, companyId: string): Promise<{ task: Task; change: ClientChange }>;
  linkTaskIssue(taskId: string, reference: string): Promise<Task>;
  unlinkTaskIssue(taskId: string): Promise<Task>;
  openTaskWorktree(taskId: string, projectId: string): Promise<void>;
  deleteTask(taskId: string): Promise<void>;
  readNotes(taskId: string): Promise<string>;
  readTaskNote(taskId: string): Promise<string>;
  /** With `expected`, the note this page read. It is refused with CONFLICT when the note is another one now. */
  saveTaskNote(taskId: string, note: string, expected?: string): Promise<void>;
  refreshTaskSummary(taskId: string): Promise<void>;
  openTaskNotesInEditor(taskId: string): Promise<string>;
  listTaskOutputs(taskId: string): Promise<TaskOutput[]>;
  readTaskOutput(taskId: string, name: string): Promise<string>;
  openTaskOutputInEditor(taskId: string, name: string): Promise<string>;
  listSecretNames(companyId: string): Promise<string[]>;
  /** The keys of a client with what Hatstand knows about each one. Never their values. */
  listKeys(companyId: string): Promise<KeyInfo[]>;
  /** Asks the provider of a key whether it still works, and when it expires if the provider says. */
  checkKey(companyId: string, name: string): Promise<void>;
  setKeyNote(companyId: string, name: string, note: string): Promise<void>;
  setSecret(companyId: string, name: string, value: string): Promise<void>;
  deleteSecret(companyId: string, name: string): Promise<void>;
  /** Saves the values of an env file, whose text the interface read. Says how many there were. */
  importEnvFile(companyId: string, text: string): Promise<number>;
  keyProtection(): Promise<KeyProtectionStatus>;
  unlockKeys(passphrase: string): Promise<void>;
  /** Protects the keys in another way. The server asks for a passphrase of 12 characters or more. */
  chooseKeyProtection(protection: KeyProtection, passphrase?: string): Promise<void>;
  openClientFolder(companyId: string, folder: ClientFolderSection | 'instructions'): Promise<void>;
  folderSwitchImpact(companyId: string, section: ClientFolderSection): Promise<FolderSwitchImpact>;
  listPastFolders(companyId: string, section: ClientFolderSection): Promise<PastFolder[]>;
  isPluginFolder(path: string): Promise<boolean>;
  pickDirectory(title: string): Promise<string | null>;
  pickFile(title: string): Promise<string | null>;
  /** The names inside a folder of the computer of the server, never their content. Without a path, the home folder. */
  listFolder(kind: 'directory' | 'file', path?: string): Promise<FolderListing>;
  resolvePath(path: string, kind: 'directory' | 'file'): Promise<string>;
  scanRepos(dir: string): Promise<RepoCandidate[]>;
  isInsideGitRepo(path: string): Promise<boolean>;
  startSession(taskId: string): Promise<Session>;
  resumeSession(sessionId: string): Promise<Session>;
  stopSession(sessionId: string): Promise<void>;
  writeSession(sessionId: string, data: string): Promise<void>;
  sendDraft(sessionId: string): Promise<void>;
  resizeSession(sessionId: string, cols: number, rows: number): Promise<void>;
  readSessionBuffer(sessionId: string): Promise<string>;
  /** What the terminal wrote after `from`. When that is no longer kept, `start` is another position and `text` is everything there is. */
  readSessionOutput(sessionId: string, from?: number): Promise<SessionOutput>;
  listClientFiles(companyId: string): Promise<ClientFile[]>;
  readClientFile(companyId: string, path: string): Promise<ClientFileContent>;
  listPlaybooks(companyId: string): Promise<PlaybookList>;
  customizePlaybook(companyId: string, playbookId: string): Promise<string>;
  createPlaybook(companyId: string, name: string): Promise<string>;
  removePlaybook(companyId: string, playbookId: string): Promise<void>;
  setTaskGuide(taskId: string, playbookId: string | null): Promise<void>;
  moveGuideStep(taskId: string, index: number): Promise<void>;
  /** Whether Hatstand sends each next step of the guide of a task by itself, up to a step that waits for the person. */
  setGuideAutoContinue(taskId: string, enabled: boolean): Promise<void>;
  readSubagents(sessionId: string): Promise<SubagentRun[]>;
  guardStatus(companyId: string): Promise<RepoGuardStatus[]>;
  installGuard(companyId: string, keepExistingHooks?: string[]): Promise<GuardReport>;
  syncTrackers(companyId: string): Promise<TrackerSyncReport>;
  getStayAwake(): Promise<StayAwakeStatus>;
  setStayAwake(mode: StayAwakeMode): Promise<void>;
  getReleaseStatus(): Promise<ReleaseStatus | null>;
  startRelease(): Promise<void>;
  setClientOrder(companyIds: string[]): Promise<void>;
  setTodayLayout(layout: TodayLayout): Promise<void>;
  setGuideNewTasks(enabled: boolean): Promise<void>;
  /** Saves the flags the menu of a task offers. An empty list puts back the ones Hatstand starts with. */
  setFlags(flags: FlagChoice[]): Promise<void>;
  setAutoSendPrompt(enabled: boolean): Promise<void>;
  searchEverything(query: string): Promise<SearchReport>;
  createDocument(companyId: string, where: string, name: string): Promise<string>;
  planningStatus(companyId: string): Promise<RepoChanges | null>;
  taskChanges(taskId: string): Promise<RepoChanges[]>;
  taskFileDiff(taskId: string, projectId: string, file: string): Promise<string>;
  /** The files the agent of a task wrote outside the repositories that Changes already reports, such as folders without git. */
  taskOutsideChanges(taskId: string): Promise<OutsideChanges>;
  /** What to show for one of those files: its content when it is a new text file. */
  taskOutsideFile(taskId: string, path: string): Promise<string>;
  /** Opens one of those files in the editor. A path Hatstand did not record for the task is refused. */
  openTaskChangedFile(taskId: string, path: string): Promise<string>;
  /** Opens a folder of the client, a file inside one, or a document of one of its tasks. */
  openInEditor(companyId: string, path: string): Promise<void>;
  detectEditor(): Promise<string | null>;
  openClientInEditor(companyId: string): Promise<string>;
  openTaskInEditor(taskId: string): Promise<string>;
  openClientFileInEditor(companyId: string, path: string): Promise<string>;
  removeTaskCopies(taskId: string): Promise<void>;
  refreshReviews(taskId?: string): Promise<void>;
  giveFeedbackToAgent(taskId: string): Promise<void>;
  addIdeas(companyId: string, ideas: Idea[]): Promise<void>;
  reorderTasks(taskIds: string[]): Promise<void>;
  openLink(url: string): Promise<void>;
  createArea(companyId: string, name: string): Promise<Subdomain>;
  deleteArea(companyId: string, areaId: string): Promise<void>;
  openAreaInEditor(companyId: string, areaId: string): Promise<void>;
  gitIdentityStatus(companyId: string): Promise<GitIdentityStatus>;
  previewGitIdentity(companyId: string, identity: GitIdentityInput): Promise<GitIdentityPreview>;
  applyGitIdentity(companyId: string, identity: GitIdentityInput): Promise<GitIdentityStatus>;
  /** Lets the commit check know the latest knowledge and keys of every client. */
  refreshProtection(): Promise<void>;
  planBacklog(companyId: string, taskIds: string[]): Promise<Task>;
  readBacklogPlan(taskId: string): Promise<BacklogPlanReport>;
  saveBacklogPlan(taskId: string, plan: BacklogPlanInput): Promise<BacklogPlanReport>;
  setBacklogPlanApproval(taskId: string, approved: boolean): Promise<BacklogPlanReport>;
  /** Answers from the tasks of the client only: whether related work is done, planned or in progress. */
  askBacklogChat(request: ChatRequest): Promise<ChatAnswer>;
  cancelBacklogChat(key: string): Promise<void>;
  suggestDescription(request: SuggestionRequest): Promise<DescriptionSuggestion>;
  cancelDescriptionSuggestion(key: string): Promise<void>;
  descriptionInstructions(companyId: string, subdomainId?: string): Promise<string>;
  /** What the computer of the server has, and why something is missing. */
  computerFeatures(): Promise<ComputerFeatures>;
  listDevices(): Promise<DeviceInfo[]>;
  /** `appWindow` is for the window that "pnpm hatstand" opens, which is paired apart from the default browser. */
  createPairingCode(appWindow?: boolean): Promise<PairingInvite>;
  /** The device loses its access at once, also the connections it has open. */
  removeDevice(deviceId: string): Promise<void>;
};

export type HatstandEvents = {
  /** A session waits for the person, or there is news of a review. The server sends it, and each page decides how to show it. */
  notification: { id: string; title: string; body: string; taskId?: string };
  /** The size a terminal has now, for the pages that show it. It follows the one that typed last. */
  'session-size': { sessionId: string; cols: number; rows: number };
  'session-data': { sessionId: string; data: string; end: number };
  'state-changed': null;
  /** A task was created in a window of its own, or arrived in another client, for the main window to select. `draftId` says which window. */
  'task-created': { taskId: string; companyId: string; draftId: string };
  'clone-progress': CloneProgress & { companyId: string };
};

export type Bridge = {
  invoke<M extends keyof HatstandApi>(
    method: M,
    ...args: Parameters<HatstandApi[M]>
  ): ReturnType<HatstandApi[M]>;
  on<E extends keyof HatstandEvents>(
    event: E,
    listener: (payload: HatstandEvents[E]) => void,
  ): () => void;
};
