import React from 'react';
import PaseoPorLaApp from './PaseoPorLaApp';
import { CAPITULOS } from './capitulos';
import { ESCENAS } from './escenas';
import { sembrar } from './datos/sembrar';
import { limpiarRastroDelPaseo } from './datos/atleta';
import { RECETARIO } from './datos/comida';
import { usarRecetarioDeEjemplo } from '../../db/recipes';

/* El paseo, ya con sus capítulos, sus escenas y su atleta de ejemplo. Es lo
   que cargan la sala de espera y Ajustes (a trozos: `lazy`). */

const prepararRecetario = () => usarRecetarioDeEjemplo(RECETARIO);

interface Props {
  vistos?: string[];
  empezarEn?: string;
  /** Al cerrar: los capítulos terminados y si ya son todos. */
  onSalir: (vistos: string[], todos: boolean) => void;
  onSinObjetivo?: (pasoId: string) => void;
}

export default function Paseo({ vistos, empezarEn, onSalir, onSinObjetivo }: Props) {
  return (
    <PaseoPorLaApp
      capitulos={CAPITULOS}
      escenas={ESCENAS}
      sembrar={sembrar}
      limpiar={limpiarRastroDelPaseo}
      preparar={prepararRecetario}
      vistos={vistos}
      empezarEn={empezarEn}
      onSalir={v => onSalir(v, CAPITULOS.every(c => v.includes(c.id)))}
      onSinObjetivo={onSinObjetivo}
    />
  );
}
