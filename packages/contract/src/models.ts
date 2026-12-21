import type { Account, AgentModel, Company, Task } from './schemas';

/** The model somebody chose, when it is for this agent. A Claude model means nothing to Copilot. */
export const modelForAgent = (model: AgentModel | undefined, agent: Account['type']): string | undefined => (model?.agent === agent ? model.name : undefined);

/** The model of a session: the one of the task, else of the client, else of the account. Without any, the agent uses its own default. */
export function resolveModel(account: Account, company: Pick<Company, 'model'>, task: Pick<Task, 'model'> = {}): string | undefined {
  return modelForAgent(task.model, account.type) ?? modelForAgent(company.model, account.type) ?? account.model;
}

/** What a client or a task gets when it has no model of its own. Give the client only for a task. */
export function inheritedModelName(account: Account, company?: Pick<Company, 'model'>): string {
  const ofClient = modelForAgent(company?.model, account.type);
  if (ofClient) return `Client default (${ofClient})`;
  return account.model ? `Account default (${account.model})` : 'System default';
}
