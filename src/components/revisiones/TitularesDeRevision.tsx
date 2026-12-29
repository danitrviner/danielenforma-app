import React from 'react';
import type { Titular, TonoTitular } from '../../utils/titularesRevision';
import { Badge, Icon } from '../ui';

/* Los titulares del motor, arriba (29-12-2026). Antes estaban en la sección 18
   de Cliente › Revisión, plegada. Cada uno dice si tiene versión para el
   atleta («se le dice») o es criterio tuyo («solo tú»): el borrador de la
   respuesta solo usa los primeros. */

const ICONO: Record<TonoTitular, { icono: string; clase: string }> = {
  alarma: { icono: 'error', clase: 'text-danger' },
  bien: { icono: 'trending_up', clase: 'text-success' },
  neutro: { icono: 'remove', clase: 'text-ink-3' },
};

/** Los que tienen versión para el atleta. Al presentar solo salen estos. */
export const titularesParaElAtleta = (titulares: Titular[]): Titular[] => titulares.filter(t => !!t.paraCliente);

export default function TitularesDeRevision({ titulares, paraAtleta = false }: {
  titulares: Titular[];
  /** Al presentar (la pantalla se graba): solo los que se le dicen, con SU
   *  texto y sin las marcas de «se le dice» / «solo tú», que son tuyas. */
  paraAtleta?: boolean;
}) {
  if (paraAtleta) {
    return (
      <ul className="m-0 p-0 list-none space-y-2.5">
        {titularesParaElAtleta(titulares).map(t => (
          <li key={t.id} className="flex items-start gap-2">
            <Icon name={ICONO[t.tono].icono} size="s" className={`${ICONO[t.tono].clase} mt-0.5 shrink-0`} />
            <span className="min-w-0 flex-1 font-sans text-body-s text-ink leading-relaxed text-pretty">{t.paraCliente}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (titulares.length === 0) {
    return <p className="font-sans text-body-s text-ink-3">No hay datos suficientes en esta ventana para sacar un titular.</p>;
  }
  return (
    <ul className="m-0 p-0 list-none space-y-2.5">
      {titulares.map(t => (
        <li key={t.id} className="flex items-start gap-2">
          <Icon name={ICONO[t.tono].icono} size="s" className={`${ICONO[t.tono].clase} mt-0.5 shrink-0`} />
          <span className="min-w-0 flex-1 font-sans text-body-s text-ink leading-relaxed text-pretty">{t.texto}</span>
          {t.paraCliente ? <Badge tone="success">Se le dice</Badge> : <Badge tone="neutral">Solo tú</Badge>}
        </li>
      ))}
    </ul>
  );
}
