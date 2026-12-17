import { useState, useEffect, useCallback } from 'react';
import type { User } from './user.types';
import {
  assignRolesToUser,
  approveUser as approveUserRequest,
  fetchUsers,
  rejectUser as rejectUserRequest,
  updateUserAdmin,
} from './userService';
import { parseApiError } from '../../shared/utils/errorHandler';

export const useUsers = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchUsers();
      setUsers(data);
    } catch (err: unknown) {
      setError(parseApiError(err).message || 'Error al cargar usuarios');
    } finally {
      setLoading(false);
    }
  }, []);

  const changeUserRole = async (user: User, newRole: string) => {
    try {
      setActionLoadingId(user.id);
      setError(null);
      const currentRoles = user.roles.map((role) => role.name.toUpperCase());
      const primaryRole = currentRoles[0];
      const roleNames = [
        newRole.toUpperCase(),
        ...currentRoles.filter((role) => role !== primaryRole && role !== newRole.toUpperCase()),
      ];
      const updated = await assignRolesToUser(user.id, { role_names: roleNames });
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, ...updated } : u))
      );
      return updated;
    } catch (err: unknown) {
      setError(parseApiError(err).message || 'Error al asignar rol al usuario');
      throw err;
    } finally {
      setActionLoadingId(null);
    }
  };

  const toggleUserStatus = async (user: User) => {
    try {
      setActionLoadingId(user.id);
      setError(null);
      const updated = await updateUserAdmin(user.id, {
        is_active: !user.is_active,
      });
      setUsers((prev) =>
        prev.map((current) =>
          current.id === user.id ? { ...current, ...updated } : current
        )
      );
      return updated;
    } catch (err: unknown) {
      setError(parseApiError(err).message || 'Error al actualizar el estado del usuario');
      throw err;
    } finally {
      setActionLoadingId(null);
    }
  };

  const approveUser = async (user: User) => {
    try {
      setActionLoadingId(user.id);
      setError(null);
      const updated = await approveUserRequest(user.id);
      setUsers((prev) =>
        prev.map((current) =>
          current.id === user.id ? { ...current, ...updated } : current
        )
      );
      return updated;
    } catch (err: unknown) {
      setError(parseApiError(err).message || 'Error al aprobar la solicitud del usuario');
      throw err;
    } finally {
      setActionLoadingId(null);
    }
  };

  const rejectUser = async (user: User) => {
    try {
      setActionLoadingId(user.id);
      setError(null);
      await rejectUserRequest(user.id);
      setUsers((prev) => prev.filter((current) => current.id !== user.id));
    } catch (err: unknown) {
      setError(parseApiError(err).message || 'Error al retirar la solicitud del usuario');
      throw err;
    } finally {
      setActionLoadingId(null);
    }
  };

  useEffect(() => {
    let isCurrent = true;
    const loadInitialUsers = async () => {
      try {
        const data = await fetchUsers();
        if (isCurrent) setUsers(data);
      } catch (err: unknown) {
        if (isCurrent) setError(parseApiError(err).message || 'Error al cargar usuarios');
      } finally {
        if (isCurrent) setLoading(false);
      }
    };
    void loadInitialUsers();
    return () => {
      isCurrent = false;
    };
  }, []);

  return {
    users,
    loading,
    actionLoadingId,
    error,
    refetch: loadUsers,
    changeUserRole,
    toggleUserStatus,
    approveUser,
    rejectUser,
  };
};