// Un cliente puede tener su dinero colgando de DOS ids: el del contacto (lo que
// se apuntó antes de que tuviera cuenta) y el de su perfil (el que usa la ficha
// desde que se registró). `useClientes` fusiona las dos fichas en una, pero
// los servicios y cobros conservan el `clientId` con el que se escribieron.
//
// Filtrar solo por `cliente.id` dejaba invisible lo apuntado al contacto: a
// Roberto le desapareció su semestral de la ficha y se le volvió a crear (dos
// «alta semestral 750 €», 17-12-2026). Aquí está la única forma de preguntar
// «¿esto es de este cliente?».

export interface ConClaves { id: string; contactoId?: string }

/** Todos los `clientId` con los que se puede haber escrito algo de este cliente. */
export function clavesDe(cliente: ConClaves): string[] {
  return cliente.contactoId && cliente.contactoId !== cliente.id
    ? [cliente.id, cliente.contactoId]
    : [cliente.id];
}

/** Cualquier clave (id o contactoId) → id del cliente fusionado. */
export function indiceDeClaves(clientes: ConClaves[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const c of clientes) for (const k of clavesDe(c)) m.set(k, c.id);
  return m;
}

/**
 * Agrupa por cliente FUSIONADO. Sin índice (o con una clave que no está en él)
 * cae al `clientId` tal cual, que es lo que se hacía antes.
 */
export function agruparPorCliente<T extends { clientId: string }>(
  items: T[],
  indice?: Map<string, string>,
): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const id = indice?.get(it.clientId) ?? it.clientId;
    const lista = m.get(id);
    if (lista) lista.push(it); else m.set(id, [it]);
  }
  return m;
}
