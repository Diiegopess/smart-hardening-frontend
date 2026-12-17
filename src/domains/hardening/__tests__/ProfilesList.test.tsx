import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProfilesList } from '../components/ProfilesList';
import type { HardeningProfile } from '../hardening.types';
import { hardeningService } from '../hardeningService';

vi.mock('../hardeningService', () => ({
  hardeningService: {
    exportProfileJson: vi.fn(),
    exportRuleJson: vi.fn(),
    setProfileEnabled: vi.fn(),
    setRuleEnabled: vi.fn(),
    deleteRule: vi.fn(),
    deleteProfile: vi.fn(),
  },
}));

const campaign: HardeningProfile = {
  id: 'campaign-1',
  name: 'Campaña PSIRT',
  description: 'Boletín reactivo',
  standard: 'PSIRT',
  is_default: false,
  code: 'PSIRT-01',
  version: '1.0',
  target_platform: 'FORTIOS',
  category: 'CAMPAIGN',
  profile_type: 'CUSTOM',
  is_enabled: false,
  rules: [],
};

const baseProfile: HardeningProfile = {
  ...campaign,
  id: 'base-1',
  name: 'CIS FortiGate',
  standard: 'CIS',
  code: 'CIS-FGT',
  profile_type: 'SYSTEM',
  is_enabled: true,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ProfilesList', () => {
  it.each([false, true])('cambia el estado del perfil y anuncia sus reglas (estado inicial %s)', async (enabled) => {
    const onProfilesChanged = vi.fn();
    const profile = { ...campaign, is_enabled: enabled };
    render(<ProfilesList profiles={[profile]} canWrite onProfilesChanged={onProfilesChanged} />);

    fireEvent.click(screen.getByRole('button', { name: `Más acciones de ${profile.name}` }));
    fireEvent.click(screen.getByRole('menuitem', { name: enabled ? /Deshabilitar/ : /Habilitar/ }));

    await waitFor(() => {
      expect(hardeningService.setProfileEnabled).toHaveBeenCalledWith(profile.id, !enabled);
      expect(onProfilesChanged).toHaveBeenCalledOnce();
      expect(screen.getByText(
        `Perfil "${profile.name}" y todas sus reglas ${enabled ? 'deshabilitados' : 'habilitados'}.`
      )).toBeInTheDocument();
    });
  });

  it('muestra tarjetas minimalistas, estados como texto y acciones en tres puntos', () => {
    render(<ProfilesList profiles={[campaign]} filterType="campaign" canWrite />);

    const card = screen.getByTestId(`profile-card-${campaign.id}`);
    expect(card).toHaveClass('border', 'border-brand', 'bg-surface');
    expect(card).not.toHaveClass('shadow-sm');
    expect(card).toHaveAttribute('aria-current', 'true');
    expect(within(card).getByText('Deshabilitado')).toHaveClass('text-amber-700');
    expect(within(card).getByText('Deshabilitado')).not.toHaveClass('bg-amber-100');
    expect(within(card).queryByRole('button', { name: /Ver reglas/ })).not.toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /Exportar JSON/ })).not.toBeInTheDocument();

    fireEvent.click(within(card).getByRole('button', { name: `Más acciones de ${campaign.name}` }));
    expect(screen.getByRole('menuitem', { name: /Ver reglas/ })).toHaveClass('text-brand');
    expect(screen.getByRole('menuitem', { name: /Exportar JSON/ })).toHaveClass('text-brand');
    expect(screen.getByRole('menuitem', { name: /Editar JSON/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Habilitar/ })).toHaveClass('text-emerald-700');
    expect(screen.getByRole('menuitem', { name: /Eliminar/ })).toHaveClass('text-rose-600');
  });

  it('sin permisos de escritura el menú solo ofrece Ver reglas', () => {
    render(<ProfilesList profiles={[campaign]} filterType="campaign" />);

    fireEvent.click(screen.getByRole('button', { name: `Más acciones de ${campaign.name}` }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual(['Ver reglas']);
  });

  it('solo permite al superadministrador eliminar perfiles SYSTEM', async () => {
    const { unmount } = render(<ProfilesList profiles={[baseProfile]} canWrite />);
    fireEvent.click(screen.getByRole('button', { name: `Más acciones de ${baseProfile.name}` }));
    expect(screen.queryByRole('menuitem', { name: /Eliminar/ })).not.toBeInTheDocument();

    unmount();
    render(<ProfilesList profiles={[baseProfile]} canWrite isSuperuser />);
    fireEvent.click(screen.getByRole('button', { name: `Más acciones de ${baseProfile.name}` }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Eliminar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }));

    await waitFor(() => {
      expect(hardeningService.deleteProfile).toHaveBeenCalledWith(baseProfile.id);
    });
  });

  it('mantiene el cuadro externo de reglas sin esquinas decorativas', () => {
    const { rerender } = render(<ProfilesList profiles={[baseProfile]} filterType="system" />);
    fireEvent.click(screen.getByTestId(`profile-card-${baseProfile.id}`));

    expect(screen.getByRole('region', { name: `Reglas del perfil ${baseProfile.name}` }))
      .not.toHaveClass('corner-frame');

    rerender(<ProfilesList profiles={[campaign]} filterType="campaign" />);
    fireEvent.click(screen.getByTestId(`profile-card-${campaign.id}`));

    expect(screen.getByRole('region', { name: `Reglas del perfil ${campaign.name}` }))
      .not.toHaveClass('corner-frame');
  });
});
