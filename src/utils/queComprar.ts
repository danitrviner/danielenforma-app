// «Qué comprar» de una receta (28-12-2026).
//
// Las recetas de casi no cocinar se montan con productos del súper, y lo que
// el atleta necesita en el pasillo es el nombre que pone en el envase de SU
// supermercado y en qué fijarse si no lo encuentra. Antes iba como líneas al
// final de la preparación («Qué comprar · Pasta: … (Mercadona) · … (Lidl)»):
// tres súper mezclados en cada línea y metido entre los pasos de cocinar.
// Ahora es un apartado propio de la receta, y el atleta elige su súper.
import type { ProductoDeCompra } from '../types.js';

export const MAX_PRODUCTOS_DE_COMPRA = 12;

const texto = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/** Lee lo que llega por la tool. Devuelve la lista limpia o lo que hay que corregir. */
export function leerQueComprar(entrada: unknown): { ok: true; productos: ProductoDeCompra[] } | { ok: false; issues: string[] } {
  if (!Array.isArray(entrada)) return { ok: false, issues: ['«que_comprar» es una lista: [{ producto, marcas: [{ super, nombre }], mirar }].'] };
  if (entrada.length > MAX_PRODUCTOS_DE_COMPRA) return { ok: false, issues: [`«que_comprar» admite hasta ${MAX_PRODUCTOS_DE_COMPRA} productos.`] };
  const issues: string[] = [];
  const productos: ProductoDeCompra[] = [];
  entrada.forEach((crudo, n) => {
    const c = (crudo ?? {}) as { producto?: unknown; marcas?: unknown; mirar?: unknown };
    const producto = texto(c.producto, 60);
    if (!producto) { issues.push(`que_comprar[${n}]: falta «producto» (qué es, en corto: «Pasta»).`); return; }
    const marcas: ProductoDeCompra['marcas'] = [];
    const vistos = new Set<string>();
    for (const m of Array.isArray(c.marcas) ? c.marcas : []) {
      const superm = texto((m as { super?: unknown })?.super, 30);
      const nombre = texto((m as { nombre?: unknown })?.nombre, 120);
      if (!superm || !nombre) { issues.push(`que_comprar[${n}] («${producto}»): cada marca lleva «super» y «nombre».`); continue; }
      if (vistos.has(superm.toLowerCase())) { issues.push(`que_comprar[${n}] («${producto}»): «${superm}» está dos veces.`); continue; }
      vistos.add(superm.toLowerCase());
      marcas.push({ super: superm, nombre });
    }
    const mirar = texto(c.mirar, 240);
    if (marcas.length === 0 && !mirar) { issues.push(`que_comprar[${n}] («${producto}»): hace falta al menos una marca o «mirar».`); return; }
    productos.push({ producto, marcas, ...(mirar ? { mirar } : {}) });
  });
  return issues.length ? { ok: false, issues } : { ok: true, productos };
}

/** Los supermercados que aparecen, en el orden en que salen por primera vez. */
export function superesDe(productos: ProductoDeCompra[]): string[] {
  const vistos = new Map<string, string>();
  for (const p of productos) for (const m of p.marcas) if (!vistos.has(m.super.toLowerCase())) vistos.set(m.super.toLowerCase(), m.super);
  return [...vistos.values()];
}

/** El súper que se enseña: el que eligió la última vez si esta receta lo tiene; si no, el primero. */
export function superElegido(superes: string[], guardado: string | null | undefined): string | null {
  if (superes.length === 0) return null;
  const g = (guardado ?? '').toLowerCase();
  return superes.find(s => s.toLowerCase() === g) ?? superes[0];
}

/** Cómo se llama el producto en ese súper, o null si no lo tenemos localizado allí. */
export function nombreEnSuper(p: ProductoDeCompra, superm: string | null): string | null {
  if (!superm) return null;
  return p.marcas.find(m => m.super.toLowerCase() === superm.toLowerCase())?.nombre ?? null;
}

/** Una línea por producto, para leerlo sin pantalla (la ficha que ve el asistente). */
export function lineasDeCompra(productos: ProductoDeCompra[]): string[] {
  return productos.map(p => {
    const marcas = p.marcas.map(m => `${m.nombre} (${m.super})`).join(' · ');
    return `${p.producto}: ${[marcas, p.mirar].filter(Boolean).join('. ')}`;
  });
}
