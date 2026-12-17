import { memo, useEffect, useState, type CSSProperties } from 'react';
import { useDarkTheme } from '../hooks/useDarkTheme';
import { drawDiagram, type DrawnDiagram } from '../lib/mermaid';
import { CodeBlock } from './CodeBlock';

type Drawing = { diagram: DrawnDiagram } | { problem: string };

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

export const MermaidDiagram = memo(function MermaidDiagram({ code }: { code: string }) {
  const dark = useDarkTheme();
  const [drawing, setDrawing] = useState<Drawing | null>(null);

  useEffect(() => {
    let current = true;
    const show = (next: Drawing) => {
      if (current) setDrawing(next);
    };
    drawDiagram(code, dark).then(
      (diagram) => show({ diagram }),
      (error: unknown) => show({ problem: reason(error) }),
    );
    return () => {
      current = false;
    };
  }, [code, dark]);

  if (!drawing) return <div className="mermaid-diagram skeleton is-loading" role="status" aria-label="Drawing the diagram" />;
  if ('problem' in drawing) {
    return (
      <div className="mermaid-problem">
        <p className="error">This diagram could not be drawn.</p>
        <pre className="mermaid-reason">{drawing.problem}</pre>
        <CodeBlock code={code} info="mermaid" />
      </div>
    );
  }
  const { source, width } = drawing.diagram;
  return (
    <div className="mermaid-diagram">
      <img src={source} alt="Diagram" style={{ '--diagram-width': `${width}px` } as CSSProperties} />
    </div>
  );
});
