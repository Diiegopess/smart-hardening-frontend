import React from 'react';
import { useActivityLogs } from '../domains/activity/useActivityLogs';
import ActivityFilterBar from '../domains/activity/components/ActivityFilterBar';
import ActivityLogsTable from '../domains/activity/components/ActivityLogsTable';
import ActivityDetailModal from '../domains/activity/components/ActivityDetailModal';
import Spinner from '../shared/components/Spinner';
import Button from '../shared/components/Button';
import { useAuth } from '../domains/auth/AuthContext';

export const ActivityPage: React.FC = () => {
  const { user, hasAnyRole } = useAuth();
  const isAdministrator = Boolean(user?.is_superuser) || hasAnyRole(['ADMIN', 'SUPERADMINISTRADOR']);
  const {
    logs,
    totalInMemory,
    hasMore,
    loading,
    exporting,
    error,
    selectedLog,
    setSelectedLog,
    applyFilter,
    resetFilter,
    loadMore,
    refetch,
    handleExport,
  } = useActivityLogs();

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6">
      {/* Encabezado y Acciones */}
      <h1 className="sr-only">Actividad</h1>
      {isAdministrator && <section aria-labelledby="activity-administration-title" aria-describedby="activity-administration-description" className="mb-6 flex flex-col gap-4 border border-ui bg-surface p-5 font-sans shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="activity-administration-title" className="text-lg font-bold text-brand">Actividad</h2>
          <p id="activity-administration-description" className="mt-1 text-sm font-normal text-secondary">
            Registro cronológico y trazabilidad forense de eventos del sistema
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={handleExport}
            disabled={loading || exporting}
            className="cursor-pointer shadow-sm"
          >
            {exporting ? 'Exportando...' : 'Exportar CSV'}
          </Button>
          <Button
            type="button"
            onClick={refetch}
            disabled={loading}
            className="cursor-pointer shadow-sm"
          >
            Refrescar
          </Button>
        </div>
      </section>}

      {/* Barra de Filtros */}
      <ActivityFilterBar onFilter={applyFilter} onReset={resetFilter} />

      {/* Manejo de Errores */}
      {error && (
        <div className="p-4 mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={refetch}
            className="text-xs font-medium underline hover:no-underline cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Estado de Carga Inicial */}
      {loading && logs.length === 0 ? (
        <div className="flex justify-center items-center py-16 bg-surface border border-ui shadow-sm">
          <Spinner />
        </div>
      ) : (
        /* Tabla Progresiva con Scroll Infinito */
        <div className="bg-surface shadow-sm border border-ui overflow-hidden relative">
          {loading && (
            <div className="absolute inset-0 bg-surface/60 backdrop-blur-[1px] flex justify-center items-center z-10">
              <Spinner />
            </div>
          )}
          <ActivityLogsTable
            logs={logs}
            hasMore={hasMore}
            totalInMemory={totalInMemory}
            onLoadMore={loadMore}
            onSelectLog={setSelectedLog}
          />
        </div>
      )}

      {/* Modal de Detalle */}
      <ActivityDetailModal
        log={selectedLog}
        onClose={() => setSelectedLog(null)}
      />
    </div>
  );
};

// Aliases para retrocompatibilidad
export const AuditPage = ActivityPage;
export default ActivityPage;