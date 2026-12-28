// @vitest-environment jsdom
// A dica do campo da lista: a inteira só onde o campo não encolhe.
import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { agir, montarPeca, prepararTeste } from '../testes/ajuda';
import { BarraDoArquivo } from './BarraDoArquivo';

vi.mock('../../../../dados/repo', async () => (await import('../testes/mocks')).mockDoRepo());
vi.mock('../../../../dados/fonte', async () => (await import('../testes/mocks')).mockDaFonte());
vi.mock('../../../../casca/operador', async () => (await import('../testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('../testes/mocks')).mockDaUi(original));

beforeEach(() => { prepararTeste(); });

const lista = () => montarPeca(vm => <BarraDoArquivo vm={vm} />, { endereco: '?ver=lista' });
const dica = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Filtrar as caixas por texto' }).placeholder;

it('com um filtro escolhido a dica encurta', async () => {
  const { vm } = lista();
  expect(dica()).toBe('Código, nome, lugar ou observação');
  await agir(() => { vm().mudarFiltro({ anos: [2026] }); });
  expect(dica()).toBe('Código, nome ou lugar');
});

it('na janela até 1279 px ela já é a curta', () => {
  prepararTeste({ largura: 1024 });
  lista();
  expect(dica()).toBe('Código, nome ou lugar');
});

it('fora da sala há um Voltar, que leva às prateleiras; na sala não', async () => {
  const { vm } = lista();
  await agir(() => { screen.getByRole('button', { name: 'Voltar' }).click(); });
  expect(vm().vista).toBe('prateleiras');
  expect(screen.queryByRole('button', { name: 'Voltar' })).toBeNull();
});
