import { describe, expect, it } from 'vitest';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../src/domains/auth/AuthContext';
import { render, screen } from '../test-utils';

function ContextProbe() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();

  return (
    <div>
      <span data-testid="pathname">{pathname}</span>
      <span role="status">{loading ? 'loading' : user ? 'authenticated' : 'anonymous'}</span>
    </div>
  );
}

describe('custom render', () => {
  it('provides the authentication context and the default memory route', async () => {
    render(<ContextProbe />);

    expect(screen.getByTestId('pathname')).toHaveTextContent('/');
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });

  it('supports an initial route and starts with a clean DOM', async () => {
    render(<ContextProbe />, { initialEntries: ['/devices'] });

    expect(screen.getAllByTestId('pathname')).toHaveLength(1);
    expect(screen.getByTestId('pathname')).toHaveTextContent('/devices');
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });
});
