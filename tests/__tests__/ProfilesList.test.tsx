import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProfilesList } from '../../src/domains/hardening/components/ProfilesList';
import { hardeningService } from '../../src/domains/hardening/hardeningService';
import type { HardeningProfile } from '../../src/domains/hardening/hardening.types';

vi.mock('../../src/domains/hardening/components/ProfileDetailDrawer', () => ({
  ProfileDetailDrawer: () => null,
}));
vi.mock('../../src/domains/hardening/components/ProfileJsonEditorModal', () => ({
  ProfileJsonEditorModal: () => null,
}));
vi.mock('../../src/domains/hardening/components/RuleJsonEditorModal', () => ({
  RuleJsonEditorModal: () => null,
}));

const customProfile: HardeningProfile = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Perfil personalizado',
  description: null,
  standard: 'CIS',
  is_default: false,
  code: 'CUSTOM',
  version: '1.0',
  target_platform: 'fortigate',
  category: 'custom',
  profile_type: 'CUSTOM',
  rules: [],
};
const systemProfile: HardeningProfile = {
  ...customProfile,
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Perfil del sistema',
  profile_type: 'SYSTEM',
};
const confirmation = '¿Estás seguro de eliminar este perfil? Esta acción eliminará el perfil del catálogo. Los reportes y auditorías históricas previas se conservarán intactos.';

const openProfileMenu = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name: `Más acciones de ${name}` }));

afterEach(() => vi.restoreAllMocks());

describe('ProfilesList: eliminación de perfiles', () => {
  it('solicita confirmación y permite cancelar sin llamar a la API', () => {
    const remove = vi.spyOn(hardeningService, 'deleteProfile');
    render(<ProfilesList profiles={[customProfile]} canWrite />);

    openProfileMenu(customProfile.name);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    const dialog = screen.getByRole('dialog', { name: 'Eliminar perfil' });
    expect(within(dialog).getByText(confirmation)).toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
  });

  it('elimina por UUID y refresca el estado del padre tras el éxito', async () => {
    const remove = vi.spyOn(hardeningService, 'deleteProfile').mockResolvedValue();
    const refresh = vi.fn();
    function Parent() {
      const [profiles, setProfiles] = useState([customProfile, systemProfile]);
      return (
        <ProfilesList
          profiles={profiles}
          canWrite
          onProfilesChanged={() => {
            refresh();
            setProfiles([systemProfile]);
          }}
        />
      );
    }
    render(<Parent />);

    openProfileMenu(customProfile.name);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }));

    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(remove).toHaveBeenCalledExactlyOnceWith(customProfile.id);
    expect(screen.getByText('Perfil "Perfil personalizado" eliminado.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: customProfile.name })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', {
      name: `Reglas del Perfil: ${systemProfile.name}`,
    })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('muestra errores y mantiene el perfil cuando falla la eliminación', async () => {
    vi.spyOn(hardeningService, 'deleteProfile').mockRejectedValue(new Error('Error al eliminar'));
    const refresh = vi.fn();
    render(<ProfilesList profiles={[customProfile]} canWrite onProfilesChanged={refresh} />);

    openProfileMenu(customProfile.name);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }));

    expect(await screen.findByText('Error al eliminar')).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: customProfile.name })).toBeInTheDocument();
    expect(screen.queryByText('Perfil "Perfil personalizado" eliminado.')).not.toBeInTheDocument();
  });

  it('bloquea confirmaciones duplicadas mientras espera la API', async () => {
    let finish!: () => void;
    const remove = vi.spyOn(hardeningService, 'deleteProfile').mockImplementation(
      () => new Promise<void>((resolve) => { finish = resolve; }),
    );
    const refresh = vi.fn();
    render(<ProfilesList profiles={[customProfile]} canWrite onProfilesChanged={refresh} />);

    openProfileMenu(customProfile.name);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    expect(screen.getByRole('button', { name: 'Eliminando...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(refresh).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledOnce();

    finish();
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it('no ofrece eliminar perfiles de sistema ni a usuarios sin permiso', () => {
    const { rerender } = render(<ProfilesList profiles={[systemProfile]} canWrite />);
    openProfileMenu(systemProfile.name);
    expect(screen.queryByRole('menuitem', { name: 'Eliminar' })).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    rerender(<ProfilesList profiles={[customProfile]} />);
    openProfileMenu(customProfile.name);
    expect(screen.queryByRole('menuitem', { name: 'Eliminar' })).not.toBeInTheDocument();
  });
});

describe('ProfilesList: separación Perfiles Base / Campañas', () => {
  it('Perfiles Base muestra solo perfiles SYSTEM, sin importar ni eliminar', () => {
    render(<ProfilesList profiles={[customProfile, systemProfile]} filterType="system" canWrite />);

    expect(screen.getByRole('heading', { name: systemProfile.name })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: customProfile.name })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Importar Perfil' })).not.toBeInTheDocument();
    openProfileMenu(systemProfile.name);
    for (const action of ['Ver reglas', 'Exportar JSON', 'Editar JSON', 'Deshabilitar']) {
      expect(screen.getByRole('menuitem', { name: action })).toBeInTheDocument();
    }
    expect(screen.queryByRole('menuitem', { name: 'Eliminar' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', {
      name: `Reglas del Perfil: ${systemProfile.name}`,
    })).toBeInTheDocument();
  });

  it('Campañas muestra solo perfiles no-sistema con importar y eliminar', () => {
    render(<ProfilesList profiles={[systemProfile, customProfile]} filterType="campaign" canWrite />);

    expect(screen.getByRole('heading', { name: customProfile.name })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: systemProfile.name })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importar Perfil' })).toBeInTheDocument();
    openProfileMenu(customProfile.name);
    expect(screen.getByRole('menuitem', { name: 'Eliminar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', {
      name: `Reglas del Perfil: ${customProfile.name}`,
    })).toBeInTheDocument();
  });

  it('Campañas vacía muestra un aviso y mantiene el botón de importar', () => {
    render(<ProfilesList profiles={[systemProfile]} filterType="campaign" canWrite />);

    expect(screen.getByText(/Aún no hay campañas importadas/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importar Perfil' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Reglas del Perfil/ })).not.toBeInTheDocument();
  });
});
