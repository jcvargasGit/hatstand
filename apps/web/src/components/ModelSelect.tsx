import { useState, type KeyboardEvent } from 'react';
import { AGENT_INFO } from '@hatstand/contract/agents';
import { modelForAgent } from '@hatstand/contract/models';
import type { Account, AgentModel } from '@hatstand/contract/schemas';

const ANOTHER = 'another-model';

type ModelSelectProps = {
  agent: Account['type'];
  model: AgentModel | undefined;
  /** What applies while no model is chosen here. */
  inherited: string;
  onChange: (model: AgentModel | undefined) => void;
};

/** Chooses the model of an agent: the inherited one, a usual one, or any other by its name. */
export function ModelSelect({ agent, model, inherited, onChange }: ModelSelectProps) {
  const [written, setWritten] = useState<string | null>(null);
  const chosen = modelForAgent(model, agent);
  const usual = AGENT_INFO[agent].models;
  const isUnusual = chosen !== undefined && !usual.some((item) => item.name === chosen);

  const choose = (value: string) => {
    if (value === ANOTHER) {
      setWritten('');
      return;
    }
    setWritten(null);
    onChange(value ? { agent, name: value } : undefined);
  };

  const keepWritten = () => {
    const name = written?.trim();
    setWritten(null);
    if (name) onChange({ agent, name });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') keepWritten();
    else setWritten(null);
  };

  return (
    <>
      <select aria-label="Model" value={written === null ? (chosen ?? '') : ANOTHER} onChange={(event) => choose(event.target.value)}>
        <option value="">{inherited}</option>
        {usual.map((item) => (
          <option key={item.name} value={item.name}>
            {item.label}
          </option>
        ))}
        {isUnusual && <option value={chosen}>{chosen}</option>}
        <option value={ANOTHER}>Another model…</option>
      </select>
      {written !== null && (
        <input autoFocus aria-label="Name of the model" placeholder={`As ${AGENT_INFO[agent].name} names it`} value={written} onChange={(event) => setWritten(event.target.value)} onBlur={keepWritten} onKeyDown={onKeyDown} />
      )}
    </>
  );
}
