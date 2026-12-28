import { expect, it } from 'vitest';
import { fraseDoConferido } from './useSiegDaEtapa';

it('diz o que o SIEG trouxe depois de o .zip sair do Drive', () => {
  expect(fraseDoConferido({ notas: 0, canceladas: 1 })).toBe('O SIEG trouxe depois 1 cancelada: baixe de novo');
  expect(fraseDoConferido({ notas: 2, canceladas: 3 })).toBe('O SIEG trouxe depois 2 notas novas e 3 canceladas: baixe de novo');
  expect(fraseDoConferido({ notas: 0, canceladas: 0 })).toBe('');
});
