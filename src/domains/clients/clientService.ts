import apiClient from '../../core/api/apiClient';
import type {
  Client,
  ClientCreatePayload,
  ClientUpdatePayload,
  AssignTechniciansPayload,
} from './client.types';

export async function fetchClients(
  isActive?: boolean,
  allowedClientIds?: readonly string[]
): Promise<Client[]> {
  if (allowedClientIds && allowedClientIds.length === 0) return [];

  const pageSize = 100;
  let skip = 0;
  const clients: Client[] = [];

  while (true) {
    const resp = await apiClient.get<Client[]>('/clients', {
      params: {
        skip,
        limit: pageSize,
        ...(isActive !== undefined ? { is_active: isActive } : {}),
      },
    });
    clients.push(...resp.data);
    if (resp.data.length < pageSize) {
      return allowedClientIds
        ? clients.filter((client) => allowedClientIds.includes(client.id))
        : clients;
    }
    skip += pageSize;
  }
}

export const getOrganizations = fetchClients;

export async function fetchClient(id: string): Promise<Client> {
  const resp = await apiClient.get<Client>(`/clients/${id}`);
  return resp.data;
}

export async function createClient(payload: ClientCreatePayload): Promise<Client> {
  const resp = await apiClient.post<Client>('/clients', payload);
  return resp.data;
}

export const createOrganization = createClient;

export async function updateClient(
  id: string,
  payload: ClientUpdatePayload
): Promise<Client> {
  const resp = await apiClient.patch<Client>(`/clients/${id}`, payload);
  return resp.data;
}

export const updateOrganization = updateClient;

export async function assignTechniciansToClient(
  clientId: string,
  payload: AssignTechniciansPayload
): Promise<Client> {
  const resp = await apiClient.post<Client>(
    `/clients/${clientId}/technicians`,
    payload
  );
  return resp.data;
}

export async function deleteClient(id: string): Promise<void> {
  await apiClient.delete(`/clients/${id}`);
}

export const deleteOrganization = deleteClient;