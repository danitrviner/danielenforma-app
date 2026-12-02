import { describe, it, expect } from 'vitest';
import { CAPITULOS } from './index';

/* Lo que se puede comprobar del guion sin navegador. Que cada paso encuentre
   de verdad lo que señala se comprueba en `/dev/paseo?quieto=1` con
   `__paseoRecorrer()`: depende de lo que pinta la app. */

const pasos = CAPITULOS.flatMap(c => c.pasos.map(p => ({ capitulo: c.id, ...p })));

describe('guion del paseo', () => {
  it('los capítulos y los pasos no repiten id', () => {
    const capitulos = CAPITULOS.map(c => c.id);
    expect(new Set(capitulos).size).toBe(capitulos.length);
    for (const c of CAPITULOS) {
      const ids = c.pasos.map(p => p.id);
      expect(new Set(ids).size, `pasos repetidos en «${c.id}»`).toBe(ids.length);
    }
  });

  it('todo paso tiene título, texto y escena', () => {
    for (const p of pasos) {
      const donde = `${p.capitulo}/${p.id}`;
      expect(p.titulo.trim().length, donde).toBeGreaterThan(0);
      expect(p.texto.length, donde).toBeGreaterThan(0);
      expect(p.escena.trim().length, donde).toBeGreaterThan(0);
    }
  });

  it('ningún paso es tan largo que no quepa en la tarjeta de un móvil', () => {
    for (const p of pasos) {
      const largo = [p.titulo, ...p.texto, ...(p.puntos ?? []), p.consejo ?? ''].join(' ').length;
      expect(largo, `${p.capitulo}/${p.id}`).toBeLessThan(620);
    }
  });

  it('los objetivos están bien escritos', () => {
    for (const p of pasos) {
      for (const parte of (p.objetivo ?? '').split(/ \+ | \|\| /).filter(Boolean)) {
        const sin = parte.replace(/^hoja>/, '');
        expect(sin, `${p.capitulo}/${p.id}`).toMatch(/^(texto:|bloque:|css:|[[.#]|[a-z][a-z-]*$)/);
      }
    }
  });

  // En pantalla se dice «el asistente», nunca «IA» (norma de Dani).
  it('no se habla de «IA» al atleta', () => {
    for (const p of pasos) {
      const todo = [p.titulo, ...p.texto, ...(p.puntos ?? []), p.consejo ?? ''].join(' ');
      expect(todo, `${p.capitulo}/${p.id}`).not.toMatch(/\bIA\b|inteligencia artificial/i);
    }
  });

  it('los minutos de la portada cuadran con lo que hay que leer', () => {
    for (const c of CAPITULOS) {
      const palabras = c.pasos.flatMap(p => [p.titulo, ...p.texto, ...(p.puntos ?? []), p.consejo ?? '']).join(' ').split(/\s+/).length;
      // A unas 170 palabras por minuto, con margen para mirar la pantalla.
      const estimado = palabras / 170;
      expect(c.minutos, `«${c.id}»: ${Math.round(estimado * 10) / 10} min de lectura`).toBeGreaterThanOrEqual(Math.floor(estimado));
      expect(c.minutos, `«${c.id}»`).toBeLessThanOrEqual(Math.ceil(estimado * 2) + 1);
    }
  });
});
