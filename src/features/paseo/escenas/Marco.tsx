import React from 'react';
import { MemoryRouter, UNSAFE_LocationContext } from 'react-router-dom';
import { AtlasLogo, Avatar, Icon, Wordmark } from '../../../components/ui';
import { PERFIL } from '../datos/atleta';

/* El marco de una escena del paseo: lo que en la app pone App.tsx alrededor de
   cada pantalla (la cabecera y la barra de pestañas), calcado para que lo que
   se enseña se parezca a lo que el atleta va a tener en la mano.

   La barra de abajo es de ejemplo —la de verdad vive dentro de App.tsx, pegada
   a la navegación— y por eso es de las pocas cosas del paseo que se señalan
   con `data-paseo` en vez de por su texto.

   Cada escena lleva su propio enrutador en memoria: las pantallas leen la
   pestaña de la URL (`?tab=revision`) y navegan al tocar, y nada de eso debe
   mover la dirección real del navegador. */

export type PestanaPaseo = 'home' | 'training' | 'nutrition' | 'profile';

const PESTANAS: { id: PestanaPaseo; etiqueta: string; icono: string; paseo: string }[] = [
  { id: 'home', etiqueta: 'Hoy', icono: 'bolt', paseo: 'nav-hoy' },
  { id: 'training', etiqueta: 'Rutinas', icono: 'fitness_center', paseo: 'nav-rutinas' },
  { id: 'nutrition', etiqueta: 'Nutri.', icono: 'restaurant', paseo: 'nav-nutricion' },
  { id: 'profile', etiqueta: 'Perfil', icono: 'person', paseo: 'nav-perfil' },
];

function Pestana({ p, activa }: { p: typeof PESTANAS[number]; activa: boolean }) {
  return (
    <div data-paseo={p.paseo} className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1">
      <span className={`relative flex ${activa ? '-translate-y-px text-accent-ink' : 'text-ink-2'}`}>
        <Icon name={p.icono} size="l" filled={activa} />
      </span>
      <span className={`w-full truncate text-center font-sans text-caption font-bold uppercase leading-none ${activa ? 'text-accent-ink' : 'text-ink-2'}`}>
        {p.etiqueta}
      </span>
      <span aria-hidden className={`h-1 w-1 rounded-full bg-accent ${activa ? '' : 'opacity-0'}`} />
    </div>
  );
}

/** Aísla del enrutador de la app: dentro se puede montar otro. */
export function RutaAislada({ ruta, children }: { ruta: string; children: React.ReactNode }) {
  return (
    <UNSAFE_LocationContext.Provider value={null as never}>
      <MemoryRouter initialEntries={[ruta]}>{children}</MemoryRouter>
    </UNSAFE_LocationContext.Provider>
  );
}

interface Props {
  /** Pestaña encendida en la barra de abajo. */
  activa: PestanaPaseo;
  /** Dirección que ve la pantalla (por si lee `?tab=`). */
  ruta?: string;
  children: React.ReactNode;
}

export default function Marco({ activa, ruta = '/', children }: Props) {
  return (
    <RutaAislada ruta={ruta}>
      <header className="sticky top-0 z-[var(--z-header)] flex h-[var(--header-h)] w-full items-center justify-between border-b border-hairline bg-bg px-4 pt-[var(--safe-top)] shadow-e1">
        <div className="flex items-center gap-2 text-accent-ink">
          <AtlasLogo alt="" className="h-6 w-6 object-contain" />
          <Wordmark />
        </div>
        <div className="flex items-center gap-3">
          <span data-paseo="campana" className="flex h-8 w-8 items-center justify-center text-ink-2">
            <Icon name="notifications" size="m" />
          </span>
          <div className="h-6 w-6 overflow-hidden rounded-full border border-accent/40">
            <Avatar src={PERFIL.avatarUrl} name={PERFIL.displayName} alt="" className="h-full w-full object-cover" />
          </div>
        </div>
      </header>

      <main data-paseo-raiz className="mx-auto w-full max-w-7xl overflow-x-clip p-4">
        {children}
      </main>

      <nav
        data-paseo="nav"
        className="fixed bottom-0 left-1/2 z-[var(--z-nav)] flex w-full max-w-lg -translate-x-1/2 select-none items-stretch gap-1 border-t border-hairline bg-surface/95 px-2 py-4 shadow-e1 backdrop-blur-md dark:bg-bg/92"
        style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom, 20px))' }}
      >
        <Pestana p={PESTANAS[0]} activa={activa === 'home'} />
        <Pestana p={PESTANAS[1]} activa={activa === 'training'} />
        <div className="relative flex min-w-0 flex-1 items-start justify-center">
          <span data-paseo="nav-mas" className="-mt-7 flex h-14 w-14 items-center justify-center rounded-surface border-[3px] border-surface bg-veil text-on-veil-accent shadow-e2 dark:border-bg">
            <Icon name="add" size="xl" />
          </span>
        </div>
        <Pestana p={PESTANAS[2]} activa={activa === 'nutrition'} />
        <Pestana p={PESTANAS[3]} activa={activa === 'profile'} />
      </nav>
    </RutaAislada>
  );
}
