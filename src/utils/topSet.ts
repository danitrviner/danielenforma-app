import type { TipoDeSerie } from '../types.js';

/* ═══════════════════════════════════════════════════════════════════════════
   Top set y back-off (14-12-2026)

   Dani: «serie normal, le daría clic y pondría top set o back-off. Top set es
   una serie con un rango de repeticiones menor o trabajo más pesado».
   · Cada serie es normal, top set o back-off (`WorkoutSetGroup.tipo`).
   · El back-off va con un % menos de peso que la top set DE ESE DÍA
     (`bajadaPct`, 10 por defecto): al marcar la top set, las back-off que
     falten se rellenan con ese peso. Si la top set sale mejor o peor de lo
     previsto, las back-off se ajustan solas.
   ═══════════════════════════════════════════════════════════════════════════ */

export const BAJADA_BACKOFF_POR_DEFECTO = 10;
/** Lo que se ofrece al coach al pulsar el % de una back-off (da la vuelta). */
export const BAJADAS_BACKOFF = [5, 10, 15, 20] as const;

export type TipoDeSerieOLibre = TipoDeSerie | 'normal';

export const NOMBRE_TIPO: Record<TipoDeSerieOLibre, string> = {
  normal: 'Normal',
  top: 'Top set',
  backoff: 'Back-off',
};

/** Normal → Top set → Back-off → Normal (un clic en la serie). */
export function siguienteTipo(t: TipoDeSerieOLibre): TipoDeSerieOLibre {
  return t === 'normal' ? 'top' : t === 'top' ? 'backoff' : 'normal';
}

/** La siguiente bajada de la lista (da la vuelta). */
export function siguienteBajada(pct: number | undefined): number {
  const actual = pct ?? BAJADA_BACKOFF_POR_DEFECTO;
  const i = BAJADAS_BACKOFF.findIndex(b => b === actual);
  return BAJADAS_BACKOFF[(i + 1) % BAJADAS_BACKOFF.length];
}

/** Peso de una back-off: la top set menos `pct` %, redondeado a 0,5 kg (lo
 *  que se puede cargar con discos de 1,25 o mancuernas de medio en medio). */
export function pesoBackoff(top: number, pct: number = BAJADA_BACKOFF_POR_DEFECTO): number {
  if (!(top > 0)) return 0;
  return Math.round((top * (1 - pct / 100)) * 2) / 2;
}

interface Fila { weight: string; done: boolean; segmento?: boolean }
interface Pauta { tipo?: TipoDeSerie; bajadaPct?: number }

/**
 * Las filas de un ejercicio tras marcar hecha la serie `sIdx`: si es una top
 * set con peso, las back-off que vienen DETRÁS y aún no están hechas pasan a
 * su peso. Las bajadas y miniseries (`segmento`) no se tocan. Devuelve las
 * mismas filas si no hay nada que cambiar.
 */
export function conBackoffsDesdeTop<F extends Fila>(
  filas: readonly F[], pautas: readonly Pauta[], sIdx: number,
): readonly F[] {
  if (pautas[sIdx]?.tipo !== 'top') return filas;
  const top = parseFloat(String(filas[sIdx]?.weight).replace(',', '.'));
  if (!(top > 0)) return filas;
  let cambiado = false;
  const out = filas.map((f, i) => {
    const p = pautas[i];
    if (i <= sIdx || f.segmento || f.done || p?.tipo !== 'backoff') return f;
    const peso = String(pesoBackoff(top, p.bajadaPct));
    if (f.weight === peso) return f;
    cambiado = true;
    return { ...f, weight: peso };
  });
  return cambiado ? out : filas;
}
