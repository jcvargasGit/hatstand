// Describes the arguments of each method of the API. The network carries them as an object with names;
// the screens and the services keep calling functions, so the order is kept too.
import type { z } from 'zod';
import type { HatstandApi } from '../api';

export type Arg = { name: string; schema: z.ZodType };
export type MethodSpec = {
  /** It only reads, so it can be sent again when the connection was lost before its answer. */
  repeat: boolean;
  args: readonly Arg[];
};

type ArgOf<Schema> = { name: string; schema: Schema };

export const arg = <Schema extends z.ZodType>(name: string, schema: Schema): ArgOf<Schema> => ({ name, schema });

export const read = <const Args extends readonly Arg[]>(...args: Args): { repeat: true; args: Args } => ({ repeat: true, args });
export const write = <const Args extends readonly Arg[]>(...args: Args): { repeat: false; args: Args } => ({ repeat: false, args });

type Method = keyof HatstandApi;

/** An argument fits when its schema accepts everything the API accepts, and gives what the API expects. */
type Fits<Expected, Schema> = Schema extends z.ZodType
  ? [Expected] extends [z.input<Schema>]
    ? [z.output<Schema>] extends [Expected]
      ? true
      : 'The schema gives a type that the API does not accept.'
    : 'The schema refuses a type that the API accepts.'
  : never;

type CheckedArgs<Expected extends readonly unknown[], Given extends readonly Arg[]> = Given['length'] extends Required<Expected>['length']
  ? { [Index in keyof Given]: Fits<Expected[Index & keyof Expected], Given[Index]['schema']> extends true ? Given[Index] : { problem: Fits<Expected[Index & keyof Expected], Given[Index]['schema']> } }
  : { problem: 'The number of arguments is not the one of the API.' };

type Checked<Methods> = {
  [Name in keyof Methods]: Name extends Method
    ? Methods[Name] extends { repeat: infer Repeat; args: infer Args extends readonly Arg[] }
      ? { repeat: Repeat; args: CheckedArgs<Parameters<HatstandApi[Name]>, Args> }
      : never
    : { problem: 'The API has no method with this name.' };
};

/** Every method of the API, once, with arguments that match it. Anything else does not compile. */
export const defineMethods = <const Methods extends Record<Method, MethodSpec>>(methods: Methods & Checked<Methods>): Methods => methods;
