/* ═══════════════════════════════════════════════════════════════════════════
   «Otra máquina o recorrido» (D3, 11-11-2026)

   El atleta lo marca cuando hoy el ejercicio no es el mismo de siempre: otra
   máquina, otro apoyo, baja más hondo. Desde esa sesión el 1RM, los récords y
   la tendencia no se comparan con lo anterior (utils/referenciaDeEjercicio.ts).

   Es un chip, igual que los de «¿No lo has hecho?» que tiene justo encima
   (versión B, elegida por Dani el 11-11-2026 entre tres).

   Al lado, «La máquina no da más peso» (23-12-2026): el peso de hoy es el tope
   de su máquina y desde aquí no se le propone más (`topeDeMaquina`,
   utils/cargaSugerida.ts).
   ═══════════════════════════════════════════════════════════════════════════ */

interface Props {
  marcada: boolean;
  onCambiar: (marcada: boolean) => void;
  tope?: boolean;
  /** Ausente = no se ofrece el chip del tope. */
  onCambiarTope?: (marcado: boolean) => void;
}

export default function MarcaDeReferencia({ marcada, onCambiar, tope = false, onCambiarTope }: Props) {
  const chip = (puesto: boolean) => `rounded-control border px-2.5 py-1.5 font-sans text-label transition-colors ${
    puesto ? 'border-accent-line text-accent-ink' : 'border-hairline text-ink-2 hover:text-ink'
  }`;
  return (
    <div className="mb-3">
      <p className="font-mono text-caption text-ink-2 uppercase tracking-wider mb-2">¿Algo distinto hoy?</p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => onCambiar(!marcada)} aria-pressed={marcada} className={chip(marcada)}>
          Otra máquina o recorrido
        </button>
        {onCambiarTope && (
          <button type="button" onClick={() => onCambiarTope(!tope)} aria-pressed={tope} className={chip(tope)}>
            La máquina no da más peso
          </button>
        )}
      </div>
      {marcada && (
        <p className="mt-2 font-sans text-caption text-ink-2">
          Vale: empezamos a contar desde hoy. No lo comparo con tus marcas de antes.
        </p>
      )}
      {tope && (
        <p className="mt-2 font-sans text-caption text-ink-2">
          Apuntado: aquí ya no te subo el peso. Cuando llegues al tope de repeticiones, buscamos una más.
        </p>
      )}
    </div>
  );
}
