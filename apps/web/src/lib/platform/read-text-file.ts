type ReadOptions = { accept: string; maxBytes: number };

/** Asks the person for a file of their device and reads it. Null when they change their mind. */
export function readTextFile({ accept, maxBytes }: ReadOptions): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) resolve(null);
      else if (file.size > maxBytes) reject(new Error(`This file is too large. The limit is ${Math.round(maxBytes / 1_000_000)} MB.`));
      else file.text().then(resolve, reject);
    });
    input.click();
  });
}
