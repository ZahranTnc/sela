export interface Step {
  key: string;
  label: string;
  state: 'done' | 'current' | 'todo';
  /** Makes the step a button that navigates there. */
  onSelect?: () => void;
}

function Check() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

/** Compact numbered stage stepper; only the current number carries the stage colour. */
export function Stepper({ steps, label = 'Stage' }: { steps: Step[]; label?: string }) {
  return (
    <nav aria-label={label} className="sela-stepper">
      <ol>
        {steps.map((s, i) => {
          const cls = `sela-stepper__item sela-stepper__item--${s.state}`;
          const body = (
            <>
              <span className="sela-stepper__num" aria-hidden="true">{s.state === 'done' ? <Check /> : i + 1}</span>
              {s.label}
              {s.state === 'done' && <span className="sela-visually-hidden"> (done)</span>}
            </>
          );
          return (
            <li key={s.key}>
              {s.state === 'current' ? (
                <span className={cls} aria-current="step">{body}</span>
              ) : s.onSelect ? (
                <button type="button" className={cls} onClick={s.onSelect}>{body}</button>
              ) : (
                <span className={cls}>{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
