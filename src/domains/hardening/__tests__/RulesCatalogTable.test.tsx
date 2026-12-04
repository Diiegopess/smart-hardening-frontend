import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RulesCatalogTable } from '../components/RulesCatalogTable';
import type { RuleCatalogItem } from '../hardening.types';

const baseRule: RuleCatalogItem = {
  id: '9d4c4f0e-1a2b-4c3d-8e9f-000000000001',
  code: 'REACT-BLEED-01',
  name: 'Mitigar React Bleed',
  description: 'Bloquea el vector de explotación conocido.',
  category: 'SYSTEM',
  standard: 'INCIDENT_RESPONSE',
  default_severity: 'CRITICAL',
  scope: 'GLOBAL',
  target_entity: 'system/global',
  is_enabled: true,
  compatibility: {},
};
const openMenu = (code: string) =>
  fireEvent.click(screen.getByRole('button', { name: `Opciones de la regla ${code}` }));

const disabledRule: RuleCatalogItem = {
  ...baseRule,
  id: '9d4c4f0e-1a2b-4c3d-8e9f-000000000002',
  code: 'CIS-1.1',
  name: 'Deshabilitar HTTP',
  standard: 'CIS',
  is_enabled: false,
};

afterEach(cleanup);

describe('RulesCatalogTable', () => {
  it('muestra solo las columnas simplificadas', () => {
    render(<RulesCatalogTable rules={[baseRule]} onToggleRuleStatus={vi.fn()} />);

    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual(['ID Regla', 'Nombre / Descripción', 'Estándar', 'Severidad', 'Opciones']);
    expect(screen.queryByText('system/global')).not.toBeInTheDocument();
    expect(screen.queryByText('HABILITADA')).not.toBeInTheDocument();
    expect(screen.getByText('CRITICAL')).toHaveClass('text-red-800');
    expect(screen.getByText('INCIDENT_RESPONSE')).toBeInTheDocument();
  });

  it.each([
    ['CRITICAL', 'text-red-800'],
    ['HIGH', 'text-orange-800'],
    ['MEDIUM', 'text-amber-600'],
    ['LOW', 'text-blue-800'],
  ] as const)('muestra %s sin recuadro y con su color', (severity, color) => {
    render(<RulesCatalogTable rules={[{ ...baseRule, default_severity: severity }]} />);

    const label = screen.getByText(severity);
    expect(label).toHaveClass(color);
    expect(label).not.toHaveClass('border', 'bg-red-100', 'bg-orange-100', 'bg-amber-100', 'bg-blue-100');
  });

  it('atenúa la fila de reglas deshabilitadas', () => {
    render(<RulesCatalogTable rules={[baseRule, disabledRule]} onToggleRuleStatus={vi.fn()} />);

    const enabledRow = screen.getByTestId(`rule-row-${baseRule.id}`);
    const disabledRow = screen.getByTestId(`rule-row-${disabledRule.id}`);
    expect(enabledRow).not.toHaveClass('opacity-60');
    expect(disabledRow).toHaveClass('opacity-60', 'bg-canvas', 'text-secondary');
    expect(within(enabledRow).getByRole('button', { name: `Opciones de la regla ${baseRule.code}` })).toBeInTheDocument();
    expect(within(disabledRow).getByRole('button', { name: `Opciones de la regla ${disabledRule.code}` })).toBeInTheDocument();
  });

  it('invoca el toggle con el UUID y el estado opuesto', () => {
    const toggle = vi.fn();
    render(<RulesCatalogTable rules={[baseRule, disabledRule]} onToggleRuleStatus={toggle} />);

    openMenu(baseRule.code);
    const disableButton = screen.getByRole('menuitem', { name: `Deshabilitar regla ${baseRule.code}` });
    expect(disableButton).toHaveTextContent('Deshabilitar');
    expect(disableButton).toHaveClass('text-amber-700');
    fireEvent.click(disableButton);
    expect(toggle).toHaveBeenLastCalledWith(baseRule.id, false);

    openMenu(disabledRule.code);
    const enableButton = screen.getByRole('menuitem', { name: `Habilitar regla ${disabledRule.code}` });
    expect(enableButton).toHaveTextContent('Habilitar');
    expect(enableButton).toHaveClass('text-emerald-700');
    fireEvent.click(enableButton);
    expect(toggle).toHaveBeenLastCalledWith(disabledRule.id, true);
  });

  it('solo ofrece eliminar en perfiles CUSTOM', () => {
    const remove = vi.fn();
    const { rerender } = render(
      <RulesCatalogTable rules={[baseRule]} onDeleteRule={remove} canDeleteRules={false} />
    );
    expect(screen.queryByRole('button', { name: `Opciones de la regla ${baseRule.code}` })).not.toBeInTheDocument();

    rerender(<RulesCatalogTable rules={[baseRule]} onDeleteRule={remove} canDeleteRules />);
    openMenu(baseRule.code);
    fireEvent.click(screen.getByRole('menuitem', { name: `Eliminar regla ${baseRule.code}` }));
    expect(remove).toHaveBeenCalledWith(baseRule);
  });

  it('oculta la columna de acciones sin permisos', () => {
    render(<RulesCatalogTable rules={[baseRule]} />);
    expect(screen.queryByRole('columnheader', { name: 'Opciones' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
