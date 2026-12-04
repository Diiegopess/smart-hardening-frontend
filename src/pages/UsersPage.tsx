import React from 'react';
import { useAuth } from '../domains/auth/AuthContext';
import { useUsers } from '../domains/users/useUsers';
import { UsersTable } from '../domains/users/components/UsersTable';
import Spinner from '../shared/components/Spinner';

export const UsersPage: React.FC = () => {
  const { user, hasAnyRole } = useAuth();
  const isAdministrator = Boolean(user?.is_superuser) || hasAnyRole(['ADMIN', 'SUPERADMINISTRADOR']);
  const {
    users,
    loading,
    actionLoadingId,
    error,
    refetch,
    changeUserRole,
    toggleUserStatus,
    approveUser,
    rejectUser,
  } = useUsers();

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="sr-only">Usuarios</h1>
      {isAdministrator && <section aria-labelledby="users-administration-title" aria-describedby="users-administration-description" className="mb-6 flex flex-col gap-4 border border-ui bg-surface p-5 font-sans shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="users-administration-title" className="text-lg font-bold text-brand">Administración de usuarios</h2>
          <p id="users-administration-description" className="mt-1 text-sm font-normal text-secondary">
            Administra las cuentas registradas, sus roles, estados y solicitudes de aprobación.
          </p>
        </div>
        <button
          onClick={refetch}
          disabled={loading}
          className="px-4 py-2 bg-muted hover:bg-muted text-foreground text-sm font-medium rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
        >
          Refrescar
        </button>
      </section>}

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
      {!loading && (
        <div className="min-w-0">
          <UsersTable
            users={users}
            currentUserId={user?.sub}
            currentUserIsSuperuser={Boolean(user?.is_superuser)}
            actionLoadingId={actionLoadingId}
            onChangeRole={changeUserRole}
            onToggleStatus={toggleUserStatus}
            onApproveUser={approveUser}
            onRejectUser={rejectUser}
          />
        </div>
      )}
    </div>
  );
};

export default UsersPage;