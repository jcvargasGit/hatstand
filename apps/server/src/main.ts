import { homedir } from 'node:os';
import { readSettings } from './config';
import { runServer } from './run';

void runServer(() => ({ options: { settings: readSettings(process.env, homedir()), userHome: homedir() }, opensPage: process.argv.includes('--open') }));
