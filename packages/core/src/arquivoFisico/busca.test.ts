import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, empresasDoArquivo, lerBusca, montarCaixa, montarIndice, novosImpressos, responderBusca, retirar,
  type Caixa, type Departamento, type EmpresaDoArquivo, type EnvelopeImpresso, type RascunhoDaCaixa,
} from './index';

const CRIADA = '2026-11-19T12:00:00.000Z';
const AGORA = new Date('2026-12-23T15:00:00.000Z');
const HA_4_DIAS = '2026-12-19T15:00:00.000Z';
const EMPRESAS: EmpresaDoArquivo[] = [
  { codigo: 62, nome: 'FAZENDA EXEMPLO', regime: 'Física' }, { codigo: 565, nome: 'COMÉRCIO EXEMPLO LTDA', regime: 'Simples' },
  { codigo: 700, nome: 'POSTO 2000 LTDA', regime: 'Real' }, { codigo: 701, nome: 'SILVA MARTINS ME', regime: 'Simples' },
];
const TODOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const caixa = (r: Partial<RascunhoDaCaixa> = {}, meses: number[] = TODOS): Caixa => {
  const c = montarCaixa({ codigo: 565, nome: 'COMÉRCIO EXEMPLO LTDA', tipo: 'PJ-F', departamento: 'Fiscal', ano: 2026, numero: 1, arquivadaEm: '2026-11-19', local: 'P1-F2', observacoes: '', ...r }, 'Ana', CRIADA);
  return adicionarEnvelopes(c, meses.map(m => c.ano + '-' + String(m).padStart(2, '0')), c.departamento, '', 'Ana', CRIADA).caixa;
};
const impresso = (codigo: number, competencia: string, departamento: Departamento = 'Fiscal'): EnvelopeImpresso => novosImpressos([{ ref: { codigo, departamento, competencia }, nome: 'X' }], [], 'Clara', HA_4_DIAS)[0];
const buscar = (texto: string, caixas: Caixa[], impressos: EnvelopeImpresso[] = []) => responderBusca(texto, montarIndice(caixas, EMPRESAS, impressos), AGORA);
const uma = (texto: string, caixas: Caixa[], impressos: EnvelopeImpresso[] = []) => { const r = buscar(texto, caixas, impressos); expect(r.linhas).toHaveLength(1); return r.linhas[0]; };

describe('ler o que foi digitado', () => {
  const empresa = (e: string, ano: number | null, mes: number | null) => ({ tipo: 'empresa', empresa: e, ano, mes });
  it.each([
    ['565', '565', null, null], ['565 03/2026', '565', 2026, 3], ['565 3/2026', '565', 2026, 3], ['565 03/26', '565', 2026, 3], ['565 03 / 2026', '565', 2026, 3],
    ['565 03-2026', '565', 2026, 3], ['565 2026-03', '565', 2026, 3], ['565 03 2026', '565', 2026, 3], ['565 mar 2026', '565', 2026, 3], ['565 março/2026', '565', 2026, 3],
    ['565 MARÇO DE 2026', '565', 2026, 3], ['565 2025', '565', 2025, null], ['565 mar', '565', null, 3], ['565 03', '565', null, 3], ['03/2026 565', '565', 2026, 3],
    ['comércio exemplo 03/2026', 'comércio exemplo', 2026, 3], ['565 - 2025', '565', 2025, null], ['03/2026', '', 2026, 3], ['10 2025', '10', 2025, null],
  ])('%s', (texto, e, ano, mes) => { expect(lerBusca(texto)).toEqual(empresa(e, ano, mes)); });

  it('um número de quatro dígitos sozinho é código; mês que não existe não é data', () => {
    expect(lerBusca('2026')).toEqual(empresa('2026', null, null));
    expect(lerBusca('565 13/2026')).toEqual(empresa('565 13/2026', null, null));
    expect(lerBusca('mar')).toEqual(empresa('mar', null, null));
  });

  it('o lugar, de vários jeitos, e o vazio', () => {
    for (const t of ['P4-F2', 'p4 f2', 'prateleira 4 fileira 2', 'Prateleira 4 · Fileira 2']) expect(lerBusca(t)).toEqual({ tipo: 'lugar', lugar: { prateleira: 4, fileira: 2 } });
    expect(lerBusca('   ')).toEqual({ tipo: 'vazio' });
  });
});

describe('com mês, por envelope', () => {
  it('está na caixa', () => {
    const r = buscar('565 03/2026', [caixa()]);
    expect(r.dica).toBe('Procurando o envelope de 03/2026');
    expect(r.linhas).toHaveLength(1);
    expect(r.linhas[0]).toMatchObject({ caso: 'envelope-na-caixa', onde: 'Prateleira 1 · Fileira 2', codigo: 565, nome: 'COMÉRCIO EXEMPLO LTDA', rotuloDaCaixa: 'Caixa 001 · 2026 · PJ-F', resposta: '03/2026 na caixa', retirar: { envelope: 'e3' }, fora: [], guardarEm: [], criar: null });
  });

  it('está com alguém', () => {
    const l = uma('565 mar 2026', [retirar(caixa(), { envelope: 'e3' }, 'Clara', 'Conferir', HA_4_DIAS).caixa]);
    expect(l).toMatchObject({ caso: 'envelope-fora', resposta: '03/2026 com Clara há 4 dias', retirar: null });
    expect(l.fora.map(f => f.alvo)).toEqual([{ envelope: 'e3' }]);
  });

  it('a caixa inteira está com alguém; outro envelope fora não interessa', () => {
    const l = uma('565 03/2026', [retirar(caixa(), { envelope: null }, 'Vitor', '', HA_4_DIAS).caixa]);
    expect(l).toMatchObject({ caso: 'envelope-fora', resposta: '03/2026 com Vitor há 4 dias, na caixa inteira', retirar: null });
    expect(l.fora[0].alvo).toEqual({ envelope: null });
    expect(uma('565 03/2026', [retirar(caixa(), { envelope: 'e5' }, 'Clara', '', HA_4_DIAS).caixa])).toMatchObject({ caso: 'envelope-na-caixa', fora: [] });
  });

  it('impresso, falta arquivar: guarda na caixa do ano, ou cria', () => {
    const l = uma('565 03/2026', [caixa({}, [1, 2])], [impresso(565, '2026-03')]);
    expect(l).toMatchObject({ caso: 'envelope-impresso', resposta: '03/2026 impresso, falta arquivar', onde: 'Prateleira 1 · Fileira 2', criar: null, ref: { codigo: 565, departamento: 'Fiscal', competencia: '2026-03' } });
    expect(l.guardarEm.map(o => o.numero)).toEqual(['001']);
    expect(uma('565 03/2026', [], [impresso(565, '2026-03', 'Pessoal')])).toMatchObject({ caso: 'envelope-impresso', onde: '', caixa: null, guardarEm: [], criar: { codigo: 565, ano: 2026, departamento: 'Pessoal' } });
  });

  it('a caixa existe, mas ele não está nela', () => {
    const l = uma('565 03/2026', [caixa({}, [1, 2])]);
    expect(l).toMatchObject({ caso: 'envelope-falta', resposta: 'A caixa de 2026 existe, mas 03/2026 não está nela', caixa: { numero: 1 }, criar: null });
    expect(l.guardarEm).toHaveLength(1);
    const duas = uma('565 03/2026', [caixa({}, [1]), caixa({ numero: 2, local: 'P2-F1' }, [2])]);
    expect(duas).toMatchObject({ caixa: null, resposta: 'Há 2 caixas de 2026, mas 03/2026 não está nelas', onde: 'Prateleira 2 · Fileira 1 ou Prateleira 1 · Fileira 2' });
  });

  it('não há caixa do ano, e diz quais há', () => {
    const l = uma('565 03/2026', [caixa({ ano: 2025 }), caixa({ ano: 2024 })]);
    expect(l).toMatchObject({ caso: 'sem-caixa', onde: '', resposta: 'Não há caixa de 2026 para 565. Há de 2025 e 2024.', criar: { codigo: 565, ano: 2026, departamento: 'Fiscal' } });
    expect(uma('565 03/2026', []).resposta).toBe('Não há caixa de 2026 para 565.');
  });

  it('a caixa voltou para o cliente', () => {
    const saiu = { ...caixa({ ano: 2020 }), devolvidaEm: '2026-02-05', devolvidaPara: 'João' };
    expect(uma('565 03/2020', [saiu])).toMatchObject({ caso: 'saiu', onde: 'Com o cliente', resposta: 'Com o cliente desde 05/02/2026', retirar: null, guardarEm: [] });
    const semOMes = { ...caixa({ ano: 2020 }, [1]), devolvidaEm: '2026-02-05' };
    expect(uma('565 03/2020', [semOMes]).resposta).toBe('Com o cliente desde 05/02/2026 (03/2020 não está registrado nela)');
  });

  it('dois envelopes do mesmo mês e dois departamentos: uma linha de cada', () => {
    const c = adicionarEnvelopes(caixa(), ['2026-03'], 'Fiscal', 'Notas de entrada', 'Ana', CRIADA).caixa;
    const r = buscar('565 03/2026', [c, caixa({ departamento: 'Pessoal', tipo: 'PJ-P', numero: 1 }, [1])]);
    expect(r.linhas.map(l => l.resposta).sort()).toEqual(['03/2026 (Notas de entrada) na caixa', '03/2026 na caixa', 'A caixa de 2026 existe, mas 03/2026 não está nela'].sort());
    expect(new Set(r.linhas.map(l => l.chave)).size).toBe(3);
  });

  it('sem o ano, o mês em cada ano que tem caixa, o mais novo primeiro', () => {
    const r = buscar('565 mar', [caixa({ ano: 2024 }), caixa({ ano: 2025 }, [1])]);
    expect(r.linhas.map(l => l.resposta)).toEqual(['A caixa de 2025 existe, mas 03/2025 não está nela', '03/2024 na caixa']);
  });

  it('só o mês: os envelopes de todas as empresas, sem listar as que não têm caixa', () => {
    const r = buscar('03/2026', [caixa(), caixa({ codigo: 62, nome: 'FAZENDA EXEMPLO' })]);
    expect(r.linhas.map(l => l.codigo)).toEqual([62, 565]);
    expect(buscar('03/2026', [])).toMatchObject({ linhas: [], vazio: 'Nenhum envelope de 03/2026.' });
  });
});

describe('sem mês, por caixa', () => {
  it('as caixas da empresa, inclusive a que voltou para o cliente', () => {
    const r = buscar('565', [{ ...caixa({ ano: 2020 }), devolvidaEm: '2026-02-05' }, caixa(), caixa({ codigo: 62 })]);
    expect(r.dica).toBe('');
    expect(r.linhas.map(l => [l.caso, l.resposta, l.retirar])).toEqual([['caixa', '12 envelopes, jan–dez', { envelope: null }], ['saiu', 'Com o cliente desde 05/02/2026', null]]);
  });

  it('com ano: só a dele, ou a resposta de que não há', () => {
    const cs = [caixa(), caixa({ ano: 2025 }, [])];
    expect(uma('565 2025', cs)).toMatchObject({ caso: 'caixa', resposta: 'nenhum envelope' });
    expect(uma('565 2023', cs).resposta).toBe('Não há caixa de 2023 para 565. Há de 2026 e 2025.');
  });

  it('empresa sem caixa nenhuma oferece criar a do ano atual', () => {
    expect(uma('565', [])).toMatchObject({ caso: 'sem-caixa', resposta: 'Não há caixa para 565.', criar: { ano: 2026 } });
    expect(uma('565 2050', []).criar).toBeNull();
  });

  it('pelo nome, sem acento e em qualquer ordem; o código junto do nome também', () => {
    for (const t of ['comercio', 'exemplo comércio', '565 comercio', '565 — COMÉRCIO EXEMPLO LTDA']) expect(uma(t, [caixa()]).codigo).toBe(565);
    // a que tem caixa vem antes da que não tem
    expect(buscar('exemplo', [caixa()]).linhas.map(l => l.codigo)).toEqual([565, 62]);
  });

  it('o ano e o mês que são parte do nome não viram data', () => {
    expect(buscar('posto 2000', []).pedido).toEqual({ tipo: 'empresa', empresa: 'posto 2000', ano: null, mes: null });
    expect(uma('silva mar', []).codigo).toBe(701);
    expect(uma('posto 2000 2025', []).resposta).toBe('Não há caixa de 2025 para 700.');
  });

  it('pelo lugar: as caixas da fileira', () => {
    expect(buscar('P1-F2', [caixa({ local: 'Prateleira 1 · Fileira 2' }), caixa({ numero: 2, local: 'P1-F3' })]).linhas).toHaveLength(1);
    expect(buscar('P4-F2', []).vazio).toBe('Nenhuma caixa na Prateleira 4 · Fileira 2.');
  });

  it('pelo lugar escrito à mão e pelas observações da caixa e dos envelopes', () => {
    const comDefis = adicionarEnvelopes(caixa({ codigo: 62, nome: 'FAZENDA EXEMPLO' }), ['2026'], 'Fiscal', 'DEFIS', 'Ana', CRIADA).caixa;
    const cs = [caixa({ local: 'Sala do Vitor' }), comDefis, caixa({ codigo: 700, nome: 'POSTO 2000 LTDA', observacoes: 'Fiscalização' })];
    expect(uma('sala do vitor', cs).codigo).toBe(565);
    expect(uma('fiscalizacao', cs).codigo).toBe(700);
    expect(uma('defis', cs)).toMatchObject({ codigo: 62, resposta: '13 envelopes, jan–dez. 2026 (ano todo) (DEFIS)' });
  });

  it('nada achado, e o campo vazio', () => {
    expect(buscar('xyz', [caixa()])).toMatchObject({ linhas: [], vazio: 'Nenhuma empresa com "xyz".' });
    expect(buscar('999', [caixa()]).vazio).toBe('Nenhuma empresa com "999".');
    expect(buscar(' ', [caixa()])).toMatchObject({ pedido: { tipo: 'vazio' }, linhas: [], vazio: '' });
  });
});

describe('as empresas e o índice', () => {
  it('sem as sem código, sem repetir, com o regime do Cadastro por cima', () => {
    const lista = [{ codigo: 1, nome: 'A', regime: 'Simples' }, { codigo: null, nome: 'B', regime: '' }, { codigo: 1, nome: 'A de novo', regime: 'Real' }, { codigo: 2, nome: 'C', regime: 'Real' }];
    expect(empresasDoArquivo(lista, c => (c === 1 ? 'Presumido' : ''))).toEqual([{ codigo: 1, nome: 'A', regime: 'Presumido' }, { codigo: 2, nome: 'C', regime: 'Real' }]);
  });

  it('a empresa que só existe nas caixas é achada; o impresso já guardado ou arquivado não espera', () => {
    const i = montarIndice([caixa(), caixa({ codigo: 999, nome: 'ANTIGA LTDA' })], EMPRESAS, [impresso(565, '2026-03'), impresso(62, '2026-03'), { ...impresso(62, '2026-04'), arquivadoEm: CRIADA }]);
    expect(responderBusca('antiga', i, AGORA).linhas[0].codigo).toBe(999);
    expect([...i.impressos.keys()]).toEqual(['62-F-2026-03']);
  });

  it('2.000 caixas: a resposta de um código não varre as das outras empresas', () => {
    let lidas = 0;
    const caixas = Array.from({ length: 2000 }, (_, i) => {
      const c = caixa({ codigo: i % 500 + 1000, ano: 2026 - (i % 4), nome: 'E' + i }, []);
      const envelopes = c.envelopes;
      return Object.defineProperty(c, 'envelopes', { get: () => { lidas++; return envelopes; } });
    });
    const indice = montarIndice(caixas, EMPRESAS, []);
    lidas = 0;
    expect(responderBusca('1000 03/2026', indice, AGORA).linhas).toHaveLength(1);
    expect(lidas).toBeLessThan(200);
  });
});
