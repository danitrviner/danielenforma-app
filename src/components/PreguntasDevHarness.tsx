import React, { useMemo } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PlanEnEsperaScreen from './PlanEnEsperaScreen';
import { FIXTURE_PRIMERA_SEMANA } from './PrimeraSemanaDevHarness';

/* Banco de pruebas de las preguntas frecuentes (02-12) — `/dev/preguntas`:
   la sala de espera REAL (PlanEnEsperaScreen, la misma pantalla que ve el
   atleta al acabar el onboarding) con datos de mentira. Se recorre igual que
   en la app: botón «Leer preguntas frecuentes» → página → «Volver». */

export default function PreguntasDevHarness() {
  const client = useMemo(() => {
    const c = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    FIXTURE_PRIMERA_SEMANA.sembrar(c);
    return c;
  }, []);
  return (
    <QueryClientProvider client={client}>
      <PlanEnEsperaScreen profile={FIXTURE_PRIMERA_SEMANA.esperando} checkins={[]} onLogOut={() => undefined} />
    </QueryClientProvider>
  );
}
