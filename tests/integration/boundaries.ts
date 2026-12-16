// Who can import what, and how to find who does not follow it. The table is in specs/001-monorepo-and-server.md.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

type Rule = {
  /** Workspace packages it may import, or single entries of one, such as @hatstand/server/container. */
  allowed: string[];
  electron: boolean;
  node: boolean;
};

export const RULES: Record<string, Rule> = {
  'packages/contract': { allowed: [], electron: false, node: false },
  'apps/server': { allowed: ['@hatstand/contract'], electron: false, node: true },
  'apps/web': { allowed: ['@hatstand/contract'], electron: false, node: false },
  // Until phase W4, the Electron app of today builds its parts with the container of the server.
  'apps/desktop': { allowed: ['@hatstand/contract', '@hatstand/server/container'], electron: true, node: true },
};

/** Development dependencies that only a build reads: the Electron app packs the screens of the web app until phase W4. */
const BUILD_ONLY: Record<string, string[]> = { 'apps/desktop': ['@hatstand/server', '@hatstand/web'] };

const SOURCE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const SKIPPED = new Set(['node_modules', 'dist', 'out']);

function sourceFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED.has(entry.name)) return [];
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return SOURCE.test(entry.name) ? [path] : [];
  });
}

/** Every module a file names: import, export from, import type, import(), require() and the type import('x'). */
export function importsOf(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) found.push(node.moduleSpecifier.text);
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) found.push(node.argument.literal.text);
    if (ts.isExternalModuleReference(node) && ts.isStringLiteral(node.expression)) found.push(node.expression.text);
    if (ts.isCallExpression(node)) {
      const [first] = node.arguments;
      const loads = node.expression.kind === ts.SyntaxKind.ImportKeyword || /^require(\.resolve)?$/.test(node.expression.getText(source));
      if (loads && first && ts.isStringLiteralLike(first)) found.push(first.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const isElectron = (name: string) => /^(electron|electron-.+|@electron\/.+)(\/|$)/.test(name);
const covers = (allowed: string, name: string) => name === allowed || name.startsWith(`${allowed}/`);

function problemWith(name: string, file: string, packageFolder: string, rule: Rule): string | null {
  if (name.startsWith('.')) {
    const inside = relative(packageFolder, resolve(dirname(file), name));
    return inside === '..' || inside.startsWith(`..${sep}`) ? 'leaves its package' : null;
  }
  if (isElectron(name)) return rule.electron ? null : 'is Electron';
  if (name.startsWith('node:')) return rule.node ? null : 'is Node';
  if (name.startsWith('@hatstand/')) return rule.allowed.some((allowed) => covers(allowed, name)) ? null : 'is not allowed here';
  return null;
}

/** What breaks the rules in one package: in the imports of its source, and in the dependencies of its package.json. */
export function findProblems(root: string, name: string, rule: Rule): string[] {
  const folder = join(root, name);
  const inSource = sourceFiles(join(folder, 'src')).flatMap((file) =>
    importsOf(file).flatMap((module) => {
      const problem = problemWith(module, file, folder, rule);
      return problem ? [`${relative(root, file)}: ${module} ${problem}`] : [];
    }),
  );

  const manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
  const dependencies = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].flatMap((kind) => Object.keys(manifest[kind] ?? {}));
  const allowedPackages = [...rule.allowed, ...(BUILD_ONLY[name] ?? [])].map((entry) => entry.split('/').slice(0, 2).join('/'));
  const inManifest = dependencies.flatMap((dependency) => {
    if (isElectron(dependency) && !rule.electron) return [`${name}/package.json: ${dependency} is Electron`];
    if (dependency.startsWith('@hatstand/') && !allowedPackages.includes(dependency)) return [`${name}/package.json: ${dependency} is not allowed here`];
    return [];
  });
  return [...inSource, ...inManifest];
}
