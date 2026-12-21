import { describe, it, expect, beforeEach, vi } from 'vitest';

/* Alta que se quedó en el móvil (21-12, caso Ian): el alta estaba terminada en
   la copia local del atleta pero el documento nunca llegó a Firestore, y nadie
   volvía a intentarlo. Mismo patrón que planSemanal.test.ts. */
const datos = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => datos.get(k) ?? null,
  setItem: (k: string, v: string) => { datos.set(k, v); },
  removeItem: (k: string) => { datos.delete(k); },
  clear: () => { datos.clear(); },
  key: (i: number) => [...datos.keys()][i] ?? null,
  get length() { return datos.size; },
});

const estado = {
  docEnFirestore: null as Record<string, unknown> | null,
  sesion: null as string | null,
};

vi.mock('../firebase', () => ({
  db: {},
  auth: { get currentUser() { return estado.sesion ? { email: estado.sesion } : null; } },
  doc: (_db: unknown, coleccion: string, id: string) => ({ __doc: `${coleccion}/${id}` }),
  getDoc: async () => ({
    exists: () => estado.docEnFirestore != null,
    data: () => estado.docEnFirestore,
  }),
  setDoc: vi.fn(async () => {}),
  updateDoc: vi.fn(async () => {}),
}));
vi.mock('./core', () => ({
  forceLocalOnly: false,
  setLocalBypassMode: () => {},
  stripUndefined: <T,>(o: T) => JSON.parse(JSON.stringify(o)) as T,
  esFalloDePermisos: () => false,
  conTimeout: <T,>(_op: string, p: Promise<T>) => p,
  EscrituraEncolada: class extends Error {},
}));
vi.mock('../utils/almacenLocal', () => ({
  escribirLocal: (k: string, v: string) => { datos.set(k, v); },
}));

const { getOnboarding } = await import('./onboarding');
const firebaseMock = await import('../firebase');
const setDoc = firebaseMock.setDoc as unknown as ReturnType<typeof vi.fn>;

const EMAIL = 'atleta@ejemplo.com';
const ALTA = {
  athleteId: EMAIL,
  completedAt: '2026-12-15T17:50:00.000Z',
  consentimientoIA: { aceptado: true, fecha: '2026-12-15T09:41:09.391Z', version: 1 },
};

function altaEnElMovil(alta: Record<string, unknown>) {
  datos.set('enforma_onboarding_v1', JSON.stringify([alta]));
}

beforeEach(() => {
  datos.clear();
  setDoc.mockClear();
  estado.docEnFirestore = null;
  estado.sesion = EMAIL;
});

describe('getOnboarding · alta que solo está en el móvil', () => {
  it('el propio atleta la sube al servidor, con su consentimiento', async () => {
    altaEnElMovil(ALTA);
    const r = await getOnboarding(EMAIL);
    expect(r?.completedAt).toBe(ALTA.completedAt);
    expect(setDoc).toHaveBeenCalledTimes(1);
    expect(setDoc.mock.calls[0][0]).toEqual({ __doc: `onboarding/${EMAIL}` });
    expect(setDoc.mock.calls[0][1]).toEqual(ALTA);
  });

  it('el coach no sube copias locales de las fichas de otros', async () => {
    estado.sesion = 'coach@ejemplo.com';
    altaEnElMovil(ALTA);
    await getOnboarding(EMAIL);
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('un alta a medias no se sube y sigue contando como no hecha', async () => {
    altaEnElMovil({ athleteId: EMAIL });
    expect(await getOnboarding(EMAIL)).toBeNull();
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('si ya está en el servidor no se vuelve a escribir', async () => {
    altaEnElMovil(ALTA);
    estado.docEnFirestore = { ...ALTA, dietType: 'omnivora' };
    const r = await getOnboarding(EMAIL);
    expect(r).toEqual(estado.docEnFirestore);
    expect(setDoc).not.toHaveBeenCalled();
  });
});
