import { inheritedModelName } from '@hatstand/contract/models';
import type { Account, Company } from '@hatstand/contract/schemas';
import { AssistantRunSettings } from './AssistantRunSettings';
import { ModelSelect } from './ModelSelect';

type AgentChoiceProps = {
  company: Company;
  accounts: Account[];
  /** The account the sessions of this client use. */
  account: Account | undefined;
  onSave: (company: Company) => Promise<void>;
};

export function AgentChoice({ company, accounts, account, onSave }: AgentChoiceProps) {
  return (
    <>
      <label className="field-block">
        <h3>Default agent</h3>
        <select
          value={company.defaultAccountId ?? ''}
          onChange={(event) => void onSave({ ...company, defaultAccountId: event.target.value || undefined })}
        >
          <option value="">Use my default</option>
          {accounts.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} ({item.label})
            </option>
          ))}
        </select>
      </label>
      {account && (
        <div className="field-block">
          <h3>Default model</h3>
          <ModelSelect key={account.type} agent={account.type} model={company.model} inherited={inheritedModelName(account)} onChange={(model) => void onSave({ ...company, model })} />
          <p className="hint">For the tasks that choose no model of their own.</p>
        </div>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={company.skipPermissions}
          onChange={(event) => void onSave({ ...company, skipPermissions: event.target.checked })}
        />
        <span>
          Let agents act without asking for permission
          <small>Agents can run any command with this client&rsquo;s keys, so a mistake can reach real systems.</small>
        </span>
      </label>
      <AssistantRunSettings company={company} onSave={onSave} />
    </>
  );
}
