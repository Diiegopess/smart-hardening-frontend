import { useEffect, useId, useRef } from 'react';

export interface RemediationContent {
  code: string;
  name: string;
  description: string | null;
  cmd: string;
  criterion: string | null;
  rationale: string | null;
}

export function RemediationDialog({ content, onClose }: {
  content: RemediationContent;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-surface border border-ui rounded-xl shadow-lg w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5 space-y-3"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
          } else if (event.key === 'Tab') {
            event.preventDefault();
            closeRef.current?.focus();
          }
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <h4 id={titleId} className="font-bold text-brand text-sm">
            <span className="font-mono text-brand mr-2">{content.code}</span>
            {content.name}
          </h4>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="text-secondary hover:text-foreground cursor-pointer"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>
        {content.description && (
          <p className="text-foreground leading-relaxed text-xs">{content.description}</p>
        )}
        {content.criterion && (
          <p className="text-foreground leading-relaxed text-xs">
            <span className="font-semibold">Criterio de cumplimiento: </span>
            {content.criterion}
          </p>
        )}
        <pre className="bg-code text-slate-100 rounded-lg p-3 font-mono text-xs whitespace-pre-wrap overflow-x-auto">
          {content.cmd}
        </pre>
        {content.rationale && (
          <p className="text-foreground leading-relaxed text-xs">
            <span className="font-semibold">Riesgo / propósito: </span>
            {content.rationale}
          </p>
        )}
      </div>
    </div>
  );
}
