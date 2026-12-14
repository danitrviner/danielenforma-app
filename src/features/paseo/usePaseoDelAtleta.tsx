import React, { Suspense, useEffect, useRef, useState } from 'react';
import type { UserProfile } from '../../types';
import { updateUserProfile } from '../../dbService';
import { pantallaDiferida } from '../../utils/pantallaDiferida';

/* El paseo, enchufado a un atleta de verdad: qué capítulos lleva vistos y
   dónde se guarda que los ha visto (`user_profiles.paseo`).

   Lo usan la sala de espera y la ruta `/paseo`. Mientras `paseo` no es null,
   quien llama pinta SOLO eso: el paseo sustituye a la pantalla, no se pone
   encima (PaseoPorLaApp.tsx explica por qué).

   El progreso se guarda al cerrar, y no antes: mientras el paseo está abierto
   todas las escrituras están frenadas (firebase.ts › entrarEnModoPaseo), la
   suya incluida. El efecto de abajo corre cuando el paseo ya se ha desmontado
   y el freno está quitado. */

// Con recarga si el trozo ya no existe tras un despliegue (pantallaDiferida.ts).
const Paseo = pantallaDiferida('Paseo', () => import('./Paseo'));

type PerfilDelPaseo = Pick<UserProfile, 'userId' | 'paseo'>;

export function usePaseoDelAtleta(
  profile: PerfilDelPaseo,
  /** Para que quien guarda el perfil en memoria lo vea sin recargar. */
  onProfileChanged?: (cambios: Partial<UserProfile>) => void,
  /** Ya abierto al montar (la ruta `/paseo`). */
  abiertoAlMontar = false,
) {
  const [abierto, setAbierto] = useState(abiertoAlMontar);
  const [vistos, setVistos] = useState<string[]>(() => profile.paseo?.capitulos ?? []);
  const [terminado, setTerminado] = useState(() => !!profile.paseo?.terminadoEn);
  const porGuardar = useRef<{ capitulos: string[]; todos: boolean } | null>(null);
  const aviso = useRef(onProfileChanged);
  aviso.current = onProfileChanged;

  useEffect(() => {
    if (abierto || !porGuardar.current) return;
    const { capitulos, todos } = porGuardar.current;
    porGuardar.current = null;
    const paseo = {
      capitulos,
      ...(todos ? { terminadoEn: profile.paseo?.terminadoEn ?? new Date().toISOString() } : {}),
    };
    aviso.current?.({ paseo });
    if (!profile.userId) return;
    updateUserProfile(profile.userId, { paseo }).catch(err => console.warn('No se pudo guardar el progreso del paseo:', err));
    // Solo al cerrarse: el perfil es el del momento del cierre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const paseo = abierto ? (
    <Suspense fallback={<div className="min-h-screen bg-bg" />}>
      <Paseo
        vistos={vistos}
        onSalir={(capitulos, todos) => {
          if (capitulos.length !== vistos.length) porGuardar.current = { capitulos, todos };
          setVistos(capitulos);
          if (todos) setTerminado(true);
          setAbierto(false);
        }}
      />
    </Suspense>
  ) : null;

  /** `sin-empezar`, `a-medias` o `terminado`: para el texto de quien lo abre. */
  const estado = terminado ? 'terminado' as const : vistos.length > 0 ? 'a-medias' as const : 'sin-empezar' as const;
  return { paseo, abierto, abrir: () => setAbierto(true), estado };
}
