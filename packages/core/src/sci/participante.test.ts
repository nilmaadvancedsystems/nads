// O participante na planilha do SCI (17/12/2026, F3 do Infinitus): o .xls do Alterdata não tem participante, então a tela manda
// o CNPJ/CPF de cada lançamento à parte e ele vai na conta que pede participante (a contrapartida; nunca o banco). Dados fictícios.
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { planilhaDeImportacao } from '../extratudo/creditor/arquivos/gerar';
import { lancamentosDoExtratoSci, lancamentosParaOSci, linhasDoExtratoSci, planilhaDoSciDaTela, planoDoSci, regraDoMinimumDaLinha } from './index';

const EMPRESA = '11222333000181';
const FORNECEDOR = '11444777000161';
const CPF = '52998224725';
const plano = planoDoSci('90113');
// 148 = Fornecedores e 16 = Clientes nacionais pedem participante; 7 = Banco do Brasil e 457 = Pró-Labore não
const l = (debito: string, credito: string) => ({ data: '2026-11-05', debito, credito, valor: 100, codHistorico: '1', complemento: '', documento: '', origem: 'x' });

describe('o participante de cada lançamento', () => {
  it('vai no lado da conta que pede participante, nunca no banco', () => {
    const s = lancamentosParaOSci([l('148', '7'), l('7', '16')], {
      cnpjEmpresa: EMPRESA, planoSci: plano, participantes: ['11.444.777/0001-61', CPF],
    });
    expect(s[0]).toMatchObject({ participanteD: FORNECEDOR, participanteC: '', problemas: [] });
    expect(s[1]).toMatchObject({ participanteD: '', participanteC: CPF, problemas: [] });
  });

  it('documento inválido, o da própria empresa ou conta que não pede: fica vazio', () => {
    const s = lancamentosParaOSci([l('148', '7'), l('148', '7'), l('457', '7'), l('148', '7')], {
      cnpjEmpresa: EMPRESA, planoSci: plano, participantes: ['11444777000162', EMPRESA, FORNECEDOR],
    });
    expect(s[0].participanteD).toBe('');
    expect(s[0].problemas).toEqual(['a conta de débito 148 pede o fornecedor (participante)']);
    expect(s[1].participanteD).toBe('');
    expect(s[2]).toMatchObject({ participanteD: '', participanteC: '', problemas: [] });
    // sem participante para a linha (a lista é mais curta)
    expect(s[3].problemas).toEqual(['a conta de débito 148 pede o fornecedor (participante)']);
  });

  it('com o de/para, olha a conta do SCI (não a do nads)', () => {
    const dePara = new Map([['2101', { codigo: '148', nome: 'Fornecedores' }], ['1201', { codigo: '7', nome: 'Banco do Brasil S/A' }]]);
    const s = lancamentosParaOSci([l('2101', '1201')], { cnpjEmpresa: EMPRESA, planoSci: plano, dePara, participantes: [FORNECEDOR] });
    expect(s[0]).toMatchObject({ debito: '148', participanteD: FORNECEDOR, problemas: [] });
  });

  it('a planilha da tela leva o participante para a aba Importar', () => {
    const bytes = planilhaDeImportacao([
      { automatico: '', data: '05/11/2026', debito: '148', credito: '7', valor: 1500, codHistorico: '116', historico: 'PAGTO FORNECEDOR', documento: '12' },
      { automatico: '', data: '06/11/2026', debito: '148', credito: '7', valor: 20, codHistorico: '116', historico: 'PAGTO SEM CNPJ', documento: '' },
    ]);
    const r = planilhaDoSciDaTela(bytes, 'extratudo', { cnpjEmpresa: EMPRESA, planoSci: plano, participantes: [FORNECEDOR, ''] });
    expect(r.resumo).toMatchObject({ total: 2, prontos: 1, comProblema: 1 });
    const wb = XLSX.read(r.bytes, { type: 'array' });
    const importar = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Importar, { header: 1, raw: true, defval: '' });
    expect(importar[1][9]).toBe(FORNECEDOR);
    expect(wb.SheetNames).toContain('Conferir');
  });
});

// 17/12/2026 (revisão do F3): com o planoSci, a aba Conferir vira o caso normal; a tela precisa saber QUAIS linhas do .xls
// foram para a Importar (para registrar só essas como saídas e não mandar de novo no próximo Baixar)
describe('quais linhas do .xls foram para a aba Importar', () => {
  it('a planilha da tela devolve os índices dos prontos, na ordem das linhas do .xls', () => {
    const bytes = planilhaDeImportacao([
      { automatico: '', data: '05/11/2026', debito: '148', credito: '7', valor: 1500, codHistorico: '116', historico: 'PAGTO A', documento: '' },
      { automatico: '', data: '06/11/2026', debito: '7', credito: '16', valor: 900, codHistorico: '116', historico: 'RECEB SEM CPF', documento: '' },
      { automatico: '', data: '07/11/2026', debito: '457', credito: '7', valor: 300, codHistorico: '116', historico: 'PRO-LABORE', documento: '' },
      { automatico: '', data: '08/11/2026', debito: '7', credito: '16', valor: 200, codHistorico: '116', historico: 'RECEB COM CPF', documento: '' },
    ]);
    const r = planilhaDoSciDaTela(bytes, 'extratudo', { cnpjEmpresa: EMPRESA, planoSci: plano, participantes: [FORNECEDOR, '', '', CPF] });
    expect(r.resumo).toMatchObject({ total: 4, prontos: 3, comProblema: 1 });
    expect(r.indicesProntos).toEqual([0, 2, 3]);
  });

  it('sem o CNPJ na janela, o do Cadastro ainda descarta a própria empresa como participante', () => {
    const s = lancamentosParaOSci([l('148', '7'), l('148', '7')], {
      cnpjEmpresa: '', cnpjDoCadastro: '11.222.333/0001-81', planoSci: plano, participantes: [EMPRESA, FORNECEDOR],
    });
    expect(s[0].participanteD).toBe('');
    expect(s[1].participanteD).toBe(FORNECEDOR);
  });
});

describe('o CPF do BB e o extrato do SCI', () => {
  it('o CPF com 14 dígitos do BB ("000" + CPF) vai como CPF', () => {
    const [s] = lancamentosParaOSci([l('7', '16')], { cnpjEmpresa: EMPRESA, planoSci: plano, participantes: ['000' + CPF] });
    expect(s).toMatchObject({ participanteC: CPF, problemas: [] });
  });

  // o histórico com o CNPJ da própria empresa antes do favorecido (a TED entre contas dela, o boleto com o cedente...)
  const historico = 'PIX ENVIADO ' + EMPRESA + ' ' + FORNECEDOR + ' FORNECEDOR FICTICIO';
  const lancamentos = [{ data: '2026-11-05', historico, valor: -50000 }] as unknown as Parameters<typeof linhasDoExtratoSci>[0]['lancamentos'];

  it('a conta aprendida e a regra pulam o CNPJ da empresa', () => {
    const lembradas = { ['s:doc:' + FORNECEDOR]: { conta: '148' } } as unknown as Parameters<typeof linhasDoExtratoSci>[0]['lembradas'];
    const base = { lancamentos, banco: 'b', contaDoBanco: '7', plano, lembradas, historicoPadrao: { entrada: '1', saida: '1' } };
    expect(linhasDoExtratoSci(base)[0].contrapartida).toBe('');
    expect(linhasDoExtratoSci({ ...base, cnpjDaEmpresa: EMPRESA })[0]).toMatchObject({ contrapartida: '148', origem: 'aprendida' });
    const r = regraDoMinimumDaLinha({ historicoDoBanco: historico, valor: -500 }, '148', 'Ana', new Date('2026-12-17T12:00:00Z'), '', EMPRESA);
    expect(r).toMatchObject({ tipo: 'favorecido', expressao: FORNECEDOR });
  });

  it('o favorecido do histórico vai como participante da contrapartida', () => {
    const linhas = linhasDoExtratoSci({
      lancamentos, banco: 'b', contaDoBanco: '7', plano, historicoPadrao: { entrada: '1', saida: '1' }, decisoes: {},
      cnpjDaEmpresa: EMPRESA,
    }).map(x => ({ ...x, contrapartida: '148', debito: '148' }));
    const [s] = lancamentosDoExtratoSci(linhas, { cnpjEmpresa: EMPRESA, nomeDoBanco: 'Banco', plano });
    expect(s).toMatchObject({ debito: '148', credito: '7', participanteD: FORNECEDOR, participanteC: '', problemas: [] });
  });
});

// 17/12/2026 (N6c): a linha com partidas sai inteira ou não sai; senão a reexportação manda de novo o que já entrou no SCI
describe('a linha sai inteira ou não sai (grupos)', () => {
  const bytes = planilhaDeImportacao([
    { automatico: '', data: '05/11/2026', debito: '148', credito: '7', valor: 1500, codHistorico: '116', historico: 'LINHA 1 PARTE A', documento: '' },
    { automatico: '', data: '05/11/2026', debito: '7', credito: '16', valor: 900, codHistorico: '116', historico: 'LINHA 1 PARTE B SEM CPF', documento: '' },
    { automatico: '', data: '07/11/2026', debito: '457', credito: '7', valor: 300, codHistorico: '116', historico: 'LINHA 2', documento: '' },
  ]);
  const op = { cnpjEmpresa: EMPRESA, planoSci: plano, participantes: [FORNECEDOR, '', ''] };

  it('sem grupos, nada muda: o pronto vai mesmo com o irmão na Conferir', () => {
    expect(planilhaDoSciDaTela(bytes, 'extratudo', op).indicesProntos).toEqual([0, 2]);
  });

  it('com grupos, o irmão do que tem problema vai junto para a Conferir', () => {
    const r = planilhaDoSciDaTela(bytes, 'extratudo', { ...op, grupos: [2, 1] });
    expect(r.indicesProntos).toEqual([2]);
    expect(r.resumo).toMatchObject({ total: 3, prontos: 1, comProblema: 2 });
    const wb = XLSX.read(r.bytes, { type: 'array' });
    const conferir = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Conferir, { header: 1, raw: true, defval: '' });
    expect(String(conferir[1][conferir[1].length - 1])).toContain('outro lançamento da mesma linha está na Conferir');
  });

  it('grupos que não somam os lançamentos são ignorados', () => {
    expect(planilhaDoSciDaTela(bytes, 'extratudo', { ...op, grupos: [2] }).indicesProntos).toEqual([0, 2]);
  });
});
