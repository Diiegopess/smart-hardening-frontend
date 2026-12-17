import React, { useEffect, useState } from 'react';
import { useClients } from '../domains/clients/useClients';
import { ClientsTable } from '../domains/clients/components/ClientsTable';
import CreateClientModal from '../domains/clients/components/CreateClientModal';
import AssignTechniciansModal from '../domains/clients/components/AssignTechniiciansModal';
import ClientDevicesModal from '../domains/devices/components/ClientDevicesModal'; // Componente del modal
import Spinner from '../shared/components/Spinner';
import Button from '../shared/components/Button';
import type { Client } from '../domains/clients/client.types';
import { useAuth } from '../domains/auth/AuthContext';
import { deviceService } from '../domains/devices/deviceService';
import { parseApiError } from '../shared/utils/errorHandler';

export const ClientsPage: React.FC = () => {
  const { user, hasPermission, hasAnyRole } = useAuth();
  const isAdministrator = Boolean(user?.is_superuser) || hasAnyRole(['ADMIN', 'SUPERADMINISTRADOR']);
  const canCreate = isAdministrator && hasPermission('clients:create');
  const canUpdate = hasPermission('clients:update');
  const canDelete = hasPermission('clients:delete');
  const canAssignTechnicians = hasPermission('clients:assign_technician');
  const canViewDevices = hasPermission('devices:read');
  const {
    clients,
    loading,
    creating,
    assigning,
    actionLoadingId,
    error,
    isCreateModalOpen,
    setIsCreateModalOpen,
    addClient,
    editClient,
    toggleClientStatus,
    removeClient,
    assignTechnicians,
  } = useClients();

  const [selectedClientForTechs, setSelectedClientForTechs] = useState<Client | null>(null);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  
  // 1. Estado para almacenar el cliente seleccionado a ver sus equipos
  const [selectedClientForDevices, setSelectedClientForDevices] = useState<Client | null>(null);
  const [deviceCountState, setDeviceCountState] = useState<{
    clients: Client[]; counts: Record<string, number>; error: string | null;
  } | null>(null);
  useEffect(() => {
    if (!canViewDevices || clients.length === 0) return;
    let cancelled = false;
    Promise.all(clients.map(async (client) =>
      [client.id, await deviceService.getClientDeviceCount(client.id)] as const,
    )).then((entries) => {
      if (!cancelled) setDeviceCountState({ clients, counts: Object.fromEntries(entries), error: null });
    }).catch((err: unknown) => {
      if (!cancelled) setDeviceCountState({ clients, counts: {}, error: parseApiError(err).message });
    });
    return () => { cancelled = true; };
  }, [clients, canViewDevices]);
  const currentDeviceCounts = canViewDevices && deviceCountState?.clients === clients ? deviceCountState : null;

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="sr-only">Clientes</h1>
      {isAdministrator && (
        <section
          aria-labelledby="clients-administration-title"
          aria-describedby="clients-administration-description"
          className="mb-6 flex flex-col gap-4 border border-ui bg-surface p-5 font-sans shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <h2 id="clients-administration-title" className="text-lg font-bold text-brand">
              Administración de clientes
            </h2>
            <p id="clients-administration-description" className="mt-1 text-sm font-normal text-secondary">
              Registra organizaciones y administra sus datos, técnicos y dispositivos asignados.
            </p>
          </div>
          {canCreate && <Button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="shrink-0 self-start cursor-pointer shadow-sm sm:self-auto"
          >
            Registrar cliente
          </Button>}
        </section>
      )}

      {loading && (
        <div className="flex justify-center items-center py-12">
          <Spinner />
        </div>
      )}

      {error && (
        <div className="p-4 mb-4 text-sm text-red-700 bg-red-100 rounded-lg dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}
      {currentDeviceCounts?.error && (
        <div role="alert" className="mb-4 border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          No se pudo obtener el número de dispositivos: {currentDeviceCounts.error}
        </div>
      )}

      {!loading && (
        <div className="min-w-0">
          <ClientsTable
            clients={clients}
            deviceCounts={currentDeviceCounts?.counts}
            deviceCountsError={Boolean(currentDeviceCounts?.error)}
            actionLoadingId={actionLoadingId}
            onToggleStatus={canUpdate ? toggleClientStatus : undefined}
            onEdit={canUpdate ? setEditingClient : undefined}
            onAssignTechnicians={canAssignTechnicians ? (client) => setSelectedClientForTechs(client) : undefined}
            // 2. Pasar el handler para setear el cliente seleccionado
            onViewDevices={canViewDevices ? (client) => setSelectedClientForDevices(client) : undefined}
            onDelete={canDelete ? (client) => {
              if (window.confirm(`¿Seguro que deseas eliminar al cliente "${client.name}"?`)) {
                removeClient(client.id);
              }
            } : undefined}
          />
        </div>
      )}

      {/* Modal de Registro de Cliente */}
      {canCreate && isCreateModalOpen && <CreateClientModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={async (payload) => {
          await addClient(payload);
        }}
        loading={creating}
      />}

      {canUpdate && editingClient && <CreateClientModal
        key={editingClient.id}
        isOpen
        client={editingClient}
        onClose={() => setEditingClient(null)}
        onSubmit={async (payload) => {
          await editClient(editingClient.id, payload);
        }}
        loading={actionLoadingId === editingClient.id}
      />}

      {/* Modal de Asignación de Técnicos */}
      {canAssignTechnicians && <AssignTechniciansModal
        isOpen={Boolean(selectedClientForTechs)}
        client={selectedClientForTechs}
        onClose={() => setSelectedClientForTechs(null)}
        onAssign={assignTechnicians}
        loading={assigning}
      />}

      {/* 3. Modal para Listar / Ver Equipos del Cliente */}
      {selectedClientForDevices && (
        <ClientDevicesModal
          isOpen={Boolean(selectedClientForDevices)}
          clientId={selectedClientForDevices.id}
          onClose={() => setSelectedClientForDevices(null)}
        />
      )}
    </div>
  );
};

export default ClientsPage;