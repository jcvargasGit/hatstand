#!/usr/bin/env node
// A stand-in for the `claude` command. It signs in, answers one question, and in a session it repeats what you type
// or follows the orders of apps/server/SANDBOX.md. It records each launch, with the names of its variables and never their values.
const { execFileSync } = require('node:child_process');
const { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');

const args = process.argv.slice(2);
const log = process.env.HATSTAND_SANDBOX_LOG || join(__dirname, '..', 'log');
const signedOut = join(process.env.CLAUDE_CONFIG_DIR || process.env.HOME || '.', '.sandbox-signed-out');
const valuesOf = (name) => args.flatMap((value, index) => (args[index - 1] === name ? [value] : []));

if (args[0] === '--version') {
  console.log('0.0.0 (fake claude)');
  process.exit(0);
}

if (args[0] === 'auth' && args[1] === 'status') {
  console.log(JSON.stringify(existsSync(signedOut) ? { loggedIn: false } : { loggedIn: true, email: 'dev@example.com', subscriptionType: 'fake' }));
  process.exit(0);
}

mkdirSync(log, { recursive: true });
appendFileSync(join(log, 'launches.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), cwd: process.cwd(), args, envNames: Object.keys(process.env).sort() })}\n`);

const setState = (state) => {
  if (process.env.HATSTAND_STATUS_FILE) writeFileSync(process.env.HATSTAND_STATUS_FILE, state);
};

/** One question: `claude -p`. The word "slowly" makes it take long, and "badly" makes it fail. */
function answerOnce() {
  const given = valuesOf('-p')[0];
  const prompt = given && !given.startsWith('--') ? given : readFileSync(0, 'utf8');
  const reply = { answer: 'This is the answer of the fake agent.', related: ['#1'], description: 'A clearer description, from the fake agent.' };
  const finish = () => {
    if (/\bbadly\b/.test(prompt)) {
      console.error('The fake agent failed, as you asked.');
      process.exit(1);
    }
    console.log(JSON.stringify({ result: JSON.stringify(reply) }));
    process.exit(0);
  };
  setTimeout(finish, /\bslowly\b/.test(prompt) ? 5000 : 0);
}

const say = (text) => process.stdout.write(`${text}\n`);
const isRepository = (dir) => existsSync(join(dir, '.git'));
let copy = null;
const repository = () => copy || [process.cwd(), ...valuesOf('--add-dir')].find(isRepository) || process.cwd();
const git = (...command) => execFileSync('git', command, { cwd: repository(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const ORDERS = {
  copy: (name) => {
    const answer = execFileSync('hatstand-edit-repo', [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    copy = /^Folder: (.*)$/m.exec(answer)?.[1] || null;
    say(`fake claude works in ${copy}`);
  },
  write: (rest) => {
    const [name, ...words] = rest.split(' ');
    const file = resolve(repository(), name || 'notes.txt');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${words.join(' ')}\n`);
    say(`fake claude wrote ${file}`);
  },
  push: (message) => {
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', message || 'A change of the fake agent');
    git('push', '-q', '-u', 'origin', 'HEAD');
    say(`fake claude pushed ${git('branch', '--show-current')}`);
  },
  lines: (count) => {
    for (let line = 1; line <= Number(count || 100); line += 1) say(`line ${line}`);
  },
  ask: () => setState('needs-input'),
  size: () => say(`size ${process.stdout.columns}x${process.stdout.rows}`),
};

function follow(text) {
  const [, name, rest = ''] = /^\/(\w+)\s*(.*)$/.exec(text.trim()) || [];
  if (name === 'exit') process.exit(0);
  setState('working');
  setTimeout(() => {
    setState('idle');
    try {
      if (ORDERS[name]) ORDERS[name](rest);
      else say(`fake claude heard: ${text}`);
    } catch (error) {
      say(`fake claude could not: ${String(error.stderr || error.message).trim()}`);
    }
  }, 50);
}

const CLEARS_THE_LINE = '\u0015';

function readKeys(onLine) {
  let line = '';
  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  process.stdin.on('data', (chunk) => {
    for (const char of chunk.toString()) {
      if (char === '\u0003') process.exit(0);
      if (char === CLEARS_THE_LINE) line = '';
      else if (char === '\r' || char === '\n') {
        process.stdout.write('\n');
        onLine(line);
        line = '';
      } else if (char >= ' ') {
        line += char;
        process.stdout.write(char);
      }
    }
  });
  process.stdin.on('end', () => process.exit(0));
}

if (args[0] === 'auth' || args[0] === '/login') {
  say('Press Enter to sign in to the fake claude.');
  readKeys(() => {
    say('Signed in to the fake claude.');
    process.exit(0);
  });
} else if (args.includes('-p')) {
  answerOnce();
} else {
  say('fake claude is ready. Type a line and press Enter; type /exit to quit.');
  setState('idle');
  readKeys(follow);
}
