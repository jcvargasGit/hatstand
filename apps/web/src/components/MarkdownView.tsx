import { useId, useMemo, type ComponentProps, type MouseEvent } from 'react';
import Markdown, { defaultUrlTransform, type Components, type ExtraProps } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { pathFromLink } from '../lib/path-links';
import { CodeBlock } from './CodeBlock';
import { MarkdownTable } from './MarkdownTable';
import { MermaidDiagram } from './MermaidDiagram';

type MarkdownViewProps = {
  text: string;
  /** Opens a file of this computer. With it, a link or inline code that is an absolute path can be clicked. */
  onOpenPath?: (path: string) => void;
};

/** Only two `~` cross out the text, as in the editor. One on each side, as in ~this~, stays as it was written. */
const PLUGINS: ComponentProps<typeof Markdown>['remarkPlugins'] = [[remarkGfm, { singleTilde: false }]];

const keepFileLinks = (url: string) => (url.startsWith('file://') ? url : defaultUrlTransform(url));

/** A link to a part of the same text, such as a footnote, moves the view and leaves the address of the page alone. */
function goToPart(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const id = decodeURIComponent(event.currentTarget.hash.slice(1));
  document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
}

function TextLink({ node: _node, href, children, ...rest }: ComponentProps<'a'> & ExtraProps) {
  if (href?.startsWith('#')) {
    return (
      <a {...rest} href={href} onClick={goToPart}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

const FENCE_LANGUAGE = /^language-/;

/** A code block, or the diagram it describes. */
function FencedCode({ node }: ComponentProps<'pre'> & ExtraProps) {
  const block = node?.children[0];
  if (block?.type !== 'element') return null;
  const text = block.children.map((child) => (child.type === 'text' ? child.value : '')).join('');
  const code = text.replace(/\n$/, '');
  const classes = Array.isArray(block.properties.className) ? block.properties.className : [];
  const info = classes.map(String).find((name) => FENCE_LANGUAGE.test(name))?.replace(FENCE_LANGUAGE, '') ?? '';
  return info.toLowerCase() === 'mermaid' ? <MermaidDiagram code={code} /> : <CodeBlock code={code} info={info} />;
}

const READ_ONLY: Components = {
  a: TextLink,
  img: ({ alt }) => <span>{alt}</span>,
  pre: FencedCode,
  table: ({ children }) => <MarkdownTable>{children}</MarkdownTable>,
};

/** The same view, where a link or inline code that names a file opens it. Built once per handler, so a click is never lost to a new render. */
function withFileLinks(onOpenPath: (path: string) => void): Components {
  return {
    ...READ_ONLY,
    a: (props) => {
      const path = pathFromLink(props.href);
      if (!path) return <TextLink {...props} />;
      return (
        <button type="button" className="link-button" title={`Open ${path}`} onClick={() => onOpenPath(path)}>
          {props.children}
        </button>
      );
    },
    code: ({ children, className }) => {
      const path = !className && typeof children === 'string' ? pathFromLink(children) : null;
      if (!path) return <code className={className}>{children}</code>;
      return (
        <button type="button" className="link-button path-link" title={`Open ${path}`} onClick={() => onOpenPath(path)}>
          <code>{children}</code>
        </button>
      );
    },
  };
}

export function MarkdownView({ text, onOpenPath }: MarkdownViewProps) {
  const components = useMemo(() => (onOpenPath ? withFileLinks(onOpenPath) : READ_ONLY), [onOpenPath]);
  // A page shows several texts at once, so the footnotes of each one need names of their own.
  const id = useId();
  const footnotes = useMemo(() => ({ clobberPrefix: `text-${id.replace(/\W/g, '')}-` }), [id]);
  return (
    <div className="file-preview">
      <Markdown remarkPlugins={PLUGINS} remarkRehypeOptions={footnotes} urlTransform={onOpenPath ? keepFileLinks : defaultUrlTransform} components={components}>
        {text}
      </Markdown>
    </div>
  );
}
