import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, compararLugares, FILTRO_VAZIO, FILEIRA_1_EM_CIMA, fileirasDaPrateleira, fileiraVizinha, folhasDeEtiquetas, haQuantosDias, linhaDaCaixa, linhasDaLista, linhasDoLugar,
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
    expect(c).toMatchObject({ caixas: 3, rotulo: '3 caixas', fora: 3, rotuloDeFora: '3 fora', anos: [2023, 2022], titulo: 'Anos 2023 e 2022', nome: 'Prateleira 4, Fileira 2: 3 caixas, 3 fora' });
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
    expect(m.rotuloForaDasPrateleiras).toBe('Fora das prateleiras: 2 caixas');
    expect(linhasForaDasPrateleiras(m, AGORA).map(l => [l.local, l.lugar])).toEqual([['Sem lugar', null], ['Sala do Vitor', null]]);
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
