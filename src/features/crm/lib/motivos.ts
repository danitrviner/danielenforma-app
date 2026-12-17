import type { MotivoBaja } from '../types';

// Los seis motivos de baja (decididos con Dani), en el orden en que se enseñan.
export const MOTIVOS: { id: MotivoBaja; label: string; corto: string }[] = [
  { id: 'precio',                label: 'Precio',             corto: 'Precio' },
  { id: 'resultados',            label: 'No veía resultados', corto: 'Resultados' },
  { id: 'tiempo_disponibilidad', label: 'Falta de tiempo',    corto: 'Tiempo' },
  { id: 'insatisfaccion',        label: 'Insatisfacción',     corto: 'Insatisfacción' },
  { id: 'lesion_salud',          label: 'Lesión o salud',     corto: 'Lesión' },
  { id: 'otro',                  label: 'Otro',               corto: 'Otro' },
];
