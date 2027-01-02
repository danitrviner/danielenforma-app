import React, { useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PlanEnEsperaScreen from './PlanEnEsperaScreen';
import { FIXTURE_PRIMERA_SEMANA } from './PrimeraSemanaDevHarness';

/* Banco de pruebas de las preguntas frecuentes (02-12) — `/dev/preguntas`:
   la sala de espera REAL (PlanEnEsperaScreen, la misma pantalla que ve el
   atleta al acabar el onboarding) con datos de mentira. Se recorre igual que
   en la app: botón «Leer preguntas frecuentes» → página → «Volver».
   `?vistos=2` entra ya en la sala de espera, con dos vídeos de Primeros pasos vistos. */

const q = new URLSearchParams(window.location.search);
const PERFIL = q.has('vistos') ? { ...FIXTURE_PRIMERA_SEMANA.esperando, avisosVistos: { bienvenida_preguntas: 1 } } : FIXTURE_PRIMERA_SEMANA.esperando;

export default function PreguntasDevHarness() {
  const client = useMemo(() => {
    const c = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    FIXTURE_PRIMERA_SEMANA.sembrar(c, Number(q.get('vistos') ?? 0));
    return c;
  }, []);
  return (
    <QueryClientProvider client={client}>
      <PlanEnEsperaScreen profile={PERFIL} checkins={[]} onLogOut={() => undefined} />
    </QueryClientProvider>
  );
}
