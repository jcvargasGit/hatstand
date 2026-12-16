// These lines must not compile. `pnpm type-check` fails if one of them does, because its @ts-expect-error is then unused.
import { z } from 'zod';
import { methods } from '../src/methods';
import { arg, defineMethods, read, write } from '../src/methods/define';
import { clientId, text } from '../src/methods/rules';

const { createArea: _createArea, ...withoutOne } = methods;

// A method without a schema.
// @ts-expect-error
defineMethods(withoutOne);

// A schema without a method.
// @ts-expect-error
defineMethods({ ...methods, inventedMethod: read() });

// Too few arguments, and too many.
// @ts-expect-error
defineMethods({ ...methods, createArea: write(arg('companyId', clientId)) });
// @ts-expect-error
defineMethods({ ...methods, createArea: write(arg('companyId', clientId), arg('name', text(1, 100)), arg('other', text(1, 100))) });

// A type that the API does not accept.
// @ts-expect-error
defineMethods({ ...methods, createArea: write(arg('companyId', clientId), arg('name', z.number())) });

// An optional argument whose schema refuses that it is missing, and one that may be missing and the API needs.
// @ts-expect-error
defineMethods({ ...methods, refreshReviews: write(arg('taskId', text(1, 100))) });
// @ts-expect-error
defineMethods({ ...methods, createArea: write(arg('companyId', clientId), arg('name', text(1, 100).optional())) });

// The real ones do compile.
defineMethods({ ...methods });
