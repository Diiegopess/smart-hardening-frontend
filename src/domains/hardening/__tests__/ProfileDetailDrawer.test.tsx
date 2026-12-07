import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProfileDetailDrawer } from '../components/ProfileDetailDrawer';
import { ProfileJsonEditorModal } from '../components/ProfileJsonEditorModal';
import { RuleJsonEditorModal } from '../components/RuleJsonEditorModal';
import { hardeningService } from '../hardeningService';
import type { HardeningProfileDetail, RuleSeverity } from '../hardening.types';

vi.mock('../hardeningService', () => ({
  hardeningService: { getProfileDetail: vi.fn() },
}));

describe('ProfileDetailDrawer', () => {
  it('muestra la criticidad de las reglas sin recuadros y conserva sus colores', async () => {
    const severities: RuleSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
    const profile: HardeningProfileDetail = {
      id: 'profile-1', name: 'Perfil de evaluación', code: 'CIS',
      description: null, version: '1', target_platform: 'fortigate',
      category: 'COMPLIANCE', standard: 'CIS', profile_type: 'SYSTEM',
      created_at: '2026-01-01', updated_at: '2026-01-01',
      rules: severities.map((severity, index) => ({
        database_id: `rule-${index}`, profile_id: 'profile-1', id: `1.${index + 1}`,
        title: `Regla ${index + 1}`, severity, scope: 'GLOBAL',
        entity: 'system/global', checks: [{ field: 'admintimeout', operator: 'lte', value: 10 }],
        remediation: 'config system global\n set admintimeout 10\nend',
      })),
    };
    vi.mocked(hardeningService.getProfileDetail).mockResolvedValue(profile);
    render(<ProfileDetailDrawer isOpen profileId="profile-1" onClose={vi.fn()} />);

    await screen.findByText('Perfil de evaluación');
    const colors = ['text-red-800', 'text-orange-800', 'text-amber-600', 'text-blue-800'];
    for (const [index, severity] of severities.entries()) {
      const rule = screen.getByRole('button', { name: new RegExp(`Regla ${index + 1}`) });
      const label = within(rule).getByText(severity);
      expect(label).toHaveClass(colors[index]);
      expect(label).not.toHaveClass('border', 'bg-red-100', 'bg-orange-100', 'bg-amber-100', 'bg-blue-100');
    }

    fireEvent.click(screen.getByRole('button', { name: /Regla 1/ }));
    expect(screen.getByText('system/global')).toBeInTheDocument();
    expect(screen.getByText(/"operator": "lte"/).closest('pre')).toHaveClass('text-slate-200');
    expect(screen.getByText(/set admintimeout 10/).closest('pre')).toHaveClass('text-slate-200');
  });

  it('uses readable foreground text in both JSON editors', () => {
    const profileEditor = render(
      <ProfileJsonEditorModal
        isOpen
        profileId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(screen.getByRole('textbox')).toHaveClass('text-slate-200');
    profileEditor.unmount();

    render(
      <RuleJsonEditorModal
        isOpen
        profileId="profile-1"
        ruleId={null}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(screen.getByRole('textbox')).toHaveClass('text-slate-200');
  });
});
