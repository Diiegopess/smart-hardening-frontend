import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';

interface ActionsMenuProps {
  label: string;
  disabled?: boolean;
  children: ReactNode;
}

function addItemHoverStyles(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (!isValidElement<{ className?: string; children?: ReactNode }>(child)) return child;

    if (child.type === 'button') {
      return cloneElement(child, {
        className: `${child.props.className ?? ''} hover:bg-muted`.trim(),
      });
    }

    return child.props.children
      ? cloneElement(child, { children: addItemHoverStyles(child.props.children) })
      : child;
  });
}

export default function ActionsMenu({ label, disabled = false, children }: ActionsMenuProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  const close = (restoreFocus = false) => {
    setPosition(null);
    if (restoreFocus) trigger.current?.focus();
  };

  useEffect(() => {
    if (!position) return;
    menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) {
        setPosition(null);
      }
    };
    const dismiss = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) setPosition(null);
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [position]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(position && !disabled)}
        aria-controls={position && !disabled ? id : undefined}
        disabled={disabled}
        className="inline-flex h-8 w-8 items-center justify-center bg-transparent text-brand hover:bg-muted disabled:hover:bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-40"
        onClick={() => {
          if (disabled) return;
          if (position) return close();
          const bounds = trigger.current!.getBoundingClientRect();
          setPosition({
            left: Math.max(8, Math.min(bounds.right - 208, window.innerWidth - 216)),
            top: Math.max(8, Math.min(bounds.bottom + 4, window.innerHeight - 216)),
          });
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            trigger.current?.click();
          }
        }}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {position && !disabled && createPortal(
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={label}
          style={position}
          className="fixed z-[60] w-52 max-h-[calc(100vh-16px)] overflow-y-auto border border-ui bg-surface p-1 font-sans shadow-lg [&_button]:flex [&_button]:w-full [&_button]:items-center [&_button]:gap-2 [&_button]:px-3 [&_button]:py-2 [&_button]:text-left [&_button]:text-xs [&_button]:font-medium [&_button]:focus-visible:outline [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-brand [&_button]:disabled:opacity-40"
          onClick={(event) => {
            event.stopPropagation();
            if ((event.target as HTMLElement).closest('button')) close(true);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Escape' || event.key === 'Tab') {
              if (event.key === 'Escape') event.preventDefault();
              close(true);
              return;
            }
            const buttons = Array.from(menu.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && buttons.length) {
              event.preventDefault();
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
              buttons[next].focus();
            }
          }}
        >{addItemHoverStyles(children)}</div>,
        document.body,
      )}
    </>
  );
}
