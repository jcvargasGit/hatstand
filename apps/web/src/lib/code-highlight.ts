import { LanguageDescription } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { highlightCode, tagHighlighter, tags } from '@lezer/highlight';

export type CodePiece = { text: string; className: string };

/** Past this size the colors cost more than they help, so the code stays plain. */
const MAX_COLORED_LENGTH = 100_000;

/** The same classes color the code of a preview and the code inside the editor. */
export const codeHighlighter = tagHighlighter([
  { tag: tags.keyword, class: 'code-keyword' },
  { tag: [tags.string, tags.regexp, tags.inserted], class: 'code-string' },
  { tag: [tags.number, tags.bool, tags.atom, tags.null], class: 'code-number' },
  { tag: [tags.comment, tags.meta], class: 'code-comment' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], class: 'code-function' },
  { tag: [tags.typeName, tags.className, tags.namespace, tags.tagName], class: 'code-type' },
  { tag: [tags.propertyName, tags.attributeName], class: 'code-property' },
  { tag: tags.deleted, class: 'code-deleted' },
]);

/** The language a code block names after its fence, such as `ts` or `bash`. Extra words after the name are left out. */
export function findLanguage(info: string): LanguageDescription | null {
  const name = /^\S*/.exec(info)?.[0] ?? '';
  return name ? LanguageDescription.matchLanguageName(languages, name, false) : null;
}

export const findLanguageOfFile = (fileName: string): LanguageDescription | null => LanguageDescription.matchFilename(languages, fileName);

/** Splits the code into pieces with the class of each one. It downloads the language the first time it is used. */
export async function colorCode(code: string, language: LanguageDescription): Promise<CodePiece[]> {
  if (code.length > MAX_COLORED_LENGTH) return [{ text: code, className: '' }];
  const { language: loaded } = await language.load();
  const pieces: CodePiece[] = [];
  highlightCode(
    code,
    loaded.parser.parse(code),
    codeHighlighter,
    (text, className) => pieces.push({ text, className }),
    () => pieces.push({ text: '\n', className: '' }),
  );
  return pieces;
}
