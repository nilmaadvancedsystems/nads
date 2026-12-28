import { describe, expect, it } from 'vitest';
import {
  adicionarEnvelopes, DICA_DA_BUSCA, empresasComAsDasCaixas, empresasDoArquivo, gruposDaResposta, lerBusca, montarCaixa, montarIndice, novosImpressos, ondeAcende, responderBusca, retirar,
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
    // a que não tem caixa não vira linha
    expect(buscar('exemplo', [caixa()]).linhas.map(l => l.codigo)).toEqual([565]);
  });

  it('o ano e o mês que são parte do nome não viram data', () => {
    expect(buscar('posto 2000', []).pedido).toEqual({ tipo: 'empresa', empresa: 'posto 2000', ano: null, mes: null });
    expect(buscar('silva mar', []).semCaixa.empresas.map(e => e.codigo)).toEqual([701]);
    expect(uma('posto 2000 2025', [caixa({ codigo: 700, nome: 'POSTO 2000 LTDA' })]).resposta).toBe('Não há caixa de 2025 para 700. Há de 2026.');
  });

  it('pelo lugar: as caixas da fileira', () => {
    expect(buscar('P1-F2', [caixa({ local: 'Prateleira 1 · Fileira 2' }), caixa({ numero: 2, local: 'P1-F3' })]).linhas).toHaveLength(1);
    expect(buscar('P4-F2', []).vazio).toBe('Nenhuma caixa na Prateleira 4 · Fileira 2.');
  });

  it('pelo lugar escrito à mão e pelas observações da caixa e dos envelopes', () => {
    const comDefis = adicionarEnvelopes(caixa({ codigo: 62, nome: 'FAZENDA EXEMPLO' }), ['2026'], 'Fiscal', 'DEFIS', 'Ana', CRIADA).caixa;
    const cs = [caixa({ local: 'Sala do Vitor' }), comDefis, caixa({ codigo: 700, nome: 'POSTO 2000 LTDA', observacoes: 'Fiscalização' })];
    // o lugar já está escrito na linha; a observação não está, e a linha diz qual foi
    expect(uma('sala do vitor', cs)).toMatchObject({ codigo: 565, achadaPor: '' });
    expect(uma('fiscalizacao', cs)).toMatchObject({ codigo: 700, achadaPor: 'Fiscalização' });
    expect(uma('defis', cs)).toMatchObject({ codigo: 62, resposta: '13 envelopes, jan–dez', achadaPor: '2026 (ano todo) (DEFIS)' });
    expect(uma('fiscalizacao 03/2026', cs)).toMatchObject({ resposta: '03/2026 na caixa', achadaPor: 'Fiscalização' });
    expect(uma('565', cs).achadaPor).toBe('');
  });

  it('nada achado, e o campo vazio', () => {
    expect(buscar('xyz', [caixa()])).toMatchObject({ linhas: [], vazio: 'Nenhuma empresa com "xyz".' });
    expect(buscar('999', [caixa()]).vazio).toBe('Não existe a empresa 999.');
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

// ---------------------------------------------------------------------------------------------------------------------
// a tela que o dono pediu para melhorar (23/12/2026)
// ---------------------------------------------------------------------------------------------------------------------

const DA_CASA: EmpresaDoArquivo[] = [
  { codigo: 14, nome: 'ALFA COMERCIO LTDA', regime: 'Simples' }, { codigo: 27, nome: 'BETA SERVICOS LTDA', regime: 'Real' },
  { codigo: 33, nome: 'GAMA TRANSPORTES LTDA', regime: 'Simples' }, { codigo: 901, nome: 'EXEMPLO COMERCIO DE ALIMENTOS LTDA', regime: 'Simples' },
];
const alfa = (r: Partial<RascunhoDaCaixa> = {}, meses: number[] = TODOS) => caixa({ codigo: 14, nome: 'ALFA COMERCIO LTDA', ...r }, meses);
const pessoal = { tipo: 'PJ-P', departamento: 'Pessoal' } as const;
const naCasa = (texto: string, caixas: Caixa[], impressos: EnvelopeImpresso[] = [], empresas = DA_CASA) => responderBusca(texto, montarIndice(caixas, empresas, impressos), AGORA);
const NENHUMA = { quantas: 0, empresas: [], rotulo: '' };

describe('uma lista só de empresas', () => {
  it('junta as que só existem nas caixas, com o nome da mais recente, em ordem de código', () => {
    const cs = [caixa({ codigo: 41, nome: 'DELTA ANTIGA LTDA', ano: 2024 }), caixa({ codigo: 41, nome: 'DELTA AGROPECUARIA LTDA' }), alfa({ nome: 'ALFA ANTIGA LTDA' })];
    expect(empresasComAsDasCaixas([DA_CASA[1], DA_CASA[0], { ...DA_CASA[0], nome: 'REPETIDA' }], cs)).toEqual([DA_CASA[0], DA_CASA[1], { codigo: 41, nome: 'DELTA AGROPECUARIA LTDA', regime: '' }]);
  });

  it('o provisório da caixa mais recente dá lugar ao nome de outra; sem outra, fica', () => {
    const cs = [caixa({ codigo: 41, nome: 'DELTA AGROPECUARIA LTDA', ano: 2024 }), caixa({ codigo: 41, nome: 'Empresa 41' }), caixa({ codigo: 42, nome: 'Empresa 42' })];
    expect(empresasComAsDasCaixas([], cs).map(e => e.nome)).toEqual(['DELTA AGROPECUARIA LTDA', 'Empresa 42']);
    expect(empresasComAsDasCaixas([], [])).toEqual([]);
  });
});

describe('o nome escrito na caixa', () => {
  const antiga = alfa({ nome: 'ALFA ANTIGA S/A' });

  it('o índice guarda todos, sem repetir por causa de acento ou maiúscula', () => {
    const i = montarIndice([antiga, alfa({ nome: 'Alfa Comércio Ltda', ano: 2025 })], DA_CASA, []);
    expect(i.nomes.get(14)).toEqual(['ALFA COMERCIO LTDA', 'ALFA ANTIGA S/A']);
  });

  it('o do cadastro e o da caixa acham, e a linha mostra o da caixa', () => {
    for (const t of ['alfa comercio', 'ANTÍGA', '14', 'alfa antiga s/a']) expect(naCasa(t, [antiga]).linhas.map(l => l.empresa)).toEqual(['14 ALFA ANTIGA S/A']);
    expect(naCasa('14 03/2026', [antiga]).linhas[0].nome).toBe('ALFA ANTIGA S/A');
    expect(naCasa('14 03/2026', [alfa({ nome: 'ALFA ANTIGA S/A' }, [1])]).linhas[0]).toMatchObject({ caso: 'envelope-falta', nome: 'ALFA ANTIGA S/A' });
    expect(naCasa('14 2020', [antiga]).linhas[0]).toMatchObject({ caso: 'sem-caixa', nome: 'ALFA ANTIGA S/A' });
    expect(naCasa('P1-F2', [antiga]).linhas[0].nome).toBe('ALFA ANTIGA S/A');
  });

  it('a empresa que só existe na caixa', () => {
    expect(naCasa('delta', [caixa({ codigo: 41, nome: 'DELTA AGROPECUARIA LTDA' })]).linhas[0].empresa).toBe('41 DELTA AGROPECUARIA LTDA');
  });

  it("o provisório 'Empresa 14' dá lugar ao do cadastro; sem cadastro, fica", () => {
    const provisoria = alfa({ nome: 'Empresa 14' });
    for (const t of ['14', 'alfa', 'P1-F2', '2026', '14 03/2026']) expect(naCasa(t, [provisoria]).linhas.map(l => l.nome)).toEqual(['ALFA COMERCIO LTDA']);
    expect(naCasa('41', [caixa({ codigo: 41, nome: 'Empresa 41' })]).linhas[0].nome).toBe('Empresa 41');
  });
});

describe('o nome parcial e as empresas sem caixa', () => {
  it('só as com caixa viram linha; as outras vão para semCaixa', () => {
    const r = naCasa('com', [alfa()]);
    expect(r.linhas.map(l => l.codigo)).toEqual([14]);
    expect(r.semCaixa).toEqual({ quantas: 1, empresas: [DA_CASA[3]], rotulo: '1 empresa com "com" ainda não tem caixa' });
    expect(naCasa('ltda', [alfa()]).semCaixa).toMatchObject({ quantas: 3, rotulo: '3 empresas com "ltda" ainda não têm caixa' });
    expect(naCasa('alfa', [alfa()]).semCaixa).toEqual(NENHUMA);
  });

  it('todas sem caixa: o vazio não diz que a empresa não existe', () => {
    expect(naCasa('gama', [alfa()])).toMatchObject({ linhas: [], vazio: 'Nenhuma caixa de empresa com "gama".', semCaixa: { quantas: 1 } });
  });

  it('o código exato, o código com o nome e o nome completo respondem direto, com o nome do cadastro', () => {
    for (const t of ['33', '33 gama', 'Gama Transportes Ltda']) {
      const r = naCasa(t, [alfa()]);
      expect(r.linhas).toHaveLength(1);
      expect(r.linhas[0]).toMatchObject({ caso: 'sem-caixa', empresa: '33 GAMA TRANSPORTES LTDA', onde: '', resposta: 'Não há caixa para 33.' });
      expect(r.semCaixa).toEqual(NENHUMA);
    }
  });

  it('a que tem caixa de outro ano continua respondendo; a com impresso também', () => {
    expect(naCasa('alfa 2024', [alfa()]).linhas[0].resposta).toBe('Não há caixa de 2024 para 14. Há de 2026.');
    expect(naCasa('gama 03/2026', [], [impresso(33, '2026-03')])).toMatchObject({ linhas: [{ caso: 'envelope-impresso', nome: 'GAMA TRANSPORTES LTDA' }], semCaixa: NENHUMA });
  });
});

describe('o departamento', () => {
  const cs = [alfa(), alfa(pessoal, [1, 2]), alfa({ ...pessoal, ano: 2025 }), caixa({ codigo: 27, nome: 'BETA SERVICOS LTDA' })];
  const chaves = (t: string) => naCasa(t, cs).linhas.map(l => l.caixa?.id);

  it.each([
    ['565 fiscal', '565', null, null, 'Fiscal'], ['565 Contábil', '565', null, null, 'Contábil'], ['565 contabil 2025', '565', 2025, null, 'Contábil'], ['dp 565 03/2026', '565', 2026, 3, 'Pessoal'],
    ['565 03/2026 PESSOAL', '565', 2026, 3, 'Pessoal'], ['565 - fiscal', '565', null, null, 'Fiscal'],
  ])('lê %s', (texto, empresa, ano, mes, departamento) => { expect(lerBusca(texto)).toEqual({ tipo: 'empresa', empresa, ano, mes, departamento }); });

  it('junto do código ou do nome, só as caixas dele', () => {
    expect(chaves('14 fiscal')).toEqual(['14-2026-F-001']);
    for (const t of ['14 pessoal', '14 DP', 'alfa pessoal']) expect(chaves(t)).toEqual(['14-2026-P-001', '14-2025-P-001']);
    expect(chaves('alfa dp 2025')).toEqual(['14-2025-P-001']);
    expect(naCasa('14 pessoal 03/2026', cs).linhas.map(l => l.resposta)).toEqual(['A caixa de 2026 existe, mas 03/2026 não está nela']);
    expect(naCasa('14 fiscal 03/2026', cs).linhas.map(l => l.rotuloDaCaixa)).toEqual(['Caixa 001 · 2026 · PJ-F']);
  });

  it('sem caixa do departamento, diz de quais há', () => {
    expect(naCasa('14 contábil', cs).linhas).toMatchObject([{ resposta: 'Não há caixa do Contábil para 14. Há do Fiscal e do Pessoal.', criar: { codigo: 14, ano: 2026, departamento: 'Contábil' } }]);
    expect(naCasa('14 pessoal 2024', cs).linhas[0].resposta).toBe('Não há caixa do Pessoal de 2024 para 14. Há de 2026 e 2025.');
  });

  it('sozinho, ou no nome da empresa, é nome', () => {
    const comNome = [...DA_CASA, { codigo: 41, nome: 'EXEMPLO PESSOAL LTDA', regime: '' }];
    const dela = caixa({ codigo: 41, nome: 'EXEMPLO PESSOAL LTDA' });
    expect(naCasa('pessoal', [...cs, dela], [], comNome).linhas.map(l => l.codigo)).toEqual([41]);
    expect(naCasa('exemplo pessoal', [...cs, dela], [], comNome).linhas.map(l => l.codigo)).toEqual([41]);
    expect(naCasa('fiscal', cs)).toMatchObject({ pedido: { empresa: 'fiscal' }, linhas: [], vazio: 'Nenhuma empresa com "fiscal".' });
    expect(naCasa('xyz fiscal', cs).vazio).toBe('Nenhuma empresa com "xyz fiscal".');
    expect(naCasa('999 fiscal', cs).vazio).toBe('Não existe a empresa 999.');
    // a observação com a palavra continua achando
    expect(naCasa('intimação fiscal', [alfa({ observacoes: 'Intimação fiscal' })]).linhas).toHaveLength(1);
  });
});

describe('a prateleira inteira e o ano', () => {
  it('P4: as caixas dela, na ordem das fileiras', () => {
    const cs = [alfa({ local: 'P4-F3' }), caixa({ codigo: 27, local: 'Prateleira 4 · Fileira 1' }), caixa({ codigo: 33, local: 'P4-F2' }), alfa({ numero: 2, local: 'P4-F1' }), alfa({ numero: 3, local: 'P1-F4' }), { ...alfa({ ano: 2020, local: 'P4-F1' }), devolvidaEm: '2026-02-05' }];
    for (const t of ['P4', 'p4', 'p 4', 'prateleira 4', 'Prateleira 4']) {
      const r = naCasa(t, cs);
      expect(r.pedido).toEqual({ tipo: 'prateleira', prateleira: 4 });
      expect(r.linhas.map(l => [l.onde, l.codigo])).toEqual([['Prateleira 4 · Fileira 1', 14], ['Prateleira 4 · Fileira 1', 27], ['Prateleira 4 · Fileira 2', 33], ['Prateleira 4 · Fileira 3', 14]]);
    }
    expect(naCasa('P5', cs)).toMatchObject({ linhas: [], vazio: 'Nenhuma caixa na Prateleira 5.' });
  });

  const de2023 = [alfa({ ano: 2023 }), alfa(), caixa({ codigo: 27, nome: 'BETA SERVICOS LTDA', ano: 2023 })];

  it('2023 sozinho: as caixas do ano', () => {
    for (const t of ['2023', 'ano 2023', 'ANO DE 2023']) expect(naCasa(t, de2023)).toMatchObject({ pedido: { tipo: 'ano', ano: 2023 }, linhas: [{ codigo: 14, caixa: { ano: 2023 } }, { codigo: 27, caixa: { ano: 2023 } }], tambem: null });
    expect(naCasa('2022', de2023)).toMatchObject({ linhas: [], vazio: 'Nenhuma caixa de 2022.' });
  });

  it('a empresa com o código 2023 responde primeiro, e a resposta oferece o ano', () => {
    const empresas = [...DA_CASA, { codigo: 2023, nome: 'EXEMPLO EMPRESA NOVA LTDA', regime: '' }];
    const r = naCasa('2023', de2023, [], empresas);
    expect(r.linhas.map(l => l.empresa)).toEqual(['2023 EXEMPLO EMPRESA NOVA LTDA']);
    expect(r.tambem).toEqual({ rotulo: 'Ver as caixas do ano 2023', texto: 'ano 2023' });
    expect(naCasa('ano 2023', de2023, [], empresas).linhas.map(l => l.codigo)).toEqual([14, 27]);
    // sem caixa do ano, não há o que oferecer
    expect(naCasa('2023', [alfa()], [], empresas).tambem).toBeNull();
    expect(naCasa('14', de2023).tambem).toBeNull();
  });

  it('só vale como ano de 2000 ao ano que vem', () => {
    expect(naCasa('2027', []).pedido).toEqual({ tipo: 'ano', ano: 2027 });
    for (const t of ['2028', '1999']) expect(naCasa(t, de2023)).toMatchObject({ pedido: { tipo: 'empresa', empresa: t, ano: null }, vazio: 'Não existe a empresa ' + t + '.' });
    for (const t of ['ano 2028', 'ano 1999']) expect(naCasa(t, de2023)).toMatchObject({ pedido: { tipo: 'empresa', empresa: t, ano: null }, vazio: 'Nenhuma empresa com "' + t + '".' });
  });
});

describe('os textos da linha', () => {
  it('no lugar, sem prateleira, com o cliente e descartada', () => {
    const textos = (c: Caixa) => { const l = naCasa('14', [c]).linhas[0]; return [l.onde, l.empresa, l.rotuloDaCaixa, l.resposta]; };
    expect(textos(alfa({ local: 'P5-F2' }))).toEqual(['Prateleira 5 · Fileira 2', '14 ALFA COMERCIO LTDA', 'Caixa 001 · 2026 · PJ-F', '12 envelopes, jan–dez']);
    expect(textos(alfa({ local: '' }))[0]).toBe('Sem prateleira');
    expect(textos({ ...alfa({ ano: 2020 }), devolvidaEm: '2026-02-05' })).toEqual(['Com o cliente', '14 ALFA COMERCIO LTDA', 'Caixa 001 · 2020 · PJ-F', 'Com o cliente desde 05/02/2026']);
    expect(textos({ ...alfa({ ano: 2020 }), descartadaEm: '2026-02-05' })).toEqual(['Descartada', '14 ALFA COMERCIO LTDA', 'Caixa 001 · 2020 · PJ-F', 'Descartada em 05/02/2026']);
  });

  it('a caixa que falta receber o envelope também diz Sem prateleira; as duas palavras acham', () => {
    expect(naCasa('14 03/2026', [alfa({ local: '' }, [1])]).linhas[0].onde).toBe('Sem prateleira');
    for (const t of ['sem prateleira', 'sem lugar']) expect(naCasa(t, [alfa({ local: '' }), alfa({ numero: 2 })]).linhas).toHaveLength(1);
    // "prateleira" não traz a que não está em nenhuma
    expect(naCasa('prateleira', [alfa({ local: '' }), alfa({ numero: 2 })]).linhas.map(l => l.caixa?.numero)).toEqual([2]);
  });

  it('a dica do campo e o texto vazio', () => {
    expect(DICA_DA_BUSCA).toBe('Empresa e mês, como 565 03/2026');
    expect(naCasa('  ', [alfa()])).toEqual({ pedido: { tipo: 'vazio' }, linhas: [], vazio: '', comecamCom: [], semCaixa: NENHUMA, tambem: null });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// o que a verificação achou (23/12/2026)
// ---------------------------------------------------------------------------------------------------------------------

describe('o que a verificação achou', () => {
  const DO_PESSOAL: EmpresaDoArquivo = { codigo: 41, nome: 'EXEMPLO PESSOAL LTDA', regime: '' };
  const beta = (r: Partial<RascunhoDaCaixa> = {}) => caixa({ codigo: 27, nome: 'BETA SERVICOS LTDA', ...r });
  const gama = (r: Partial<RascunhoDaCaixa> = {}) => caixa({ codigo: 33, nome: 'GAMA TRANSPORTES LTDA', ...r });

  it('departamento e ano, sem empresa com esse código: a palavra é nome e o número é o ano', () => {
    const dela = caixa({ codigo: 41, nome: DO_PESSOAL.nome, ano: 2025 });
    for (const t of ['pessoal 2025', '2025 pessoal']) expect(naCasa(t, [alfa(), dela], [], [...DA_CASA, DO_PESSOAL])).toMatchObject({ pedido: { empresa: 'pessoal', ano: 2025 }, linhas: [{ codigo: 41 }] });
    const fiscal = naCasa('fiscal 2025', [alfa({ ano: 2025 })]);
    expect(fiscal).toMatchObject({ linhas: [], vazio: 'Nenhuma empresa com "fiscal".' });
    expect(fiscal.pedido).toEqual({ tipo: 'empresa', empresa: 'fiscal', ano: 2025, mes: null });
    // pela observação, no ano pedido, como antes
    expect(naCasa('fiscal 2025', [alfa({ ano: 2025, observacoes: 'Intimação fiscal' }), alfa({ observacoes: 'Intimação fiscal' })]).linhas.map(l => l.caixa?.ano)).toEqual([2025]);
  });

  it('departamento e um código que também é ano: a empresa, quando ela existe', () => {
    const nova: EmpresaDoArquivo = { codigo: 2025, nome: 'EXEMPLO EMPRESA NOVA LTDA', regime: '' };
    const dela = { codigo: 2025, nome: nova.nome };
    expect(naCasa('fiscal 2025', [caixa(dela), caixa({ ...dela, ...pessoal })], [], [...DA_CASA, nova])).toMatchObject({ pedido: { empresa: '2025', departamento: 'Fiscal' }, linhas: [{ caixa: { departamento: 'Fiscal' } }] });
  });

  it('a prateleira escrita à mão, sem a fileira, vem depois das que têm fileira', () => {
    const cs = [alfa({ local: 'Prateleira 4' }), beta({ local: 'P4, em cima' }), gama({ local: 'P4-F6' }), caixa({ codigo: 901, local: 'Em cima da prateleira 4' }),
      alfa({ numero: 2, local: 'Prateleira 40' }), alfa({ numero: 3, local: 'P14 no chão' }), alfa({ numero: 4, local: 'Prateleira 5' }), { ...alfa({ ano: 2020, local: 'Prateleira 4' }), devolvidaEm: '2026-02-05' }];
    for (const t of ['prateleira 4', 'P4']) {
      expect(naCasa(t, cs).linhas.map(l => [l.codigo, l.onde])).toEqual([[33, 'Prateleira 4 · Fileira 6'], [14, 'Prateleira 4'], [27, 'P4, em cima'], [901, 'Em cima da prateleira 4']]);
    }
    expect(naCasa('P4', [alfa({ local: 'Prateleira 40' })])).toMatchObject({ linhas: [], vazio: 'Nenhuma caixa na Prateleira 4.' });
  });

  it('o nome que serve a várias não vira uma linha de "não há" para cada uma', () => {
    const cs = [alfa(), beta(), gama()];
    expect(naCasa('ltda contabil', cs)).toMatchObject({ linhas: [], vazio: 'Nenhuma caixa do Contábil de empresa com "ltda".' });
    expect(naCasa('ltda 2023', cs)).toMatchObject({ linhas: [], vazio: 'Nenhuma caixa de 2023 de empresa com "ltda".' });
    expect(naCasa('ltda contabil 03/2023', cs).vazio).toBe('Nenhuma caixa do Contábil de 2023 de empresa com "ltda".');
    expect(naCasa('ltda 2023', [...cs, beta({ ano: 2023 })])).toMatchObject({ vazio: '', linhas: [{ codigo: 27, caso: 'caixa' }] });
    expect(naCasa('ltda 2023', [...cs, beta({ ano: 2023 })]).linhas).toHaveLength(1);
    // uma só com caixa, ou pedida sem dúvida: continua dizendo quais anos há
    expect(naCasa('com 2023', [alfa()])).toMatchObject({ linhas: [{ codigo: 14, resposta: 'Não há caixa de 2023 para 14. Há de 2026.' }], semCaixa: { quantas: 1 } });
    expect(naCasa('gama transportes ltda 2023', cs).linhas).toMatchObject([{ codigo: 33, caso: 'sem-caixa' }]);
  });

  it('o nome da mais recente: no mesmo ano, o da última caixa feita', () => {
    const cs = [alfa({ nome: 'ALFA ANTIGA LTDA' }), alfa({ nome: 'ALFA NOVA LTDA', numero: 2 })];
    expect(empresasComAsDasCaixas([], cs)[0].nome).toBe('ALFA NOVA LTDA');
    expect(naCasa('14 2020', cs).linhas[0].nome).toBe('ALFA NOVA LTDA');
    // o número recomeça em cada departamento: aí vale a data em que foi arquivada
    const depois = alfa({ ...pessoal, nome: 'ALFA MAIS NOVA LTDA', arquivadaEm: '2026-12-01' });
    expect(empresasComAsDasCaixas([], [...cs, depois])[0].nome).toBe('ALFA MAIS NOVA LTDA');
  });

  it('as palavras têm de estar no mesmo nome, e não metade em cada um', () => {
    const cs = [alfa({ nome: 'OMEGA SERVICOS LTDA' })];
    expect(naCasa('alfa servicos', cs)).toMatchObject({ linhas: [], vazio: 'Nenhuma empresa com "alfa servicos".' });
    for (const t of ['alfa comercio', 'servicos omega', '14 omega']) expect(naCasa(t, cs).linhas.map(l => l.codigo)).toEqual([14]);
  });

  it("'do fiscal' e 'departamento pessoal' junto do código ou do nome", () => {
    const cs = [alfa(), alfa(pessoal), beta()];
    for (const t of ['14 do fiscal', '14 departamento fiscal', 'alfa do departamento fiscal', '14 2026 do fiscal']) expect(naCasa(t, cs).linhas.map(l => l.caixa?.id)).toEqual(['14-2026-F-001']);
    for (const t of ['14 departamento pessoal', '14 do dp', 'departamento pessoal 14']) expect(naCasa(t, cs).linhas.map(l => l.caixa?.id)).toEqual(['14-2026-P-001']);
    for (const t of ['do fiscal', 'departamento pessoal']) expect(naCasa(t, cs)).toMatchObject({ pedido: { empresa: t }, vazio: 'Nenhuma empresa com "' + t + '".' });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// a segunda versão da tela (23/12/2026): o código incompleto, a resposta agrupada e o que acende nas estantes
// ---------------------------------------------------------------------------------------------------------------------

describe('o código que não existe', () => {
  const comCodigos = (codigos: number[]): EmpresaDoArquivo[] => codigos.map(codigo => ({ codigo, nome: 'EXEMPLO ' + codigo + ' LTDA', regime: 'Simples' }));
  const com = (texto: string, codigos: number[]) => naCasa(texto, [], [], comCodigos(codigos));

  it('sem nenhum que comece com o número', () => {
    expect(com('90', [14, 27])).toMatchObject({ linhas: [], vazio: 'Não existe a empresa 90.', comecamCom: [] });
  });

  it('um só', () => {
    expect(com('90', [14, 901])).toMatchObject({ vazio: 'Não existe a empresa 90.', comecamCom: [901] });
  });

  it('mais de seis: os seis primeiros, em ordem', () => {
    expect(com('90', [908, 907, 906, 905, 904, 903, 902, 901]).comecamCom).toEqual([901, 902, 903, 904, 905, 906]);
  });

  it('com mês, departamento ou zero na frente, vale o código', () => {
    for (const t of ['90 03/2026', '90 fiscal', '090']) expect(com(t, [901])).toMatchObject({ vazio: 'Não existe a empresa 90.', comecamCom: [901] });
  });

  it('número comprido demais (colado por engano) sai como foi digitado', () => {
    for (const t of ['9007199254740993', '99999999999999999999999']) expect(com(t, [901])).toMatchObject({ vazio: 'Não existe a empresa ' + t + '.', comecamCom: [] });
  });

  it('quando o código exato existe, não sugere (mesmo sem caixa)', () => {
    const r = com('90', [90, 901]);
    expect(r.comecamCom).toEqual([]);
    expect(r.linhas.map(l => l.codigo)).toEqual([90]);
  });

  it('pelo nome, não sugere código', () => {
    expect(com('xyz', [901])).toMatchObject({ vazio: 'Nenhuma empresa com "xyz".', comecamCom: [] });
  });
});

describe('a resposta agrupada por empresa', () => {
  it('junta as seguidas, na ordem que já vem; a mesma empresa em blocos separados vira dois grupos', () => {
    const linhas = naCasa('P1-F2', [alfa(), alfa({ ano: 2025 }), caixa({ codigo: 27, nome: 'BETA SERVICOS LTDA' })]).linhas;
    const grupos = gruposDaResposta([linhas[0], linhas[2], linhas[1]]);
    expect(grupos.map(g => [g.codigo, g.nome, g.linhas.length])).toEqual([[14, 'ALFA COMERCIO LTDA', 1], [27, 'BETA SERVICOS LTDA', 1], [14, 'ALFA COMERCIO LTDA', 1]]);
    expect(gruposDaResposta(linhas).map(g => [g.codigo, g.linhas.length])).toEqual([[14, 2], [27, 1]]);
    expect(gruposDaResposta([])).toEqual([]);
  });
});

describe('o ano, os meses e o detalhe de cada linha', () => {
  const detalhes = (caixas: Caixa[]) => naCasa('14', caixas).linhas.map(l => l.detalhe);
  const contabil = { tipo: 'PJ-C', departamento: 'Contábil' } as const;

  it('o ano e os meses são os da caixa; sem caixa, null e vazio', () => {
    expect(naCasa('14', [alfa()]).linhas[0]).toMatchObject({ ano: 2026, meses: 'jan–dez' });
    expect(naCasa('14', [alfa({}, [])]).linhas[0].meses).toBe('nenhum');
    expect(naCasa('14 2020', [alfa()]).linhas[0]).toMatchObject({ ano: null, meses: '', detalhe: '' });
  });

  it('uma caixa só de cada ano: nada a distinguir', () => {
    expect(detalhes([alfa(), alfa({ ano: 2025 })])).toEqual(['', '']);
  });

  it('outra do mesmo ano de outro tipo: o tipo', () => {
    expect(detalhes([alfa(), alfa(contabil)])).toEqual(['PJ-C', 'PJ-F']);
  });

  it('outra do mesmo ano e tipo: a caixa', () => {
    expect(detalhes([alfa(), alfa({ numero: 2 })])).toEqual(['Caixa 001', 'Caixa 002']);
  });

  it('as duas coisas juntas', () => {
    const linhas = naCasa('14', [alfa(), alfa({ numero: 2 }), alfa(contabil)]).linhas;
    expect(Object.fromEntries(linhas.map(l => [l.caixa!.id, l.detalhe]))).toEqual({ '14-2026-F-001': 'Caixa 001 · PJ-F', '14-2026-F-002': 'Caixa 002 · PJ-F', '14-2026-C-001': 'PJ-C' });
  });

  it('os dois juntos na caixa nova: o número e o tipo', () => {
    const linhas = naCasa('14', [alfa(), alfa(contabil), alfa({ ...contabil, numero: 2 })]).linhas;
    expect(linhas.find(l => l.caixa!.id === '14-2026-C-002')!.detalhe).toBe('Caixa 002 · PJ-C');
  });

  it('um na caixa e outro sem caixa: o tipo da que tem, o departamento da que não tem', () => {
    const linhas = naCasa('14 10/2026', [alfa()], [impresso(14, '2026-10', 'Pessoal')]).linhas;
    expect(linhas.map(l => [l.caso, l.caixa?.id ?? null, l.detalhe])).toEqual([['envelope-na-caixa', '14-2026-F-001', 'PJ-F'], ['envelope-impresso', null, 'Pessoal']]);
  });

  it('dois impressos sem caixa, de departamentos diferentes: cada um diz o seu; o de outro ano não conta', () => {
    const de = (...xs: EnvelopeImpresso[]) => naCasa('14 10', [], xs).linhas.map(l => l.detalhe).sort();
    expect(de(impresso(14, '2026-10'), impresso(14, '2026-10', 'Pessoal'))).toEqual(['Fiscal', 'Pessoal']);
    expect(de(impresso(14, '2026-10'), impresso(14, '2025-10', 'Pessoal'))).toEqual(['', '']);
  });

  it('um departamento só, sem caixa certa: nada a distinguir', () => {
    expect(naCasa('14 10/2026', [], [impresso(14, '2026-10')]).linhas.map(l => l.detalhe)).toEqual(['']);
    const duas = [alfa({}, [1]), alfa({ numero: 2 }, [2])];
    expect(naCasa('14 10/2026', duas, [impresso(14, '2026-10')]).linhas.map(l => [l.caixa, l.detalhe])).toEqual([[null, '']]);
  });

  it('dois envelopes da mesma caixa não a distinguem dela mesma, nem a caixa de outra empresa', () => {
    const c = adicionarEnvelopes(alfa(), ['2026-03'], 'Fiscal', 'Notas de entrada', 'Ana', CRIADA).caixa;
    expect(naCasa('14 03/2026', [c]).linhas.map(l => l.detalhe)).toEqual(['', '']);
    expect(naCasa('P1-F2', [alfa(), caixa({ codigo: 27 })]).linhas.map(l => l.detalhe)).toEqual(['', '']);
  });
});

describe('o que acende nas estantes', () => {
  const p5 = 'Prateleira 5 · Fileira 2';
  const acende = (texto: string, caixas: Caixa[], impressos: EnvelopeImpresso[] = []) => {
    const r = ondeAcende(naCasa(texto, caixas, impressos));
    return r && { ids: [...r.ids], locais: [...r.locais] };
  };

  it('as caixas e as fileiras da resposta, escritas no jeito padrão', () => {
    expect(acende('14', [alfa({ local: 'P5-F2' }), alfa({ ano: 2025, local: 'P2-F1' })])).toEqual({ ids: ['14-2026-F-001', '14-2025-F-001'], locais: [p5, 'Prateleira 2 · Fileira 1'] });
  });

  it('o impresso com duas caixas possíveis vem sem caixa: acende as de guardar', () => {
    const cs = [alfa({ local: 'P5-F2' }, [1]), alfa({ numero: 2, local: 'P2-F1' }, [2])];
    const r = naCasa('14 03/2026', cs, [impresso(14, '2026-03')]);
    expect(r.linhas[0]).toMatchObject({ caso: 'envelope-impresso', caixa: null });
    expect([...ondeAcende(r)!.ids].sort()).toEqual(['14-2026-F-001', '14-2026-F-002']);
  });

  it('a que saiu não acende, nem a sem prateleira; a retirada continua acendendo', () => {
    const saiu = { ...alfa({ ano: 2020, local: 'P5-F2' }), devolvidaEm: '2026-02-05' };
    expect(acende('14', [saiu])).toBeNull();
    expect(acende('14', [saiu, alfa({ local: 'P1-F1' })])).toEqual({ ids: ['14-2026-F-001'], locais: ['Prateleira 1 · Fileira 1'] });
    expect(acende('14', [alfa({ local: '' })])).toBeNull();
    expect(acende('14', [retirar(alfa({ local: 'P5-F2' }), { envelope: null }, 'Clara', '', HA_4_DIAS).caixa])?.locais).toEqual([p5]);
  });

  it('nada com mais de uma empresa ou mais de 8 linhas', () => {
    expect(acende('ltda', [alfa(), caixa({ codigo: 27, nome: 'BETA SERVICOS LTDA' })])).toBeNull();
    const varias = (n: number) => Array.from({ length: n }, (_, i) => alfa({ numero: i + 1 }));
    expect(acende('14', varias(8))?.ids).toHaveLength(8);
    expect(acende('14', varias(9))).toBeNull();
  });

  it('nada na busca por lugar, prateleira ou ano, nem sem resposta', () => {
    for (const t of ['P1-F2', 'P1', '2026', 'ano 2026', 'xyz', '']) expect(acende(t, [alfa()])).toBeNull();
    // o ano junto da empresa é busca de empresa
    expect(acende('14 2026', [alfa()])?.ids).toEqual(['14-2026-F-001']);
  });
});
