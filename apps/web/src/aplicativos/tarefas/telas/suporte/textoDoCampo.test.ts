import { expect, it, vi } from 'vitest';
import { criarTextoDoCampo } from './textoDoCampo';

it('guarda o texto do campo e avisa só quando ele muda', () => {
  const campo = criarTextoDoCampo(), ouvir = vi.fn();
  const largar = campo.assinar(ouvir);
  campo.por('oi');
  campo.por('oi');
  expect(campo.ler()).toBe('oi');
  expect(ouvir).toHaveBeenCalledTimes(1);
  largar();
  campo.por('');
  expect(ouvir).toHaveBeenCalledTimes(1);
});

it('o texto que não foi só volta se a pessoa não começou outro', () => {
  const campo = criarTextoDoCampo();
  campo.por(x => x || 'não foi');
  expect(campo.ler()).toBe('não foi');
  campo.por('outro');
  campo.por(x => x || 'não foi');
  expect(campo.ler()).toBe('outro');
});
