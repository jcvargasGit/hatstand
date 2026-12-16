// A page to read and try every method. Anyone can read it, and its calls need the token.
import { z } from 'zod';
import { METHOD_NAMES, methods } from '@hatstand/contract/methods/index';

export const DOCS_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

const escape = (text: string) => text.replace(/[&<>"]/g, (letter) => `&#${letter.charCodeAt(0)};`);

const describe = (schema: z.ZodType): string => JSON.stringify(z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }), (key, value: unknown) => (key === '$schema' ? undefined : value), 2);

const argument = ({ name, schema }: { name: string; schema: z.ZodType }) =>
  `<details><summary><code>${escape(name)}</code>${schema.safeParse(undefined).success ? ' (optional)' : ''}</summary><pre>${escape(describe(schema))}</pre></details>`;

const section = (name: (typeof METHOD_NAMES)[number]) => `<section id="${name}"><h2>${name}</h2>
<p>${methods[name].repeat ? 'Only reads.' : 'Changes something.'}</p>${methods[name].args.map(argument).join('')}
<form data-method="${name}"><textarea rows="3" aria-label="Arguments of ${name}">{}</textarea><button>Call</button></form><pre class="answer"></pre></section>`;

let page: string | null = null;

export function docsPage(): string {
  page ??= `<!doctype html><html lang="en"><meta charset="utf-8"><title>Hatstand: methods</title>
<style>body{font:15px/1.5 system-ui;max-width:60rem;margin:2rem auto;padding:0 1rem}textarea{width:100%;font:13px ui-monospace,monospace}pre{overflow:auto;background:#8881;padding:.5rem}pre:empty{display:none}input{width:24rem}:root{color-scheme:light dark}</style>
<h1>Methods of Hatstand</h1>
<p>Each one is <code>POST /api/v1/&lt;method&gt;</code> with its arguments as a JSON object. Get a token with <code>pnpm server:token</code>.</p>
<p><label>Token <input id="token" type="password" autocomplete="off"></label></p>
${METHOD_NAMES.map(section).join('\n')}
<script src="/docs.js"></script></html>`;
  return page;
}

export const DOCS_SCRIPT = `document.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const answer = form.nextElementSibling;
  answer.textContent = '…';
  const response = await fetch('/api/v1/' + form.dataset.method, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + document.getElementById('token').value.trim(), 'content-type': 'application/json' },
    body: form.querySelector('textarea').value,
  });
  answer.textContent = JSON.stringify(await response.json(), null, 2);
});
`;
