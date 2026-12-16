import { FitAddon } from '@xterm/addon-fit';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal } from '@xterm/xterm';
import { useEffect, useRef } from 'react';
import { api } from '../lib/api';
import { terminalKeySequence } from '../lib/terminal-keys';
import { askBeforeLeaving, openLink, terminalKeysCloseTheTab } from '../lib/platform/platform';
import { onReconnected } from '../lib/connection/connect';
import { createTerminalReader } from '../lib/terminal-output';
import { wheelSensitivity } from '../lib/terminal-scroll';

export function TerminalView({ sessionId, focusRequest = 0 }: { sessionId: string; focusRequest?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<Terminal | null>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    // What is typed with no connection is lost, as in any terminal, and the page already says that there is none.
    const send = (data: string) => void api.writeSession(sessionId, data).catch(() => undefined);
    const client = getComputedStyle(element).getPropertyValue('--client').trim();
    const terminal = new Terminal({
      fontFamily: '"JetBrains Mono Variable", monospace',
      fontSize: 13,
      cursorBlink: true,
      scrollback: 10000,
      allowProposedApi: true,
      theme: { background: '#14181f', foreground: '#eceef2', cursor: client, selectionBackground: '#3a4a60' },
    });
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.loadAddon(new Unicode11Addon());
    terminal.unicode.activeVersion = '11';
    terminal.loadAddon(new WebLinksAddon((_event, url) => void openLink(url).catch(() => undefined)));
    terminal.attachCustomKeyEventHandler((event) => {
      const sequence = terminalKeySequence(event);
      if (sequence === null) return true;
      event.preventDefault();
      if (event.type === 'keydown') send(sequence);
      return false;
    });
    terminal.open(element);
    const onFocus = () => askBeforeLeaving('terminal', terminalKeysCloseTheTab());
    const onBlur = () => askBeforeLeaving('terminal', false);
    terminal.textarea?.addEventListener('focus', onFocus);
    terminal.textarea?.addEventListener('blur', onBlur);
    instance.current = terminal;

    const matchWheelSpeed = (event: WheelEvent) => {
      const appReceivesWheel = terminal.modes.mouseTrackingMode !== 'none' || terminal.buffer.active.type === 'alternate';
      const sensitivity = wheelSensitivity(event.deltaY, appReceivesWheel);
      if (terminal.options.scrollSensitivity !== sensitivity) terminal.options.scrollSensitivity = sensitivity;
    };
    element.addEventListener('wheel', matchWheelSpeed, { capture: true, passive: true });

    const reader = createTerminalReader({ read: (from) => api.readSessionOutput(sessionId, from), write: (text) => terminal.write(text), clear: () => terminal.reset() });
    const stopData = window.hatstand.on('session-data', (event) => {
      if (event.sessionId === sessionId) reader.receive(event);
    });
    const stopReconnected = onReconnected(() => {
      void reader.catchUp();
      resize();
    });
    const input = terminal.onData(send);
    void reader.catchUp();

    let shown = { cols: 0, rows: 0 };
    const resize = () => {
      const own = fit.proposeDimensions();
      if (!own || Number.isNaN(own.cols) || Number.isNaN(own.rows)) return;
      // With another page in charge of the size, only the server knows whether this one counts now.
      if (shown.cols === 0) terminal.resize(own.cols, own.rows);
      api.resizeSession(sessionId, own.cols, own.rows).catch(() => undefined);
    };
    const stopSize = window.hatstand.on('session-size', ({ sessionId: resized, cols, rows }) => {
      if (resized !== sessionId) return;
      shown = { cols, rows };
      if (terminal.cols !== cols || terminal.rows !== rows) terminal.resize(cols, rows);
    });
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    // The size of a letter is only right with its own font.
    void document.fonts?.load('13px "JetBrains Mono Variable"').then(() => {
      if (instance.current === terminal) resize();
    });
    terminal.focus();

    return () => {
      observer.disconnect();
      element.removeEventListener('wheel', matchWheelSpeed, { capture: true });
      input.dispose();
      stopData();
      stopSize();
      stopReconnected();
      instance.current = null;
      onBlur();
      terminal.dispose();
    };
  }, [sessionId]);

  useEffect(() => {
    if (focusRequest > 0) instance.current?.focus();
  }, [focusRequest]);

  return <div className="terminal-host" ref={host} data-testid="terminal" />;
}
