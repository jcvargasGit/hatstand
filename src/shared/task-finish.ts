import type { BranchFact, Company, PullRequest, Task } from './schemas';
import { isClosed } from './subtasks';
import { taskTypeOf } from './task-types';
import { workRepositories } from './work-repos';

/** `subtasks` are the subtasks of an epic. While one is open, the epic is not finished, whatever its agent reports. */
export type FinishFacts = { task: Task; company: Company; pulls?: PullRequest[]; branches?: BranchFact[]; subtasks?: Pick<Task, 'status' | 'archivedAt'>[] };
export type FinishedWork = 'merged' | 'reported';

const mergedIntoMain = (pull: PullRequest) => pull.state === 'merged' && pull.intoMain !== false;

function copyIsInMain(branch: BranchFact, pull: PullRequest | undefined): boolean {
  return branch.clean && (branch.inMain || (pull !== undefined && mergedIntoMain(pull)));
}

export function finishedWork({ task, company, pulls = [], branches = [], subtasks = [] }: FinishFacts): FinishedWork | null {
  if (task.status === 'idea' || task.status === 'done' || task.archivedAt) return null;
  if (subtasks.some((subtask) => !isClosed(subtask))) return null;
  if (pulls.some((pull) => pull.state === 'open')) return null;
  const pullOf = (projectId: string) => pulls.find((pull) => pull.projectId === projectId);
  const copies = branches.filter((branch) => branch.hasWork || !branch.clean || pullOf(branch.projectId));
  const pullsWithoutCopy = pulls.filter((pull) => !branches.some((branch) => branch.projectId === pull.projectId));
  if (copies.length + pullsWithoutCopy.length > 0) {
    const allInMain = copies.every((branch) => copyIsInMain(branch, pullOf(branch.projectId))) && pullsWithoutCopy.every(mergedIntoMain);
    return allInMain ? 'merged' : null;
  }
  const needsMerge = taskTypeOf(task, company) === 'implementation' && workRepositories(company).length > 0;
  return !needsMerge && task.agentStatus === 'done' ? 'reported' : null;
}
