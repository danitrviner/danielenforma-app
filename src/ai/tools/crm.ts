// Cobros, renovaciones y bajas del CRM (12-2026).
//
// El CRM es un REGISTRO: no hay pasarela, nada de esto cobra ni devuelve
// dinero. Aun así todo lo que cambia un importe o un estado sale como
// PROPUESTA con su «antes → después», la aprueba Dani y se puede deshacer.
// Ninguna de estas tools escribe por sí misma ni avisa al cliente.
//
// Un cliente con cuenta en la app se nombra por `athlete_email` (y pasa por la
// puerta de consentimiento del despachador, como toda tool que lo recibe); un
// contacto del CRM sin cuenta, por `contacto` (su nombre).
import { coachActual, createAiProposal, getAllUserProfiles, getCrmContactos, getCrmPagos, getCrmServicios, getOnboarding } from './datos.js';
import { toResult } from './comunes.js';
import { coincide } from './comida.js';
import { estadoConsentimiento } from '../consentimientoIA.js';
import { diasDeRetraso, fechaDeCobroSugerida, sumarMeses } from '../../features/crm/lib/fechas.js';
import { repartirEnCuotas } from '../../features/crm/lib/dinero.js';
import { addDays, hoyIsoLocal } from '../../utils/trainingWeek.js';
import type { CrmContacto, CrmPago, CrmServicio } from '../../features/crm/types.js';
import type { CrmProposalPayload, UserProfile } from '../../types.js';

export interface ClienteCrm {
  clientId: string;
  nombre: string;
  email?: string;
  perfil?: UserProfile;
  contacto?: CrmContacto;
}

export interface QuienEs { athlete_email?: unknown; contacto?: unknown }

const euros = (cents: number): number => Math.round(cents) / 100;
const enEuros = (cents: number): string => `${euros(cents).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const esFecha = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Lo que falta por cobrar de un movimiento (un parcial debe solo el resto). */
export function debeDe(p: Pick<CrmPago, 'estado' | 'importeCents' | 'importeCobradoCents'>): number {
  if (p.estado === 'pagado') return 0;
  const resto = p.estado === 'parcial' ? p.importeCents - (p.importeCobradoCents ?? 0) : p.importeCents;
  // Un descuento o una devolución pendientes no son dinero que nadie deba.
  return Math.max(0, resto);
}

export async function resolverCliente(quien: QuienEs): Promise<{ ok: true; cliente: ClienteCrm } | { ok: false; error: string }> {
  const email = typeof quien.athlete_email === 'string' ? quien.athlete_email.trim().toLowerCase() : '';
  const nombre = typeof quien.contacto === 'string' ? quien.contacto.trim() : '';
  if (!email && !nombre) return { ok: false, error: 'Di de quién: athlete_email (cliente con cuenta en la app) o contacto (nombre de un contacto del CRM sin cuenta).' };
  const [perfiles, contactos] = await Promise.all([getAllUserProfiles(), getCrmContactos()]);
  if (email) {
    const perfil = perfiles.find(p => p.email?.toLowerCase() === email);
    if (!perfil) return { ok: false, error: `No hay ningún cliente con cuenta y email ${email}. Si es un contacto del CRM sin cuenta, pásalo en «contacto» por su nombre.` };
    return { ok: true, cliente: { clientId: perfil.userId, nombre: perfil.displayName || email, email: perfil.email, perfil, contacto: contactos.find(c => c.userId === perfil.userId) } };
  }
  const hallados = contactos.filter(c => !c.archivado && coincide(c.nombre ?? '', nombre));
  if (hallados.length === 0) {
    const conCuenta = perfiles.filter(p => coincide(p.displayName ?? '', nombre));
    return { ok: false, error: conCuenta.length
      ? `«${nombre}» no es un contacto suelto del CRM: tiene cuenta en la app. Pásalo en athlete_email (${conCuenta.map(p => `${p.displayName}: ${p.email}`).join(' · ')}).`
      : `No hay ningún contacto del CRM que se llame «${nombre}».` };
  }
  if (hallados.length > 1) return { ok: false, error: `«${nombre}» coincide con varios contactos: ${hallados.map(c => c.nombre).join(' · ')}. Di el nombre completo.` };
  const c = hallados[0];
  if (c.userId) {
    const perfil = perfiles.find(p => p.userId === c.userId);
    return { ok: false, error: `${c.nombre} tiene cuenta en la app: pásalo en athlete_email${perfil?.email ? ` (${perfil.email})` : ''}.` };
  }
  return { ok: true, cliente: { clientId: c.id, nombre: c.nombre, email: c.email, contacto: c } };
}

// ── Leer ─────────────────────────────────────────────────────────────────────

export interface DeudaDeCliente { clientId: string; cliente: string; pendienteCents: number; impagadoCents: number; retrasoDias: number; proximo: { fecha: string; importeCents: number } | null }

/** Lo que debe cada cliente, del que más retraso lleva al que menos. */
export function deudas(pagos: CrmPago[], hoy: string): DeudaDeCliente[] {
  const porCliente = new Map<string, DeudaDeCliente>();
  const ahora = new Date(`${hoy}T12:00:00`);
  for (const p of pagos) {
    const debe = debeDe(p);
    if (debe <= 0) continue;
    const d = porCliente.get(p.clientId) ?? { clientId: p.clientId, cliente: p.clientNombre, pendienteCents: 0, impagadoCents: 0, retrasoDias: 0, proximo: null };
    if (p.estado === 'impagado') d.impagadoCents += debe; else d.pendienteCents += debe;
    if (p.fechaEmision < hoy) d.retrasoDias = Math.max(d.retrasoDias, diasDeRetraso(p.fechaEmision, ahora));
    else if (!d.proximo || p.fechaEmision < d.proximo.fecha) d.proximo = { fecha: p.fechaEmision, importeCents: debe };
    porCliente.set(p.clientId, d);
  }
  return [...porCliente.values()].sort((a, b) => b.retrasoDias - a.retrasoDias || b.impagadoCents - a.impagadoCents || b.pendienteCents - a.pendienteCents);
}

/** El servicio en curso de un cliente (o, si ninguno lo está, el último). */
export function servicioVigente(servicios: CrmServicio[], hoy: string): CrmServicio | null {
  const vivos = servicios.filter(s => !s.archivado).sort((a, b) => (b.fechaFin ?? b.fechaInicio).localeCompare(a.fechaFin ?? a.fechaInicio));
  return vivos.find(s => s.fechaInicio <= hoy && (!s.fechaFin || s.fechaFin >= hoy)) ?? vivos[0] ?? null;
}

const fichaDePago = (p: CrmPago) => ({
  id: p.id, concepto: p.concepto, importe: euros(p.importeCents), estado: p.estado, emision: p.fechaEmision,
  ...(p.fechaCobro ? { cobro: p.fechaCobro } : {}),
  ...(p.estado === 'parcial' ? { cobrado: euros(p.importeCobradoCents ?? 0) } : {}),
  ...(p.totalCuotas ? { cuota: `${p.numeroCuota}/${p.totalCuotas}` } : {}),
  ...(p.metodoPago ? { metodo: p.metodoPago } : {}),
});
const fichaDeServicio = (s: CrmServicio) => ({
  id: s.id, nombre: s.nombre, importe: euros(s.importeCents), ...(s.tipo ? { tipo: s.tipo } : {}),
  inicio: s.fechaInicio, ...(s.fechaFin ? { fin: s.fechaFin } : {}),
  ...(s.resultadoRenovacion ? { renovacion: s.resultadoRenovacion } : {}), ...(s.archivado ? { archivado: true } : {}),
});

const NOTA = 'Importes en euros. El CRM es un registro que lleva Dani a mano: «pendiente» pasa a «impagado» solo si él lo marca. Las fechas de un pago sin cobrar son de EMISIÓN (no hay vencimiento aparte).';

export async function getCobros(quien: QuienEs): Promise<string> {
  const hoy = hoyIsoLocal();
  const [pagos, servicios] = await Promise.all([getCrmPagos(), getCrmServicios()]);

  if (quien.athlete_email || quien.contacto) {
    const r = await resolverCliente(quien);
    if (r.ok === false) return toResult({ error: r.error });
    const { cliente } = r;
    const suyos = pagos.filter(p => p.clientId === cliente.clientId).sort((a, b) => b.fechaEmision.localeCompare(a.fechaEmision));
    const susServicios = servicios.filter(s => s.clientId === cliente.clientId).sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
    const [deuda] = deudas(suyos, hoy);
    const vigente = servicioVigente(susServicios, hoy);
    return toResult({
      cliente: cliente.nombre, estado: cliente.perfil?.estadoCrm ?? cliente.contacto?.estadoCrm ?? 'activo', hoy,
      resumen: {
        cobrado: euros(suyos.filter(p => p.estado === 'pagado').reduce((s, p) => s + p.importeCents, 0) + suyos.filter(p => p.estado === 'parcial').reduce((s, p) => s + (p.importeCobradoCents ?? 0), 0)),
        pendiente: euros(deuda?.pendienteCents ?? 0), impagado: euros(deuda?.impagadoCents ?? 0),
        ...(deuda?.retrasoDias ? { retrasoDias: deuda.retrasoDias } : {}),
        ...(deuda?.proximo ? { proximoCobro: { fecha: deuda.proximo.fecha, importe: euros(deuda.proximo.importeCents) } } : {}),
      },
      servicioVigente: vigente ? fichaDeServicio(vigente) : null,
      servicios: susServicios.map(fichaDeServicio),
      pagos: suyos.map(fichaDePago),
      note: NOTA,
    });
  }

  // Sin cliente: quién debe y qué vence pronto. Los datos de un atleta que no
  // ha aceptado el análisis con IA no salen por su nombre: solo en el total.
  const perfiles = await getAllUserProfiles();
  const porUid = new Map(perfiles.map(p => [p.userId, p]));
  const lista = deudas(pagos, hoy);
  const limite = addDays(hoy, 30);
  const vencenTodos = [...new Set(servicios.map(s => s.clientId))]
    .map(id => servicioVigente(servicios.filter(s => s.clientId === id), hoy))
    .filter((s): s is CrmServicio => !!s && !!s.fechaFin && s.fechaFin >= hoy && s.fechaFin <= limite && s.resultadoRenovacion !== 'renovado' && s.resultadoRenovacion !== 'perdido')
    .sort((a, b) => a.fechaFin!.localeCompare(b.fechaFin!));
  const permitido = new Map<string, boolean>();
  await Promise.all([...new Set([...lista.map(d => d.clientId), ...vencenTodos.map(s => s.clientId)])].map(async id => {
    const perfil = porUid.get(id);
    permitido.set(id, !perfil?.email || estadoConsentimiento(await getOnboarding(perfil.email).catch(() => null)) === 'aceptado');
  }));
  const visibles = lista.filter(d => permitido.get(d.clientId));
  const vencen = vencenTodos.filter(s => permitido.get(s.clientId));
  const comoLlamarlo = (id: string) => (porUid.get(id)?.email ? { email: porUid.get(id)!.email } : { contacto: true });
  return toResult({
    hoy,
    total: { pendiente: euros(lista.reduce((s, d) => s + d.pendienteCents, 0)), impagado: euros(lista.reduce((s, d) => s + d.impagadoCents, 0)), clientes: lista.length },
    porCobrar: visibles.map(d => ({
      cliente: d.cliente, ...comoLlamarlo(d.clientId),
      pendiente: euros(d.pendienteCents), impagado: euros(d.impagadoCents),
      ...(d.retrasoDias ? { retrasoDias: d.retrasoDias } : {}),
      ...(d.proximo ? { proximoCobro: { fecha: d.proximo.fecha, importe: euros(d.proximo.importeCents) } } : {}),
    })),
    vencenEn30Dias: vencen.map(s => ({ cliente: s.clientNombre, ...comoLlamarlo(s.clientId), servicio: s.nombre, fin: s.fechaFin, importe: euros(s.importeCents) })),
    ...(visibles.length < lista.length || vencen.length < vencenTodos.length
      ? { sinConsentimiento: `No salen por su nombre los clientes que no han aceptado el análisis con IA: ${lista.length - visibles.length} con importes por cobrar (sí van en el total) y ${vencenTodos.length - vencen.length} con servicio a punto de vencer.` } : {}),
    note: `${NOTA} «retrasoDias» cuenta desde la emisión del pago más antiguo sin cobrar. Con athlete_email o contacto sale el detalle de un cliente.`,
  });
}

// ── Proponer ─────────────────────────────────────────────────────────────────

const METODOS = ['transferencia', 'tarjeta', 'bizum', 'efectivo', 'stripe', 'otro'];
const MOTIVOS = ['precio', 'resultados', 'tiempo_disponibilidad', 'insatisfaccion', 'lesion_salud', 'otro'];
const TIPOS_DE_SERVICIO: Record<number, { tipoServicio: string; periodicidad: string }> = {
  3: { tipoServicio: 'trimestral', periodicidad: 'trimestral' },
  6: { tipoServicio: 'semestral', periodicidad: 'semestral' },
  12: { tipoServicio: 'anual', periodicidad: 'anual' },
};

async function crearPropuestaCrm(cliente: ClienteCrm, payload: CrmProposalPayload, summary: string, cambios: string[], rationale: string, chatId: string) {
  return createAiProposal({
    // Solo agrupa la tarjeta en Propuestas: un contacto sin email va con su id.
    athleteId: cliente.email ?? (cliente.clientId.startsWith('$ref:') ? `crm:nuevo:${cliente.nombre}` : `crm:${cliente.clientId}`),
    kind: 'crm', status: 'proposed', chatId, summary, rationale: rationale || '', payload, cambios, createdAt: new Date().toISOString(),
  });
}

const NOTA_PROPUESTA = 'Propuesta creada: no cambia nada en el CRM hasta que Dani la apruebe, y se puede deshacer. No avisa al cliente ni mueve dinero: solo lo anota.';

export interface CobroPropuesto { pago_id?: unknown; importe?: unknown; concepto?: unknown; fecha_cobro?: unknown; metodo?: unknown; es_otro_cobro?: unknown }

export async function proposeRegistrarCobro(quien: QuienEs, input: CobroPropuesto, rationale: string, chatId: string): Promise<string> {
  const r = await resolverCliente(quien);
  if (r.ok === false) return toResult({ valid: false, issues: [r.error] });
  const { cliente } = r;
  const hoy = hoyIsoLocal();
  const issues: string[] = [];
  if (input.fecha_cobro !== undefined && (!esFecha(input.fecha_cobro) || input.fecha_cobro > hoy)) issues.push('fecha_cobro debe ser YYYY-MM-DD y no posterior a hoy.');
  const metodo = typeof input.metodo === 'string' ? input.metodo : undefined;
  if (metodo && !METODOS.includes(metodo)) issues.push(`metodo debe ser uno de: ${METODOS.join(', ')}.`);
  const suyos = (await getCrmPagos()).filter(p => p.clientId === cliente.clientId);
  const sinCobrar = suyos.filter(p => debeDe(p) > 0).sort((a, b) => a.fechaEmision.localeCompare(b.fechaEmision));

  if (typeof input.pago_id === 'string' && input.pago_id) {
    const pago = suyos.find(p => p.id === input.pago_id);
    if (!pago) issues.push(`${cliente.nombre} no tiene ningún pago con id ${input.pago_id}. Sin cobrar tiene: ${sinCobrar.map(p => `${p.concepto} · ${enEuros(debeDe(p))} [${p.id}]`).join(' · ') || 'ninguno'}.`);
    else if (pago.estado === 'pagado') issues.push(`«${pago.concepto}» ya consta como cobrado el ${pago.fechaCobro ?? '¿?'}.`);
    if (issues.length || !pago) return toResult({ valid: false, issues });
    const fechaCobro = esFecha(input.fecha_cobro) ? input.fecha_cobro : fechaDeCobroSugerida(pago.fechaEmision, hoy);
    const cambios = [`«${pago.concepto}» · ${enEuros(pago.importeCents)}: ${pago.estado} → pagado el ${fechaCobro}${metodo ? ` (${metodo})` : ''}`];
    if (pago.estado === 'parcial') cambios.push(`Tenía cobrados ${enEuros(pago.importeCobradoCents ?? 0)}: pasa a cobrado entero.`);
    const summary = `Cobro de ${cliente.nombre}: ${pago.concepto} · ${enEuros(pago.importeCents)}`;
    const proposal = await crearPropuestaCrm(cliente, {
      accion: 'cobro', clientId: cliente.clientId, clientNombre: cliente.nombre, pagoId: pago.id,
      cambios: { estado: 'pagado', fechaCobro, ...(metodo ? { metodoPago: metodo } : {}) },
    }, summary, cambios, rationale, chatId);
    return toResult({ proposalCreated: true, proposalId: proposal.id, cambios, note: NOTA_PROPUESTA });
  }

  // Sin pago_id: un cobro que no estaba apuntado (pago suelto).
  const concepto = typeof input.concepto === 'string' ? input.concepto.trim() : '';
  if (!esNumero(input.importe) || input.importe <= 0 || input.importe > 20000) issues.push('Sin pago_id hace falta «importe» en euros (mayor que 0).');
  if (!concepto) issues.push('Sin pago_id hace falta «concepto».');
  // Lo normal es que el dinero que entra sea una cuota ya apuntada: apuntarlo
  // aparte la dejaría pendiente para siempre y el cobro contaría dos veces.
  const gemelas = issues.length ? [] : sinCobrar.filter(p => Math.abs(debeDe(p) - Math.round((input.importe as number) * 100)) < 1);
  if (gemelas.length > 0 && input.es_otro_cobro !== true) {
    issues.push(`${cliente.nombre} tiene sin cobrar una cuota de ese mismo importe: ${gemelas.map(p => `${p.concepto} · ${enEuros(debeDe(p))} [${p.id}]`).join(' · ')}. Si es esa, repite con su pago_id; si de verdad es un cobro aparte, repite con es_otro_cobro: true.`);
  }
  if (issues.length) return toResult({ valid: false, issues, ...(sinCobrar.length ? { sinCobrar: sinCobrar.map(fichaDePago) } : {}) });
  const cents = Math.round((input.importe as number) * 100);
  const fecha = esFecha(input.fecha_cobro) ? input.fecha_cobro : hoy;
  const limpio = concepto;
  const cambios = [`Pago nuevo: «${limpio}» · ${enEuros(cents)} · cobrado el ${fecha}${metodo ? ` (${metodo})` : ''}`];
  const proposal = await crearPropuestaCrm(cliente, {
    accion: 'pagoSuelto', clientId: cliente.clientId, clientNombre: cliente.nombre,
    pago: { clientId: cliente.clientId, clientNombre: cliente.nombre, concepto: limpio, importeCents: cents, estado: 'pagado', fechaEmision: fecha, fechaCobro: fecha, ...(metodo ? { metodoPago: metodo } : {}), createdBy: coachActual().email },
  }, `Cobro de ${cliente.nombre}: ${limpio} · ${enEuros(cents)}`, cambios, rationale, chatId);
  return toResult({ proposalCreated: true, proposalId: proposal.id, cambios, note: NOTA_PROPUESTA });
}

export interface RenovacionPropuesta { nombre?: unknown; importe?: unknown; meses?: unknown; cuotas?: unknown; fecha_inicio?: unknown; primer_cobro?: unknown; ya_cobrado?: unknown; tipo?: unknown; renueva_servicio_id?: unknown }

export async function proposeRenovacion(quien: QuienEs, input: RenovacionPropuesta, rationale: string, chatId: string): Promise<string> {
  const r = await resolverCliente(quien);
  if (r.ok === false) return toResult({ valid: false, issues: [r.error] });
  const { cliente } = r;
  const hoy = hoyIsoLocal();
  const issues: string[] = [];
  const meses = Number(input.meses);
  if (!Number.isInteger(meses) || meses < 1 || meses > 24) issues.push('«meses» es la duración del servicio: un entero entre 1 y 24.');
  if (!esNumero(input.importe) || input.importe <= 0 || input.importe > 20000) issues.push('«importe» es el total del servicio en euros (mayor que 0).');
  const cuotas = input.cuotas === undefined ? 1 : Number(input.cuotas);
  if (!Number.isInteger(cuotas) || cuotas < 1 || cuotas > 24) issues.push('«cuotas» es un entero entre 1 y 24 (por defecto 1).');
  for (const campo of ['fecha_inicio', 'primer_cobro'] as const) if (input[campo] !== undefined && !esFecha(input[campo])) issues.push(`${campo} debe ser YYYY-MM-DD.`);
  const tipo = typeof input.tipo === 'string' ? input.tipo : 'renovacion';
  if (!['renovacion', 'alta', 'upsell'].includes(tipo)) issues.push('«tipo» es renovacion (por defecto), alta o upsell.');

  const suyos = (await getCrmServicios()).filter(s => s.clientId === cliente.clientId);
  let anterior: CrmServicio | null = null;
  if (tipo === 'renovacion') {
    anterior = typeof input.renueva_servicio_id === 'string' && input.renueva_servicio_id
      ? suyos.find(s => s.id === input.renueva_servicio_id) ?? null
      : servicioVigente(suyos, hoy);
    if (typeof input.renueva_servicio_id === 'string' && input.renueva_servicio_id && !anterior) issues.push(`${cliente.nombre} no tiene ningún servicio con id ${input.renueva_servicio_id}.`);
    else if (!anterior) issues.push(`${cliente.nombre} no tiene ningún servicio que renovar: si es su primer servicio, usa tipo "alta".`);
    else if (anterior.resultadoRenovacion === 'renovado') issues.push(`«${anterior.nombre}» ya consta como renovado: mira get_cobros antes de proponer otra renovación.`);
  }
  if (issues.length) return toResult({ valid: false, issues, note: 'Corrige esto y vuelve a llamar a propose_renovacion.' });

  const cents = Math.round((input.importe as number) * 100);
  const inicio = esFecha(input.fecha_inicio) ? input.fecha_inicio : anterior?.fechaFin && anterior.fechaFin >= hoy ? addDays(anterior.fechaFin, 1) : hoy;
  const fin = sumarMeses(inicio, meses);
  const clase = TIPOS_DE_SERVICIO[meses] ?? { tipoServicio: 'otro', periodicidad: 'unico' };
  // El nombre del anterior solo se hereda si dura lo mismo: «Asesoría semestral» de 3 meses engaña.
  const mismaDuracion = !!anterior?.fechaFin && sumarMeses(anterior.fechaInicio, meses) === anterior.fechaFin;
  const nombre = typeof input.nombre === 'string' && input.nombre.trim() ? input.nombre.trim()
    : anterior && mismaDuracion ? anterior.nombre : `Asesoría ${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  const coach = coachActual().email;
  const primerCobro = esFecha(input.primer_cobro) ? input.primer_cobro : inicio;
  const yaCobrado = input.ya_cobrado === true;
  const pagos = repartirEnCuotas(cents, cuotas).map((importeCents, i) => {
    const fechaEmision = sumarMeses(primerCobro, i);
    const cobrado = yaCobrado && fechaEmision <= hoy;
    return {
      clientId: cliente.clientId, clientNombre: cliente.nombre,
      concepto: cuotas > 1 ? `${nombre} (${i + 1}/${cuotas})` : nombre, importeCents, tipo,
      estado: cobrado ? 'pagado' : 'pendiente', fechaEmision, ...(cobrado ? { fechaCobro: fechaEmision } : {}),
      ...(cuotas > 1 ? { numeroCuota: i + 1, totalCuotas: cuotas } : {}), createdBy: coach,
    };
  });
  const servicio = {
    clientId: cliente.clientId, clientNombre: cliente.nombre, nombre, importeCents: cents, tipo, ...clase,
    fechaContratacion: hoy, fechaInicio: inicio, fechaFin: fin, createdBy: coach,
  };
  const cambios = [
    ...(anterior ? [`«${anterior.nombre}» (${anterior.fechaInicio} → ${anterior.fechaFin ?? 'sin fin'}): ${anterior.resultadoRenovacion ?? 'sin decidir'} → renovado`] : []),
    `Servicio nuevo: «${nombre}» · ${enEuros(cents)} · ${inicio} → ${fin}`,
    `Cuotas: ${pagos.map(p => `${enEuros(p.importeCents)} el ${p.fechaEmision}${p.estado === 'pagado' ? ' (cobrada)' : ''}`).join(' · ')}`,
  ];
  const proposal = await crearPropuestaCrm(cliente, {
    accion: 'renovacion', clientId: cliente.clientId, clientNombre: cliente.nombre, servicio, pagos, ...(anterior ? { renuevaA: anterior.id } : {}),
  }, `${tipo === 'renovacion' ? 'Renovación' : tipo === 'alta' ? 'Servicio nuevo' : 'Ampliación'} de ${cliente.nombre}: ${nombre} · ${enEuros(cents)}`, cambios, rationale, chatId);
  return toResult({
    proposalCreated: true, proposalId: proposal.id, cambios,
    avisos: ['El plan de entrenamiento de la app (fecha de inicio y duración) NO se alarga con esto: son cosas separadas y se cambia en su ficha.'],
    note: NOTA_PROPUESTA,
  });
}

export interface BajaPropuesta { motivo?: unknown; detalle?: unknown; fecha?: unknown }

export async function proposeBaja(quien: QuienEs, input: BajaPropuesta, rationale: string, chatId: string): Promise<string> {
  const r = await resolverCliente(quien);
  if (r.ok === false) return toResult({ valid: false, issues: [r.error] });
  const { cliente } = r;
  const hoy = hoyIsoLocal();
  const issues: string[] = [];
  const motivo = typeof input.motivo === 'string' ? input.motivo : '';
  if (!MOTIVOS.includes(motivo)) issues.push(`«motivo» debe ser uno de: ${MOTIVOS.join(', ')}.`);
  const detalle = typeof input.detalle === 'string' ? input.detalle.trim() : '';
  if (motivo === 'otro' && !detalle) issues.push('Con motivo "otro" hace falta «detalle».');
  if (input.fecha !== undefined && (!esFecha(input.fecha) || input.fecha > hoy)) issues.push('«fecha» debe ser YYYY-MM-DD y no posterior a hoy.');
  const estado = cliente.perfil?.estadoCrm ?? cliente.contacto?.estadoCrm ?? 'activo';
  if (estado === 'baja') issues.push(`${cliente.nombre} ya consta de baja.`);
  if (issues.length) return toResult({ valid: false, issues });

  const fecha = esFecha(input.fecha) ? input.fecha : hoy;
  const cambios = [`Estado: ${estado} → baja el ${fecha} · motivo: ${motivo}${detalle ? ` (${detalle})` : ''}`];
  const sinCobrar = (await getCrmPagos()).filter(p => p.clientId === cliente.clientId && debeDe(p) > 0);
  const avisos = [
    'Esto solo anota la baja: NO le quita el acceso a la app ni lo archiva. Eso lo hace Dani en Clientes › Archivar.',
    ...(sinCobrar.length ? [`Le quedan ${sinCobrar.length} pago(s) sin cobrar por ${enEuros(sinCobrar.reduce((s, p) => s + debeDe(p), 0))}: siguen como están.`] : []),
  ];
  const proposal = await crearPropuestaCrm(cliente, {
    accion: 'baja', clientId: cliente.clientId, clientNombre: cliente.nombre, donde: cliente.perfil ? 'perfil' : 'contacto',
    cambios: { estadoCrm: 'baja', fechaBaja: fecha, motivoBaja: motivo, ...(detalle ? { motivoBajaDetalle: detalle } : {}) },
  }, `Baja de ${cliente.nombre} (${motivo})`, cambios, rationale, chatId);
  return toResult({ proposalCreated: true, proposalId: proposal.id, cambios, avisos, note: NOTA_PROPUESTA });
}

// ── Archivar ─────────────────────────────────────────────────────────────────

export interface ArchivoPropuesto { desarchivar?: unknown }

/** Archivar = «quítamelo de delante» en el CRM. Con cuenta en la app, la app
 *  además le cierra la sesión en cuanto la abre (App.tsx, cerrarSiAccesoRevocado).
 *  No es la baja: la baja es un hecho de negocio y cuenta para el churn. */
export async function proposeArchivar(quien: QuienEs, input: ArchivoPropuesto, rationale: string, chatId: string): Promise<string> {
  const r = await resolverCliente(quien);
  if (r.ok === false) return toResult({ valid: false, issues: [r.error] });
  const { cliente } = r;
  const archivar = input.desarchivar !== true;
  const enPerfil = !!cliente.perfil;
  const ya = enPerfil ? cliente.perfil?.archivadoCrm === true : cliente.contacto?.archivado === true;
  if (ya === archivar) return toResult({ valid: false, issues: [`${cliente.nombre} ya está ${archivar ? 'archivado' : 'sin archivar'}.`] });
  const estado = cliente.perfil?.estadoCrm ?? cliente.contacto?.estadoCrm ?? 'activo';
  const cambios = [archivar ? `Archivar a ${cliente.nombre} (sale de la lista de Clientes; sigue en el CRM y se puede desarchivar).` : `Desarchivar a ${cliente.nombre}.`];
  const avisos = [
    ...(archivar && enPerfil ? ['Tiene cuenta en la app: al abrirla se le cierra la sesión con «Tu acceso a la app está desactivado». El bloqueo completo de la cuenta solo lo hace el botón Archivar de Clientes.'] : []),
    ...(archivar && estado === 'activo' ? [`Consta como activo en el CRM: archivar no anota la baja (para eso, propose_baja).`] : []),
    ...(!archivar && enPerfil ? ['Si se archivó desde Clientes, su cuenta sigue bloqueada: desarchívalo desde Clientes para devolverle el acceso.'] : []),
  ];
  const proposal = await crearPropuestaCrm(cliente, {
    accion: 'archivo', clientId: cliente.clientId, clientNombre: cliente.nombre, donde: enPerfil ? 'perfil' : 'contacto',
    cambios: enPerfil ? { archivadoCrm: archivar } : { archivado: archivar },
  }, `${archivar ? 'Archivar' : 'Desarchivar'} a ${cliente.nombre}`, cambios, rationale, chatId);
  return toResult({ proposalCreated: true, proposalId: proposal.id, cambios, avisos, note: NOTA_PROPUESTA });
}

// ── Alta ─────────────────────────────────────────────────────────────────────

export interface AltaPropuesta extends RenovacionPropuesta { nuevo?: unknown; metodo?: unknown }

const ORIGENES_DE_CONTACTO = ['instagram', 'referido', 'ads', 'whatsapp', 'otro'];

/** «612 345 678» o «+34 612345678» → el par que guarda el CRM. */
export function leerTelefono(crudo: unknown): { prefijo: string; numero: string } | null {
  if (typeof crudo !== 'string') return null;
  const limpio = crudo.replace(/[\s().-]/g, '');
  if (/^\d{6,12}$/.test(limpio)) return { prefijo: '+34', numero: limpio };
  // Con «+»: España primero; el resto, prefijo de dos cifras.
  const m = /^\+(34|\d{2})(\d{6,12})$/.exec(limpio);
  return m ? { prefijo: `+${m[1]}`, numero: m[2] } : null;
}

/**
 * El alta de un cliente en el CRM: la persona (un contacto nuevo, o uno que ya
 * estaba como lead) y su primer servicio con las cuotas. No crea su cuenta en
 * la app ni le manda nada: eso sigue siendo la invitación de siempre.
 */
export async function proposeAlta(quien: QuienEs, input: AltaPropuesta, rationale: string, chatId: string): Promise<string> {
  const hoy = hoyIsoLocal();
  const issues: string[] = [];
  const nuevo = input.nuevo && typeof input.nuevo === 'object' ? input.nuevo as Record<string, unknown> : null;
  let cliente: ClienteCrm | null = null;
  let contactoNuevo: Record<string, unknown> | undefined;
  let activar: 'perfil' | 'contacto' | undefined;
  let estadoAntes = 'activo';
  const [perfiles, contactos, servicios] = await Promise.all([getAllUserProfiles(), getCrmContactos(), getCrmServicios()]);

  if (nuevo) {
    if (quien.athlete_email || quien.contacto) issues.push('Pasa «nuevo» (persona que aún no está en el CRM) O athlete_email/contacto (ya está), no las dos cosas.');
    const nombre = typeof nuevo.nombre === 'string' ? nuevo.nombre.trim() : '';
    if (nombre.length < 3) issues.push('«nuevo.nombre» es el nombre y apellidos de la persona.');
    const email = typeof nuevo.email === 'string' && nuevo.email.trim() ? nuevo.email.trim().toLowerCase() : undefined;
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) issues.push('«nuevo.email» no parece un email.');
    const telefono = nuevo.telefono === undefined ? undefined : leerTelefono(nuevo.telefono);
    if (telefono === null) issues.push('«nuevo.telefono» no parece un teléfono (p. ej. "+34 612345678").');
    const origen = typeof nuevo.origen === 'string' ? nuevo.origen : undefined;
    if (origen && !ORIGENES_DE_CONTACTO.includes(origen)) issues.push(`«nuevo.origen» debe ser uno de: ${ORIGENES_DE_CONTACTO.join(', ')}.`);
    // Que no esté ya: un alta duplicada es justo lo que descuadra el CRM.
    const yaContacto = contactos.filter(c => !c.archivado && ((email && c.email?.toLowerCase() === email) || (nombre && coincide(c.nombre ?? '', nombre))));
    const yaPerfil = perfiles.filter(p => p.role === 'client' && ((email && p.email?.toLowerCase() === email) || (nombre && coincide(p.displayName ?? '', nombre))));
    if (yaPerfil.length) issues.push(`Ya hay cuenta en la app que coincide: ${yaPerfil.map(p => `${p.displayName} (${p.email})`).join(' · ')}. Si es esa persona, repite con su athlete_email en vez de «nuevo».`);
    else if (yaContacto.length) issues.push(`Ya hay un contacto en el CRM que coincide: ${yaContacto.map(c => `${c.nombre} [${c.estadoCrm}]`).join(' · ')}. Si es esa persona, repite con «contacto» en vez de «nuevo».`);
    const notas = typeof nuevo.notas === 'string' && nuevo.notas.trim() ? nuevo.notas.trim().slice(0, 500) : undefined;
    contactoNuevo = { nombre, ...(email ? { email } : {}), ...(telefono ? { telefono } : {}), ...(origen ? { origen } : {}), ...(notas ? { notas } : {}), estadoCrm: 'activo' };
    cliente = { clientId: '$ref:contacto', nombre, email };
  } else {
    const r = await resolverCliente(quien);
    if (r.ok === false) return toResult({ valid: false, issues: [`${r.error} Si la persona aún no está en el CRM, pásala en «nuevo: { nombre, email?, telefono?, origen? }».`] });
    cliente = r.cliente;
    estadoAntes = cliente.perfil?.estadoCrm ?? cliente.contacto?.estadoCrm ?? 'activo';
    if (estadoAntes !== 'activo') activar = cliente.perfil ? 'perfil' : 'contacto';
    const suyos = servicios.filter(s => s.clientId === cliente!.clientId && !s.archivado);
    const enCurso = suyos.find(s => s.fechaInicio <= hoy && (!s.fechaFin || s.fechaFin >= hoy));
    if (enCurso) issues.push(`${cliente.nombre} ya tiene un servicio en curso («${enCurso.nombre}», ${enCurso.fechaInicio} → ${enCurso.fechaFin ?? 'sin fin'}): eso no es un alta. Usa propose_renovacion (renovacion o upsell).`);
  }

  const meses = Number(input.meses);
  if (!Number.isInteger(meses) || meses < 1 || meses > 24) issues.push('«meses» es la duración del servicio: un entero entre 1 y 24.');
  if (!esNumero(input.importe) || input.importe <= 0 || input.importe > 20000) issues.push('«importe» es el total del servicio en euros (mayor que 0).');
  const cuotas = input.cuotas === undefined ? 1 : Number(input.cuotas);
  if (!Number.isInteger(cuotas) || cuotas < 1 || cuotas > 24) issues.push('«cuotas» es un entero entre 1 y 24 (por defecto 1).');
  for (const campo of ['fecha_inicio', 'primer_cobro'] as const) if (input[campo] !== undefined && !esFecha(input[campo])) issues.push(`${campo} debe ser YYYY-MM-DD.`);
  const metodo = typeof input.metodo === 'string' ? input.metodo : undefined;
  if (metodo && !METODOS.includes(metodo)) issues.push(`metodo debe ser uno de: ${METODOS.join(', ')}.`);
  if (issues.length || !cliente) return toResult({ valid: false, issues, note: 'Corrige esto y vuelve a llamar a propose_alta.' });

  const cents = Math.round((input.importe as number) * 100);
  const inicio = esFecha(input.fecha_inicio) ? input.fecha_inicio : hoy;
  const fin = sumarMeses(inicio, meses);
  const clase = TIPOS_DE_SERVICIO[meses] ?? { tipoServicio: 'otro', periodicidad: 'unico' };
  const nombre = typeof input.nombre === 'string' && input.nombre.trim() ? input.nombre.trim() : `Asesoría ${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  const coach = coachActual().email;
  const primerCobro = esFecha(input.primer_cobro) ? input.primer_cobro : inicio;
  const yaCobrado = input.ya_cobrado === true;
  const pagos = repartirEnCuotas(cents, cuotas).map((importeCents, i) => {
    const fechaEmision = sumarMeses(primerCobro, i);
    const cobrado = yaCobrado && fechaEmision <= hoy;
    return {
      clientId: cliente!.clientId, clientNombre: cliente!.nombre,
      concepto: cuotas > 1 ? `${nombre} (${i + 1}/${cuotas})` : nombre, importeCents, tipo: 'alta',
      estado: cobrado ? 'pagado' : 'pendiente', fechaEmision, ...(cobrado ? { fechaCobro: fechaEmision, ...(metodo ? { metodoPago: metodo } : {}) } : {}),
      ...(cuotas > 1 ? { numeroCuota: i + 1, totalCuotas: cuotas } : {}), createdBy: coach,
    };
  });
  const servicio = {
    clientId: cliente.clientId, clientNombre: cliente.nombre, nombre, importeCents: cents, tipo: 'alta', ...clase,
    fechaContratacion: hoy, fechaInicio: inicio, fechaFin: fin, createdBy: coach,
  };
  const cambios = [
    contactoNuevo
      ? `Contacto nuevo en el CRM: ${cliente.nombre}${contactoNuevo.email ? ` · ${contactoNuevo.email}` : ''}${contactoNuevo.origen ? ` · origen ${contactoNuevo.origen}` : ''} (activo)`
      : activar ? `${cliente.nombre}: ${estadoAntes} → activo` : `${cliente.nombre} ya consta como activo: solo se le crea el servicio`,
    `Servicio nuevo: «${nombre}» · ${enEuros(cents)} · ${inicio} → ${fin}`,
    `Cuotas: ${pagos.map(p => `${enEuros(p.importeCents)} el ${p.fechaEmision}${p.estado === 'pagado' ? ' (cobrada)' : ''}`).join(' · ')}`,
  ];
  const proposal = await crearPropuestaCrm(cliente, {
    accion: 'alta', clientId: cliente.clientId, clientNombre: cliente.nombre,
    ...(contactoNuevo ? { contactoNuevo } : {}), ...(activar ? { activar } : {}), servicio, pagos,
  }, `Alta de ${cliente.nombre}: ${nombre} · ${enEuros(cents)}`, cambios, rationale, chatId);
  return toResult({
    proposalCreated: true, proposalId: proposal.id, cambios,
    avisos: [
      'Esto es el alta en el CRM (persona, servicio y cuotas). NO crea su cuenta en la app ni le manda la invitación: eso lo hace Dani en Clientes.',
      ...(estadoAntes === 'baja' ? ['Constaba de baja: vuelve a activo, pero su fecha y motivo de baja se quedan apuntados en su ficha.'] : []),
    ],
    note: NOTA_PROPUESTA,
  });
}
