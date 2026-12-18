import { describe, expect, it } from 'vitest';
import { inheritedModelName, resolveModel } from '../src/models';
import { accountSchema, type AgentModel } from '../src/schemas';

const account = accountSchema.parse({ id: 'a', name: 'Claude', type: 'claude-code', label: 'personal' });
const withModel = { ...account, model: 'haiku' };
const copilot = { ...account, type: 'github-copilot' as const };
const claudeModel = (name: string): AgentModel => ({ agent: 'claude-code', name });

describe('the model of a session', () => {
  it('is the one of the task, else of the client, else of the account', () => {
    expect(resolveModel(withModel, { model: claudeModel('sonnet') }, { model: claudeModel('opus') })).toBe('opus');
    expect(resolveModel(withModel, { model: claudeModel('sonnet') }, {})).toBe('sonnet');
    expect(resolveModel(withModel, {}, {})).toBe('haiku');
  });

  it('is left to the agent when nobody chose one', () => {
    expect(resolveModel(account, {}, {})).toBeUndefined();
  });

  it('never gives an agent the model of another', () => {
    expect(resolveModel(copilot, { model: claudeModel('sonnet') }, { model: claudeModel('opus') })).toBeUndefined();
    expect(resolveModel(copilot, { model: { agent: 'github-copilot', name: 'gpt-x' } }, { model: claudeModel('opus') })).toBe('gpt-x');
  });

  it('is named by where it comes from while a task or a client has none', () => {
    expect(inheritedModelName(withModel, { model: claudeModel('sonnet') })).toBe('Client default (sonnet)');
    expect(inheritedModelName(withModel, {})).toBe('Account default (haiku)');
    expect(inheritedModelName(copilot, { model: claudeModel('sonnet') })).toBe('System default');
  });
});
