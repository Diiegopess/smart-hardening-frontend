// src/domains/hardening/shared/DeviceSelectorTable.tsx

import React from 'react';
import { Cpu, Layers, Server } from 'lucide-react';

export interface TargetItem {
  id: string; // device_id, partition_id o device_id_full
  name: string;
  target_type: 'DEVICE' | 'PARTITION' | 'FULL_DEVICE';
  device_id: string; // Referencia al chasis padre
  partition_id?: string;
  partition_kind?: string;
  host: string;
  fortios_version?: string;
  is_active: boolean;
  client_name?: string;
  is_root?: boolean;
}

interface DeviceSelectorTableProps {
  targets: TargetItem[];
  selectedTargetId: string | null;
  onSelectTarget: (target: TargetItem) => void;
  loading?: boolean;
}

export const DeviceSelectorTable: React.FC<DeviceSelectorTableProps> = ({
  targets = [],
  selectedTargetId,
  onSelectTarget,
  loading = false,
}) => {
  return (
    <div className="border border-ui overflow-hidden bg-surface shadow-sm">
      <div className="px-4 py-3 bg-surface border-b border-ui flex justify-between items-center">
        <div>
          <h4 className="text-sm font-bold text-brand">Objetivos de Evaluación</h4>
          <p className="text-xs text-secondary">
            Selecciona el chasis global, una partición compatible o la auditoría integral.
          </p>
        </div>
        <span className="text-xs font-semibold text-secondary">
          {targets.length} disponibles
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-ui bg-muted text-brand text-xs font-semibold uppercase">
              <th className="p-3 text-center w-12"></th>
              <th className="p-3">Objetivo / Nombre</th>
              <th className="p-3">Alcance / Tipo</th>
              <th className="p-3">Versión FortiOS</th>
              <th className="p-3">Host / Dirección</th>
              <th className="p-3 text-center">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ui bg-surface">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-sm text-secondary">
                  Cargando catálogo de objetivos...
                </td>
              </tr>
            ) : targets.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-sm text-secondary">
                  No hay objetivos o VDOMs disponibles para evaluar.
                </td>
              </tr>
            ) : (
              targets.map((target) => {
                const isSelected = selectedTargetId === target.id;
                const isPartition = target.target_type === 'PARTITION';
                const isFull = target.target_type === 'FULL_DEVICE';
                const rowKey = `${target.target_type}_${target.id}`;

                return (
                  <tr
                    key={rowKey}
                    onClick={() => onSelectTarget(target)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-brand/5 font-medium'
                        : 'hover:bg-canvas text-foreground'
                    }`}
                  >
                    <td className="p-3 text-center">
                      <input
                        type="radio"
                        name="target_selection"
                        checked={isSelected}
                        onChange={() => onSelectTarget(target)}
                        className="h-4 w-4 text-brand focus:ring-brand border-ui"
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        {isFull ? (
                          <Cpu className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : isPartition ? (
                          <Layers className="w-4 h-4 text-purple-600 dark:text-accent shrink-0" />
                        ) : (
                          <Server className="w-4 h-4 text-secondary shrink-0" />
                        )}
                        <div>
                          <p className="text-foreground font-medium">
                            {target.name} {target.is_root ? '• [ROOT]' : ''}
                          </p>
                          {target.client_name && (
                            <p className="text-[10px] text-purple-700 dark:text-accent font-semibold">
                              Cliente: {target.client_name}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-xs font-semibold ${
                          isFull
                            ? 'text-brand'
                            : isPartition
                            ? 'text-purple-700 dark:text-accent'
                            : 'text-brand'
                        }`}
                      >
                        {isFull
                          ? 'Integral (Chasis + Todos los VDOMs)'
                          : isPartition
                          ? target.is_root
                            ? `Partición ${target.partition_kind ?? ''} (Principal)`
                            : `Partición ${target.partition_kind ?? ''}`
                          : 'Chasis Global (GLOBAL)'}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="text-[11px] font-mono font-semibold text-foreground">
                        {target.fortios_version ? `v${target.fortios_version}` : 'v7.2.x'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-xs text-secondary">
                      {target.host}
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`text-[10px] font-bold uppercase ${
                          target.is_active
                            ? 'text-foreground'
                            : 'text-amber-700'
                        }`}
                      >
                        {target.is_active ? 'ACTIVO' : 'INACTIVO'}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};