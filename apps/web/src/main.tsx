import '@fontsource-variable/figtree';
import '@fontsource-variable/jetbrains-mono';
import '@xterm/xterm/css/xterm.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ConnectionGate } from './components/ConnectionGate';
import { NewTaskWindow } from './components/NewTaskWindow';
import { connectToServer } from './lib/connection/start';
import { draftAt } from './lib/navigation/page';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('The root element is missing.');

const newTaskDraftId = draftAt(window.location.pathname) ?? new URLSearchParams(window.location.search).get('new-task');

// The Electron app of today brings its own bridge. Everywhere else the page connects to the server.
const connection = window.hatstand ? null : connectToServer();
const page = newTaskDraftId ? <NewTaskWindow draftId={newTaskDraftId} /> : <App />;

createRoot(root).render(<StrictMode>{connection ? <ConnectionGate connection={connection}>{page}</ConnectionGate> : page}</StrictMode>);
