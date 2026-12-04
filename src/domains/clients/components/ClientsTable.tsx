import React from 'react';
import type { Client } from '../client.types';
import ActionsMenu from '../../../shared/components/ActionsMenu';
import { Edit, Power, Trash2 } from 'lucide-react';

interface ClientsTableProps {
  clients: Client[];
  deviceCounts?: Record<string, number>;
  deviceCountsError?: boolean;
  actionLoadingId?: string | null;
  onToggleStatus?: (client: Client) => void;
  onEdit?: (client: Client) => void;
  onAssignTechnicians?: (client: Client) => void;
  onViewDevices?: (client: Client) => void; // <-- Acción modular para cargar dispositivos
  onDelete?: (client: Client) => void;
}

export const ClientsTable: React.FC<ClientsTableProps> = ({
  clients,
  deviceCounts,
  deviceCountsError = false,
  actionLoadingId,
  onToggleStatus,
  onEdit,
  onAssignTechnicians,
  onViewDevices,
  onDelete,
}) => {
  if (!clients || clients.length === 0) {
    return (
      <div className="p-8 text-center text-secondary">
        No se encontraron clientes registrados.
      </div>
    );
  }

  return (
    <div role="region" aria-label="Listado de clientes" tabIndex={0} className="record-card-scroll">
      <table className="record-card-table record-card-table-plain">
        <caption className="sr-only">Clientes registrados y sus opciones disponibles</caption>
        <colgroup className="hidden md:table-column-group">
          <col style={{ width: '24%' }} />
          <col style={{ width: '24%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '16%' }} />
          <col style={{ width: '10%' }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="px-5 py-3.5">Cliente / Empresa</th>
            <th scope="col" className="px-5 py-3.5">Contacto</th>
            <th scope="col" className="px-5 py-3.5 text-center">Técnicos</th>
            <th scope="col" className="px-5 py-3.5 text-center">Dispositivos</th>
            <th scope="col" className="px-5 py-3.5 text-center">Estado</th>
            <th scope="col" className="px-2 lg:px-5 py-3.5 text-right">Opciones</th>
          </tr>
        </thead>
        <tbody>
          {clients.map((c) => {
            const isProcessing = actionLoadingId === c.id;

            return (
              <tr key={c.id} className="hover:bg-canvas/70 transition-colors">
                <td data-label="Cliente / Empresa" className="px-5 py-4 font-medium text-foreground">
                  <div>{c.name}</div>
                  {c.address && (
                    <div className="text-xs text-secondary font-normal">
                      {c.address}
                    </div>
                  )}
                </td>

                <td data-label="Contacto" className="px-5 py-4 text-xs text-secondary">
                  {c.contact_email && <div className="font-mono">{c.contact_email}</div>}
                  {!c.contact_email && (
                    <span className="text-secondary italic">Sin correo</span>
                  )}
                </td>

                <td data-label="Técnicos" className="px-5 py-4 text-center">
                  {onAssignTechnicians && <button
                    type="button"
                    onClick={() => onAssignTechnicians(c)}
                    className="bg-transparent text-xs font-medium text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer"
                  >
                    <span>{c.assigned_technicians.length} asignados</span>
                  </button>}
                  {!onAssignTechnicians && <span className="text-xs text-secondary">{c.assigned_technicians.length} asignados</span>}
                </td>

                {/* Columna de Dispositivos */}
                <td data-label="Dispositivos" className="px-5 py-4 text-center">
                  {onViewDevices && <button
                    type="button"
                    onClick={() => onViewDevices(c)}
                    className="bg-transparent text-xs font-medium text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer"
                  >
                    <span>{deviceCounts?.[c.id] !== undefined
                      ? `${deviceCounts[c.id]} dispositivos`
                      : deviceCountsError ? 'Recuento no disponible' : 'Cargando dispositivos...'}</span>
                  </button>}
                </td>

                <td data-label="Estado" className="px-5 py-4 text-center">
                  <span
                    className={`text-xs font-bold uppercase ${
                      c.is_active
                        ? 'text-foreground'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {c.is_active ? 'Habilitado' : 'Deshabilitado'}
                  </span>
                </td>

                <td data-label="Opciones" className="px-2 lg:px-5 py-4 text-right">
                  <div className="record-card-actions">
                    {(onEdit || onToggleStatus || onDelete) && (
                    <ActionsMenu label={`Más opciones de ${c.name}`}>
                    {onEdit && (
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => onEdit(c)}
                        disabled={isProcessing}
                        className="text-brand"
                      >
                        <Edit className="h-3 w-3" />Editar
                      </button>
                    )}

                    {onToggleStatus && <button
                      role="menuitem"
                      type="button"
                      onClick={() => onToggleStatus(c)}
                      disabled={isProcessing}
                      className={`${
                        c.is_active
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      <Power className="h-3 w-3" />{c.is_active ? 'Deshabilitar' : 'Habilitar'}
                    </button>}

                    {onDelete && (
                      <div className="mt-1 border-t border-ui pt-1">
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => onDelete(c)}
                        disabled={isProcessing}
                        className="text-rose-600 dark:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />Eliminar
                      </button>
                      </div>
                    )}
                    </ActionsMenu>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default ClientsTable;