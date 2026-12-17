import { Copy } from 'lucide-react';
import { memo, useState } from 'react';
import { useAction } from '../hooks/useAction';
import { useColoredCode } from '../hooks/useColoredCode';
import { findLanguage, findLanguageOfFile } from '../lib/code-highlight';
import { copyText } from '../lib/platform/platform';

type CodeBlockProps = {
  code: string;
  /** What is written after the fence of a Markdown code block. */
  info?: string;
  /** The name of the file the code comes from, to know its language. */
  fileName?: string;
};

export const CodeBlock = memo(function CodeBlock({ code, info = '', fileName }: CodeBlockProps) {
  const language = fileName ? findLanguageOfFile(fileName) : findLanguage(info);
  const pieces = useColoredCode(code, language);
  const [copied, setCopied] = useState<string | null>(null);
  const { error, run } = useAction();

  return (
    <div className="code-block">
      <div className="code-block-bar">
        <span>{language?.name ?? info}</span>
        <button
          type="button"
          className="quiet"
          onClick={() =>
            void run(async () => {
              await copyText(code);
              setCopied(code);
            })
          }
        >
          <Copy size={13} />
          {copied === code ? 'Copied' : 'Copy code'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <pre tabIndex={0}>
        <code>
          {pieces
            ? pieces.map(({ text, className }, index) =>
                className ? (
                  <span key={index} className={className}>
                    {text}
                  </span>
                ) : (
                  text
                ),
              )
            : code}
        </code>
      </pre>
    </div>
  );
});
