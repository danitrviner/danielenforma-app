import type { CapituloPaseo } from '../tipos';
import { INICIO } from './inicio';
import { ENTRENAMIENTO } from './entrenamiento';
import { NUTRICION } from './nutricion';
import { REVISION } from './revision';
import { PERFIL_CAP } from './perfil';
import { SEMANA } from './semana';

/* Los capítulos del paseo, en el orden en que se recorren. Para añadir un paso
   basta con escribirlo en su capítulo; `/dev/paseo?quieto=1` y
   `__paseoRecorrer()` dicen si encuentra lo que señala. */
export const CAPITULOS: CapituloPaseo[] = [INICIO, ENTRENAMIENTO, NUTRICION, REVISION, PERFIL_CAP, SEMANA];
