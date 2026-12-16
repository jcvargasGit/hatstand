// What the end-to-end tests need to do differently on Linux, where they also run, than on macOS.
const isMac = process.platform === 'darwin';

// The app's shortcuts are Command+key on macOS and Ctrl+Shift+key elsewhere.
export const shortcut = (key) => (isMac ? `Meta+${key}` : `Control+Shift+${key}`);
