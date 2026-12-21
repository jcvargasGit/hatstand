// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { accountSchema, companySchema, type AgentModel } from '@hatstand/contract/schemas';
import { AgentChoice } from '../src/components/AgentChoice';
import { ModelSelect } from '../src/components/ModelSelect';

afterEach(cleanup);

const renderSelect = (model?: AgentModel, agent: AgentModel['agent'] = 'claude-code') => {
  const onChange = vi.fn();
  render(<ModelSelect agent={agent} model={model} inherited="Client default (opus)" onChange={onChange} />);
  return onChange;
};
const select = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Model' });
const shown = () => select().selectedOptions[0]?.textContent;

describe('choosing a model', () => {
  it('shows what applies while none is chosen, and chooses one', async () => {
    const onChange = renderSelect();
    expect(shown()).toBe('Client default (opus)');
    await userEvent.selectOptions(select(), 'fable');
    expect(onChange).toHaveBeenCalledWith({ agent: 'claude-code', name: 'fable' });
  });

  it('goes back to the inherited one', async () => {
    const onChange = renderSelect({ agent: 'claude-code', name: 'fable' });
    expect(shown()).toBe('Fable');
    await userEvent.selectOptions(select(), '');
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('takes any other model by its name, when the person leaves the field or presses Enter', async () => {
    const onChange = renderSelect();
    await userEvent.selectOptions(select(), 'Another model…');
    await userEvent.type(screen.getByLabelText('Name of the model'), ' claude-opus-5-5 ');
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.tab();
    expect(onChange).toHaveBeenLastCalledWith({ agent: 'claude-code', name: 'claude-opus-5-5' });

    await userEvent.selectOptions(select(), 'Another model…');
    await userEvent.type(screen.getByLabelText('Name of the model'), 'opusplan{Enter}');
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith({ agent: 'claude-code', name: 'opusplan' });
  });

  it('changes nothing when no name is written', async () => {
    const onChange = renderSelect();
    await userEvent.selectOptions(select(), 'Another model…');
    await userEvent.type(screen.getByLabelText('Name of the model'), 'op{Escape}');
    expect(screen.queryByLabelText('Name of the model')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows a model that is not in the list, and ignores one of another agent', () => {
    renderSelect({ agent: 'claude-code', name: 'claude-opus-5-5' });
    expect(shown()).toBe('claude-opus-5-5');
    cleanup();
    renderSelect({ agent: 'claude-code', name: 'opus' }, 'github-copilot');
    expect(shown()).toBe('Client default (opus)');
  });
});

describe('the default model of a client', () => {
  it('is saved with the client', async () => {
    const company = companySchema.parse({ id: 'acme', name: 'Acme', color: '#112233' });
    const account = accountSchema.parse({ id: 'c', name: 'Claude', type: 'claude-code', label: 'personal' });
    const onSave = vi.fn(async () => {});
    render(<AgentChoice company={company} accounts={[account]} account={account} onSave={onSave} />);
    expect(shown()).toBe('System default');
    await userEvent.selectOptions(select(), 'sonnet');
    expect(onSave).toHaveBeenCalledWith({ ...company, model: { agent: 'claude-code', name: 'sonnet' } });
  });
});
