import React from 'react';
import { Chip } from '../ui';
import type { ProductoDeCompra } from '../../types';
import { nombreEnSuper, superElegido, superesDe } from '../../utils/queComprar';

/* ════════════════════════════════════════════════════════════════════════════
   QueComprar — el apartado «Qué comprar» de una receta (28-12-2026)

   Solo el cuerpo: cada ficha pone su propio título, porque cada una titula sus
   apartados a su manera (etiqueta mono en Mi menú, tarjeta con icono en el
   Recetario, fila plegable en la ficha de calorías).

   El atleta elige su súper una vez y se le queda para todas las recetas: quien
   compra en Mercadona no necesita leer cómo se llama en los otros dos. Si su
   súper no tiene un producto localizado, se dice y se le deja la pista de la
   etiqueta, que vale en cualquier tienda.
   ════════════════════════════════════════════════════════════════════════════ */

const CLAVE = 'enforma:super-de-la-compra';

function leerGuardado(): string | null {
  try { return window.localStorage.getItem(CLAVE); } catch { return null; }
}

type Props = {
  productos?: ProductoDeCompra[];
  className?: string;
};

export default function QueComprar({ productos, className = '' }: Props) {
  const lista = React.useMemo(() => productos ?? [], [productos]);
  const superes = React.useMemo(() => superesDe(lista), [lista]);
  const [guardado, setGuardado] = React.useState<string | null>(leerGuardado);
  if (lista.length === 0) return null;
  const elegido = superElegido(superes, guardado);

  const elegir = (s: string) => {
    setGuardado(s);
    try { window.localStorage.setItem(CLAVE, s); } catch { /* sin almacenamiento: vale para esta visita */ }
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {superes.length > 0 && (
        <div role="group" aria-label="Tu supermercado" className="flex flex-wrap gap-2">
          {superes.map(s => (
            <Chip key={s} selected={s === elegido} onClick={() => elegir(s)}>{s}</Chip>
          ))}
        </div>
      )}
      <ul className="space-y-2">
        {lista.map((p, i) => {
          const nombre = nombreEnSuper(p, elegido);
          return (
            <li key={i} className="rounded-control border border-hairline px-3 py-2">
              <p className="font-sans text-label text-ink">{nombre ?? p.producto}</p>
              {!nombre && elegido && (
                <p className="mt-1 font-sans text-caption text-ink-3">En {elegido} no lo tenemos localizado: guíate por la etiqueta.</p>
              )}
              {p.mirar && <p className="mt-1 font-sans text-caption text-ink-2 leading-relaxed">{p.mirar}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
