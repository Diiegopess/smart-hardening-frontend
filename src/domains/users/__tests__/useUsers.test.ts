import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUsers } from '../useUsers';
import type { User } from '../user.types';

const mocks = vi.hoisted(() => ({
  assignRolesToUser: vi.fn(),
  fetchUsers: vi.fn(),
  approveUser: vi.fn(),
  rejectUser: vi.fn(),
  updateUserAdmin: vi.fn(),
}));

vi.mock('../userService', () => ({
  assignRolesToUser: mocks.assignRolesToUser,
  fetchUsers: mocks.fetchUsers,
  approveUser: mocks.approveUser,
  rejectUser: mocks.rejectUser,
  updateUserAdmin: mocks.updateUserAdmin,
}));

const user: User = {
  id: 'user-1',
  email: 'user@example.com',
  full_name: 'User',
  is_active: true,
  approval_status: 'APPROVED',
  is_superuser: false,
  roles: [
    { id: 'role-admin', name: 'ADMIN', description: null, permissions: [] },
    { id: 'role-auditor', name: 'AUDITOR', description: null, permissions: [] },
  ],
  created_at: '',
  updated_at: '',
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchUsers.mockResolvedValue([]);
  mocks.assignRolesToUser.mockResolvedValue(user);
});

describe('useUsers role changes', () => {
  it('replaces only the primary role and preserves secondary roles', async () => {
    const { result } = renderHook(() => useUsers());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.changeUserRole(user, 'TECHNICIAN');
    });

    expect(mocks.assignRolesToUser).toHaveBeenCalledWith('user-1', {
      role_names: ['TECHNICIAN', 'AUDITOR'],
    });
  });
});
