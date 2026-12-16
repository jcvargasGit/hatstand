// GitHub, GitLab and Jira, emulated inside the server. What happens depends on the token. An address that is not here is an error.
import { setTimeout as wait } from 'node:timers/promises';
import { readSandboxPull, SANDBOX_REPOSITORIES, type SandboxHost, type SandboxPull } from './remotes';

const DAY_MS = 24 * 60 * 60 * 1000;
export const SLOW_MS = 3_000;

export const SANDBOX_TOKENS = {
  'sandbox-good': 'Works, and does not expire',
  'sandbox-short': 'Works, and expires in 3 days',
  'sandbox-slow': `Works, and takes ${SLOW_MS / 1000} seconds to answer`,
  'sandbox-expired': 'Is rejected, as one that expired',
  'sandbox-forbidden': 'Is accepted, and has no permission for anything',
} as const;

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const notFound = () => reply(404, { message: 'Not Found' });

/** The token of a request, however each service wants it. */
function tokenOf(request: Request): string {
  const authorization = request.headers.get('authorization') ?? '';
  if (authorization.startsWith('Basic ')) return Buffer.from(authorization.slice(6), 'base64').toString('utf8').split(':').at(-1) ?? '';
  return request.headers.get('private-token') ?? authorization.replace(/^Bearer /, '');
}

const isPage = (url: URL, page: string) => (url.searchParams.get('page') ?? '1') === page;

const EXPIRES = (token: string) => (token === 'sandbox-short' ? new Date(Date.now() + 3 * DAY_MS) : null);

const githubChecks = (path: string, pull: SandboxPull) => ({
  state: pull.failing ? 'FAILURE' : 'SUCCESS',
  contexts: {
    nodes: [{ __typename: 'CheckRun', name: 'test', conclusion: pull.failing ? 'FAILURE' : 'SUCCESS', detailsUrl: `https://github.com/${path}/actions/runs/1/job/${pull.number}`, title: null, summary: null }],
  },
});

function githubPull(path: string, pull: SandboxPull) {
  return {
    number: pull.number,
    title: pull.title,
    url: `https://github.com/${path}/pull/${pull.number}`,
    state: pull.state === 'merged' ? 'MERGED' : 'OPEN',
    isDraft: false,
    mergeable: 'MERGEABLE',
    reviewDecision: null,
    headRefOid: pull.sha,
    baseRefName: 'main',
    reviewThreads: { nodes: [] },
    reviews: { nodes: [] },
    reviewRequests: { nodes: [] },
    comments: { nodes: [] },
    commits: { nodes: [{ commit: { statusCheckRollup: githubChecks(path, pull) } }] },
  };
}

async function github(url: URL, request: Request, token: string, remotes: string): Promise<Response> {
  const path = url.pathname;
  const repositories: readonly string[] = SANDBOX_REPOSITORIES['github.com'];
  if (path === '/user') {
    const expires = EXPIRES(token);
    return reply(200, { login: 'sandbox' }, expires ? { 'github-authentication-token-expiration': `${expires.toISOString().slice(0, 19).replace('T', ' ')} UTC` } : {});
  }
  if (path === '/orgs/acme') return reply(200, { login: 'acme' });
  if (path === '/orgs/acme/repos') {
    const found = repositories.map((full) => ({ name: full.split('/')[1], description: 'Made up', clone_url: `https://github.com/${full}.git`, archived: full === 'acme/docs', owner: { login: 'acme' } }));
    return reply(200, isPage(url, '1') ? found : []);
  }
  if (path === '/search/issues') {
    const items = [
      { number: 7, title: 'The invoices page is slow', body: 'It takes ten seconds with many invoices.' },
      { number: 8, title: 'Add a button to export', body: null },
    ];
    return reply(200, { items: items.map((item) => ({ ...item, html_url: `https://github.com/acme/api/issues/${item.number}`, repository_url: 'https://api.github.com/repos/acme/api' })) });
  }
  if (path === '/graphql') {
    const { owner, repo, branch } = ((await request.json()) as { variables: Record<string, string> }).variables;
    const name = `${owner}/${repo}`;
    if (!repositories.includes(name)) return reply(200, { data: { repository: null }, errors: [{ message: `Could not resolve to a Repository with the name '${name}'.` }] });
    const pull = readSandboxPull(remotes, 'github.com', name, branch ?? '');
    return reply(200, { data: { repository: { defaultBranchRef: { name: 'main' }, pullRequests: { nodes: pull ? [githubPull(name, pull)] : [] } } } });
  }
  if (/^\/repos\/acme\/[^/]+\/actions\/jobs\/\d+\/logs$/.test(path)) return reply(200, 'Running the tests\nFAIL payments.test\nExpected 2, received 3\n');
  return notFound();
}

function gitlabPull(path: string, pull: SandboxPull) {
  return {
    iid: pull.number,
    title: pull.title,
    web_url: `https://gitlab.com/${path}/-/merge_requests/${pull.number}`,
    state: pull.state === 'merged' ? 'merged' : 'opened',
    draft: false,
    sha: pull.sha,
    target_branch: 'main',
    has_conflicts: false,
    detailed_merge_status: 'mergeable',
    head_pipeline: { id: pull.number, status: pull.failing ? 'failed' : 'success' },
  };
}

/** The pull request each project was last asked about, because GitLab then asks for it by its number. */
const lastPull = new Map<string, SandboxPull>();

function gitlabProject(project: string, rest: string, url: URL, remotes: string): Response {
  const paths: readonly string[] = SANDBOX_REPOSITORIES['gitlab.com'];
  if (!paths.includes(project)) return notFound();
  if (rest === '') return reply(200, { default_branch: 'main' });
  if (rest === '/merge_requests') {
    const pull = readSandboxPull(remotes, 'gitlab.com', project, url.searchParams.get('source_branch') ?? '');
    if (pull) lastPull.set(project, pull);
    return reply(200, pull ? [gitlabPull(project, pull)] : []);
  }
  const pull = lastPull.get(project);
  if (!pull) return notFound();
  if (/^\/merge_requests\/\d+$/.test(rest)) return reply(200, gitlabPull(project, pull));
  if (rest.endsWith('/approvals')) return reply(200, { approved: false, approvals_left: 0 });
  if (rest.endsWith('/discussions')) return reply(200, []);
  if (/^\/pipelines\/\d+\/jobs$/.test(rest)) return reply(200, [{ id: 1, name: 'test', web_url: `https://gitlab.com/${project}/-/jobs/1`, failure_reason: 'script_failure' }]);
  if (/^\/jobs\/\d+\/trace$/.test(rest)) return reply(200, 'Running the tests\nFAIL deploy.test\n');
  return notFound();
}

function gitlab(url: URL, token: string, remotes: string): Response {
  const path = url.pathname.replace('/api/v4', '');
  if (path === '/personal_access_tokens/self') return reply(200, { expires_at: EXPIRES(token)?.toISOString().slice(0, 10) ?? null });
  if (path === '/user') return reply(200, { username: 'sandbox' });
  if (path === '/groups/acme') return reply(200, { path: 'acme' });
  if (path === '/groups/acme/projects') {
    const found = SANDBOX_REPOSITORIES['gitlab.com'].map((full) => ({ path_with_namespace: full, description: 'Made up', http_url_to_repo: `https://gitlab.com/${full}.git`, archived: false }));
    return reply(200, isPage(url, '1') ? found : []);
  }
  if (path === '/issues') {
    return reply(200, [{ iid: 3, title: 'Rotate the certificates', description: 'They expire this month.', web_url: 'https://gitlab.com/acme/tools/-/issues/3', references: { full: 'acme/tools#3' }, state: 'opened' }]);
  }
  const [, project, rest = ''] = /^\/projects\/([^/]+)(\/.*)?$/.exec(path) ?? [];
  return project ? gitlabProject(decodeURIComponent(project), rest, url, remotes) : notFound();
}

function jira(url: URL): Response {
  if (url.pathname === '/rest/api/3/myself') return reply(200, { displayName: 'Sandbox' });
  if (url.pathname === '/rest/api/3/search/jql') {
    return reply(200, {
      issues: [
        { key: 'ACME-1', fields: { summary: 'Send a reminder before an invoice is late', status: { name: 'To Do' } } },
        { key: 'ACME-2', fields: { summary: 'Show the total of the month', status: { name: 'In Progress' } } },
      ],
    });
  }
  return notFound();
}

// A picture of one pixel, for the photo of a client.
const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/** Takes the place of `fetch`. */
export function sandboxFetch(remotes: string, slowMs = SLOW_MS): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.href === 'https://images.example.com/acme.png') return new Response(new Uint8Array(PHOTO), { headers: { 'content-type': 'image/png' } });
    const services: Record<SandboxHost | 'api.github.com' | 'acme.atlassian.net', ((token: string) => Response | Promise<Response>) | undefined> = {
      'api.github.com': (token) => github(url, request, token, remotes),
      'gitlab.com': (token) => gitlab(url, token, remotes),
      'acme.atlassian.net': () => jira(url),
      'github.com': undefined,
    };
    const service = Object.hasOwn(services, url.host) ? services[url.host as keyof typeof services] : undefined;
    if (!service) throw new Error(`The sandbox has no internet, and does not emulate ${url.origin}. See apps/server/SANDBOX.md`);
    const token = tokenOf(request);
    if (token === 'sandbox-slow') await wait(slowMs, undefined, { signal: request.signal });
    if (token === 'sandbox-forbidden') return reply(403, { message: 'Forbidden' });
    if (!Object.hasOwn(SANDBOX_TOKENS, token) || token === 'sandbox-expired') return reply(401, { message: 'Bad credentials' });
    return service(token);
  };
}
