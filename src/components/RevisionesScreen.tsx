import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { WeightCheckIn } from '../types';
import RevisionesSemana from './revisiones/RevisionesSemana';

/* Menú Revisiones del coach (29-12-2026): `/reviews` es la lista de la semana
   y `/reviews/:athleteId` la ficha de un cliente. El cliente abierto vive en
   la URL para que el botón de atrás del navegador vuelva a la lista y para
   poder enlazar una revisión concreta. La bandeja de respuestas sueltas de
   antes sigue en `/reviews/bandeja`. */

interface Props {
  checkins: WeightCheckIn[];
  coachId: string;
}

export default function RevisionesScreen({ checkins, coachId }: Props) {
  const navigate = useNavigate();
  const { athleteId } = useParams<{ athleteId?: string }>();
  return (
    <RevisionesSemana
      coachId={coachId}
      checkins={checkins}
      seleccion={athleteId ?? null}
      onSeleccionar={email => navigate(email ? `/reviews/${encodeURIComponent(email)}` : '/reviews')}
      onIrAlCliente={(email, tab) => navigate(`/clients/${encodeURIComponent(email)}${tab ? `/${tab}` : ''}`)}
      onAbrirBandeja={() => navigate('/reviews/bandeja')}
    />
  );
}
