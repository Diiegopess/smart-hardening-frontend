import React, { useState, useRef, useEffect } from 'react';
import type { User } from '../user.types';

const AVAILABLE_ROLES = [
  { key: 'ADMIN', label: 'Admin', color: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-muted dark:text-secondary dark:border-ui' },
  { key: 'TECHNICIAN', label: 'Técnico', color: 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800' },
  { key: 'MANTENIMIENTO', label: 'Mantenimiento', color: 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800' },
  { key: 'AUDITOR', label: 'Auditor', color: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' },
  { key: 'USER', label: 'Usuario', color: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800' },
];

interface UsersTableProps {
  users: User[];
  currentUserId?: string;
  currentUserIsSuperuser?: boolean;
  actionLoadingId?: string | null;
  onChangeRole?: (user: User, newRole: string) => Promise<unknown>;
  onToggleStatus?: (user: User) => Promise<unknown>;
  onApproveUser?: (user: User) => Promise<unknown>;
  onRejectUser?: (user: User) => Promise<unknown>;
}

export const UsersTable: React.FC<UsersTableProps> = ({
  users,
  currentUserId,
  currentUserIsSuperuser = false,
  actionLoadingId,
  onChangeRole,
  onToggleStatus,
  onApproveUser,
  onRejectUser,
}) => {
  const visibleUsers = currentUserIsSuperuser
    ? users
    : users.filter(
        (user) =>
          !user.is_superuser &&
          !user.roles.some(
            (role) => role.name.toUpperCase() === 'SUPERADMINISTRADOR'
          )
      );
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [openStatusDropdownId, setOpenStatusDropdownId] = useState<string | null>(null);
  const [pendingRole, setPendingRole] = useState<{ userId: string; roleKey: string } | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const statusDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpenDropdownId(null);
      }
      if (
        statusDropdownRef.current &&
        !statusDropdownRef.current.contains(event.target as Node)
      ) {
        setOpenStatusDropdownId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getUserRoles = (user: User) => {
    if (user.roles && user.roles.length > 0) {
      return user.roles.map((role) => role.name.toUpperCase());
    }
    return [user.is_superuser ? 'ADMIN' : 'USER'];
  };

  const getRoleBadgeStyle = (roleKey: string) => {
    const found = AVAILABLE_ROLES.find((r) => r.key === roleKey);
    return found ? found.color : 'bg-muted text-foreground border-ui';
  };

  const getRoleLabel = (roleKey: string) => {
    const found = AVAILABLE_ROLES.find((r) => r.key === roleKey);
    return found ? found.label : roleKey;
  };

  const confirmRoleChange = async () => {
    if (!onChangeRole) return;
    const user = users.find((candidate) => candidate.id === pendingRole?.userId);
    if (!user || !pendingRole) return;

    try {
      await onChangeRole(user, pendingRole.roleKey);
      setPendingRole(null);
      setOpenDropdownId(null);
    } catch {
      // UsersPage displays the error and the selected role remains available for retry.
    }
  };

  const selectStatus = async (user: User, isActive: boolean) => {
    if (!onToggleStatus) return;
    if (user.is_active === isActive) {
      setOpenStatusDropdownId(null);
      return;
    }
    try {
      await onToggleStatus(user);
      setOpenStatusDropdownId(null);
    } catch {
      // UsersPage displays the error and keeps the status options open for retry.
    }
  };

  const approveUser = async (user: User) => {
    if (!onApproveUser) return;
    try {
      await onApproveUser(user);
    } catch {
      // UsersPage displays the error and leaves the request available for retry.
    }
  };

  const rejectUser = async (user: User) => {
    if (
      !onRejectUser ||
      !window.confirm(
        `¿Retirar la solicitud de ${user.email}? Esta acción eliminará su registro.`
      )
    ) {
      return;
    }
    try {
      await onRejectUser(user);
    } catch {
      // UsersPage displays the error and leaves the request available for retry.
    }
  };

  if (!visibleUsers || visibleUsers.length === 0) {
    return (
      <div className="p-8 text-center text-secondary">
        No se encontraron usuarios registrados.
      </div>
    );
  }

  return (
    <div role="region" aria-label="Listado de usuarios" className="max-w-full px-1 pb-2">
      <table className="record-card-table record-card-table-plain">
        <caption className="sr-only">Usuarios registrados y sus acciones disponibles</caption>
        <colgroup className="hidden md:table-column-group">
          <col style={{ width: '24%' }} />
          <col style={{ width: '30%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '14%' }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="px-5 py-3.5">Nombre</th>
            <th scope="col" className="px-5 py-3.5">Correo</th>
            <th scope="col" className="px-5 py-3.5 text-center">Rol</th>
            <th scope="col" className="px-5 py-3.5 text-center">Estado</th>
            <th scope="col" className="px-5 py-3.5 text-center">Aprobación</th>
          </tr>
        </thead>
        <tbody>
          {visibleUsers.map((u) => {
            const isSelf = Boolean(currentUserId && currentUserId === u.id);
            const isProcessing = actionLoadingId === u.id;
            const isOpen = openDropdownId === u.id;
            const isStatusOpen = openStatusDropdownId === u.id;
            const roleNames = getUserRoles(u);
            const primaryRole = roleNames[0];

            return (
              <tr key={u.id} className="hover:bg-canvas/70 transition-colors">
                <td data-label="Nombre" className="px-5 py-4 font-medium text-foreground">
                  {u.full_name || 'Sin nombre'}
                  {isSelf && (
                    <span className="ml-2 text-xs text-secondary font-normal">
                      (Tú)
                    </span>
                  )}
                </td>
                <td data-label="Correo" className="px-5 py-4 text-secondary font-mono text-xs">
                  {u.email}
                </td>

                <td data-label="Rol" className="px-5 py-4 text-center">
                  {isSelf || !u.is_active ? (
                    <div className="flex flex-wrap justify-center gap-1">
                      {roleNames.map((roleName, index) => (
                        <span
                          key={`${roleName}-${index}`}
                          className={roleName === 'SUPERADMINISTRADOR'
                            ? 'text-xs font-medium text-brand'
                            : `inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${getRoleBadgeStyle(roleName)}`}
                        >
                          {getRoleLabel(roleName)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="relative inline-block text-left" ref={isOpen ? dropdownRef : null}>
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => {
                          setOpenStatusDropdownId(null);
                          setOpenDropdownId(isOpen ? null : u.id);
                        }}
                        aria-expanded={isOpen}
                        className="inline-flex items-center gap-1.5 bg-transparent text-xs font-medium text-brand hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand cursor-pointer disabled:opacity-50"
                      >
                        <span className="flex flex-wrap items-center justify-center gap-1">
                          {roleNames.map((roleName, index) => (
                            <span
                              key={`${roleName}-${index}`}
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getRoleBadgeStyle(roleName)}`}
                            >
                              {getRoleLabel(roleName)}
                            </span>
                          ))}
                        </span>
                        <svg
                          className={`w-3 h-3 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>

                      {isOpen && (
                        <div className="absolute left-0 md:left-1/2 md:-translate-x-1/2 top-full mt-1.5 w-36 rounded-xl bg-surface shadow-2xl ring-1 ring-black/10 p-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                          {AVAILABLE_ROLES.map((role) => (
                            <button
                              key={role.key}
                              type="button"
                              disabled={isProcessing}
                              onClick={() => {
                                setPendingRole(
                                  primaryRole === role.key
                                    ? null
                                    : { userId: u.id, roleKey: role.key }
                                );
                              }}
                              className={`w-full flex items-center justify-between px-3 py-1.5 my-0.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                                primaryRole === role.key
                                  ? 'bg-muted text-foreground font-medium'
                                  : pendingRole?.userId === u.id && pendingRole.roleKey === role.key
                                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                                  : 'text-foreground hover:bg-canvas'
                              }`}
                            >
                              <span>{role.label}</span>
                              {primaryRole === role.key && (
                                <span className="text-brand text-xs">✓</span>
                              )}
                              {pendingRole?.userId === u.id && pendingRole.roleKey === role.key && (
                                <span className="text-brand text-xs">●</span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </td>

                <td data-label="Estado" className="px-5 py-4 text-center">
                  {u.approval_status === 'PENDING' ? (
                    <span className="text-xs font-bold uppercase text-amber-700 dark:text-amber-300">
                      Deshabilitado
                    </span>
                  ) : (
                    <div
                      className="relative inline-block"
                      ref={isStatusOpen ? statusDropdownRef : null}
                    >
                      <button
                        type="button"
                        disabled={isSelf || isProcessing || !onToggleStatus}
                        onClick={() => {
                          setOpenDropdownId(null);
                          setOpenStatusDropdownId(isStatusOpen ? null : u.id);
                        }}
                        title={
                          isSelf
                            ? 'No puedes cambiar tu propio estado'
                            : 'Selecciona un estado y confirma haciendo clic en él'
                        }
                        aria-label={`Estado ${u.is_active ? 'Habilitado' : 'Deshabilitado'} de ${u.email}`}
                        aria-expanded={isStatusOpen}
                        className={`inline-flex items-center gap-1.5 bg-transparent text-xs font-bold uppercase hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand transition-opacity disabled:cursor-not-allowed disabled:opacity-70 ${
                          u.is_active
                            ? 'text-foreground'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {u.is_active ? 'Habilitado' : 'Deshabilitado'}
                        <svg
                          className={`h-3 w-3 transition-transform ${isStatusOpen ? 'rotate-180' : ''}`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {isStatusOpen && (
                        <div className="absolute left-0 md:left-1/2 top-full z-50 mt-1.5 w-40 md:-translate-x-1/2 rounded-xl bg-surface p-1 text-left shadow-2xl ring-1 ring-black/10">
                          {[
                            { active: true, label: 'Habilitado' },
                            { active: false, label: 'Deshabilitado' },
                          ].map((option) => (
                            <button
                              key={option.label}
                              type="button"
                              disabled={isProcessing}
                              onClick={() => void selectStatus(u, option.active)}
                              className={`w-full rounded-lg px-3 py-2 text-left text-xs font-bold uppercase transition-colors disabled:opacity-50 ${
                                u.is_active === option.active
                                  ? `bg-muted ${option.active ? 'text-foreground' : 'text-amber-700 dark:text-amber-300'}`
                                  : `${option.active ? 'text-foreground' : 'text-amber-700 dark:text-amber-300'} hover:bg-canvas`
                              }`}
                            >
                              {option.label}
                              {u.is_active === option.active && (
                                <span className="float-right text-brand">✓</span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </td>

                <td data-label="Aprobación" className="px-5 py-4 text-center">
                  {u.approval_status === 'PENDING' ? (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        Pendiente
                      </span>
                      <button
                        type="button"
                        disabled={isProcessing || !onApproveUser}
                        onClick={() => void approveUser(u)}
                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        disabled={isProcessing || !onRejectUser}
                        onClick={() => void rejectUser(u)}
                        className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Retirar
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-bold uppercase text-foreground">
                      Aprobado
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {pendingRole && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ui px-5 py-4">
          <p className="text-xs text-secondary">
            Se reemplazará el rol principal; los roles adicionales se conservarán.
          </p>
          <button
            type="button"
            disabled={actionLoadingId === pendingRole.userId || !onChangeRole}
            onClick={() => void confirmRoleChange()}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {actionLoadingId === pendingRole.userId ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      )}
    </div>
  );
};

export default UsersTable;