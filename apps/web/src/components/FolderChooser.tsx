import { ArrowUp, File, Folder } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { FolderListing } from '@hatstand/contract/api';
import { useAction } from '../hooks/useAction';
import { api } from '../lib/api';
import { useCan } from '../lib/platform/platform';

type FolderChooserProps = {
  kind: 'directory' | 'file';
  label: string;
  onChoose: (path: string) => void;
  onClose: () => void;
};

const inside = (folder: string, name: string) => `${folder.replace(/\/$/, '')}/${name}`;

/** Shows the folders of the computer of the server, where the repositories are, and not the ones of this device. */
export function FolderChooser({ kind, label, onChoose, onClose }: FolderChooserProps) {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [showsHidden, setShowsHidden] = useState(false);
  const isHere = useCan('server-is-here');
  const { error, busy, run } = useAction();

  const open = useCallback((path?: string) => void run(async () => setListing(await api.listFolder(kind, path))), [kind, run]);
  useEffect(() => open(), [open]);

  const entries = listing?.entries.filter(({ name }) => showsHidden || !name.startsWith('.')) ?? [];

  return (
    <div className="folder-chooser" role="group" aria-label={label} onKeyDown={(event) => event.key === 'Escape' && onClose()}>
      <p className="folder-chooser-head">
        <button type="button" className="quiet icon-button" aria-label="Up one folder" title="Up one folder" disabled={busy || !listing?.parent} onClick={() => listing?.parent && open(listing.parent)}>
          <ArrowUp size={14} />
        </button>
        <code>{listing?.path ?? 'Opening'}</code>
      </p>
      {!isHere && <p className="hint">These are the folders of the computer of the server, not the ones of this device.</p>}
      <ul>
        {entries.map((entry) => (
          <li key={entry.name}>
            <button type="button" className="quiet" disabled={busy} onClick={() => listing && (entry.kind === 'file' ? onChoose(inside(listing.path, entry.name)) : open(inside(listing.path, entry.name)))}>
              {entry.kind === 'file' ? <File size={14} /> : <Folder size={14} />}
              {entry.name}
            </button>
          </li>
        ))}
        {listing && entries.length === 0 && <li className="hint">{kind === 'file' ? 'Nothing here.' : 'No folders here.'}</li>}
      </ul>
      {error && <p className="error">{error}</p>}
      <p className="folder-chooser-actions">
        {kind === 'directory' && (
          <button type="button" disabled={busy || !listing} onClick={() => listing && onChoose(listing.path)}>
            Choose this folder
          </button>
        )}
        <button type="button" className="quiet" onClick={onClose}>
          Cancel
        </button>
        <label className="check">
          <input type="checkbox" checked={showsHidden} onChange={(event) => setShowsHidden(event.target.checked)} />
          <span>Show hidden</span>
        </label>
      </p>
    </div>
  );
}
