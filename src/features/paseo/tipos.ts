/* ═══════════════════════════════════════════════════════════════════════════
   Paseo por la app (02-12-2026) — tipos

   El paseo sustituye al tour de F3.12, que Dani apagó el 27-08 («no sale
   bien»). Tres decisiones lo separan de aquel:

     · No usa los datos del atleta. Monta las pantallas REALES con un atleta de
       ejemplo dentro de una caché aparte, así que se puede hacer desde la sala
       de espera, antes de tener plan, y siempre hay algo que señalar.
     · No pide tocar nada. El antiguo tenía pasos con «acción obligatoria» bajo
       un velo que tapaba justo lo que había que tocar: ahí se quedaba
       encallado. Aquí «Siguiente» siempre está disponible.
     · El foco sigue al elemento fotograma a fotograma (motor/useFoco.ts). El
       antiguo medía una vez y luego hacía scroll: el círculo se quedaba donde
       estaba el elemento ANTES de moverse.
   ═══════════════════════════════════════════════════════════════════════════ */

import type { ReactNode } from 'react';

/** Un paso: qué se enseña, qué se señala y qué se cuenta. */
export interface PasoPaseo {
  id: string;
  /** La escena que tiene que estar montada (ver escenas/index.tsx). */
  escena: string;
  /** Qué se señala: el valor de un `data-paseo="…"`, o un selector CSS si
   *  empieza por `[`, `.` o `#`. Sin objetivo, la tarjeta sale sola. */
  objetivo?: string;
  titulo: string;
  /** Párrafos. Habla Dani, de tú. */
  texto: string[];
  /** Puntos sueltos, debajo del texto. */
  puntos?: string[];
  /** Una advertencia o truco, destacado al final. */
  consejo?: string;
}

export interface CapituloPaseo {
  id: string;
  titulo: string;
  /** Nombre de icono del kit. */
  icono: string;
  /** Lo que se aprende, en una línea (portada del paseo). */
  resumen: string;
  /** Minutos aproximados. */
  minutos: number;
  pasos: PasoPaseo[];
}

/** Una escena: una pantalla real con datos de ejemplo, en un estado concreto. */
export interface EscenaPaseo {
  id: string;
  /** Lo que se monta. Se vuelve a montar de cero cada vez que se entra. */
  montar: () => ReactNode;
  /** Clics que el propio paseo hace al montar, en orden, para dejar la
   *  pantalla en el estado que toca (abrir una hoja, cambiar de pestaña).
   *  Mismo formato que `PasoPaseo.objetivo`. */
  abrir?: string[];
}
