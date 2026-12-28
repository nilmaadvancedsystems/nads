// @vitest-environment jsdom
// A resposta da busca, sobre os dados fixos: o que cada linha diz e o que o botão dela faz.
import { arquivoFisico as af } from '@nads/core';
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { agir, caixaGravada, clicar, estado, montarPeca, prepararTeste } from '../testes/ajuda';
import { RespostaDaBusca } from './RespostaDaBusca';

vi.mock('../../../../dados/repo', async () => (await import('../testes/mocks')).mockDoRepo());
vi.mock('../../../../dados/fonte', async () => (await import('../testes/mocks')).mockDaFonte());
vi.mock('../../../../casca/operador', async () => (await import('../testes/mocks')).mockDoOperador());
vi.mock('@nads/ui', async original => (await import('../testes/mocks')).mockDaUi(original));

beforeEach(() => { prepararTeste(); });

const buscar = (texto: string) => montarPeca(vm => <RespostaDaBusca vm={vm} />, { endereco: '?q=' + encodeURIComponent(texto) });
const linhas = () => [...document.querySelectorAll<HTMLElement>('.afn-resposta')];
/** o que se lê na linha, pedaço por pedaço, sem os botões da direita */
const lido = (li: HTMLElement) => ['ano', 'onde', 'como'].map(p => li.querySelector('.afn-resposta-' + p)?.textContent ?? '');
const botoes = (li: HTMLElement) => within(li).getAllByRole('button').map(b => b.textContent);
const botao = (nome: string | RegExp, onde: HTMLElement = document.body) => within(onde).getByRole('button', { name: nome });

const P1F1 = 'Prateleira 1 · Fileira 1';

it('uma empresa: o nome uma vez, sem tabela, e cada caixa com o ano, o lugar e os meses', () => {
  buscar('27');
  expect(screen.getAllByRole('heading').map(h => h.textContent)).toEqual(['27 BETA SERVICOS LTDA']);
  expect(screen.queryByRole('table')).toBeNull();
  expect(linhas().map(lido)).toEqual([['2026', P1F1, 'jan–set'], ['2025', 'Prateleira 3 · Fileira 2', 'jan–dez']]);
  expect(screen.getByRole('status').textContent).toBe('27 BETA SERVICOS LTDA: 2026, ' + P1F1 + ', 9 envelopes, jan–set. E mais 1 resposta');
});

it('o nome que serve a várias: um grupo por empresa', () => {
  buscar('exemplo');
  expect(screen.getAllByRole('heading').map(h => h.textContent)).toEqual(['901 EXEMPLO COMERCIO DE ALIMENTOS LTDA', '902 EXEMPLO SERVICOS MEDICOS LTDA', '903 EXEMPLO EMPRESA NOVA LTDA']);
});

it('o detalhe só aparece quando distingue: outra caixa do mesmo ano', () => {
  buscar('14');
  expect(linhas().map(l => l.querySelector('.afn-resposta-como > .fraco')?.textContent)).toEqual([undefined, 'Caixa 001', 'Caixa 002']);
});

it('o detalhe do tipo, quando há PJ-F e PJ-C do mesmo ano', () => {
  buscar('41 2022');
  expect(linhas().map(l => l.querySelector('.afn-resposta-como > .fraco')?.textContent).sort()).toEqual(['PJ-C', 'PJ-F']);
});

it('a resposta vem antes do detalhe, que com mês distingue a caixa e o impresso do mesmo mês', () => {
  buscar('903 10/2026');
  const pedacos = linhas().map(l => [...l.querySelectorAll('.afn-resposta-como > span')].map(s => s.textContent));
  expect(pedacos).toEqual([['10/2026 na caixa', 'PJ-C'], ['10/2026 impresso, falta arquivar', 'Pessoal']]);
});

it('com um envelope retirado, o detalhe fica junto dos meses, e não depois do Devolver', async () => {
  const primeira = buscar('41 03/2022');
  const { id, envelopes } = primeira.vm().resposta!.linhas[0].caixa!;
  await estado.repo.mudar(id, c => af.retirar(c, { envelope: envelopes.find(e => e.competencia === '2022-03')!.id }, 'Vitor (teste)', '', new Date().toISOString(), 'Vitor (teste)'));
  primeira.unmount();
  // sem mês (a caixa) e com o mês retirado (o envelope): nos dois, o tipo vem antes do Devolver
  for (const texto of ['41 2022', '41 03/2022']) {
    const tela = buscar(texto);
    const como = linhas().map(l => l.querySelector('.afn-resposta-como')!.textContent!).find(t => t.endsWith('Devolver'))!;
    expect(como).toMatch(/PJ-[FC].*Devolver$/);
    tela.unmount();
  }
  // com a caixa inteira também retirada são dois Devolver: o tipo fica antes do primeiro, como com um só
  await estado.repo.mudar(id, c => af.retirar(c, { envelope: null }, 'Clara (teste)', '', new Date().toISOString(), 'Clara (teste)'));
  buscar('41 03/2022');
  const li = linhas().find(l => within(l).queryAllByRole('button', { name: /^Devolver: / }).length === 2)!;
  expect(li.querySelector('.afn-resposta-como')!.textContent).toMatch(/PJ-[FC]Devolver.+Devolver$/);
});

it('o mês está na caixa e outro não: diz qual saiu, em fraco e sem botão', async () => {
  const { unmount } = buscar('14 05/2026');
  const li = () => linhas()[0];
  const outros = () => li().querySelector('.afn-resposta-como > .fraco')?.textContent;
  expect(lido(li())[2]).toMatch(/^05\/2026 na caixa/);
  // o prazo vai com espaço que não quebra, para não se partir no celular
  expect(outros()).toBe('Envelope 03/2026 com Clara (teste) há\u00a02\u00a0dias');
  expect(botoes(li())).toEqual([P1F1, 'Retirar']);
  unmount();
  const tirar = (mes: string) => estado.repo.mudar('14-2026-F-001', c => af.retirar(c, { envelope: c.envelopes.find(e => e.competencia === mes)!.id }, 'Vitor (teste)', '', new Date().toISOString(), 'Vitor (teste)'));
  await tirar('2026-06');
  const segunda = buscar('14 05/2026');
  expect(outros()).toMatch(/^Envelope 0[36]\/2026 com .* e mais 1 retirado$/);
  segunda.unmount();
  await tirar('2026-07');
  buscar('14 05/2026');
  expect(outros()).toMatch(/ e mais 2 retirados$/);
});

it('dois envelopes do mês na mesma caixa: o retirado dela é dito só na primeira linha', async () => {
  await estado.repo.mudar('14-2026-F-001', c => {
    const maio = c.envelopes.find(e => e.competencia === '2026-05')!;
    return { caixa: { ...c, envelopes: [...c.envelopes, { ...maio, id: maio.id + '-notas', observacao: 'Notas de entrada' }] }, problema: '' };
  });
  buscar('14 05/2026');
  const daCaixa = linhas().slice(0, 2).map(l => l.querySelector('.afn-resposta-como')!.textContent!);
  expect(daCaixa.every(t => t.includes('na caixa'))).toBe(true);
  expect(daCaixa.map(t => t.includes('Envelope 03/2026 com Clara'))).toEqual([true, false]);
});

it('o lugar leva à fileira, com a caixa apontada', async () => {
  const { endereco, vm } = buscar('27 2026');
  await clicar(botao(P1F1));
  expect(endereco()).toBe('/tarefas/arquivo-fisico/caixas?local=' + P1F1);
  expect(vm().caixaApontada).toBe('27-2026-F-001');
});

it('a que está fora das prateleiras não tem fileira: o lugar abre a caixa', async () => {
  const { endereco } = buscar('901 2025');
  await clicar(botao('Sem prateleira'));
  expect(endereco()).toContain('caixa=901-2025-P-001');
});

it('o mês no lugar: Retirar vai direto, com o rótulo do que se leva e o meu nome', async () => {
  buscar('27 03/2026');
  expect(linhas().map(lido)).toEqual([['2026', P1F1, '03/2026 na caixa']]);
  await clicar(botao('Retirar'));
  const form = screen.getByRole('form', { name: 'Retirar: Março' });
  expect(form.textContent).toContain('Retirar: Março');
  const quem = within(form).getByRole<HTMLInputElement>('textbox', { name: 'Quem leva' });
  expect(quem.value).toBe('Savio');
  // o nome já preenchido precisa do rótulo à vista
  expect(within(form).getByText('Quem leva').getAttribute('for')).toBe(quem.id);
  expect(quem.placeholder).toBe('');
  expect(document.activeElement).toBe(quem);
  await agir(() => { fireEvent.submit(form); });
  const marco = caixaGravada('27-2026-F-001').envelopes.find(e => e.competencia === '2026-03');
  expect(af.retiradaAberta(marco?.retiradas ?? [])?.quem).toBe('Savio');
  expect(screen.queryByRole('form')).toBeNull();
  expect(lido(linhas()[0])[2]).toContain('03/2026 com Savio desde hoje');
  // o formulário sumiu com o foco dentro: ele vai para o botão da linha, e o mesmo depois do Devolver
  expect(document.activeElement).toBe(botao('Retirar'));
  const devolver = botao(/^Devolver: /);
  devolver.focus();
  await clicar(devolver);
  expect(document.activeElement).toBe(botao('Retirar'));
});

it('sem nome não registra; o Esc e o Cancelar desistem e devolvem o foco ao Retirar', async () => {
  buscar('27 03/2026');
  await clicar(botao('Retirar'));
  fireEvent.change(screen.getByRole('textbox', { name: 'Quem leva' }), { target: { value: ' ' } });
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Registrar' }).disabled).toBe(true);
  await agir(() => { fireEvent.submit(screen.getByRole('form')); });
  expect(screen.getByRole('form')).toBeTruthy();
  await agir(() => { fireEvent.keyDown(screen.getByRole('form'), { key: 'Escape' }); });
  expect(screen.queryByRole('form')).toBeNull();
  expect(document.activeElement).toBe(botao('Retirar'));
  await clicar(botao('Retirar'));
  await clicar(botao('Cancelar'));
  expect(screen.queryByRole('form')).toBeNull();
});

it('no toque, com o nome preenchido, o teclado não abre sozinho', async () => {
  prepararTeste({ largura: 375 });
  buscar('27 03/2026');
  await clicar(botao('Retirar'));
  expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'Quem leva' }));
});

it('o mês retirado: Devolver ao lado do texto e Retirar à direita, para levar outro', async () => {
  buscar('14 03/2026');
  const [li] = linhas();
  expect(li.querySelector('.afn-retirado')?.textContent).toBe('03/2026 com Clara (teste) há 2 dias');
  expect(botoes(li)).toEqual([P1F1, 'Devolver', 'Retirar']);
  await clicar(botao('Retirar'));
  expect(screen.getByRole<HTMLButtonElement>('menuitem', { name: 'Março, com Clara (teste)' }).disabled).toBe(true);
  await clicar(botao('Retirar'));
  await clicar(botao(/^Devolver: /));
  expect(lido(linhas()[0])[2]).toBe('03/2026 na caixa');
});

it('a caixa inteira retirada: só o tempo em vermelho quando passou dos 7 dias, com Devolver e sem Retirar', () => {
  buscar('902 03/2024');
  const [li] = linhas();
  expect(lido(li)[2]).toContain('03/2024 com Vitor (teste) há 12 dias, na caixa inteira');
  expect([...li.querySelectorAll('.afn-perigo')].map(x => x.textContent)).toEqual(['há 12 dias']);
  expect(botoes(li)).toEqual(['Prateleira 3 · Fileira 2', 'Devolver']);
});

it('sem mês, Retirar pergunta o quê: os meses, o retirado desligado e a caixa inteira por último', async () => {
  buscar('14 2026');
  await clicar(botao('Retirar'));
  expect(screen.getByRole('menu', { name: 'O que retirar' })).toBeTruthy();
  const itens = screen.getAllByRole<HTMLButtonElement>('menuitem');
  expect(itens.map(i => i.textContent)).toEqual(['Janeiro', 'Fevereiro', 'Março, com Clara (teste)', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'A caixa inteira']);
  expect(itens.filter(i => i.disabled).map(i => i.textContent)).toEqual(['Março, com Clara (teste)']);
  await clicar(itens[10]);
  await agir(() => { fireEvent.submit(screen.getByRole('form', { name: 'Retirar: A caixa inteira' })); });
  expect(af.retiradaAberta(caixaGravada('14-2026-F-001').retiradas)?.quem).toBe('Savio');
  // o envelope e a caixa, cada um com o seu Devolver
  expect(screen.getAllByRole('button', { name: /^Devolver: / })).toHaveLength(2);
  expect(screen.queryByRole('button', { name: 'Retirar' })).toBeNull();
});

it('o mês escolhido no menu: sai só ele, e a caixa fica', async () => {
  buscar('14 2026');
  const retirados = () => caixaGravada('14-2026-F-001').envelopes.filter(e => af.retiradaAberta(e.retiradas)).map(e => e.competencia).sort();
  expect(retirados()).toEqual(['2026-03']);
  await clicar(botao('Retirar'));
  await clicar(screen.getByRole('menuitem', { name: 'Maio' }));
  await agir(() => { fireEvent.submit(screen.getByRole('form', { name: 'Retirar: Maio' })); });
  expect(retirados()).toEqual(['2026-03', '2026-05']);
  expect(af.retiradaAberta(caixaGravada('14-2026-F-001').retiradas)).toBeNull();
});

it('a caixa achada pela observação de um envelope diz qual', async () => {
  await estado.repo.mudar('27-2026-F-001', c => ({ caixa: { ...c, envelopes: c.envelopes.map(e => (e.competencia === '2026-03' ? { ...e, observacao: 'contrato social' } : e)) }, problema: '' }));
  buscar('contrato social');
  expect(linhas()).toHaveLength(1);
  expect([...linhas()[0].querySelectorAll('.afn-resposta-como > span')].map(s => s.textContent)).toEqual(['jan–set', '03/2026 (contrato social)']);
});

it('a achada pela observação da própria caixa mostra a observação', async () => {
  await estado.repo.mudar('27-2026-F-001', c => ({ caixa: { ...c, observacoes: 'Fiscalização. Caixa azul' }, problema: '' }));
  buscar('caixa azul');
  expect([...linhas()[0].querySelectorAll('.afn-resposta-como > span')].map(s => s.textContent)).toEqual(['jan–set', 'Fiscalização. Caixa azul']);
  expect(screen.getByRole('status').textContent).toContain('Caixa azul');
});

it('a única caixa possível está retirada: o mesmo botão de guardar, com o aviso na dica, e o Devolver', async () => {
  await estado.repo.mudar('27-2026-F-001', c => af.retirar(c, { envelope: null }, 'Clara (teste)', '', new Date().toISOString(), 'Clara (teste)'));
  buscar('27 10/2026');
  const guardar = botao('Guardar na caixa 001');
  expect(guardar.title).toContain('Clara (teste)');
  expect(botao(/^Devolver: /)).toBeTruthy();
  await clicar(guardar);
  expect(caixaGravada('27-2026-F-001').envelopes.some(e => e.competencia === '2026-10')).toBe(true);
});

it('o impresso com uma caixa possível: guarda com um clique', async () => {
  buscar('27 10/2026');
  expect(linhas().map(lido)).toEqual([['2026', P1F1, '10/2026 impresso, falta arquivar']]);
  await clicar(botao('Guardar na caixa 001'));
  expect(caixaGravada('27-2026-F-001').envelopes.some(e => e.competencia === '2026-10')).toBe(true);
  expect(lido(linhas()[0])[2]).toBe('10/2026 na caixa');
});

it('o impresso com duas caixas possíveis: o ano do envelope, o lugar uma vez e o menu', async () => {
  buscar('14 10/2025');
  expect(linhas().map(lido)).toEqual([['2025', 'Prateleira 4 · Fileira 3', '10/2025 impresso, falta arquivar']]);
  await clicar(botao('Guardar'));
  expect(screen.getByRole('menu', { name: 'Guardar na caixa' })).toBeTruthy();
  expect(screen.getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Caixa 002 · Prateleira 4 · Fileira 3', 'Caixa 001 · Prateleira 4 · Fileira 3']);
  await clicar(screen.getAllByRole('menuitem')[0]);
  expect(caixaGravada('14-2025-F-002').envelopes.some(e => e.competencia === '2025-10')).toBe(true);
});

it('as duas caixas possíveis na mesma fileira: o lugar abre a fileira sem apontar nenhuma', async () => {
  const { endereco, vm } = buscar('14 10/2025');
  await clicar(botao('Prateleira 4 · Fileira 3'));
  expect(endereco()).toBe('/tarefas/arquivo-fisico/caixas?local=Prateleira 4 · Fileira 3');
  expect(vm().caixaApontada).toBeNull();
});

it('as duas caixas em lugares diferentes: os dois lugares, cada um com o seu link e a sua caixa apontada', async () => {
  await estado.repo.mudar('14-2025-F-001', c => ({ caixa: { ...c, local: 'Prateleira 5 · Fileira 1' }, problema: '' }));
  const { endereco, vm } = buscar('14 10/2025');
  expect(lido(linhas()[0])[1]).toBe('Prateleira 4 · Fileira 3 ou Prateleira 5 · Fileira 1');
  await clicar(botao('Prateleira 5 · Fileira 1'));
  expect(endereco()).toBe('/tarefas/arquivo-fisico/caixas?local=Prateleira 5 · Fileira 1');
  expect(vm().caixaApontada).toBe('14-2025-F-001');
});

it('o impresso sem caixa: Criar a caixa abre o envelope', async () => {
  const { endereco } = buscar('903 10/2026 pessoal');
  expect(linhas().map(lido)).toEqual([['2026', 'Sem caixa', '10/2026 impresso, falta arquivar']]);
  await clicar(botao('Criar a caixa'));
  expect(endereco()).toContain('envelope-lido=903-P-2026-10');
});

it('a empresa sem caixa: a frase e Criar a caixa, já com a empresa e o ano', async () => {
  const { vm } = buscar('9102 2025');
  expect(linhas().map(lido)).toEqual([['', '', 'Não há caixa de 2025 para 9102.']]);
  await clicar(botao('Criar a caixa'));
  expect(vm().janela).toEqual({ tipo: 'cadastrar', lugar: null, empresa: { codigo: 9102, ano: 2025, departamento: 'Fiscal' } });
});

it('a caixa entregue: "Com o cliente" no lugar do endereço, sem link e sem botão', () => {
  buscar('33 2021');
  expect(linhas().map(lido)).toEqual([['2021', 'Com o cliente', 'desde 20/10/2026']]);
  expect(within(linhas()[0]).queryByRole('button')).toBeNull();
});

it('a descartada', () => {
  buscar('9101 2019');
  expect(linhas().map(lido)).toEqual([['2019', 'Descartada', 'em 10/02/2025']]);
  expect(within(linhas()[0]).queryByRole('button')).toBeNull();
});

it('o código pela metade: sugere os que começam assim, e o clique mantém o mês', async () => {
  const { vm } = buscar('90 03/2026');
  expect(document.querySelector('.dp-vazio')?.textContent).toBe('Não existe a empresa 90. Seria a 901, 902 ou 903?');
  expect(screen.getByRole('status').textContent).toBe('Não existe a empresa 90. Seria a 901, 902 ou 903?');
  await clicar(botao('902'));
  expect(vm().textoDaBusca).toBe('902 03/2026');
  expect(linhas().map(lido)).toEqual([['2026', P1F1, '03/2026 na caixa']]);
});

it('nada achado: só a frase', () => {
  buscar('xyz');
  expect(document.querySelector('.dp-vazio')?.textContent).toBe('Nenhuma empresa com "xyz".');
  expect(screen.queryByRole('button')).toBeNull();
});

it('as empresas sem caixa: o link aparece mesmo sem linhas e mostra cada uma com Criar a caixa', async () => {
  const { vm } = buscar('padaria');
  const link = botao('1 empresa com "padaria" ainda não tem caixa');
  expect(link.getAttribute('aria-expanded')).toBe('false');
  await clicar(link);
  const lista = screen.getByRole('list', { name: 'Empresas sem caixa' });
  expect(lista.textContent).toContain('9102 PADARIA INVENTADA LTDA');
  await clicar(botao('Criar a caixa', lista));
  expect(vm().janela).toEqual({ tipo: 'cadastrar', lugar: null, empresa: { codigo: 9102, ano: 2026, departamento: 'Fiscal' } });
});

it('o número que é código e também ano: o link para as caixas do ano', async () => {
  prepararTeste({ empresas: [{ codigo: 2025, nome: 'EMPRESA DE CODIGO INVENTADO LTDA', regime: 'Simples' }] });
  const { vm } = buscar('2025');
  await clicar(botao('Ver as caixas do ano 2025'));
  expect(vm().textoDaBusca).toBe('ano 2025');
  expect(linhas().length).toBeGreaterThan(0);
  expect(linhas().every(l => lido(l)[0] === '2025')).toBe(true);
});

it('50 por vez, com o Mostrar mais no fim', async () => {
  const base = caixaGravada('27-2026-F-001');
  prepararTeste({ caixas: Array.from({ length: 52 }, (_, i) => ({ ...base, id: '27-2026-F-' + (i + 1), numero: i + 1 })) });
  buscar('27');
  expect(linhas()).toHaveLength(50);
  await clicar(botao('Mostrar as 2 que faltam'));
  expect(linhas()).toHaveLength(52);
});

it('fora da busca não há nada', () => {
  montarPeca(vm => <RespostaDaBusca vm={vm} />);
  expect(screen.queryByRole('region')).toBeNull();
});

it('enquanto não há resposta, "Procurando…"', () => {
  montarPeca(vm => <RespostaDaBusca vm={{ ...vm, vista: 'busca', resposta: null }} />);
  expect(screen.getByRole('status').textContent).toBe('Procurando…');
});
