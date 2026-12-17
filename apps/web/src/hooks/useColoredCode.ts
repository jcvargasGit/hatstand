import type { LanguageDescription } from '@codemirror/language';
import { useEffect, useState } from 'react';
import { colorCode, type CodePiece } from '../lib/code-highlight';

type ColoredCode = { code: string; language: LanguageDescription; pieces: CodePiece[] };

/** The code in pieces with their colors, or null while it has none: the language is loading, unknown, or failed to load. */
export function useColoredCode(code: string, language: LanguageDescription | null): CodePiece[] | null {
  const [colored, setColored] = useState<ColoredCode | null>(null);

  useEffect(() => {
    if (!language) return;
    let current = true;
    colorCode(code, language).then(
      (pieces) => {
        if (current) setColored({ code, language, pieces });
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [code, language]);

  return colored?.code === code && colored.language === language ? colored.pieces : null;
}
