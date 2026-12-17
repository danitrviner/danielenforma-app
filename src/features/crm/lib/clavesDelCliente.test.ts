import { describe, it, expect } from 'vitest';
import { clavesDe, indiceDeClaves, agruparPorCliente } from './clavesDelCliente';

describe('clavesDelCliente', () => {
  it('un cliente fusionado tiene su id y el de su contacto', () => {
    expect(clavesDe({ id: 'uid', contactoId: 'ct' })).toEqual(['uid', 'ct']);
    expect(clavesDe({ id: 'ct', contactoId: 'ct' })).toEqual(['ct']);
    expect(clavesDe({ id: 'uid' })).toEqual(['uid']);
  });

  it('lo apuntado al contacto antes de registrarse cuenta como del cliente (caso Roberto)', () => {
    const indice = indiceDeClaves([{ id: 'uid', contactoId: 'ct' }, { id: 'otro' }]);
    const grupos = agruparPorCliente(
      [{ clientId: 'ct', n: 1 }, { clientId: 'uid', n: 2 }, { clientId: 'otro', n: 3 }, { clientId: 'borrado', n: 4 }],
      indice,
    );
    expect(grupos.get('uid')?.map(x => x.n)).toEqual([1, 2]);
    expect(grupos.get('otro')?.map(x => x.n)).toEqual([3]);
    expect(grupos.get('borrado')?.map(x => x.n)).toEqual([4]);
    expect(grupos.has('ct')).toBe(false);
  });
});
