import { describe, it, expect } from 'vitest';
import { filasDelCalendario, leerDia, proximaFechaDeRevision } from './calendario';
import type { UserProfile } from '../../types';

// 2026-12-09 es miércoles.
const HOY = '2026-12-09';
const perfil = (email: string, extra: Partial<UserProfile> = {}): UserProfile =>
  ({ email, displayName: email.split('@')[0], role: 'client', ...extra } as UserProfile);

describe('calendario de revisiones', () => {
  it('la próxima revisión es el primer día de revisión desde hoy, hoy incluido', () => {
    expect(proximaFechaDeRevision(HOY, 2)).toBe('2026-12-15');
    expect(proximaFechaDeRevision(HOY, 3)).toBe(HOY);
    expect(proximaFechaDeRevision(HOY, undefined)).toBe('2026-12-14');
  });

  it('entiende días con o sin tilde, hoy, mañana y fechas', () => {
    expect(leerDia('Miercoles', HOY)).toEqual({ ok: true, dia: 3, fecha: null });
    expect(leerDia('mañana', HOY)).toEqual({ ok: true, dia: 4, fecha: '2026-12-10' });
    expect(leerDia('2026-12-15', HOY)).toEqual({ ok: true, dia: 2, fecha: '2026-12-15' });
    expect(leerDia('', HOY)).toEqual({ ok: true, dia: null, fecha: null });
    expect(leerDia('pasado', HOY).ok).toBe(false);
  });

  it('filtra por día, deja fuera bajas y no clientes, y marca el lunes por defecto', () => {
    const perfiles = [
      perfil('ana@x.com', { diaRevision: 2 }),
      perfil('luis@x.com'),
      perfil('baja@x.com', { diaRevision: 2, estadoCrm: 'baja' }),
      perfil('coach@x.com', { diaRevision: 2, role: 'coach' } as Partial<UserProfile>),
    ];
    const martes = filasDelCalendario({ hoy: HOY, perfiles, dia: 2 });
    expect(martes.map(f => f.email)).toEqual(['ana@x.com']);
    expect(martes[0]).toMatchObject({ diaRevision: 'martes', diaPorDefecto: false, proximaRevision: '2026-12-15', seAbre: '2026-12-12', caduca: '2026-12-16' });
    const todos = filasDelCalendario({ hoy: HOY, perfiles });
    expect(todos.find(f => f.email === 'luis@x.com')).toMatchObject({ diaRevision: 'lunes', diaPorDefecto: true });
  });

  it('avisa de la pausa y busca por nombre', () => {
    const perfiles = [perfil('ana@x.com', { diaRevision: 2, pausaRevisiones: { desde: '2026-12-10', hasta: '2026-12-20' } })];
    const [f] = filasDelCalendario({ hoy: HOY, perfiles, cliente: 'ANA' });
    expect(f.enPausa).toBe(true);
    expect(filasDelCalendario({ hoy: HOY, perfiles, cliente: 'pepe' })).toEqual([]);
  });
});
