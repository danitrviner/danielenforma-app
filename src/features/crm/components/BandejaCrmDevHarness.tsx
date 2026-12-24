import React, { useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CrmShell from '../routes/CrmShell';
import DejoElProgramaModal from './DejoElProgramaModal';
import { crmKeys } from '../lib/crmQueries';
import { aDiaISO } from '../lib/fechas';
import type { Cliente, CrmPago, CrmServicio } from '../types';

/* Banco de pruebas del CRM entero (ruta /dev/crm-bandeja). No hay sesión de
   coach en desarrollo, así que monta el CRM de verdad sobre una caché sembrada
   con datos INVENTADOS: aquí no se lee ni se escribe Firestore.

     ?en=/crm/clientes/lucia   qué pantalla del CRM enseñar (por defecto /crm)
     ?vacia                    sin nada que hacer hoy
     ?cerrar                   la hoja «Dejó el programa» suelta

   Los enlaces de dentro cambian la URL real, no esta: para ir a otra pantalla
   se cambia `?en=`. */
const dia = (n: number) => aDiaISO(new Date(Date.now() + n * 86_400_000));
const cli = (id: string, nombre: string): Cliente => ({ id, fuente: 'perfil', nombre, estadoCrm: 'activo' });
const srv = (id: string, clientId: string, nombre: string, ini: number, fin: number, importeCents = 75000): CrmServicio => ({
  id, clientId, clientNombre: '', nombre, importeCents, periodicidad: /anual/.test(nombre) ? 'anual' : /semestral/.test(nombre) ? 'semestral' : 'trimestral', tipoServicio: undefined,
  fechaContratacion: dia(ini), fechaInicio: dia(ini), fechaFin: dia(fin), createdAt: '', updatedAt: '', createdBy: '',
});
const pago = (id: string, clientId: string, clientNombre: string, servicioId: string, extra: Partial<CrmPago> = {}): CrmPago => ({
  id, clientId, clientNombre, servicioId, concepto: 'Cuota', importeCents: 25000, estado: 'pagado',
  fechaEmision: dia(-40), fechaCobro: dia(-40), tipo: 'alta', createdAt: '', updatedAt: '', createdBy: '', ...extra,
});
const cuotas = (clientId: string, nombre: string, servicioId: string, n: number, importeCents: number, primera: number, cobradas: number): CrmPago[] =>
  Array.from({ length: n }, (_, i) => pago(`${servicioId}-${i + 1}`, clientId, nombre, servicioId, {
    importeCents, numeroCuota: i + 1, totalCuotas: n, fechaEmision: dia(primera + i * 30),
    estado: i < cobradas ? 'pagado' : 'pendiente', fechaCobro: i < cobradas ? dia(primera + i * 30) : undefined,
    concepto: `Asesoría (${i + 1}/${n})`,
  }));

const NOMBRES: [string, string][] = [
  ['lucia', 'Lucía Ferrer'], ['marcos', 'Marcos Gil'], ['pablo', 'Pablo Ortiz'], ['sara', 'Sara Núñez'],
  ['iker', 'Iker Moreno'], ['elena', 'Elena Ruiz'], ['nora', 'Nora Vidal'], ['hugo', 'Hugo Sanz'],
];
const SERVICIOS = [
  srv('s-lucia', 'lucia', 'Asesoría anual', -58, 307, 139700), srv('s-marcos', 'marcos', 'Asesoría trimestral', -42, 48),
  srv('s-pablo1', 'pablo', 'Asesoría trimestral', -5, 85), srv('s-pablo2', 'pablo', 'Asesoría trimestral', -5, 85),
  srv('s-sara', 'sara', 'Asesoría trimestral', -20, 70, 39700), srv('s-iker', 'iker', 'Asesoría trimestral', -90, 0, 30000),
  srv('s-nora', 'nora', 'Asesoría semestral', -35, 145), srv('s-hugo', 'hugo', 'Asesoría anual', -100, 265, 90000),
  srv('s-hugo0', 'hugo', 'Asesoría trimestral', -190, -100, 30000),
];
const PAGOS = [
  ...cuotas('lucia', 'Lucía Ferrer', 's-lucia', 6, 23283, -58, 1),
  ...cuotas('marcos', 'Marcos Gil', 's-marcos', 3, 25000, -42, 1),
  pago('p-pablo', 'pablo', 'Pablo Ortiz', 's-pablo1', { importeCents: 75000, fechaEmision: dia(-5), fechaCobro: dia(-5), tipo: 'renovacion' }),
  pago('p-iker', 'iker', 'Iker Moreno', 's-iker', { importeCents: 30000, fechaEmision: dia(-90), fechaCobro: dia(-90) }),
  ...cuotas('nora', 'Nora Vidal', 's-nora', 4, 18750, -35, 2).slice(0, 3),
  pago('p-hugo', 'hugo', 'Hugo Sanz', 's-hugo', { importeCents: 90000, fechaEmision: dia(-100), fechaCobro: dia(-100), tipo: 'renovacion' }),
  pago('p-hugo0', 'hugo', 'Hugo Sanz', 's-hugo0', { importeCents: 30000, fechaEmision: dia(-190), fechaCobro: dia(-190) }),
];

function cacheSembrada(vacia: boolean): QueryClient {
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const nombres = vacia ? NOMBRES.slice(6) : NOMBRES;
  const ids = new Set(nombres.map(([id]) => id));
  const servicios = SERVICIOS.filter(s => ids.has(s.clientId));
  const pagos = PAGOS.filter(p => ids.has(p.clientId));
  qc.setQueryData(crmKeys.perfiles, nombres.map(([id, nombre]) => ({
    userId: id, displayName: nombre, email: `${id}@ejemplo.test`, role: 'client', estadoCrm: 'activo',
    telefono: { prefijo: '+34', numero: '600000000' }, createdAt: dia(-200),
  })));
  qc.setQueryData(crmKeys.contactos, []);
  qc.setQueryData(crmKeys.servicios, servicios);
  qc.setQueryData(crmKeys.pagos, pagos);
  qc.setQueryData(crmKeys.suscripciones, []);
  qc.setQueryData(crmKeys.reuniones, []);
  for (const id of ids) {
    qc.setQueryData(crmKeys.serviciosDe(id), servicios.filter(s => s.clientId === id));
    qc.setQueryData(crmKeys.pagosDe(id), pagos.filter(p => p.clientId === id));
    qc.setQueryData(crmKeys.suscripcionesDe(id), []);
    qc.setQueryData(crmKeys.reunionesDe(id), []);
  }
  return qc;
}

export default function BandejaCrmDevHarness() {
  const q = new URLSearchParams(window.location.search);
  const [qc] = useState(() => cacheSembrada(q.has('vacia')));
  const [hoja, setHoja] = useState(q.has('cerrar'));
  const en = q.get('en') || '/crm';
  const [ruta, busqueda = ''] = en.split('?');

  return (
    <QueryClientProvider client={qc}>
      <div className="min-h-screen bg-bg p-4">
        <div className="mx-auto max-w-3xl">
          <Routes location={{ pathname: ruta, search: busqueda ? `?${busqueda}` : '', hash: '', state: null, key: 'banco' }}>
            <Route path="/crm/*" element={<CrmShell coachEmail="coach@ejemplo.test" />} />
          </Routes>
        </div>
        {hoja && (
          <DejoElProgramaModal
            cliente={cli('lucia', 'Lucía Ferrer')}
            servicio={SERVICIOS[0]}
            onCerrar={() => setHoja(false)}
          />
        )}
      </div>
    </QueryClientProvider>
  );
}
