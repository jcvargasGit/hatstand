import { Copy } from 'lucide-react';
import { useState } from 'react';
import { useAction } from '../hooks/useAction';
import { copyText } from '../lib/platform/platform';

/** For a device that cannot open a folder of the computer of the server. */
export function CopyPathButton({ path, what, iconOnly = false }: { path: string; what: string; iconOnly?: boolean }) {
  const [copied, setCopied] = useState(false);
  const { error, run } = useAction();
  return (
    <>
      <button
        type="button"
        className={iconOnly ? 'quiet icon-button' : 'quiet'}
        title={path}
        aria-label={`Copy the path of ${what}`}
        onClick={() =>
          void run(async () => {
            await copyText(path);
            setCopied(true);
          })
        }
      >
        <Copy size={14} />
        {!iconOnly && (copied ? 'Copied' : 'Copy path')}
      </button>
      {error && <span className="error">{error}</span>}
    </>
  );
}
