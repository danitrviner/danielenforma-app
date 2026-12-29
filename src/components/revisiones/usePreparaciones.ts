import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PreparacionRevision } from '../../types';
import { getPreparacionesDesde, guardarSoloTu, marcarWhatsappVisto } from '../../dbService';
import { desdeDeLasPreparaciones } from '../../utils/preparacionDeRevision';
import { useToast } from '../../hooks/useToast';

/* Las preparaciones de la semana (29-12-2026): UNA lectura para la lista (los
   avisos de vídeos y audios sin ver) y para la ficha (veredicto, WhatsApp…).
   Las dos cosas que se escriben desde la pantalla —«ya los he visto» y dar por
   hecho un asunto que solo decides tú— se pintan al momento y se deshacen si
   la escritura falla. */

export const clavePreparaciones = (desde: string) => ['preparacionesRevision', desde] as const;

export function usePreparaciones(hoy: string) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const desde = desdeDeLasPreparaciones(hoy);
  const clave = clavePreparaciones(desde);
  const { data: preparaciones = [] } = useQuery({ queryKey: clave, queryFn: () => getPreparacionesDesde(desde) });

  const cambiar = async (
    id: string,
    cambio: (p: PreparacionRevision) => PreparacionRevision,
    escribir: (nueva: PreparacionRevision) => Promise<void>,
  ) => {
    const previas = queryClient.getQueryData<PreparacionRevision[]>(clave) ?? [];
    const actual = previas.find(p => p.id === id);
    if (!actual) return;
    const nueva = cambio(actual);
    queryClient.setQueryData<PreparacionRevision[]>(clave, previas.map(p => (p.id === id ? nueva : p)));
    try {
      await escribir(nueva);
    } catch (err) {
      console.warn('No se ha podido guardar el cambio en la preparación:', err);
      queryClient.setQueryData<PreparacionRevision[]>(clave, previas);
      showToast('No se ha podido guardar. Prueba otra vez.');
    }
  };

  /** «Ya los he visto»: los vídeos y audios de su chat. */
  const whatsappVisto = (id: string) => {
    const ahora = new Date().toISOString();
    return cambiar(id, p => (p.whatsapp ? { ...p, whatsapp: { ...p.whatsapp, vistosEn: ahora } } : p), () => marcarWhatsappVisto(id, ahora));
  };

  /** Dar por hecho (o deshacer) un asunto de «solo lo decides tú». */
  const asuntoHecho = (id: string, titulo: string, hecho: boolean) => {
    const ahora = new Date().toISOString();
    return cambiar(
      id,
      p => ({
        ...p,
        soloTu: (p.soloTu ?? []).map(s => {
          if (s.titulo !== titulo) return s;
          const { hechoEn: _antes, ...resto } = s;
          return hecho ? { ...resto, hechoEn: ahora } : resto;
        }),
      }),
      nueva => guardarSoloTu(id, nueva.soloTu ?? []),
    );
  };

  return { preparaciones, whatsappVisto, asuntoHecho };
}
