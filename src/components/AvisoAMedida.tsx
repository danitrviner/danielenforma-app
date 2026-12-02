import React from 'react';
import { Icon, Button } from './ui';

/* Menú ya hecho con comidas de fuera de lo «A medida» (02-12-2026).

   Dani cerró el desayuno de David a sus recetas, entró al menú publicado para
   retocarlo y le salían desayunos que no eran de la lista: el menú era de antes.
   Lo nuevo solo entra al generar o regenerar, así que al abrir el menú se
   pregunta si se cambian. Versión A de las tres que se enseñaron (Dani, 02-12). */

interface Props {
  /** «3 desayunos y 1 cena». */
  texto: string;
  /** Cuántas comidas son (para el singular/plural). */
  cuantas: number;
  cambiando: boolean;
  onCambiar: () => void;
  onDejar: () => void;
}

export default function AvisoAMedida({ texto, cuantas, cambiando, onCambiar, onDejar }: Props) {
  const una = cuantas === 1;
  return (
    <div role="status" className="rounded-surface border border-accent/25 bg-surface p-4 space-y-3">
      <div className="flex items-start gap-3">
        <span className="flex-shrink-0 w-8 h-8 rounded-control bg-accent/10 flex items-center justify-center">
          <Icon name="tune" size="s" className="text-accent-ink" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="font-sans font-bold text-body-s text-ink">{texto} {una ? 'no es' : 'no son'} de su lista «A medida»</p>
          <p className="font-sans text-label text-ink-2">
            Este menú se hizo antes de cerrar esa comida. ¿{una ? 'La cambio' : 'Las cambio'} por recetas de la lista? El resto del día se vuelve a cuadrar.
          </p>
        </div>
      </div>
      <div className="flex gap-2 pl-11">
        <Button size="s" variant="primary" icon="swap_horiz" onClick={onCambiar} loading={cambiando}>{una ? 'Cambiarla' : 'Cambiarlas'}</Button>
        <Button size="s" variant="secondary" onClick={onDejar} disabled={cambiando}>Dejar como {una ? 'está' : 'están'}</Button>
      </div>
    </div>
  );
}
