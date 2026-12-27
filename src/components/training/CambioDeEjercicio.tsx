import React from 'react';
import { Icon, Sheet } from '../ui';
import type { VarianteOfrecida } from '../../utils/cambioDeEjercicio';

/* ═══════════════════════════════════════════════════════════════════════════
   Cambiar un ejercicio por una variante del coach, en la sesión del atleta
   (utils/cambioDeEjercicio.ts). Las dos piezas las usan la tarjeta de un
   ejercicio (ExerciseCard) y la de series alternas (ParejaAlternaCard), para
   que el cambio sea el mismo en las dos.
   ═══════════════════════════════════════════════════════════════════════════ */

/** El botón redondo ⇄ (14-12-2026, lo eligió Dani) y la hoja con las variantes. */
export function BotonCambiarEjercicio({ nombre, pauta, variantes, onCambiar }: {
  nombre: string;
  /** Lo pautado que se mantiene: «3 series · 8-10 · RIR 2». */
  pauta: string;
  variantes: readonly VarianteOfrecida[];
  onCambiar: (id: string) => void;
}) {
  const [abierta, setAbierta] = React.useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        aria-label={`Cambiar ${nombre} por otro`}
        title="Cambiar por otro"
        className="zona-tactil relative h-8 w-8 flex items-center justify-center rounded-full border border-hairline text-ink-2 hover:text-accent-ink hover:border-accent-line active:scale-95 transition-[color,border-color,transform]"
      >
        <Icon name="swap_horiz" size="s" />
      </button>
      <Sheet open={abierta} onClose={() => setAbierta(false)} title={`Cambiar ${nombre} por…`} size="s">
        <div className="space-y-3">
          <p className="font-sans text-caption text-ink-3">
            Mantienes lo pautado: <span className="font-mono text-ink-2">{pauta}</span>. Es solo para hoy.
          </p>
          <div className="space-y-2">
            {variantes.map(v => (
              <button
                key={v.id}
                type="button"
                onClick={() => { setAbierta(false); onCambiar(v.id); }}
                className="fila-pulsable w-full text-left flex items-center gap-3 rounded-control border border-hairline bg-surface px-3 py-3 hover:border-accent-line active:scale-[.98] transition-[border-color,transform]"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-sans text-title-s font-semibold text-ink">{v.nombre}</p>
                  {v.detalle && <p className="font-mono text-caption text-ink-3">{v.detalle}</p>}
                </div>
                <Icon name="chevron_right" size="s" className="text-ink-3" />
              </button>
            ))}
          </div>
          <p className="font-sans text-caption text-ink-3">
            {variantes.length > 1 ? 'Son las que te ha dejado tu entrenador, por orden de preferencia.' : 'Es la que te ha dejado tu entrenador para este ejercicio.'}
          </p>
        </div>
      </Sheet>
    </>
  );
}

/** «Solo hoy, en lugar de…», con Deshacer mientras no haya series marcadas. */
export function AvisoCambiadoHoy({ cambiadoDe, onDeshacer, className = '' }: {
  cambiadoDe: string;
  onDeshacer?: () => void;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2 rounded-control border border-accent-line bg-accent/10 px-3 py-2 ${className}`}>
      <Icon name="swap_horiz" size="s" className="text-accent-ink flex-shrink-0" />
      <p className="flex-1 min-w-0 font-sans text-caption text-ink">
        <span className="font-bold">Solo hoy</span>, en lugar de {cambiadoDe}. Tu plan no cambia.
      </p>
      {onDeshacer && (
        <button type="button" onClick={onDeshacer} className="zona-tactil relative font-sans text-caption font-bold text-accent-ink underline underline-offset-2 flex-shrink-0">
          Deshacer
        </button>
      )}
    </div>
  );
}
