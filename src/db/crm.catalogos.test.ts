import { describe, it, expect, beforeEach, vi } from 'vitest';

/* Las cinco colecciones del CRM pasaron a servirse desde la copia local del
   dispositivo (`leerCatalogo`), y eso solo es correcto mientras se cumplan dos
   cosas. Estas pruebas guardan justo esas dos, porque las dos fallan EN
   SILENCIO: no dan error, dan un número de facturación equivocado.

     1. Toda escritura marca el sello de su catálogo. Una que no lo marque deja
        al resto de dispositivos del coach —y a la otra pestaña— sirviendo de
        su caché una lista sin ese cobro, para siempre. El caso peligroso no es
        el de hoy sino el de mañana: quien añada una función de escritura nueva
        y se olvide del sello.

     2. Las consultas por cliente, que antes iban a Firestore con un
        `where('clientId')` y ahora filtran sobre el catálogo completo,
        devuelven exactamente lo mismo. Un filtro de más o de menos aquí es
        dinero atribuido al cliente que no es. */

vi.mock('../firebase', () => ({
  db: {},
  auth: { currentUser: null },
  onAuthStateChanged: () => () => {},
  appCheckListo: Promise.resolve(),
  collection: (_db: unknown, nombre: string) => ({ __col: nombre }),
  doc: (a: unknown, b?: string, c?: string) =>
    typeof b === 'string' ? { __doc: `${b}/${c ?? 'auto'}` } : { id: 'nuevo', __doc: 'auto' },
  addDoc: vi.fn(async () => ({ id: 'nuevo' })),
  updateDoc: vi.fn(async () => {}),
  deleteDoc: vi.fn(async () => {}),
  deleteField: () => '__borrar__',
  runTransaction: vi.fn(async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      get: async () => ({ exists: () => true, data: () => estado.suscripcionEnServidor }),
      set: () => {},
      update: () => {},
    }),
  ),
  writeBatch: () => ({
    set: (_ref: unknown, datos: unknown) => { estado.creadosEnLote.push(datos); },
    update: (ref: { __doc: string }, datos: unknown) => { estado.updatesEnLote.push({ ref: ref.__doc, datos }); },
    delete: (ref: { __doc: string }) => { estado.borradosEnLote.push(ref.__doc); },
    commit: async () => {},
  }),
}));

vi.mock('./core', () => ({
  authReady: Promise.resolve(),
  stripUndefined: (o: unknown) => o,
  conTimeout: (_etiqueta: string, promesa: Promise<unknown>) => promesa,
  EscrituraEncolada: class extends Error {},
}));

/* `leerCatalogo` tiene sus propias pruebas (catalogoVersionado.test.ts). Aquí
   solo interesa QUÉ catálogo se lee y QUÉ sellos se marcan. */
const estado = {
  documentos: [] as Array<Record<string, unknown>>,
  suscripcionEnServidor: {} as Record<string, unknown>,
  updatesEnLote: [] as Array<{ ref: string; datos: unknown }>,
  borradosEnLote: [] as string[],
  creadosEnLote: [] as unknown[],
};

vi.mock('./catalogoVersionado', () => ({
  leerCatalogo: vi.fn(async () => estado.documentos),
  marcarCatalogoCambiado: vi.fn(async () => {}),
}));

const crm = await import('./crm');
const { leerCatalogo, marcarCatalogoCambiado } = await import('./catalogoVersionado');

/** Sellos marcados durante la llamada, en orden de colección. */
function sellosMarcados(): string[] {
  return vi.mocked(marcarCatalogoCambiado).mock.calls.map(c => c[0]).sort();
}

beforeEach(() => {
  estado.documentos = [];
  estado.suscripcionEnServidor = {};
  estado.updatesEnLote = [];
  estado.borradosEnLote = [];
  estado.creadosEnLote = [];
  vi.mocked(marcarCatalogoCambiado).mockClear();
  vi.mocked(leerCatalogo).mockClear();
});

describe('lecturas del CRM — van por el catálogo versionado', () => {
  const casos = [
    ['getCrmContactos', 'crmContactos'],
    ['getCrmServicios', 'crmServicios'],
    ['getCrmPagos', 'crmPagos'],
    ['getCrmSuscripciones', 'crmSuscripciones'],
    ['getCrmReuniones', 'crmReuniones'],
  ] as const;

  for (const [fn, coleccion] of casos) {
    it(`${fn}() lee '${coleccion}' con sello, no la colección entera`, async () => {
      await (crm as unknown as Record<string, () => Promise<unknown>>)[fn]();
      expect(leerCatalogo).toHaveBeenCalledTimes(1);
      // Nombre del sello y nombre de la colección, en ese orden.
      expect(vi.mocked(leerCatalogo).mock.calls[0].slice(0, 2)).toEqual([coleccion, coleccion]);
    });
  }
});

describe('escrituras del CRM — todas marcan su sello', () => {
  const base = { clientId: 'c1', clientNombre: 'Ana', createdBy: 'coach@x.com' };

  it('createCrmContacto', async () => {
    await crm.createCrmContacto({ nombre: 'Ana' } as never);
    expect(sellosMarcados()).toEqual(['crmContactos']);
  });

  it('updateCrmContacto', async () => {
    await crm.updateCrmContacto('c1', { nombre: 'Ana María' });
    expect(sellosMarcados()).toEqual(['crmContactos']);
  });

  it('deleteCrmContacto', async () => {
    await crm.deleteCrmContacto('c1');
    expect(sellosMarcados()).toEqual(['crmContactos']);
  });

  it('importarCrmContactosBatch', async () => {
    await crm.importarCrmContactosBatch([{ nombre: 'Ana' }, { nombre: 'Luis' }] as never);
    expect(sellosMarcados()).toEqual(['crmContactos']);
  });

  it('createCrmServicioConPago sin pago marca solo servicios', async () => {
    await crm.createCrmServicioConPago(
      { ...base, nombre: 'Plan', importeCents: 0, fechaContratacion: '2026-01-01' } as never,
      { generarPago: false },
    );
    expect(sellosMarcados()).toEqual(['crmServicios']);
  });

  it('createCrmServicioConPago con cuotas marca servicios Y pagos', async () => {
    const { pagos } = await crm.createCrmServicioConPago(
      { ...base, nombre: 'Plan 12 semanas', importeCents: 98700, fechaContratacion: '2026-01-01' } as never,
      { generarPago: true, cuotas: 3 },
    );
    expect(pagos).toHaveLength(3);
    expect(sellosMarcados()).toEqual(['crmPagos', 'crmServicios']);
  });

  it('createCrmServicioConPago con renuevaA marca el viejo como renovado en el MISMO lote', async () => {
    // «Renovado» sin cobro dejaba el cash a cero (Gonzalo, 12-10-2026): la
    // etiqueta y el dinero tienen que entrar juntos o no entrar.
    const { pagos } = await crm.createCrmServicioConPago(
      { ...base, nombre: 'Asesoría 3 meses', tipo: 'renovacion', importeCents: 24000, fechaContratacion: '2026-10-05', fechaInicio: '2026-10-16' } as never,
      { generarPago: true, primerCobro: '2026-10-05', yaCobrado: true, renuevaA: 'viejo' },
    );
    expect(pagos).toHaveLength(1);
    expect(pagos[0]).toMatchObject({ estado: 'pagado', fechaCobro: '2026-10-05', tipo: 'renovacion' });
    expect(estado.updatesEnLote).toEqual([
      { ref: 'crmServicios/viejo', datos: expect.objectContaining({ resultadoRenovacion: 'renovado' }) },
    ]);
    expect(sellosMarcados()).toEqual(['crmPagos', 'crmServicios']);
  });

  it('createCrmServicioConPago NO renueva un contrato que ya estaba renovado (doble renovación)', async () => {
    estado.documentos = [{ id: 'viejo', clientId: 'c1', nombre: 'Asesoría trimestral', resultadoRenovacion: 'renovado' }];
    await expect(crm.createCrmServicioConPago(
      { ...base, nombre: 'Asesoría trimestral', tipo: 'renovacion', importeCents: 30000, fechaContratacion: '2026-12-14', fechaInicio: '2026-12-12' } as never,
      { generarPago: true, renuevaA: 'viejo' },
    )).rejects.toBeInstanceOf(crm.RenovacionYaHecha);
    expect(sellosMarcados()).toEqual([]);
  });

  it('createCrmServicioConPago: las cuotas de un día 31 no se van adelantando', async () => {
    const { pagos } = await crm.createCrmServicioConPago(
      { ...base, nombre: 'Plan', importeCents: 90000, fechaContratacion: '2027-01-31', fechaInicio: '2027-01-31' } as never,
      { generarPago: true, cuotas: 3 },
    );
    expect(pagos.map(p => p.fechaEmision)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('cerrarServicioPorAbandono: cierra, borra y recorta en un lote, y marca los dos sellos', async () => {
    estado.updatesEnLote = []; estado.borradosEnLote = [];
    await crm.cerrarServicioPorAbandono(
      's1', { fecha: '2026-12-17', motivo: 'otro', detalle: ' Dejó de asistir ' },
      { borrar: ['p2', 'p3'], recortar: [{ id: 'p4', importeCents: 10000 }] },
    );
    expect(estado.borradosEnLote).toEqual(['crmPagos/p2', 'crmPagos/p3']);
    expect(estado.updatesEnLote[0]).toMatchObject({ ref: 'crmServicios/s1', datos: {
      fechaFin: '2026-12-17', resultadoRenovacion: 'perdido', motivoNoRenovacion: 'otro', motivoNoRenovacionDetalle: 'Dejó de asistir',
    } });
    expect(estado.updatesEnLote[1]).toMatchObject({ ref: 'crmPagos/p4', datos: { importeCents: 10000, estado: 'pagado' } });
    expect(sellosMarcados().sort()).toEqual(['crmPagos', 'crmServicios']);
  });

  it('cerrarServicioPorAbandono sin cuotas que tocar solo marca servicios', async () => {
    await crm.cerrarServicioPorAbandono('s1', { fecha: '2026-12-17', motivo: 'precio' }, { borrar: [], recortar: [] });
    expect(sellosMarcados()).toEqual(['crmServicios']);
  });

  it('createCrmServicioConPago con plan a medida: respeta importes y fechas de cada cuota', async () => {
    const { pagos } = await crm.createCrmServicioConPago(
      { ...base, nombre: 'Trimestral', importeCents: 30000, fechaContratacion: '2026-12-21', fechaInicio: '2026-12-21' } as never,
      { generarPago: true, plan: [
        { importeCents: 8000, fechaEmision: '2027-02-20' }, { importeCents: 10000, fechaEmision: '2026-12-21' }, { importeCents: 12000, fechaEmision: '2027-01-15' },
      ] },
    );
    expect(pagos.map(p => [p.concepto, p.importeCents, p.fechaEmision])).toEqual([
      ['Trimestral (1/3)', 10000, '2026-12-21'], ['Trimestral (2/3)', 12000, '2027-01-15'], ['Trimestral (3/3)', 8000, '2027-02-20'],
    ]);
  });

  const servicioEditado = { id: 's1', ...base, tipo: 'renovacion' } as never;

  it('guardarServicioConPlan: servicio y cobros en un lote, y marca los dos sellos', async () => {
    estado.documentos = [{ id: 'p1', estado: 'pagado' }, { id: 'p2', estado: 'pendiente' }, { id: 'p3', estado: 'pendiente' }];
    await crm.guardarServicioConPlan(servicioEditado, { importeCents: 30000, fechaFin: '2027-03-07' }, {
      crear: [{ concepto: 'Trimestral (3/3)', importeCents: 8000, fechaEmision: '2027-02-20', numeroCuota: 3, totalCuotas: 3 }],
      actualizar: [{ id: 'p1', totalCuotas: 3 }, { id: 'p2', importeCents: 12000, numeroCuota: null, totalCuotas: null }],
      borrar: ['p3'],
    });
    expect(estado.updatesEnLote[0]).toMatchObject({ ref: 'crmServicios/s1', datos: { importeCents: 30000, fechaFin: '2027-03-07' } });
    expect(estado.updatesEnLote[1]).toMatchObject({ ref: 'crmPagos/p1', datos: { totalCuotas: 3 } });
    expect(estado.updatesEnLote[2]).toMatchObject({ ref: 'crmPagos/p2', datos: { importeCents: 12000, numeroCuota: '__borrar__', totalCuotas: '__borrar__' } });
    expect(estado.borradosEnLote).toEqual(['crmPagos/p3']);
    expect(estado.creadosEnLote).toEqual([expect.objectContaining({
      clientId: 'c1', servicioId: 's1', estado: 'pendiente', tipo: 'renovacion', importeCents: 8000, numeroCuota: 3,
    })]);
    expect(sellosMarcados()).toEqual(['crmPagos', 'crmServicios']);
  });

  it('guardarServicioConPlan se niega si una cuota se cobró mientras se editaba', async () => {
    estado.documentos = [{ id: 'p2', estado: 'pagado' }, { id: 'p3', estado: 'pagado' }];
    const vacio = { crear: [], actualizar: [], borrar: [] };
    await expect(crm.guardarServicioConPlan(servicioEditado, {}, { ...vacio, borrar: ['p3'] })).rejects.toBeInstanceOf(crm.PlanDesfasado);
    await expect(crm.guardarServicioConPlan(servicioEditado, {}, { ...vacio, actualizar: [{ id: 'p2', importeCents: 1 }] })).rejects.toBeInstanceOf(crm.PlanDesfasado);
    await expect(crm.guardarServicioConPlan(servicioEditado, {}, { ...vacio, actualizar: [{ id: 'p9', totalCuotas: 2 }] })).rejects.toBeInstanceOf(crm.PlanDesfasado);
    expect(estado.updatesEnLote).toEqual([]);
    expect(sellosMarcados()).toEqual([]);
  });

  it('guardarServicioConPlan sin tocar cobros solo marca servicios', async () => {
    await crm.guardarServicioConPlan(servicioEditado, { fechaFin: '2027-03-07' }, { crear: [], actualizar: [], borrar: [] });
    expect(sellosMarcados()).toEqual(['crmServicios']);
  });

  it('updateCrmServicio', async () => {
    await crm.updateCrmServicio('s1', { nombre: 'Otro' });
    expect(sellosMarcados()).toEqual(['crmServicios']);
  });

  it('archivarCrmServicio (baja lógica, pasa por updateCrmServicio)', async () => {
    await crm.archivarCrmServicio('s1');
    expect(sellosMarcados()).toEqual(['crmServicios']);
  });

  it('createCrmPago', async () => {
    await crm.createCrmPago({ ...base, concepto: 'Mes 1', importeCents: 5000 } as never);
    expect(sellosMarcados()).toEqual(['crmPagos']);
  });

  it('updateCrmPago', async () => {
    await crm.updateCrmPago('p1', { estado: 'pagado' });
    expect(sellosMarcados()).toEqual(['crmPagos']);
  });

  it('deleteCrmPago', async () => {
    await crm.deleteCrmPago('p1');
    expect(sellosMarcados()).toEqual(['crmPagos']);
  });

  it('createCrmSuscripcion', async () => {
    await crm.createCrmSuscripcion({ ...base, concepto: 'Mensual', importeCents: 5000 } as never);
    expect(sellosMarcados()).toEqual(['crmSuscripciones']);
  });

  it('updateCrmSuscripcion', async () => {
    await crm.updateCrmSuscripcion('su1', { importeCents: 6000 });
    expect(sellosMarcados()).toEqual(['crmSuscripciones']);
  });

  it('createCrmReunion', async () => {
    await crm.createCrmReunion({ ...base, fecha: '2026-01-01' } as never);
    expect(sellosMarcados()).toEqual(['crmReuniones']);
  });

  it('updateCrmReunion', async () => {
    await crm.updateCrmReunion('r1', { realizada: true });
    expect(sellosMarcados()).toEqual(['crmReuniones']);
  });

  it('registrarCobroSuscripcion marca pagos Y suscripciones', async () => {
    const sub = {
      id: 'su1', ...base, concepto: 'Mensual', importeCents: 5000,
      periodicidad: 'mensual', proximoCobro: '2026-02-01',
    };
    estado.suscripcionEnServidor = sub;
    await crm.registrarCobroSuscripcion(sub as never, 'coach@x.com');
    expect(sellosMarcados()).toEqual(['crmPagos', 'crmSuscripciones']);
  });

  it('registrarCobroSuscripcion NO marca nada si pierde la carrera', async () => {
    // Otra invocación ya avanzó `proximoCobro`: la transacción lanza
    // `CobroYaRegistrado` y no hay nada nuevo que invalidar — quien ganó ya
    // marcó los dos sellos.
    const sub = {
      id: 'su1', ...base, concepto: 'Mensual', importeCents: 5000,
      periodicidad: 'mensual', proximoCobro: '2026-02-01',
    };
    estado.suscripcionEnServidor = { ...sub, proximoCobro: '2026-03-01' };
    await expect(crm.registrarCobroSuscripcion(sub as never, 'coach@x.com')).rejects.toThrow(
      crm.CobroYaRegistrado,
    );
    expect(sellosMarcados()).toEqual([]);
  });
});

describe('consultas por cliente — filtran el catálogo, sin ir al servidor', () => {
  it('devuelven solo lo del cliente pedido y nada del vecino', async () => {
    estado.documentos = [
      { id: 'a', clientId: 'ana', importeCents: 100 },
      { id: 'b', clientId: 'luis', importeCents: 999 },
      { id: 'c', clientId: 'ana', importeCents: 200 },
    ];
    expect(await crm.getCrmPagosByCliente('ana')).toEqual([
      { id: 'a', clientId: 'ana', importeCents: 100 },
      { id: 'c', clientId: 'ana', importeCents: 200 },
    ]);
    expect(await crm.getCrmServiciosByCliente('luis')).toEqual([
      { id: 'b', clientId: 'luis', importeCents: 999 },
    ]);
    expect(await crm.getCrmSuscripcionesByCliente('nadie')).toEqual([]);
    expect(await crm.getCrmReunionesByCliente('ana')).toHaveLength(2);
  });

  it('aceptan varias claves: lo del contacto y lo del perfil son del mismo cliente', async () => {
    estado.documentos = [
      { id: 'a', clientId: 'contacto' },
      { id: 'b', clientId: 'uid' },
      { id: 'c', clientId: 'otro' },
    ];
    expect((await crm.getCrmServiciosByCliente(['uid', 'contacto'])).map(x => x.id)).toEqual(['a', 'b']);
    expect((await crm.getCrmPagosByCliente(['uid', 'contacto'])).map(x => x.id)).toEqual(['a', 'b']);
  });

  it('no compara de forma laxa: un clientId parecido no cuenta', async () => {
    estado.documentos = [
      { id: 'a', clientId: 'ana' },
      { id: 'b', clientId: 'ana2' },
      { id: 'c', clientId: undefined },
    ];
    expect(await crm.getCrmPagosByCliente('ana')).toEqual([{ id: 'a', clientId: 'ana' }]);
  });
});
