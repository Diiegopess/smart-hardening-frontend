import React, { useEffect, useRef } from 'react';
import type { ActivityLogResponse } from '../activity.types';
import { formatDate } from '../../../shared/utils/formatDate';

interface ActivityLogsTableProps {
  logs: ActivityLogResponse[];
  hasMore: boolean;
  totalInMemory: number;
  onLoadMore: () => void;
  onSelectLog: (log: ActivityLogResponse) => void;
}

export const ActivityLogsTable: React.FC<ActivityLogsTableProps> = ({
  logs,
  hasMore,
  totalInMemory,
  onLoadMore,
  onSelectLog,
}) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Helper para resolver el formato de fecha usando created_at de FastAPI
  const getLogDate = (log: ActivityLogResponse): string => {
    const rawDate = log.created_at;
    if (!rawDate) return '—';

    try {
      return formatDate ? formatDate(rawDate) : rawDate;
    } catch {
      return rawDate;
    }
  };

  // Helper para resolver el identificador del usuario
  const getUserId = (log: ActivityLogResponse): string => {
    return log.user_id || '—';
  };

  // IntersectionObserver para detectar cuando el usuario llega al final
  useEffect(() => {
    if (!hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '100px' }
    );

    const currentSentinel = sentinelRef.current;
    if (currentSentinel) {
      observer.observe(currentSentinel);
    }

    return () => {
      if (currentSentinel) observer.unobserve(currentSentinel);
    };
  }, [hasMore, onLoadMore]);

  if (!logs || logs.length === 0) {
    return (
      <div className="p-8 text-center text-secondary">
        No se encontraron registros de actividad.
      </div>
    );
  }

  return (
    <div>
      <div role="region" aria-label="Listado de actividad" tabIndex={0} className="max-w-full overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        <table className="min-w-full text-left text-sm text-foreground">
          <caption className="sr-only">Registros de actividad del sistema</caption>
          <thead className="bg-canvas uppercase text-xs text-secondary font-semibold border-b border-ui">
            <tr>
              <th scope="col" className="px-4 py-3.5">Fecha y Hora</th>
              <th scope="col" className="px-4 py-3.5">Tipo de Evento</th>
              <th scope="col" className="px-4 py-3.5">Usuario (ID)</th>
              <th scope="col" className="px-4 py-3.5">IP</th>
              <th scope="col" className="px-4 py-3.5">Detalles / Payload</th>
              <th scope="col" className="px-4 py-3.5 text-center">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ui">
            {logs.map((log) => (
              <tr
                key={log.id}
                onClick={() => onSelectLog(log)}
                className="hover:bg-brand/5 cursor-pointer transition-colors"
              >
                <td className="px-4 py-3.5 whitespace-nowrap text-xs text-secondary font-mono">
                  {getLogDate(log)}
                </td>
                <td className="px-4 py-3.5 font-medium text-foreground">
                  <span className="text-foreground text-xs font-mono">
                    {log.event_type}
                  </span>
                </td>
                <td className="px-4 py-3.5 text-xs font-mono text-secondary">
                  {getUserId(log)}
                </td>
                <td className="px-4 py-3.5 text-xs font-mono text-secondary">
                  {log.ip_address || '—'}
                </td>
                <td className="px-4 py-3.5 text-xs text-secondary max-w-xs truncate font-mono">
                  {log.payload ? JSON.stringify(log.payload) : '—'}
                </td>
                <td className="px-4 py-3.5 text-xs text-center whitespace-nowrap">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectLog(log);
                    }}
                    className="bg-transparent text-brand hover:underline font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer"
                  >
                    Ver detalle
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Centinela de Scroll Infinito y Contador */}
      <div ref={sentinelRef} className="p-4 text-center border-t border-ui">
        {hasMore ? (
          <span className="text-xs text-brand font-medium animate-pulse">
            Cargando siguientes 20 logs...
          </span>
        ) : (
          <span className="text-xs text-secondary">
            Mostrando {logs.length} de {totalInMemory} eventos cargados (máx. 100)
          </span>
        )}
      </div>
    </div>
  );
};

// Aliases para retrocompatibilidad
export const AuditLogsTable = ActivityLogsTable;
export default ActivityLogsTable;