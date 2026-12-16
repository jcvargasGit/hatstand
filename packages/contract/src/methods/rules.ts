// The rules for arguments that have no schema of their own. The table is in specs/001-methods.md.
import { z } from 'zod';
import { companySchema } from '../schemas';

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const isPlain = (value: string) => !CONTROL_CHARACTERS.test(value);
const NAMES_OF_EVERY_OBJECT = new Set(['__proto__', 'constructor', 'prototype']);

export const text = (min: number, max: number) => z.string().min(min).max(max);
export const wholeNumber = (min: number, max: number) => z.number().int().min(min).max(max);

/** It becomes a folder name, so it can never hold ../ */
export const clientId = z.string().max(100).regex(/^[a-z0-9][a-z0-9-]*$/, 'This is not the id of a client.');
/** It becomes a file name. */
export const taskId = z.string().max(100).regex(/^[A-Za-z0-9_-]+$/, 'This is not the id of a task.');
export const sessionId = z.uuid('This is not the id of a session.');
export const uuid = z.uuid();

/** An id that is only looked up in a list. Some of those lists are objects, so the names every object has are refused. */
export const ref = text(1, 200)
  .refine((value) => isPlain(value) && !/[/\\]/.test(value), 'This is not an id.')
  .refine((value) => !NAMES_OF_EVERY_OBJECT.has(value), 'This is not an id.');

export const absPath = text(1, 4096)
  .refine((value) => value.startsWith('/'), 'Write the full path, starting with /.')
  .refine(isPlain, 'A path cannot have control characters.');

/** A path a person typed. It may start with ~/ or have quotes, and the method turns it into a full path. */
export const userPath = text(1, 4096).refine(isPlain, 'A path cannot have control characters.');

export const relPath = text(1, 4096)
  .refine((value) => !value.startsWith('/') && !value.split('/').includes('..'), 'Write a path inside the repository.')
  .refine(isPlain, 'A path cannot have control characters.');

export const fileName = text(1, 255)
  .refine((value) => !value.includes('/') && value !== '..' && value !== '.', 'This is not a file name.')
  .refine(isPlain, 'A file name cannot have control characters.');

export const webLink = text(1, 2048).refine((value) => /^https?:\/\//i.test(value), 'Write a web address, starting with https://.');

/** A whole client. Its id becomes a folder name, so it follows the rule of clientId too. */
export const company = companySchema.refine((value) => clientId.safeParse(value.id).success, { message: 'This is not the id of a client.', path: ['id'] });
