import React from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import ClientesList from './ClientesList';
import ClienteDetail from './ClienteDetail';
import PagosScreen from './PagosScreen';
import ReunionesScreen from './ReunionesScreen';
import DashboardScreen from './DashboardScreen';
import NumerosScreen from './NumerosScreen';
import { Icon } from '../../../components/ui';

// Contenedor del módulo CRM. Monta sus propias rutas anidadas para que App.tsx
// solo necesite una línea (`/crm/*`) y el módulo siga siendo autocontenido.

// Tres secciones (17-12-2026): «Hoy» es la bandeja, «Números» junta las cifras
// del antiguo Resumen con Pagos, y Reuniones deja de ser pestaña (0 registros)
// pero conserva su ruta: se llega desde Números.
const SECCIONES: { path: string; label: string; icon: string; exacta?: boolean; tambien?: string[] }[] = [
  { path: '/crm', label: 'Hoy', icon: 'today', exacta: true },
  { path: '/crm/clientes', label: 'Clientes', icon: 'group' },
  { path: '/crm/numeros', label: 'Números', icon: 'insights', tambien: ['/crm/pagos', '/crm/reuniones'] },
];

export default function CrmShell({ coachEmail }: { coachEmail: string }) {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div className="space-y-3">
      {SECCIONES.length > 1 && (
        <nav className="flex items-center gap-1 w-max max-w-full overflow-x-auto hide-scrollbar">
          {SECCIONES.map(s => {
            // "Resumen" (path exacto '/crm') necesita coincidencia exacta —
            // si no, `startsWith('/crm')` también sería verdad en
            // `/crm/clientes`, `/crm/pagos`... y todas las pestañas se
            // resaltarían a la vez.
            const activo = s.exacta
              ? location.pathname === s.path
              : [s.path, ...(s.tambien ?? [])].some(p => location.pathname.startsWith(p));
            return (
              <button
                key={s.path}
                type="button"
                onClick={() => navigate(s.path)}
                className={`flex shrink-0 items-center gap-1 px-3 py-2 rounded-control font-mono text-caption uppercase tracking-widest transition-colors ${
                  activo
                    ? 'bg-accent text-on-accent border border-accent-press'
                    : 'bg-field text-ink-2 border border-hairline hover:border-strong'
                }`}
              >
                <Icon name={s.icon} size="s" />
                {s.label}
              </button>
            );
          })}
        </nav>
      )}

      <Routes>
        <Route index element={<DashboardScreen />} />
        <Route path="clientes" element={<ClientesList coachEmail={coachEmail} />} />
        <Route path="clientes/:id" element={<ClienteDetail coachEmail={coachEmail} />} />
        <Route path="numeros" element={<NumerosScreen />} />
        <Route path="pagos" element={<PagosScreen coachEmail={coachEmail} />} />
        <Route path="reuniones" element={<ReunionesScreen coachEmail={coachEmail} />} />
        <Route path="*" element={<Navigate to="/crm" replace />} />
      </Routes>
    </div>
  );
}
