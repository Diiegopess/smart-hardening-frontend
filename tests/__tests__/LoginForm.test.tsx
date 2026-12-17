import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GoogleLogin } from '@react-oauth/google';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginForm from '../../src/domains/auth/components/LoginForm';
import { loginWithCredentials } from '../../src/domains/auth/authService';
import { clearAuthToken } from '../../src/core/tokenHelper';
import { USER_APPROVAL_PENDING_MESSAGE } from '../../src/domains/auth/approvalErrors';
import type { LoginResponse } from '../../src/domains/auth/auth.types';

const { login } = vi.hoisted(() => ({ login: vi.fn() }));

vi.mock('../../src/domains/auth/AuthContext', () => ({
  useAuth: () => ({ login }),
}));
vi.mock('../../src/domains/auth/authService', () => ({
  loginWithCredentials: vi.fn(),
  loginWithGoogle: vi.fn(),
}));
vi.mock('../../src/core/tokenHelper', () => ({
  clearAuthToken: vi.fn(),
}));
vi.mock('@react-oauth/google', () => ({
  GoogleLogin: vi.fn(() => <button type="button">Iniciar sesión con Google</button>),
}));

const tokens: LoginResponse = {
  access_token: 'test-access-token',
  token_type: 'bearer',
  requires_password_setup: false,
};

function fillCredentials() {
  fireEvent.change(screen.getByLabelText('Correo Electrónico'), {
    target: { value: 'usuario@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'test-password' },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loginWithCredentials).mockResolvedValue(tokens);
  login.mockResolvedValue(undefined);
});

describe('LoginForm', () => {
  it('muestra campos accesibles con los estilos solicitados y contrasena oculta', () => {
    render(<MemoryRouter><LoginForm /></MemoryRouter>);
    const email = screen.getByLabelText<HTMLInputElement>('Correo Electrónico');
    const password = screen.getByLabelText<HTMLInputElement>('Contraseña');
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('placeholder', 'tu@correo.com');
    expect(email).toHaveAttribute('autocomplete', 'username');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    for (const input of [email, password]) {
      expect(input).toBeRequired();
      expect(input).toHaveClass(
        'bg-muted', 'border', 'border-ui', 'rounded-md', 'py-2', 'px-3',
        'focus:outline-none', 'focus:ring-1', 'focus:ring-brand',
      );
      expect(input.labels?.[0]).toHaveClass(
        'text-xs', 'font-semibold', 'text-secondary', 'uppercase', 'tracking-wider',
      );
    }
    expect(screen.getByRole('button', { name: 'Iniciar Sesión' })).toHaveClass(
      'bg-brand', 'hover:bg-brand-hover', 'text-white', 'w-full', 'py-2.5',
      'rounded-md', 'text-sm', 'font-medium', 'transition-colors',
    );
  });

  it('integra un unico boton oficial de Google con borde e icono a la izquierda', () => {
    render(<MemoryRouter><LoginForm /></MemoryRouter>);
    expect(screen.getAllByRole('button', { name: 'Iniciar sesión con Google' })).toHaveLength(1);
    expect(vi.mocked(GoogleLogin).mock.calls[0][0]).toMatchObject({
      type: 'standard',
      theme: 'outline',
      shape: 'rectangular',
      text: 'signin_with',
      logo_alignment: 'left',
    });
    expect(loginWithCredentials).not.toHaveBeenCalled();
  });

  it('envia las credenciales e inicia la sesion con la respuesta del backend', async () => {
    render(<MemoryRouter><LoginForm /></MemoryRouter>);
    fillCredentials();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar Sesión' }));
    await waitFor(() => expect(login).toHaveBeenCalledWith(tokens));
    expect(loginWithCredentials).toHaveBeenCalledExactlyOnceWith({
      email: 'usuario@example.com',
      password: 'test-password',
    });
  });

  it('deshabilita el boton mientras el inicio de sesion esta en curso', async () => {
    let finishLogin = () => {};
    login.mockImplementationOnce(() => new Promise<void>((resolve) => {
      finishLogin = resolve;
    }));
    render(<MemoryRouter><LoginForm /></MemoryRouter>);
    fillCredentials();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar Sesión' }));
    await waitFor(() => expect(login).toHaveBeenCalledOnce());
    expect(screen.getByRole('button', { name: 'Iniciando sesión...' })).toBeDisabled();
    finishLogin();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Iniciar Sesión' })).toBeEnabled(),
    );
  });

  it('muestra los errores y vuelve a habilitar el envio', async () => {
    vi.mocked(loginWithCredentials).mockRejectedValueOnce(new Error('Credenciales incorrectas'));
    render(<MemoryRouter><LoginForm /></MemoryRouter>);
    fillCredentials();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar Sesión' }));
    expect(await screen.findByRole('alert')).not.toBeEmptyDOMElement();
    expect(screen.getByRole('button', { name: 'Iniciar Sesión' })).toBeEnabled();
    expect(login).not.toHaveBeenCalled();
  });

  it('conserva la redireccion y limpieza de tokens para cuentas pendientes', async () => {
    vi.mocked(loginWithCredentials).mockRejectedValueOnce({
      isAxiosError: true,
      response: { data: { error: { code: 'USER_APPROVAL_PENDING' } } },
    });
    function LocationStatus() {
      const location = useLocation();
      return <p>{location.state?.approvalMessage}</p>;
    }
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginForm />
        <LocationStatus />
      </MemoryRouter>,
    );
    fillCredentials();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar Sesión' }));
    expect(await screen.findByText(USER_APPROVAL_PENDING_MESSAGE)).toBeInTheDocument();
    expect(clearAuthToken).toHaveBeenCalledOnce();
    expect(login).not.toHaveBeenCalled();
  });
});
