// What this computer has. What is missing turns off only what needs it.
import { AGENT_INFO } from '@hatstand/contract/agents';
import type { ComputerFeatures, Feature } from '@hatstand/contract/api';
import { detectEditor } from '../core/editor';
import { findExecutable, type ShellTools } from '../core/shell';
import { whyNoDesktop } from './system-apps';

type Computer = { tools: ShellTools; safeMode: boolean; env?: NodeJS.ProcessEnv; platform?: NodeJS.Platform };

const has = (detail?: string): Feature => ({ ok: true, ...(detail ? { detail } : {}) });
const lacks = (reason: string): Feature => ({ ok: false, reason });

/** Only looks. Whether the keychain really works is known when the first key is saved. */
function keychain(path: string, platform: NodeJS.Platform, env: NodeJS.ProcessEnv): Feature {
  if (platform === 'darwin') return findExecutable('security', path) ? has() : lacks('This computer has no keychain tool, so a passphrase or a key file protects the keys.');
  if (!findExecutable('secret-tool', path)) return lacks('Install secret-tool (libsecret) to use the keychain, or protect the keys with a passphrase or a key file.');
  return env.DBUS_SESSION_BUS_ADDRESS ? has() : lacks('There is no desktop session, so there is no keychain. Protect the keys with a passphrase or a key file.');
}

export function readFeatures({ tools, safeMode, env = process.env, platform = process.platform }: Computer): ComputerFeatures {
  const { path } = tools;
  const editor = detectEditor(path);
  const noDesktop = whyNoDesktop(env, platform);
  const agent = (type: keyof typeof AGENT_INFO): Feature => {
    const { command, name, installCommand } = AGENT_INFO[type];
    return findExecutable(command, path) ? has(name) : lacks(`Install ${name} with: ${installCommand}`);
  };
  return {
    platform: platform === 'darwin' ? 'macos' : 'linux',
    keychain: keychain(path, platform, env),
    desktopSession: noDesktop ? lacks(noDesktop) : has(),
    editor: editor ? has(editor.name) : lacks('No editor was found, so folders open in the file browser.'),
    agents: { 'claude-code': agent('claude-code'), 'github-copilot': agent('github-copilot') },
    git: findExecutable('git', path) ? has() : lacks(platform === 'darwin' ? 'Install git with: xcode-select --install' : 'Install git with the package manager of this computer.'),
    safeMode,
  };
}
