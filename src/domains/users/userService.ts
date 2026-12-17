import apiClient from '../../core/api/apiClient';
import type {
  User,
  UserUpdateAdminPayload,
  AssignRolesPayload,
} from './user.types';

export async function fetchUsers(): Promise<User[]> {
  const pageSize = 100;
  let skip = 0;
  const users: User[] = [];

  while (true) {
    const resp = await apiClient.get<User[]>('/users/', {
      params: { skip, limit: pageSize },
    });
    users.push(...resp.data);
    if (resp.data.length < pageSize) return users;
    skip += pageSize;
  }
}

export async function fetchUser(id: string): Promise<User> {
  const resp = await apiClient.get<User>(`/users/${id}`);
  return resp.data;
}

export async function updateUserAdmin(
  id: string,
  payload: UserUpdateAdminPayload
): Promise<User> {
  const resp = await apiClient.patch<User>(`/users/${id}`, payload);
  return resp.data;
}

export async function approveUser(id: string): Promise<User> {
  const resp = await apiClient.post<User>(`/users/${id}/approve`);
  return resp.data;
}

export async function rejectUser(id: string): Promise<void> {
  await apiClient.post(`/users/${id}/reject`);
}

export async function assignRolesToUser(
  id: string,
  payload: AssignRolesPayload
): Promise<User> {
  const resp = await apiClient.post<User>(`/users/${id}/roles`, payload);
  return resp.data;
}

export async function updateRole(userId: string, role: string): Promise<User> {
  return assignRolesToUser(userId, { role_names: [role] });
}