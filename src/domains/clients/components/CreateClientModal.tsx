import React, { useState } from 'react';
import type { Client, ClientCreatePayload } from '../client.types';
import { parseApiError } from '../../../shared/utils/errorHandler';

export interface CreateClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: ClientCreatePayload) => Promise<void>;
  loading?: boolean;
  client?: Client;
}



export const CreateClientModal: React.FC<CreateClientModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  loading = false,
  client,
}) => {
  const [formData, setFormData] = useState<ClientCreatePayload>({
    name: client?.name ?? '',
    tax_id: client?.tax_id ?? '',
    contact_email: client?.contact_email ?? '',
    contact_phone: client?.contact_phone ?? '',
    address: client?.address ?? '',
    is_active: client?.is_active ?? true,
  });
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!formData.name.trim()) {
      setError('El nombre o razón social es requerido.');
      return;
    }
    try {
      setError(null);
      await onSubmit({
        ...formData,
        name: formData.name.trim(),
        tax_id: formData.tax_id?.trim() || (client ? null : undefined),
        contact_email: formData.contact_email?.trim() || (client ? null : undefined),
        contact_phone: formData.contact_phone?.trim() || (client ? null : undefined),
        address: formData.address?.trim() || (client ? null : undefined),
      });
      onClose();
    } catch (err: unknown) {
      setError(parseApiError(err).message);
    }
  };

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div role="dialog" aria-modal="true" aria-labelledby="client-form-title" className="bg-surface w-full max-w-lg rounded-2xl shadow-2xl ring-1 ring-black/10 overflow-hidden">
        <div className="px-6 py-4 border-b border-ui flex items-center justify-between">
          <h3 id="client-form-title" className="text-base font-bold text-foreground">
            {client ? 'Editar Cliente' : 'Registrar Nuevo Cliente'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Cerrar"
            className="text-secondary hover:text-secondary transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg font-medium dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="client-name" className="block text-xs font-medium text-foreground mb-1">
              Nombre / Razón Social *
            </label>
            <input
              id="client-name"
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Ej: Corporación Alpha S.A."
              className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="client-tax-id" className="block text-xs font-medium text-foreground mb-1">
                ID Fiscal / NIT / RFC
              </label>
              <input
                id="client-tax-id"
                type="text"
                value={formData.tax_id || ''}
                onChange={(e) => setFormData({ ...formData, tax_id: e.target.value })}
                placeholder="Ej: 900123456-7"
                className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all font-mono"
              />
            </div>
            <div>
              <label htmlFor="client-phone" className="block text-xs font-medium text-foreground mb-1">
                Teléfono
              </label>
              <input
                id="client-phone"
                type="text"
                value={formData.contact_phone || ''}
                onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                placeholder="+57 300 000 0000"
                className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
              />
            </div>
          </div>

          <div>
            <label htmlFor="client-email" className="block text-xs font-medium text-foreground mb-1">
              Correo Electrónico de Contacto
            </label>
            <input
              id="client-email"
              type="email"
              value={formData.contact_email || ''}
              onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
              placeholder="contacto@empresa.com"
              className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all font-mono"
            />
          </div>

          <div>
            <label htmlFor="client-address" className="block text-xs font-medium text-foreground mb-1">
              Dirección Física
            </label>
            <input
              id="client-address"
              type="text"
              value={formData.address || ''}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="Calle 100 # 15-20, Bogotá"
              className="w-full text-sm px-3.5 py-2 border border-ui rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
            />
          </div>

          <div className="pt-4 border-t border-ui flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-medium text-foreground hover:bg-muted rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-xs font-medium bg-brand text-white hover:bg-brand-hover rounded-lg shadow-sm disabled:opacity-50 transition-all cursor-pointer"
            >
              {loading ? 'Guardando...' : client ? 'Guardar cambios' : 'Crear Cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateClientModal;