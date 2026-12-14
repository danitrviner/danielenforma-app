import React, { useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { OnboardingMeal } from '../types';
import type { ResultadoDelRepaso } from '../utils/repasoDeRecetas';
import RepasoDelAlta, { claveDelRepasoDelAlta } from './nutrition/repaso/RepasoDelAlta';
import { borrarBorradorDelRepaso } from './nutrition/repaso/RepasoDeRecetas';

/* ═══════════════════════════════════════════════════════════════════════════
   Banco de pruebas del repaso de recetas — ruta `/dev/repaso`, solo en
   desarrollo. Es el componente de verdad (el del paso 18 del alta) con el
   recetario real; no guarda nada: al terminar enseña lo que se guardaría.

   `?comidas=3,5` cambia las comidas del atleta de mentira (franjas 1–5).
   ═══════════════════════════════════════════════════════════════════════════ */

const EMAIL = 'dev.repaso@example.com';
const NOMBRES: Record<number, string> = { 1: 'Desayuno', 2: 'Media mañana', 3: 'Comida', 4: 'Merienda', 5: 'Cena' };
const franjas = (new URLSearchParams(window.location.search).get('comidas') ?? '1,3,4,5').split(',').map(Number).filter(n => NOMBRES[n]);
const MEALS: OnboardingMeal[] = franjas.map(f => ({ intakeType: f, name: NOMBRES[f], needsTupper: false }));
const LIKED = ['Pollo', 'Arroz', 'Huevo', 'Plátano', 'Fresa'];
const DISLIKED = ['Atún', 'Champiñón', 'Kiwi'];
const NADA: string[] = [];
const SALUD: number[] = [];

export default function RepasoDevHarness() {
  const qc = useMemo(() => new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } }), []);
  const [resultado, setResultado] = useState<ResultadoDelRepaso | null>(null);
  const [vuelta, setVuelta] = useState(0);
  return (
    <QueryClientProvider client={qc}>
      <div className="mx-auto min-h-screen max-w-lg space-y-4 bg-bg px-6 py-4 text-ink">
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-caption text-ink-3 uppercase tracking-widest">/dev/repaso — recetario real · no guarda</p>
          <button
            type="button" className="font-sans text-caption text-info"
            onClick={() => { borrarBorradorDelRepaso(claveDelRepasoDelAlta(EMAIL)); setResultado(null); setVuelta(v => v + 1); }}
          >Empezar de cero</button>
        </div>
        {resultado ? (
          <pre data-testid="resultado" className="whitespace-pre-wrap break-words rounded-control border border-hairline bg-surface p-3 font-mono text-caption text-ink-2">{JSON.stringify(resultado, null, 2)}</pre>
        ) : (
          <React.Fragment key={vuelta}>
            <RepasoDelAlta
              email={EMAIL}
              meals={MEALS}
              allergies={NADA}
              healthConditions={SALUD}
              dietType="omnivoro"
              cookingMaxTime={45}
              liked={LIKED}
              disliked={DISLIKED}
              preferredDishTypes={NADA}
              excludedDishTypes={NADA}
              quiereRapidas={false}
              onAtras={() => {}}
              onAplazar={() => {}}
              onHecho={setResultado}
            />
          </React.Fragment>
        )}
      </div>
    </QueryClientProvider>
  );
}
