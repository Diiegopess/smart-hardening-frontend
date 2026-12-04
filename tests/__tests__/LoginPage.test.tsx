import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from '../../src/pages/LoginPage';

vi.mock('../../src/domains/auth/components/LoginForm', () => ({
  default: () => <form aria-label="Acceso con credenciales" />,
}));
vi.mock('../../src/domains/auth/components/ForgotPasswordForm', () => ({
  default: () => <button type="button">Recuperar contraseña</button>,
}));

function renderPage(state: Record<string, string> | null = null) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
      <LoginPage />
    </MemoryRouter>,
  );
}

describe('LoginPage', () => {
  it('compone los paneles de marca y formulario en una cuadricula responsive', () => {
    renderPage();
    expect(screen.getByRole('main')).toHaveClass(
      'min-h-screen', 'w-full', 'grid', 'grid-cols-1', 'md:grid-cols-2', 'bg-canvas',
    );
    const brand = screen.getByRole('region', { name: 'SmartHardening' });
    expect(brand).toHaveClass('relative', 'bg-cover', 'bg-center', 'items-center', 'justify-center');
    expect(brand.style.backgroundImage).toContain('loggin_background.png');
    expect(within(brand).getByRole('img')).toHaveAttribute(
      'src', expect.stringContaining('00_Logo_sup_bar.png'),
    );
    const panel = screen.getByRole('region', { name: 'Iniciar sesión' });
    expect(panel).toHaveClass('bg-canvas/50', 'items-center', 'justify-center');
    const form = within(panel).getByRole('form', { name: 'Acceso con credenciales' });
    expect(form.parentElement).toHaveClass(
      'bg-surface', 'p-8', 'rounded-xl', 'shadow-xl', 'max-w-md', 'w-full',
      'border', 'border-ui',
    );
    expect(within(panel).getByRole('button', { name: 'Recuperar contraseña' })).toBeInTheDocument();
  });

  it('conserva los mensajes de exito y error de la sesion', () => {
    renderPage({ message: 'Contraseña actualizada', accountMessage: 'Cuenta deshabilitada' });
    expect(screen.getByRole('status')).toHaveTextContent('Contraseña actualizada');
    expect(screen.getByRole('alert')).toHaveTextContent('Cuenta deshabilitada');
  });

  it('permite cerrar el aviso de aprobacion sin perder el formulario', () => {
    renderPage({ approvalMessage: 'Tu cuenta esta pendiente de aprobacion' });
    const dialog = screen.getByRole('dialog', { name: 'Aprobación pendiente' });
    expect(within(dialog).getByRole('status')).toHaveTextContent('Tu cuenta esta pendiente');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Acceso con credenciales' })).toBeInTheDocument();
  });
});
