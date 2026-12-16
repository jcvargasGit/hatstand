import type { NoteConflict } from '../lib/connection/note-conflicts';

type NoteConflictChoiceProps = { conflict: NoteConflict; onChoose: (note: string) => void };

/** The same note was written in two places. Nothing is lost until the person chooses. */
export function NoteConflictChoice({ conflict: { mine, theirs }, onChoose }: NoteConflictChoiceProps) {
  return (
    <div className="note-conflict" role="alert">
      <p>This note also changed in another place. Choose the one to keep.</p>
      {[
        { title: 'Written here', text: mine, label: 'Keep this one' },
        { title: 'Written in the other place', text: theirs, label: 'Keep the other one' },
      ].map(({ title, text, label }) => (
        <section key={title} aria-label={title}>
          <h4>{title}</h4>
          <pre>{text || 'Empty'}</pre>
          <button type="button" className="quiet" onClick={() => onChoose(text)}>
            {label}
          </button>
        </section>
      ))}
      <button type="button" className="quiet" onClick={() => onChoose(`${theirs}\n\n${mine}`)}>
        Keep both, one after the other
      </button>
    </div>
  );
}
