import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, AVISO_DAS_ETIQUETAS_AO_DESFAZER, CODIGOS_NA_CELULA, colunasDaLista, FOLHAS_SEM_PERGUNTAR, fraseDoDesfeito, fraseDoMovimento, mesesDosEnvelopes, ondeEstaoHoje, opcoesDeFileira,
  planoParaDesfazer, rotuloDeImprimirEtiquetas, rotuloDosCodigos, compararLugares, FILTRO_VAZIO, FILEIRA_1_EM_CIMA, fileirasDaPrateleira, fileiraVizinha, folhasDeEtiquetas, haQuantosDias, linhaDaCaixa, linhasDaLista, linhasDoLugar,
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
    expect(c).toMatchObject({ caixas: 3, rotulo: '3 caixas', fora: 3, rotuloDeFora: '3 retirados', anos: [2023, 2022], titulo: 'Anos 2023 e 2022', nome: 'Prateleira 4, Fileira 2: 2023 e 2022, 3 caixas, 3 retirados', rotuloDosAnos: '2023 e 2022', codigos: [565], faixaDeCodigos: '565', tipos: ['PJ-F'], atrasada: false });
    expect(celula([a], 4, 2)).toMatchObject({ rotulo: '1 caixa', titulo: 'Ano 2023' });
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

  it('o prazo, a que voltou para o cliente e a descartada', () => {
    expect(linhaDaCaixa(caixa({ ano: 2022 }), AGORA)).toMatchObject({ podeVoltar: true, aviso: 'já pode voltar para o cliente' });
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
    expect(com(2026).nome).toBe('Prateleira 1, Fileira 1: 2026, 1 caixa');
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
    expect(m.resumoDasPrateleiras[0]).toEqual({ prateleira: 1, caixas: 4, anos: [2025, 2023], rotuloDosAnos: '2025 e 2023', anoMaisComum: 2025 });
    expect(m.resumoDasPrateleiras[2]).toEqual({ prateleira: 3, caixas: 0, anos: [], rotuloDosAnos: '', anoMaisComum: null });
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
