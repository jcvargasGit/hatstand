import type { ComputerFeatures, Feature } from '@hatstand/contract/api';

/** The list of what this computer has, for the terminal. */
export function describeFeatures({ platform, keychain, desktopSession, editor, agents, git, safeMode }: ComputerFeatures): string {
  const line = (name: string, feature: Feature) => `${feature.ok ? '✓' : '✗'} ${name.padEnd(16)} ${feature.ok ? (feature.detail ?? 'Found') : feature.reason}`;
  return [
    `Hatstand on ${platform === 'macos' ? 'macOS' : 'Linux'}`,
    line('Git', git),
    line('Claude Code', agents['claude-code']),
    line('GitHub Copilot', agents['github-copilot']),
    line('Keychain', keychain),
    line('Desktop session', desktopSession),
    line('Editor', editor),
    `  Safe mode        ${safeMode ? 'On: nothing outside the data folder is changed' : 'Off'}`,
  ].join('\n');
}
