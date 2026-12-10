import { describe, it, expect } from 'vitest';
import { cupoDeLaProximaComida, encajaEnCupo, esDeLaFranja } from '../../../utils/coleccionesRecetario';
import { resolveSlots } from '../../../utils/mealDistribution';
import { objetivoDeDieta } from '../../../utils/macrosLegado';
import { RECETARIO } from './comida';
import { DIETA } from './nutricion';

/* Lo que el atleta de ejemplo tiene que cumplir A CUALQUIER HORA. Hay pantallas
   que cambian con el reloj, y un paso del paseo que funciona a mediodía puede
   quedarse sin nada que señalar por la tarde (pasó el 02-12 a las 16:00 con
   «Encajan en tu…», que propone recetas para la próxima comida). */

describe('datos de ejemplo del paseo', () => {
  it('a cualquier hora hay recetas que encajan en la próxima comida', () => {
    for (let hora = 0; hora < 24; hora += 0.5) {
      const cupo = cupoDeLaProximaComida(DIETA.meals, objetivoDeDieta(DIETA), resolveSlots, hora);
      expect(cupo, `sin próxima comida a las ${hora}`).not.toBeNull();
      const encajan = RECETARIO.filter(r => encajaEnCupo(r, cupo!.cupo) && esDeLaFranja(r, cupo!.franja));
      expect(encajan.length, `${cupo!.titulo} (${hora} h)`).toBeGreaterThan(0);
    }
  });

  it('las recetas no repiten id', () => {
    const ids = RECETARIO.map(r => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
