/**
 * Release 26.96.0 · two small text blocks for the partner workspace's own screens.
 *
 *   PartnerPageIntro  the opening lines of a screen: a title and a short explanation.
 *   PartnerPageLine   one quiet line, with an optional title on a line of its own above it.
 *
 * Both are plain blocks of text. The words are passed in by the page, which reads them from the guidance records;
 * neither block holds a sentence of its own.
 */

/** The text as its lines, without empty ones. */
function linesOf(text: string): string[] {
  return text.split("\n").filter((line) => line.trim().length > 0);
}

export function PartnerPageIntro({ title, body, testid }: { title: string; body: string; testid: string }): JSX.Element {
  return (
    <div data-testid={testid}>
      <div className="text-sm font-medium">{title}</div>
      <div className="mb-4 max-w-3xl text-sm text-[var(--cv-color-text-secondary)]">
        {linesOf(body).map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    </div>
  );
}

export function PartnerPageLine({ title, body, testid }: { title?: string; body: string; testid: string }): JSX.Element {
  return (
    <div className="mb-3 text-xs text-[var(--cv-color-text-muted)]" data-testid={testid}>
      {title ? <p className="font-medium">{title}</p> : null}
      {linesOf(body).map((line, i) => (
        <p key={i}>{line}</p>
      ))}
    </div>
  );
}
