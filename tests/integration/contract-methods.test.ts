import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { METHOD_NAMES, methods } from '@hatstand/contract/methods/index';
import * as rules from '@hatstand/contract/methods/rules';

/** The methods of HatstandApi and the names of their arguments, read from its source, because types are gone when a test runs. */
function argumentsInTheApi(): Record<string, string[]> {
  const program = ts.createProgram([join(import.meta.dirname, '../../packages/contract/src/api.ts')], { noResolve: true });
  const source = program.getSourceFile(join(import.meta.dirname, '../../packages/contract/src/api.ts'));
  const found: Record<string, string[]> = {};
  source?.forEachChild((node) => {
    if (!ts.isTypeAliasDeclaration(node) || node.name.text !== 'HatstandApi' || !ts.isTypeLiteralNode(node.type)) return;
    for (const member of node.type.members) {
      if (ts.isMethodSignature(member)) found[member.name.getText(source)] = member.parameters.map((parameter) => parameter.name.getText(source));
    }
  });
  return found;
}

describe('the arguments of each method', () => {
  it('have the same names and order as in the API', () => {
    const described = Object.fromEntries(METHOD_NAMES.map((name) => [name, methods[name].args.map((item) => item.name)]));
    const inTheApi = argumentsInTheApi();
    expect(Object.keys(inTheApi).length).toBeGreaterThan(100);
    expect(described).toEqual(inTheApi);
  });
});

describe('the rules for arguments', () => {
  const passes = (rule: keyof typeof rules, value: unknown) => {
    const schema = rules[rule];
    return 'safeParse' in schema && schema.safeParse(value).success;
  };

  it.each<[keyof typeof rules, unknown]>([
    ['clientId', '../acme'],
    ['clientId', 'Acme'],
    ['clientId', ''],
    ['taskId', '../../x'],
    ['taskId', 'a/b'],
    ['sessionId', 'not-a-uuid'],
    ['ref', '__proto__'],
    ['ref', 'constructor'],
    ['ref', 'a/b'],
    ['ref', 'a\\b'],
    ['ref', 'a\nb'],
    ['absPath', 'relative'],
    ['absPath', '/a\u0000b'],
    ['relPath', '/a'],
    ['relPath', 'a/../../b'],
    ['fileName', 'a/b'],
    ['fileName', '..'],
    ['webLink', 'file:///etc/passwd'],
    ['webLink', 'javascript:alert(1)'],
  ])('%s refuses %j', (rule, value) => {
    expect(passes(rule, value)).toBe(false);
  });

  it.each<[keyof typeof rules, unknown]>([
    ['clientId', 'acme-2'],
    ['taskId', '0b7f3a52-6c1d-4e0e-9f43-0a4b8f2f7c11'],
    ['ref', 'claude-default'],
    ['ref', 'Área de pagos'],
    ['absPath', '/Users/someone/My projects'],
    ['userPath', '"~/My projects"'],
    ['relPath', 'apps/..hidden/file..ts'],
    ['fileName', 'plan..final.md'],
    ['webLink', 'https://example.com/a?b=c'],
  ])('%s accepts %j', (rule, value) => {
    expect(passes(rule, value)).toBe(true);
  });
});
