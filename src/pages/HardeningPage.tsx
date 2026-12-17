// src/pages/HardeningPage.tsx

import React from 'react';
import { HardeningAuditTab } from '../domains/hardening/components/HardeningAuditTab';

export const HardeningPage: React.FC = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Encabezado */}
      <div>
        <h1 className="text-2xl font-bold text-brand">Módulo de Hardening</h1>
        <p className="text-sm text-secondary">
          Gestión de estándares, construcción Ad-hoc y ejecución de auditorías
        </p>
      </div>

      <HardeningAuditTab />
    </div>
  );
};

export default HardeningPage;