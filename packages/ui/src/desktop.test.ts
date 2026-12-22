import { expect, it } from 'vitest';
import { atalhoDasAbas } from './desktop';

const t = (key: string, mais = {}) => ({ key, ctrlKey: true, shiftKey: false, altKey: false, metaKey: false, ...mais });
it('os atalhos das abas são os do navegador', () => {
  const ids = [4, 7, 9];
  expect(atalhoDasAbas(t('Tab'), ids, 9)).toEqual({ acao: 'abrir', id: 4 });
  expect(atalhoDasAbas(t('Tab', { shiftKey: true }), ids, 4)).toEqual({ acao: 'abrir', id: 9 });
  expect(atalhoDasAbas(t('2'), ids, 4)).toEqual({ acao: 'abrir', id: 7 });
  expect(atalhoDasAbas(t('9'), ids, 4)).toEqual({ acao: 'abrir', id: 9 });
  expect(atalhoDasAbas(t('w'), ids, 7)).toEqual({ acao: 'fechar', id: 7 });
});
it('no Início (que não tem aba) o Ctrl+W não fecha nada e o Ctrl+Tab vai à primeira', () => {
  expect(atalhoDasAbas(t('w'), [4], 1)).toBeNull();
  expect(atalhoDasAbas(t('Tab'), [4], 1)).toEqual({ acao: 'abrir', id: 4 });
  expect(atalhoDasAbas(t('5'), [4], 1)).toBeNull();
  expect(atalhoDasAbas(t('1', { ctrlKey: false }), [4], 1)).toBeNull();
});
