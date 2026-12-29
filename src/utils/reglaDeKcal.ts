/* La regla de Dani para tocar las kcal de una dieta que ya lleva (29-12-2026):
   solo con al menos el 70 % de adherencia en las dos últimas semanas, en pasos
   de 50 y nunca más de 400 de golpe.

   Aparte del validador a propósito: la pantalla de Revisiones también enseña
   el 70 %, y no tiene por qué arrastrar el validador entero (y con él el banco
   de alimentos) para leer un número.

   `holgura`: el objetivo va en gramos, así que un paso «de 50» sale de 48 o de
   52. Por debajo de ella no es un cambio de calorías. `diasParaFiarse`: con
   menos días registrados que estos, la adherencia se da con aviso. */
export const CAMBIO_KCAL = { adherenciaMinPct: 70, paso: 50, maximo: 400, holgura: 12, diasParaFiarse: 7 } as const;
