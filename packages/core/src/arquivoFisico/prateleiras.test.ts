import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, AVISO_DAS_ETIQUETAS_AO_DESFAZER, CODIGOS_NA_CELULA, colunasDaLista, FOLHAS_SEM_PERGUNTAR, fraseDoDesfeito, fraseDoMovimento, mesesDosEnvelopes, ondeEstaoHoje, opcoesDeFileira,
  planoParaDesfazer, rotuloDeImprimirEtiquetas, rotuloDosCodigos, compararLugares, FILTRO_VAZIO, FILEIRA_1_EM_CIMA, fileirasDaPrateleira, fileiraVizinha, folhasDeEtiquetas, haQuantosDias, linhaDaCaixa, linhasDaLista, linhasDoLugar,
  caixasAVista, oQueHaNoLugar, resumoDaLista, type MarcaDaCaixa,
  linhasForaDasPrateleiras, mapaDoArquivo, mesmoLocal, montarCaixa, mudarDeLugar, retirar, rotuloDeCaixas, rotuloDeFolhas, subtituloDaCaixa, type Caixa, type RascunhoDaCaixa,
} from './index';

const CRIADA = '2026-11-19T12:00:00.000Z';
const AGORA = new Date('2026-12-23T15:00:00.000Z');
const caixa = (r: Partial<RascunhoDaCaixa> = {}, meses: number[] = []): Caixa => {
  const c = montarCaixa({ codigo: 565, nome: 'COMÉRCIO EXEMPLO LTDA', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1, arquivadaEm: '2026-11-19', local: 'Prateleira 1 · Fileira 1', observacoes: '', ...r }, 'Ana', CRIADA);
  return adicionarEnvelopes(c, meses.map(m => c.ano + '-' + String(m).padStart(2, '0')), c.departamento, '', 'Ana', CRIADA).caixa;
};
const celula = (caixas: Caixa[], p: number, f: number) => mapaDoArquivo(caixas).linhas.flat().find(c => c.lugar.prateleira === p && c.lugar.fileira === f)!;

describe('o mapa', () => {
  it('sem caixa nenhuma, é 6 por 6, tudo vazio', () => {
    const m = mapaDoArquivo([]);
    expect(m.prateleiras).toEqual([1, 2, 3, 4, 5, 6]);
    expect(m.linhas).toHaveLength(6);
    expect(m.linhas.every(l => l.length === 6 && l.every(c => c.rotulo === 'vazia' && c.titulo === '' && c.rotuloDeFora === ''))).toBe(true);
    expect(m.rotuloForaDasPrateleiras).toBe('');
    expect(FILEIRA_1_EM_CIMA).toBe(true);
    expect(m.linhas[0][3].local).toBe('Prateleira 4 · Fileira 1');
  });

  it('junta o mesmo lugar escrito de vários jeitos e conta anos e o que está fora', () => {
    let a = caixa({ ano: 2023, local: 'P4-F2' }, [1, 2, 3]);
    a = retirar(a, { envelope: 'e3' }, 'Clara', '', CRIADA).caixa;
    a = retirar(a, { envelope: 'e1' }, 'Clara', '', CRIADA).caixa;
    const b = retirar(caixa({ ano: 2022, local: 'prateleira 4, fileira 2' }), { envelope: null }, 'Vitor', '', CRIADA).caixa;
    const c = celula([a, b, caixa({ local: 'Prateleira 4 · Fileira 2', ano: 2023, numero: 2 })], 4, 2);
    expect(c).toMatchObject({ caixas: 3, rotulo: '3 caixas', fora: 3, rotuloDeFora: '3 retirados', anos: [2023, 2022], nome: 'Prateleira 4, Fileira 2: 3 caixas de 2022 e 2023, 3 retirados', rotuloDosAnos: '2023 e 2022', codigos: [565], faixaDeCodigos: '565', tipos: ['PJ-F'], atrasada: false });
    expect(celula([a], 4, 2)).toMatchObject({ rotulo: '1 caixa', retiradoCurto: '2 retirados' });
  });

  it('cresce com a Prateleira 7 e a Fileira 8, mas não com um número absurdo', () => {
    const m = mapaDoArquivo([caixa({ local: 'P7-F8' }), caixa({ numero: 2, local: 'Prateleira 99 · Fileira 1' })]);
    expect(m.prateleiras).toHaveLength(7);
    expect(m.fileiras).toHaveLength(8);
    expect(m.linhas.every(l => l.length === 7)).toBe(true);
    expect(m.foraDasPrateleiras.map(c => c.numero)).toEqual([2]);
    expect(fileirasDaPrateleira(m, 7).map(c => c.lugar.fileira)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('as sem lugar e as de lugar escrito à mão ficam fora das prateleiras; as que saíram do escritório não contam', () => {
    const saiu = { ...caixa({ numero: 3, local: '' }), devolvidaEm: '2026-01-01' };
    const m = mapaDoArquivo([caixa({ numero: 1, local: '' }), caixa({ numero: 2, local: 'Sala do Vitor' }), saiu, caixa({ numero: 4 })]);
    expect(m.total).toBe(3);
    expect(m.rotuloForaDasPrateleiras).toBe('2 caixas sem prateleira');
    expect(linhasForaDasPrateleiras(m, AGORA).map(l => [l.local, l.lugar])).toEqual([['Sem prateleira', null], ['Sala do Vitor', null]]);
  });

  it('2.000 caixas: lê cada lugar uma vez só', () => {
    let lidas = 0;
    const caixas = Array.from({ length: 2000 }, (_, i) => {
      const c = caixa({ codigo: i + 1, local: 'P' + (i % 6 + 1) + '-F' + (i % 36 % 6 + 1) });
      const local = c.local;
      return Object.defineProperty(c, 'local', { get: () => { lidas++; return local; } });
    });
    const m = mapaDoArquivo(caixas);
    expect(m.linhas.flat().reduce((n, c) => n + c.caixas, 0)).toBe(2000);
    expect(lidas).toBe(2000);
  });
});

describe('os lugares', () => {
  it('a fileira vizinha passa de prateleira e para nas pontas', () => {
    const m = mapaDoArquivo([]);
    expect(fileiraVizinha(m, { prateleira: 1, fileira: 1 }, 1)).toEqual({ prateleira: 1, fileira: 2 });
    expect(fileiraVizinha(m, { prateleira: 1, fileira: 6 }, 1)).toEqual({ prateleira: 2, fileira: 1 });
    expect(fileiraVizinha(m, { prateleira: 2, fileira: 1 }, -1)).toEqual({ prateleira: 1, fileira: 6 });
    expect(fileiraVizinha(m, { prateleira: 1, fileira: 1 }, -1)).toBeNull();
    expect(fileiraVizinha(m, { prateleira: 6, fileira: 6 }, 1)).toBeNull();
    // com a Fileira 1 desenhada embaixo, a próxima continua sendo a próxima
    expect(fileiraVizinha({ ...m, fileiras: [6, 5, 4, 3, 2, 1] }, { prateleira: 1, fileira: 6 }, 1)).toEqual({ prateleira: 2, fileira: 1 });
  });

  it('o mesmo local, de um jeito ou de outro', () => {
    expect(mesmoLocal('P4-F2', 'Prateleira 4 · Fileira 2')).toBe(true);
    expect(mesmoLocal('p4 f2', 'prateleira 4 fileira 2')).toBe(true);
    expect(mesmoLocal('P4-F2', 'P2-F4')).toBe(false);
    expect(mesmoLocal('Sala do Zé', 'sala do ze ')).toBe(true);
    expect(mesmoLocal('', 'P1-F1')).toBe(false);
  });

  it('ordena por prateleira e fileira, sem lugar no fim', () => {
    const ls = [null, { prateleira: 2, fileira: 1 }, { prateleira: 1, fileira: 10 }, { prateleira: 1, fileira: 2 }].sort(compararLugares);
    expect(ls).toEqual([{ prateleira: 1, fileira: 2 }, { prateleira: 1, fileira: 10 }, { prateleira: 2, fileira: 1 }, null]);
  });

  it('as linhas de uma fileira, na ordem, sem as que saíram', () => {
    const cs = [caixa({ codigo: 900, local: 'P1-F1' }), caixa({ ano: 2024 }), caixa({ ano: 2025 }), { ...caixa({ ano: 2020 }), devolvidaEm: '2024-01-10' }, caixa({ local: 'P1-F2', numero: 9 })];
    expect(linhasDoLugar(cs, { prateleira: 1, fileira: 1 }, AGORA).map(l => l.id)).toEqual(['565-2025-F-001', '565-2024-F-001', '900-2026-F-001']);
  });
});

describe('a linha da caixa', () => {
  it('nada de anormal: sem coisa fora e sem aviso', () => {
    expect(linhaDaCaixa(caixa({ local: 'P4-F2' }, [1, 2, 3, 4]), AGORA)).toMatchObject({ numero: '001', local: 'Prateleira 4 · Fileira 2', lugar: { prateleira: 4, fileira: 2 }, envelopes: '4 · jan–abr', situacao: 'no-lugar', fora: [], podeVoltar: false, aviso: '' });
    expect(linhaDaCaixa(caixa(), AGORA).envelopes).toBe('nenhum');
    const anual = adicionarEnvelopes(caixa(), ['2026'], 'Fiscal', 'DEFIS', 'Ana', CRIADA).caixa;
    expect(linhaDaCaixa(anual, AGORA).envelopes).toBe('1');
  });

  it('diz o que está fora, com quem e há quantos dias de calendário', () => {
    let c = caixa({ ano: 2023 }, [3, 4]);
    c = retirar(c, { envelope: 'e2' }, 'Vitor', '', '2026-12-23T12:00:00.000Z').caixa;
    c = retirar(c, { envelope: 'e1' }, 'Clara', '', '2026-12-19T20:00:00.000Z').caixa;
    const l = linhaDaCaixa(c, AGORA);
    expect(l.fora.map(f => f.texto)).toEqual(['Envelope 03/2023 com Clara há 4 dias', 'Envelope 04/2023 com Vitor desde hoje']);
    expect(l.fora[0]).toMatchObject({ chave: '565-2023-F-001/e1', caixa: '565-2023-F-001', alvo: { envelope: 'e1' }, haQuanto: 'há 4 dias', atrasada: false });
  });

  it('ontem às 22h de Brasília é há 1 dia, mesmo com menos de 24 horas', () => {
    const c = retirar(caixa(), { envelope: null }, 'Clara', '', '2026-12-23T01:00:00.000Z').caixa;
    expect(linhaDaCaixa(c, AGORA).fora[0].texto).toBe('Caixa inteira com Clara há 1 dia');
  });

  it('mais de 7 dias é atraso; 7 ainda não', () => {
    const fora = (em: string) => linhaDaCaixa(retirar(caixa(), { envelope: null }, 'Clara', '', em).caixa, AGORA).fora[0].atrasada;
    expect(fora('2026-12-16T15:00:00.000Z')).toBe(false);
    expect(fora('2026-12-15T15:00:00.000Z')).toBe(true);
  });

  it('o prazo, a entregue ao cliente e a descartada', () => {
    expect(linhaDaCaixa(caixa({ ano: 2022 }), AGORA)).toMatchObject({ podeVoltar: true, aviso: 'já pode ser entregue ao cliente' });
    // a virada do ano é a de Brasília: às 23h de 31/12 ainda não
    expect(linhaDaCaixa(caixa({ ano: 2023 }), new Date('2027-01-01T02:00:00.000Z')).podeVoltar).toBe(false);
    expect(linhaDaCaixa(caixa({ ano: 2023 }), new Date('2027-01-01T03:00:00.000Z')).podeVoltar).toBe(true);
    expect(linhaDaCaixa({ ...caixa({ ano: 2020 }), devolvidaEm: '2026-02-05' }, AGORA)).toMatchObject({ podeVoltar: false, aviso: 'Com o cliente desde 05/02/2026' });
    expect(linhaDaCaixa({ ...caixa({ ano: 2020 }), descartadaEm: '2025-02-05' }, AGORA).aviso).toBe('Descartada em 05/02/2025');
  });

  it('a lista de todas acha pelo lugar escrito de outro jeito e respeita os filtros', () => {
    const cs = [caixa({ local: 'P1-F1' }), caixa({ ano: 2025 }), caixa({ numero: 2, local: 'P2-F1' })];
    expect(linhasDaLista(cs, { ...FILTRO_VAZIO, local: 'Prateleira 1 · Fileira 1' }, AGORA).map(l => l.id)).toEqual(['565-2026-F-001', '565-2025-F-001']);
    expect(linhasDaLista(cs, { ...FILTRO_VAZIO, local: 'P1-F1', anos: [2025] }, AGORA)).toHaveLength(1);
    expect(linhasDaLista(cs, FILTRO_VAZIO, AGORA)).toHaveLength(3);
  });
});

describe('mudar de lugar e as etiquetas', () => {
  it('muda só o lugar e quem atualizou', () => {
    const c = caixa({}, [1]);
    const r = mudarDeLugar(c, 'Prateleira 3 · Fileira 2', 'Bia', '2026-12-23T15:00:00.000Z');
    expect(r).toEqual({ problema: '', jaEstava: false, caixa: { ...c, local: 'Prateleira 3 · Fileira 2', atualizadaPor: 'Bia', atualizadaEm: '2026-12-23T15:00:00.000Z' } });
  });

  it('já está lá: a mesma caixa, sem problema; a que saiu e o lugar vazio são recusados', () => {
    const c = caixa({ local: 'P1-F1' });
    expect(mudarDeLugar(c, 'Prateleira 1 · Fileira 1', 'Bia', CRIADA)).toEqual({ caixa: c, problema: '', jaEstava: true });
    expect(mudarDeLugar(c, '  ', 'Bia', CRIADA).problema).not.toBe('');
    expect(mudarDeLugar({ ...c, devolvidaEm: '2026-01-01' }, 'P2-F2', 'Bia', CRIADA).problema).toBe('A caixa já saiu do escritório.');
  });

  it('as folhas e os rótulos', () => {
    expect([0, 1, 2, 5, 12].map(folhasDeEtiquetas)).toEqual([0, 1, 1, 3, 6]);
    expect([rotuloDeFolhas(1), rotuloDeFolhas(3), rotuloDeCaixas(1), rotuloDeCaixas(14)]).toEqual(['1 folha', '3 folhas', '1 caixa', '14 caixas']);
    expect([0, 1, 12].map(haQuantosDias)).toEqual(['hoje', 'há 1 dia', 'há 12 dias']);
    expect(subtituloDaCaixa(caixa())).toBe('Caixa 001 · 2026 · PJ-F · Fiscal');
  });
});

const empresa = (codigo: number, r: Partial<RascunhoDaCaixa> = {}) => caixa({ codigo, nome: 'EMPRESA DE MENTIRA ' + codigo, ...r });
const saiuParaRua = (c: Caixa, em: string) => retirar(c, { envelope: null }, 'Clara', '', em).caixa;

describe('o que a célula do mapa diz', () => {
  it('um, dois e três anos', () => {
    const com = (...anos: number[]) => celula(anos.map((ano, i) => empresa(14, { ano, numero: i + 1 })), 1, 1);
    expect([com(2026).rotuloDosAnos, com(2025, 2026).rotuloDosAnos, com(2024, 2026, 2022).rotuloDosAnos]).toEqual(['2026', '2026 e 2025', '2022 a 2026']);
    expect(com(2026).nome).toBe('Prateleira 1, Fileira 1: 1 caixa de 2026');
  });

  it('os códigos sem repetir, em ordem, até 6, e a faixa', () => {
    const c = celula([903, 14, 27, 33, 41, 901, 902, 14].map((codigo, i) => empresa(codigo, { numero: i + 1 })), 1, 1);
    expect(c).toMatchObject({ codigos: [14, 27, 33, 41, 901, 902, 903], rotuloDosCodigos: '14 27 33 41 901 902 +1', faixaDeCodigos: '14 a 903', caixas: 8 });
    expect(CODIGOS_NA_CELULA).toBe(6);
    expect(rotuloDosCodigos(c.codigos, 3)).toBe('14 27 33 +4');
    expect(rotuloDosCodigos([1001, 1002, 1003, 1004, 1005, 1006])).toBe('1001 1002 1003 1004 1005 1006');
    expect(rotuloDosCodigos([])).toBe('');
  });

  it('os tipos presentes, sem repetir, em ordem', () => {
    const c = celula([empresa(14, { tipo: 'PJ-F' }), empresa(27, { tipo: 'PF-F' }), empresa(33, { tipo: 'PJ-C', departamento: 'Contábil' }), empresa(41, { tipo: 'PJ-F' })], 1, 1);
    expect(c.tipos).toEqual(['PF-F', 'PJ-C', 'PJ-F']);
  });

  it('a fileira vazia', () => {
    expect(celula([], 4, 2)).toMatchObject({ rotulo: 'vazia', rotuloDosAnos: '', codigos: [], rotuloDosCodigos: '', faixaDeCodigos: '', tipos: [], atrasada: false, nome: 'Prateleira 4, Fileira 2: vazia' });
  });

  it('atrasada: retirado há 9 dias sim, há 3 não; sem agora, nunca', () => {
    const c = (em: string) => [saiuParaRua(empresa(14), em)];
    const de = (cs: Caixa[], agora?: Date) => mapaDoArquivo(cs, agora).linhas[0][0];
    expect(de(c('2026-12-20T15:00:00.000Z'), AGORA)).toMatchObject({ atrasada: false, rotuloDeFora: '1 retirado' });
    expect(de(c('2026-12-14T15:00:00.000Z'), AGORA).atrasada).toBe(true);
    expect(de(c('2026-12-14T15:00:00.000Z')).atrasada).toBe(false);
    const envelope = retirar(caixa({}, [1]), { envelope: 'e1' }, 'Clara', '', '2026-12-14T15:00:00.000Z').caixa;
    expect(de([envelope], AGORA).atrasada).toBe(true);
  });

  it('o limite do atraso é o mesmo da linha da caixa: 7 dias ainda não, 8 sim', () => {
    for (const [em, atrasada] of [['2026-12-16T15:00:00.000Z', false], ['2026-12-15T15:00:00.000Z', true]] as const) {
      const c = saiuParaRua(empresa(14), em);
      expect(mapaDoArquivo([c], AGORA).linhas[0][0].atrasada).toBe(atrasada);
      expect(linhaDaCaixa(c, AGORA).fora[0].atrasada).toBe(atrasada);
    }
  });

  it('a caixa entregue não conta no mapa', () => {
    const m = mapaDoArquivo([empresa(14), { ...empresa(27, { ano: 2020 }), devolvidaEm: '2026-01-05' }]);
    expect(m.linhas[0][0]).toMatchObject({ caixas: 1, codigos: [14], rotuloDosAnos: '2026' });
    expect(m.resumoDasPrateleiras[0].caixas).toBe(1);
    expect(m.rotuloDeTodas).toBe('Ver a caixa');
  });
});

describe('o resumo das prateleiras e os links do mapa', () => {
  it('junta as fileiras; no empate, o ano mais comum é o mais novo', () => {
    const m = mapaDoArquivo([empresa(14, { ano: 2023 }), empresa(27, { ano: 2023, local: 'P1-F2' }), empresa(33, { ano: 2025, local: 'P1-F3' }), empresa(41, { ano: 2025 }), empresa(14, { ano: 2022, local: 'P2-F1' })]);
    expect(m.resumoDasPrateleiras[0]).toEqual({ prateleira: 1, caixas: 4, anos: [2025, 2023], rotuloDosAnos: '2025 e 2023', anoMaisComum: 2025, anoDaPlaca: null });
    expect(m.resumoDasPrateleiras[2]).toEqual({ prateleira: 3, caixas: 0, anos: [], rotuloDosAnos: '', anoMaisComum: null, anoDaPlaca: null });
    expect(m.resumoDasPrateleiras.map(r => r.prateleira)).toEqual(m.prateleiras);
  });

  it('o mais comum ganha do mais novo', () => {
    const m = mapaDoArquivo([empresa(14, { ano: 2022 }), empresa(27, { ano: 2022 }), empresa(33, { ano: 2026 }), empresa(41, { ano: 2024 })]);
    expect(m.resumoDasPrateleiras[0]).toMatchObject({ anoMaisComum: 2022, rotuloDosAnos: '2022 a 2026' });
  });

  it('o link de todas as caixas conta o que a lista sem filtro mostra', () => {
    const cs = [empresa(14), empresa(27, { local: '' }), empresa(33, { local: 'Sala dos fundos' }), { ...empresa(41), descartadaEm: '2026-01-05' }];
    const m = mapaDoArquivo(cs);
    expect(m.rotuloDeTodas).toBe('Ver todas as 3 caixas');
    expect(linhasDaLista(cs, FILTRO_VAZIO, AGORA)).toHaveLength(3);
    expect(m.rotuloForaDasPrateleiras).toBe('2 caixas sem prateleira');
    expect(mapaDoArquivo([empresa(14, { local: '' })]).rotuloForaDasPrateleiras).toBe('1 caixa sem prateleira');
    expect(mapaDoArquivo([]).rotuloDeTodas).toBe('');
  });
});

describe('onde está e os meses', () => {
  const onde = (c: Caixa) => { const l = linhaDaCaixa(c, AGORA); return [l.ondeEsta, l.localDeAntes]; };

  it('no escritório, entregue e descartada', () => {
    expect(onde(empresa(14, { local: 'P4-F2' }))).toEqual(['Prateleira 4 · Fileira 2', '']);
    expect(onde(empresa(14, { local: 'Sala dos fundos' }))).toEqual(['Sala dos fundos', '']);
    expect(onde(empresa(14, { local: '' }))).toEqual(['Sem prateleira', '']);
    expect(onde({ ...empresa(14, { local: 'P2-F1' }), devolvidaEm: '2026-02-05' })).toEqual(['Com o cliente', 'Ficava na Prateleira 2 · Fileira 1']);
    expect(onde({ ...empresa(14, { local: 'Sala dos fundos' }), descartadaEm: '2026-02-05' })).toEqual(['Descartada', 'Ficava em Sala dos fundos']);
    expect(onde({ ...empresa(14, { local: '' }), devolvidaEm: '2026-02-05' })).toEqual(['Com o cliente', '']);
    expect(linhaDaCaixa({ ...empresa(14, { local: 'P2-F1' }), devolvidaEm: '2026-02-05' }, AGORA).local).toBe('Prateleira 2 · Fileira 1');
  });

  it('junta os meses seguidos, diz o de outro ano e conta à parte o que não é de mês', () => {
    const com = (...competencias: string[]) => mesesDosEnvelopes(adicionarEnvelopes(empresa(14), competencias, 'Fiscal', '', 'Ana', CRIADA).caixa);
    const de2026 = (...meses: number[]) => meses.map(m => '2026-' + String(m).padStart(2, '0'));
    expect(com(...de2026(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11))).toBe('jan–nov');
    expect(com(...de2026(1, 2, 3, 4, 5, 6, 8))).toBe('jan–jun, ago');
    expect(com(...de2026(3))).toBe('mar');
    expect(com(...de2026(1, 2))).toBe('jan–fev');
    expect(com()).toBe('nenhum');
    expect(com('2025-12', ...de2026(1, 2, 3))).toBe('dez/2025, jan–mar');
    expect(com('2025-11', '2025-12')).toBe('nov–dez/2025');
    expect(com('2026', '2025', ...de2026(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12))).toBe('jan–dez + 2 outros');
    expect(com('2026')).toBe('1 outro');
    expect(linhaDaCaixa(caixa({}, [1, 2, 3, 8]), AGORA).meses).toBe('jan–mar, ago');
  });

  it('as colunas do ano e da caixa só quando dizem algo', () => {
    const colunas = (...cs: Caixa[]) => colunasDaLista(cs.map(c => linhaDaCaixa(c, AGORA)));
    expect(colunas(empresa(14), empresa(27))).toEqual({ ano: false, caixa: false });
    expect(colunas(empresa(14), empresa(27, { ano: 2025 }))).toEqual({ ano: true, caixa: false });
    expect(colunas(empresa(14), empresa(14, { numero: 2 }))).toEqual({ ano: false, caixa: true });
    expect(colunas()).toEqual({ ano: false, caixa: false });
  });
});

describe('mover, desfazer e imprimir', () => {
  it('diz onde as caixas estão hoje', () => {
    const em = (...locais: string[]) => ondeEstaoHoje(locais.map(local => ({ local })));
    expect(em('Prateleira 1 · Fileira 1', 'P1-F1')).toBe('Hoje na Prateleira 1 · Fileira 1.');
    expect(em('P1-F1', 'P1-F2', 'Sala dos fundos')).toBe('Hoje em 3 lugares diferentes.');
    // sem prateleira não é um lugar: conta à parte
    expect(em('P1-F1', '')).toBe('Hoje na Prateleira 1 · Fileira 1; 1 sem prateleira.');
    expect(em('', 'P1-F1', 'P1-F2', ' ')).toBe('Hoje em 2 lugares diferentes; 2 sem prateleira.');
    expect(em('', '  ')).toBe('Hoje sem prateleira.');
    expect(em('Sala dos fundos')).toBe('Hoje em Sala dos fundos.');
    expect(em()).toBe('');
  });

  it('as opções de fileira dizem quantas caixas há', () => {
    const m = mapaDoArquivo([empresa(14, { local: 'P1-F4' }), empresa(27, { local: 'P1-F4' }), empresa(33, { local: 'P1-F5' })]);
    expect(opcoesDeFileira(m, 1).slice(2, 5)).toEqual([{ fileira: 3, rotulo: 'Fileira 3 · vazia' }, { fileira: 4, rotulo: 'Fileira 4 · 2 caixas' }, { fileira: 5, rotulo: 'Fileira 5 · 1 caixa' }]);
    expect(opcoesDeFileira({ ...m, linhas: [...m.linhas].reverse() }, 1).map(o => o.fileira)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('a frase do movimento', () => {
    expect(fraseDoMovimento(3, 'Prateleira 4 · Fileira 2')).toBe('3 caixas foram para Prateleira 4 · Fileira 2.');
    expect(fraseDoMovimento(1, 'P4-F2')).toBe('1 caixa foi para Prateleira 4 · Fileira 2.');
  });

  it('o plano de desfazer junta pelo lugar antigo e conta as que não tinham lugar', () => {
    expect(planoParaDesfazer([{ id: 'a', localAntigo: 'Prateleira 1 · Fileira 1' }, { id: 'b', localAntigo: 'Sala dos fundos' }, { id: 'c', localAntigo: 'P1-F1' }, { id: 'd', localAntigo: ' ' }]))
      .toEqual({ grupos: [{ local: 'Prateleira 1 · Fileira 1', ids: ['a', 'c'] }, { local: 'Sala dos fundos', ids: ['b'] }], semLugarAntes: 1 });
    expect(planoParaDesfazer([{ id: 'a', localAntigo: '' }])).toEqual({ grupos: [], semLugarAntes: 1 });
  });

  it('a frase do desfeito', () => {
    expect([fraseDoDesfeito(3, 0), fraseDoDesfeito(1, 0)]).toEqual(['3 caixas voltaram para o lugar de antes.', '1 caixa voltou para o lugar de antes.']);
    expect([fraseDoDesfeito(2, 1), fraseDoDesfeito(1, 2)]).toEqual(['2 voltaram; 1 não tinha lugar antes.', '1 voltou; 2 não tinham lugar antes.']);
    expect([fraseDoDesfeito(0, 2), fraseDoDesfeito(0, 0)]).toEqual(['Nenhuma tinha lugar antes: nada a desfazer.', '']);
    // a gravação falhou: havia para onde voltar, então não é por falta de lugar (quem explica é o erro)
    expect([fraseDoDesfeito(0, 1, 2), fraseDoDesfeito(0, 0, 2)]).toEqual(['', '']);
    expect(fraseDoDesfeito(1, 1, 1)).toBe('1 voltou; 1 não tinha lugar antes.');
    expect(AVISO_DAS_ETIQUETAS_AO_DESFAZER).toBe('As etiquetas impressas trazem o outro lugar.');
  });

  it('o botão das etiquetas diz as folhas', () => {
    expect([rotuloDeImprimirEtiquetas(3), rotuloDeImprimirEtiquetas(1)]).toEqual(['Imprimir 3 etiquetas (2 folhas)', 'Imprimir 1 etiqueta (1 folha)']);
    expect(FOLHAS_SEM_PERGUNTAR).toBe(10);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// a estante desenhada (a 2ª versão da tela)
// ---------------------------------------------------------------------------------------------------------------------

const HA_4 = '2026-12-19T15:00:00.000Z', HA_7 = '2026-12-16T15:00:00.000Z', HA_8 = '2026-12-15T15:00:00.000Z';
const mapaDe = (cs: readonly Caixa[]) => mapaDoArquivo(cs, AGORA);
const em = (cs: readonly Caixa[], prateleira: number, fileira: number) => mapaDe(cs).linhas.flat().find(c => c.lugar.prateleira === prateleira && c.lugar.fileira === fileira)!;
/** a caixa da empresa com um envelope de cada mês pedido */
const comMeses = (codigo: number, ano: number, meses: number[], r: Partial<RascunhoDaCaixa> = {}) => caixa({ codigo, nome: 'EMPRESA DE MENTIRA ' + codigo, ano, ...r }, meses);
const levarEnvelope = (c: Caixa, mes: number, quem: string, quando: string) => retirar(c, { envelope: c.envelopes.find(e => e.competencia.endsWith('-' + String(mes).padStart(2, '0')))!.id }, quem, '', quando).caixa;
const levarCaixa = (c: Caixa, quem: string, quando: string) => retirar(c, { envelope: null }, quem, '', quando).caixa;

describe('as caixas desenhadas na tábua', () => {
  const NOME = '565 COMERCIO EXEMPLO LTDA · Caixa 001 · 2026 · PJ-F';
  const uma = (mexer: (c: Caixa) => Caixa = c => c) => em([mexer(caixa({ nome: 'COMERCIO EXEMPLO LTDA' }, [10, 11]))], 1, 1).marcas;

  it('a que está inteira no lugar', () => {
    expect(uma()).toEqual([{ id: '565-2026-F-001', codigo: 565, estado: 'no-lugar', atrasada: false, nome: NOME }]);
  });

  it('falta um envelope, ou a caixa inteira saiu', () => {
    expect(uma(c => levarEnvelope(c, 10, 'Clara', HA_4))[0]).toMatchObject({ estado: 'falta-envelope', atrasada: false, nome: NOME + ', envelope 10/2026 com Clara' });
    expect(uma(c => levarCaixa(c, 'Vitor', HA_4))[0]).toMatchObject({ estado: 'retirada', atrasada: false, nome: NOME + ', com Vitor' });
    // o envelope saiu antes e depois foi a caixa: vale a caixa
    expect(uma(c => levarCaixa(levarEnvelope(c, 10, 'Clara', HA_8), 'Vitor', HA_4))[0])
      .toMatchObject({ estado: 'retirada', atrasada: true, nome: NOME + ', envelope 10/2026 com Clara, com Vitor, há mais de 7 dias' });
  });

  it('atraso: 7 dias ainda não, 8 sim; sem agora, nunca', () => {
    expect(uma(c => levarEnvelope(c, 10, 'Clara', HA_7))[0].atrasada).toBe(false);
    expect(uma(c => levarEnvelope(c, 10, 'Clara', HA_8))[0]).toMatchObject({ atrasada: true, nome: NOME + ', envelope 10/2026 com Clara, há mais de 7 dias' });
    expect(uma(c => levarCaixa(c, 'Vitor', HA_8))[0].nome).toBe(NOME + ', com Vitor, há mais de 7 dias');
    expect(mapaDoArquivo([levarCaixa(caixa(), 'Vitor', HA_8)]).linhas[0][0].marcas[0].atrasada).toBe(false);
  });

  it('o que já foi devolvido não conta', () => {
    const c = levarCaixa(caixa(), 'Vitor', HA_8);
    expect(em([{ ...c, retiradas: c.retiradas.map(r => ({ ...r, devolvidaEm: HA_4 })) }], 1, 1)).toMatchObject({ fora: 0, retiradoCurto: '', marcas: [{ estado: 'no-lugar', atrasada: false }] });
  });

  it('muitos envelopes retirados: escreve três e conta o resto', () => {
    const c = [1, 2, 3, 4, 5].reduce((x, m) => levarEnvelope(x, m, 'Clara', HA_4), comMeses(14, 2026, [1, 2, 3, 4, 5]));
    expect(em([c], 1, 1).marcas[0].nome).toBe('14 EMPRESA DE MENTIRA 14 · Caixa 001 · 2026 · PJ-F, envelope 01/2026 com Clara, envelope 02/2026 com Clara, envelope 03/2026 com Clara e mais 2');
  });

  it('o menor código primeiro, sem a que saiu do escritório; fileira vazia, nenhuma', () => {
    const cs = [empresa(903), empresa(14), empresa(33, { ano: 2025 }), empresa(33), { ...empresa(27), devolvidaEm: '2026-02-05' }];
    expect(em(cs, 1, 1).marcas.map(m => m.id)).toEqual(['14-2026-F-001', '33-2026-F-001', '33-2025-F-001', '903-2026-F-001']);
    expect(em(cs, 1, 2).marcas).toEqual([]);
  });
});

describe('quais caixas cabem na tábua', () => {
  const marcas = (n: number, estados: Record<number, MarcaDaCaixa['estado']> = {}): MarcaDaCaixa[] =>
    Array.from({ length: n }, (_, i) => ({ id: 'c' + (i + 1), codigo: i + 1, estado: estados[i + 1] ?? 'no-lugar', atrasada: false, nome: '' }));
  const vistas = (...a: Parameters<typeof caixasAVista>) => { const r = caixasAVista(...a); return [r.visiveis.map(m => m.codigo), r.mais]; };

  it('cabendo todas, todas; senão o último lugar é o +N', () => {
    expect(vistas(marcas(0), 5)).toEqual([[], 0]);
    expect(vistas(marcas(5), 5)).toEqual([[1, 2, 3, 4, 5], 0]);
    expect(vistas(marcas(6), 5)).toEqual([[1, 2, 3, 4], 2]);
  });

  it('as com algo retirado aparecem sempre, na ordem', () => {
    expect(vistas(marcas(19, { 12: 'retirada', 18: 'falta-envelope' }), 5)).toEqual([[1, 2, 12, 18], 15]);
  });

  it('mais retiradas do que lugares: as primeiras delas', () => {
    expect(vistas(marcas(8, { 3: 'retirada', 4: 'retirada', 5: 'falta-envelope', 6: 'retirada', 8: 'retirada' }), 4)).toEqual([[3, 4, 5], 5]);
  });

  it('a achada na busca passa na frente até das retiradas', () => {
    const ms = marcas(8, { 3: 'retirada', 4: 'retirada', 5: 'retirada' });
    expect(vistas(ms, 4, new Set(['c7']))).toEqual([[3, 4, 7], 5]);
    expect(vistas(ms, 4, new Set(['de outra fileira']))).toEqual([[3, 4, 5], 5]);
  });

  it('menos de 2 lugares conta como 2', () => {
    expect(vistas(marcas(2), 1)).toEqual([[1, 2], 0]);
    expect(vistas(marcas(3), 1)).toEqual([[1], 2]);
    expect(vistas(marcas(3), 0, new Set(['c3']))).toEqual([[3], 2]);
    // a largura que ainda não foi medida
    expect(vistas(marcas(10), NaN)).toEqual([[1], 9]);
  });
});

describe('o ano da placa e os outros anos', () => {
  const na = (local: string, ...anos: number[]) => anos.map((ano, i) => empresa(100 + i, { ano, local }));
  const placa = (cs: Caixa[]) => mapaDe(cs).resumoDasPrateleiras[0].anoDaPlaca;

  it('a placa leva o ano de mais da metade; a metade exata não', () => {
    expect(placa([])).toBeNull();
    expect(placa(na('P1-F1', 2024))).toBe(2024);
    expect(placa([...na('P1-F1', 2024, 2024), ...na('P1-F2', 2022)])).toBe(2024);
    expect(placa([...na('P1-F1', 2024, 2024), ...na('P1-F2', 2022, 2023)])).toBeNull();
    expect(placa(na('P1-F1', 2024, 2023, 2022))).toBeNull();
  });

  it('com ano na placa', () => {
    const cs = [
      ...na('P1-F1', ...Array.from({ length: 20 }, () => 2024)), ...na('P1-F2', 2024, 2022), ...na('P1-F3', 2024, 2022, 2021), ...na('P1-F4', 2024, 2022, 2020, 2019),
      ...na('P1-F5', 2022), ...na('P1-F6', 2022, 2021), ...na('P1-F7', 2022, 2019, 2020),
    ];
    expect(placa(cs)).toBe(2024);
    expect(Array.from({ length: 7 }, (_, i) => em(cs, 1, i + 1).outrosAnos))
      .toEqual(['', 'também de 2022', 'também de 2021 e 2022', 'também de 2019 a 2022', 'só de 2022', 'só de 2021 e 2022', 'só de 2019 a 2022']);
    expect(em(cs, 2, 1).outrosAnos).toBe('');
  });

  it('sem ano na placa', () => {
    const cs = [...na('P1-F1', 2022), ...na('P1-F2', 2021, 2022), ...na('P1-F3', 2019, 2020, 2022, 2021)];
    expect(placa(cs)).toBeNull();
    expect([1, 2, 3, 4].map(f => em(cs, 1, f).outrosAnos)).toEqual(['de 2022', 'de 2021 e 2022', 'de 2019 a 2022', '']);
  });
});

describe('o que a tábua escreve do retirado, a dica e o nome', () => {
  it('o texto curto: nada, uma coisa, duas', () => {
    const c = caixa({}, [1, 2]);
    expect(em([c], 1, 1).retiradoCurto).toBe('');
    expect(em([levarEnvelope(c, 1, 'Clara', HA_4)], 1, 1)).toMatchObject({ retiradoCurto: '565 com Clara', rotuloDeFora: '1 retirado' });
    expect(em([levarEnvelope(levarEnvelope(c, 1, 'Clara', HA_4), 2, 'Vitor', HA_4)], 1, 1)).toMatchObject({ retiradoCurto: '2 retirados', rotuloDeFora: '2 retirados' });
    // só o primeiro nome, até 12 letras
    expect(em([levarCaixa(c, 'Clara Exemplo de Souza', HA_4)], 1, 1).retiradoCurto).toBe('565 com Clara');
    expect(em([levarCaixa(c, 'Wolfgangamadeus Exemplo', HA_4)], 1, 1).retiradoCurto).toBe('565 com Wolfgangamad');
  });

  const oito = (mexer: Record<number, (c: Caixa) => Caixa> = {}) => [14, 27, 33, 41, 339, 577, 901, 902].map(codigo => (mexer[codigo] ?? (c => c))(comMeses(codigo, 2024, [5], { local: 'P5-F2' })));

  it('sem nada retirado', () => {
    expect(em(oito(), 5, 2)).toMatchObject({ titulo: '8 caixas de 2024', nome: 'Prateleira 5, Fileira 2: 8 caixas de 2024' });
    expect(em([empresa(14)], 1, 1)).toMatchObject({ titulo: '1 caixa de 2026', nome: 'Prateleira 1, Fileira 1: 1 caixa de 2026' });
    expect(em(oito(), 4, 1)).toMatchObject({ titulo: '', nome: 'Prateleira 4, Fileira 1: vazia', retiradoCurto: '' });
  });

  it('anos misturados', () => {
    const cs = [2024, 2024, 2022, 2022, 2024].map((ano, i) => empresa(14 + i, { ano }));
    expect(em(cs, 1, 1)).toMatchObject({ titulo: '5 caixas de 2022 e 2024', nome: 'Prateleira 1, Fileira 1: 5 caixas de 2022 e 2024' });
  });

  it('com retirado, a segunda linha da dica', () => {
    const cs = oito({ 33: c => levarEnvelope(c, 5, 'Clara', HA_4), 902: c => levarCaixa(c, 'Vitor', HA_7) });
    expect(em(cs, 5, 2)).toMatchObject({
      titulo: '8 caixas de 2024\nRetirado: envelope 05/2024 da 33, com Clara; a caixa da 902, com Vitor', nome: 'Prateleira 5, Fileira 2: 8 caixas de 2024, 2 retirados',
    });
    expect(em(oito({ 33: c => levarEnvelope(c, 5, 'Clara', HA_4) }), 5, 2).nome).toBe('Prateleira 5, Fileira 2: 8 caixas de 2024, 1 retirado');
  });

  it('com atraso, e com mais de três', () => {
    expect(em(oito({ 902: c => levarCaixa(c, 'Vitor', HA_8) }), 5, 2)).toMatchObject({
      titulo: '8 caixas de 2024\nRetirado: a caixa da 902, com Vitor, há mais de 7 dias', nome: 'Prateleira 5, Fileira 2: 8 caixas de 2024, 1 retirado, há mais de 7 dias',
    });
    const sair = (c: Caixa) => levarCaixa(c, 'Clara', HA_4);
    expect(em(oito({ 14: sair, 27: sair, 33: sair, 41: sair, 339: sair }), 5, 2).titulo)
      .toBe('8 caixas de 2024\nRetirado: a caixa da 14, com Clara; a caixa da 27, com Clara; a caixa da 33, com Clara e mais 2');
  });
});

describe('o que há no lugar escolhido', () => {
  const la = (cs: Caixa[], prateleira = 1, fileira = 1) => oQueHaNoLugar(mapaDe(cs), { prateleira, fileira });
  const de2024 = (...codigos: number[]) => codigos.map(codigo => empresa(codigo, { ano: 2024 }));

  it('conta, diz o ano e os três primeiros códigos', () => {
    expect(la(de2024(14, 27, 901, 902, 903))).toBe('Lá já tem 5 caixas de 2024: 14, 27, 901 e mais 2.');
    expect(la(de2024(14))).toBe('Lá já tem 1 caixa de 2024: 14.');
    expect(la(de2024(14, 27, 901))).toBe('Lá já tem 3 caixas de 2024: 14, 27 e 901.');
    // duas caixas da mesma empresa: o código uma vez
    expect(la([...de2024(14), empresa(14, { ano: 2024, numero: 2 })])).toBe('Lá já tem 2 caixas de 2024: 14.');
    expect(la([...de2024(14, 27, 33), empresa(901, { ano: 2022 }), empresa(902, { ano: 2022 })])).toBe('Lá já tem 5 caixas de 2022 e 2024: 14, 27, 33 e mais 2.');
  });

  it('vazia, ou um lugar que o mapa não tem', () => {
    expect(la(de2024(14), 1, 2)).toBe('Essa fileira está vazia.');
    expect(la(de2024(14), 9, 1)).toBe('Essa fileira está vazia.');
  });
});

describe('o resumo de uma lista', () => {
  const ATE = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  const resumo = (...cs: Caixa[]) => resumoDaLista(cs.map(c => linhaDaCaixa(c, AGORA)));
  const varias = (n: number, ano: number, meses: number[], primeiro = 14) => ATE(n).map(i => comMeses(primeiro + i, ano, meses));

  it('todas iguais: tudo na frase e nada nas linhas', () => {
    expect(resumo(...varias(8, 2024, ATE(12)))).toEqual({ frase: '8 caixas de 2024 · PJ-F · jan–dez', mesesComuns: 'jan–dez', mostrar: { ano: false, caixa: false, tipo: false, envelopes: false } });
  });

  it('uma linha: a frase diz os meses dela, sem comum', () => {
    expect(resumo(comMeses(14, 2026, ATE(11)))).toEqual({ frase: '1 caixa de 2026 · PJ-F · jan–nov', mesesComuns: '', mostrar: { ano: false, caixa: false, tipo: false, envelopes: true } });
    expect(resumo(empresa(14)).frase).toBe('1 caixa de 2026 · PJ-F · sem envelopes');
  });

  it('a maioria', () => {
    expect(resumo(...varias(3, 2024, ATE(12)), ...varias(2, 2024, [1], 90))).toMatchObject({ frase: '5 caixas de 2024 · PJ-F · quase todas jan–dez', mesesComuns: 'jan–dez', mostrar: { envelopes: true } });
  });

  it('sem maioria (a metade exata não é), a frase não diz os meses', () => {
    expect(resumo(...varias(2, 2024, ATE(12)), ...varias(2, 2024, [1], 90))).toMatchObject({ frase: '4 caixas de 2024 · PJ-F', mesesComuns: '', mostrar: { envelopes: true } });
  });

  it('sem envelopes', () => {
    expect(resumo(...varias(3, 2024, []))).toMatchObject({ frase: '3 caixas de 2024 · PJ-F · sem envelopes', mesesComuns: 'nenhum', mostrar: { envelopes: false } });
    expect(resumo(...varias(3, 2024, []), comMeses(90, 2024, [1]))).toMatchObject({ frase: '4 caixas de 2024 · PJ-F · quase todas sem envelopes', mesesComuns: 'nenhum', mostrar: { envelopes: true } });
  });

  it('nada em comum: só a contagem', () => {
    const r = resumo(comMeses(14, 2026, [1]), comMeses(14, 2025, [2]), comMeses(27, 2026, [3], { tipo: 'PJ-C', departamento: 'Contábil' }), comMeses(33, 2026, [4], { numero: 2 }), comMeses(41, 2024, [5]));
    expect(r).toEqual({ frase: '5 caixas', mesesComuns: '', mostrar: { ano: true, caixa: true, tipo: true, envelopes: true } });
  });

  it('lista vazia: nada a dizer', () => {
    expect(resumo()).toEqual({ frase: '', mesesComuns: '', mostrar: { ano: false, caixa: false, tipo: false, envelopes: false } });
  });
});
