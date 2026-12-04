export type BuiltInRoleName =
  | 'ADMIN'
  | 'SUPERADMINISTRADOR'
  | 'TECHNICIAN'
  | 'MANTENIMIENTO'
  | 'AUDITOR'
  | 'USER';

/** The backend also permits roles beyond the currently seeded role set. */
export type RoleName = BuiltInRoleName | (string & {});
export type UserApprovalStatus = 'PENDING' | 'APPROVED';

export interface Permission {
  id: string;
  code: string;
  description: string;
}

export interface Role {
  id: string;
  name: RoleName;
  description: string | null;
  permissions: Permission[];
}

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  is_active: boolean;
  approval_status: UserApprovalStatus;
  is_superuser: boolean;
  roles: Role[];
  created_at: string;
  updated_at: string;
}

export interface UserUpdatePayload {
  full_name?: string | null;
  email?: string | null;
}

export interface UserUpdateAdminPayload extends UserUpdatePayload {
  is_active?: boolean | null;
  is_superuser?: boolean | null;
}

export interface AssignRolesPayload {
  role_names: RoleName[];
}

/** Client assignment is exposed on the client response, not UserResponse. */
export interface UserClientAssignment {
  id: string;
  name: string;
  tax_id: string | null;
  is_active: boolean;
}

/** Client-side composite only; UserResponse does not include this relation. */
export interface UserWithAssignedClients extends User {
  assigned_clients: UserClientAssignment[];
}
