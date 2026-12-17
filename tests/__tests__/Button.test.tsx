import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Button from '../../src/shared/components/Button';

describe('Button', () => {
  it('comparte paleta y foco sin perder las props nativas', () => {
    const click = vi.fn();
    render(<Button type="button" className="w-full" onClick={click}>Guardar</Button>);
    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button).toHaveClass(
      'bg-brand', 'hover:bg-brand-hover', 'font-medium', 'rounded-md',
      'focus-visible:outline-brand', 'w-full',
    );
    expect(button).toHaveAttribute('type', 'button');
    fireEvent.click(button);
    expect(click).toHaveBeenCalledOnce();
  });

  it('respeta disabled y conserva estilos adicionales', () => {
    const click = vi.fn();
    render(<Button disabled onClick={click} style={{ minWidth: 120 }}>Guardar</Button>);
    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button).toBeDisabled();
    expect(button).toHaveStyle({ minWidth: '120px' });
    fireEvent.click(button);
    expect(click).not.toHaveBeenCalled();
  });
});
