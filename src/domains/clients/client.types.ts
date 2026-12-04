export interface AssignedTechnician {
  id: string;
  email: string;
  full_name: string | null;
}

export interface Client {
  id: string;
  name: string;
  tax_id: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  address: string | null;
  is_active: boolean;
  assigned_technicians: AssignedTechnician[];
  created_at: string;
  updated_at: string;
}

export interface ClientCreatePayload {
  name: string;
  tax_id?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  address?: string | null;
  is_active?: boolean;
}

export interface ClientUpdatePayload {
  name?: string | null;
  tax_id?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  address?: string | null;
  is_active?: boolean | null;
}

export interface AssignTechniciansPayload {
  technician_ids: string[];
}
