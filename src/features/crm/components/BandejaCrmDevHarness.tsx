import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DejoElProgramaModal from './DejoElProgramaModal';
import { crmKeys } from '../lib/crmQueries';
import BandejaDeHoy from './BandejaDeHoy';
import { bandejaDeHoy } from '../lib/bandeja';
import { hoyISO, aDiaISO } from '../lib/fechas';
import type { Cliente, CrmPago, CrmServicio } from '../types';

// Banco de pruebas de «Qué hacer hoy» del CRM (ruta /dev/crm-bandeja). Datos
// inventados y en memoria: no hay sesión de coach en desarrollo.
const dia = (n: number) => aDiaISO(new Date(Date.now() + n * 86_400_000));
const cli = (id: string, nombre: string): Cliente => ({ id, fuente: 'perfil', nombre, estadoCrm: 'activo' });
const srv = (id: string, clientId: string, nombre: string, ini: number, fin: number, importeCents = 75000): CrmServicio => ({
  id, clientId, clientNombre: '', nombre, importeCents, periodicidad: 'trimestral', tipoServicio: undefined,
  fechaContratacion: dia(ini), fechaInicio: dia(ini), fechaFin: dia(fin), createdAt: '', updatedAt: '', createdBy: '',
});
const pago = (id: string, clientId: string, clientNombre: string, servicioId: string, extra: Partial<CrmPago> = {}): CrmPago => ({
  id, clientId, clientNombre, servicioId, concepto: 'Cuota', importeCents: 25000, estado: 'pagado',
  fechaEmision: dia(-40), createdAt: '', updatedAt: '', createdBy: '', ...extra,
});

const CLIENTES = [
  cli('lucia', 'Lucía Ferrer'), cli('marcos', 'Marcos Gil'), cli('pablo', 'Pablo Ortiz'), cli('sara', 'Sara Núñez'),
  cli('iker', 'Iker Moreno'), cli('elena', 'Elena Ruiz'), cli('nora', 'Nora Vidal'), cli('hugo', 'Hugo Sanz'),
];
const SERVICIOS = [
  srv('s-lucia', 'lucia', 'Asesoría semestral', -60, 120), srv('s-marcos', 'marcos', 'Asesoría trimestral', -45, 45),
  srv('s-pablo1', 'pablo', 'Asesoría trimestral', -5, 85), srv('s-pablo2', 'pablo', 'Asesoría trimestral', -5, 85),
  srv('s-sara', 'sara', 'Asesoría trimestral', -20, 70, 39700), srv('s-iker', 'iker', 'Asesoría trimestral', -90, 0),
  srv('s-nora', 'nora', 'Asesoría semestral', -30, 150), srv('s-hugo', 'hugo', 'Asesoría anual', -100, 265),
];
const PAGOS = [
  pago('p1', 'lucia', 'Lucía Ferrer', 's-lucia', { estado: 'pendiente', importeCents: 23283, fechaEmision: dia(-28), numeroCuota: 2, totalCuotas: 6 }),
  pago('p2', 'marcos', 'Marcos Gil', 's-marcos', { estado: 'pendiente', fechaEmision: dia(-12), numeroCuota: 2, totalCuotas: 3 }),
  pago('p3', 'pablo', 'Pablo Ortiz', 's-pablo1'), pago('p4', 'iker', 'Iker Moreno', 's-iker'),
  pago('p5', 'nora', 'Nora Vidal', 's-nora'), pago('p6', 'hugo', 'Hugo Sanz', 's-hugo'),
  pago('p7', 'nora', 'Nora Vidal', 's-nora', { estado: 'pendiente', fechaEmision: dia(5), numeroCuota: 3, totalCuotas: 4 }),
];

// `?cerrar`: la hoja «Dejó el programa» con un semestral a 4 cuotas, una
// cobrada y otra a medias. Caché propia y sembrada: aquí no se lee Firestore.
function HojaDeCierre() {
  const [qc] = useState(() => {
    const c = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    c.setQueryData(crmKeys.pagosDe('bruno'), [1, 2, 3, 4].map(n => pago(`c${n}`, 'bruno', 'Bruno Salas', 's-bruno', {
      importeCents: 18750, numeroCuota: n, totalCuotas: 4, fechaEmision: dia(-75 + n * 30),
      estado: n === 1 ? 'pagado' : n === 2 ? 'parcial' : 'pendiente',
      importeCobradoCents: n === 2 ? 10000 : undefined,
    })));
    return c;
  });
  const [abierta, setAbierta] = useState(true);
  return (
    <QueryClientProvider client={qc}>
      <div className="min-h-screen bg-bg p-4">
        <button type="button" className="font-sans text-body-s text-accent-ink underline" onClick={() => setAbierta(true)}>Abrir la hoja</button>
        {abierta && (
          <DejoElProgramaModal
            cliente={cli('bruno', 'Bruno Salas')}
            servicio={srv('s-bruno', 'bruno', 'Asesoría semestral', -77, 105)}
            onCerrar={() => setAbierta(false)}
          />
        )}
      </div>
    </QueryClientProvider>
  );
}

export default function BandejaCrmDevHarness() {
  if (new URLSearchParams(location.search).has('cerrar')) return <HojaDeCierre />;
  const vacia = new URLSearchParams(location.search).has('vacia');
  const bandeja = vacia
    ? bandejaDeHoy(CLIENTES.slice(6), SERVICIOS.slice(6), PAGOS.slice(4, 6), hoyISO())
    : bandejaDeHoy(CLIENTES, SERVICIOS, PAGOS, hoyISO());
  return (
    <div className="min-h-screen bg-bg p-4">
      <div className="pantalla mx-auto max-w-xl space-y-4">
        <h1 className="font-sans font-bold text-title-m text-ink">Resumen</h1>
        <BandejaDeHoy bandeja={bandeja} />
      </div>
    </div>
  );
}
