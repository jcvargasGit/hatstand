// The methods whose phase has not arrived, from specs/003-first-version.md. Each phase takes its own out of here, and the last one leaves it empty.
import { METHOD_NAMES, type MethodName } from '@hatstand/contract/methods/index';

const CONNECTED: readonly MethodName[] = ['listDevices', 'createPairingCode', 'removeDevice'];

export const NOT_CONNECTED: ReadonlySet<MethodName> = new Set(METHOD_NAMES.filter((name) => !CONNECTED.includes(name)));
