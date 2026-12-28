import { describe, expect, it } from 'vitest';
import { anexoDaAtividade, conferirExtrato, lerExtratoPgdas, type ExtratoPgdas } from './extratoPgdas';
import { A, B, extrato, SERVICO, type Dados } from './extratoPgdas.fixtures';

describe('o leitor do extrato do PGDAS-D (15/12/2026)', () => {
  it('não é um extrato: devolve null, sem adivinhar', () => {
    expect(lerExtratoPgdas('')).toBeNull();
    expect(lerExtratoPgdas('Documento de Arrecadação do Simples Nacional\nValor Total 1.234,56')).toBeNull();
  });

  it('lê o cabeçalho, as receitas e o DAS de uma empresa de serviços', () => {
    const e = lerExtratoPgdas(extrato(A)) as ExtratoPgdas;
    expect(e).toMatchObject({
      tipoDaApuracao: 'Original', cnpjBasico: '11222333', nome: 'EMPRESA FICTICIA DE SERVICOS LTDA', abertura: '30/11/2022',
      regimeDeApuracao: 'Competência', optante: true, apuracao: '11222333202609001', periodo: '2026-09', limite: 4800000,
      fatorR: 0.4, anexoDoFatorR: 'III', totalDaFolha: 36000, rbt12Proporcional: null,
    });
    expect(e.receitaDoPeriodo).toEqual({ interno: 50000, externo: 0, total: 50000 });
    expect(e.rbt12).toEqual({ interno: 540000, externo: 0, total: 540000 });
    expect(e.receitaDoAno.total).toBe(100000);
    expect(e.receitaDoAnoAnterior.total).toBe(400000);
    expect(e.estabelecimentos).toEqual([{ cnpj: '11222333000181', municipio: 'CIDADE EXEMPLO', uf: 'MG', sublimite: 3600000, impedidoDeRecolherIcmsIss: false }]);
    expect(e.das).toMatchObject({ numero: '07202600000000001', vencimento: '20/10/2026', principal: 4784.08, total: 4784.08, pagamentoReconhecido: false });
    expect(e.das?.tributos).toMatchObject({ IRPJ: 204.66, CPP: 2220.64, ISS: 1330.33 });
    expect(e.totalDeclarado?.total).toBe(4784.08);
  });

  it('lê os meses (interno e externo), do mais antigo ao mais recente, e a folha', () => {
    const e = lerExtratoPgdas(extrato(A)) as ExtratoPgdas;
    expect(e.meses).toHaveLength(20);
    expect(e.meses[0]).toEqual({ competencia: '2025-01', interno: 20000, externo: 0 });
    expect(e.meses[19]).toEqual({ competencia: '2026-08', interno: 45000, externo: 0 });
    expect(e.folha).toEqual([{ competencia: '2025-09', valor: 18000 }, { competencia: '2025-10', valor: 18000 }]);
    const b = lerExtratoPgdas(extrato(B)) as ExtratoPgdas;
    expect(b.folha).toEqual([]);
    expect(b.totalDaFolha).toBeNull();
    expect(b.fatorR).toBeNull();
    expect(b.meses.find(m => m.competencia === '2026-06')).toEqual({ competencia: '2026-06', interno: 40000, externo: 10000 });
  });

  it('lê cada atividade com os tributos e marca a retenção de ISS (o título quebra a linha no meio)', () => {
    const e = lerExtratoPgdas(extrato(A)) as ExtratoPgdas;
    expect(e.atividades).toHaveLength(2);
    expect(e.atividades[0]).toMatchObject({ receita: 40000, comRetencaoDeIss: false, comStOuMonofasico: false, exportacao: false });
    expect(e.atividades[0].tributos).toMatchObject({ IRPJ: 163.73, COFINS: 558.33, CPP: 1776.51, ISS: 1330.33, total: 4093.33 });
    expect(e.atividades[1]).toMatchObject({ receita: 10000, comRetencaoDeIss: true, comStOuMonofasico: false });
    expect(e.atividades[1].tributos.ISS).toBe(0);
  });

  it('a indústria "sem ST/monofásico" não é marcada como ST nem como exportação; sem DAS pago ou não', () => {
    const e = lerExtratoPgdas(extrato({ ...B, pago: true })) as ExtratoPgdas;
    expect(e.atividades[0]).toMatchObject({ comStOuMonofasico: false, exportacao: false, comRetencaoDeIss: false });
    expect(e.das?.pagamentoReconhecido).toBe(true);
    expect(e.rbt12).toEqual({ interno: 480000, externo: 20000, total: 500000 });
    expect(lerExtratoPgdas(extrato({ ...B, das: null }))?.das).toBeNull();
  });

  it('descreve a atividade: marca ST, monofásico e exportação', () => {
    const base = 'Venda de mercadorias industrializadas pelo contribuinte, ';
    const e = lerExtratoPgdas(extrato({
      ...B,
      atividades: [
        { descricao: base + 'exceto para o exterior - Com substituição tributária', receita: 1000, tributos: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
        { descricao: base + 'exceto para o exterior - Com tributação monofásica', receita: 1000, tributos: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
        { descricao: base + 'para o exterior', receita: 1000, tributos: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
      ],
    })) as ExtratoPgdas;
    expect(e.atividades.map(a => [a.comStOuMonofasico, a.exportacao])).toEqual([[true, false], [true, false], [false, true]]);
  });
});

describe('o anexo da atividade', () => {
  it('pelo texto do extrato (que não diz o anexo)', () => {
    expect(anexoDaAtividade('Revenda de mercadorias, exceto para o exterior', null)).toBe('I');
    expect(anexoDaAtividade('Venda de mercadorias industrializadas pelo contribuinte, exceto para o exterior', null)).toBe('II');
    expect(anexoDaAtividade('Locação de bens móveis, exceto para o exterior', null)).toBe('III');
    expect(anexoDaAtividade(SERVICO, 0.4, 'III')).toBe('III');
    expect(anexoDaAtividade(SERVICO, 0.2, null)).toBe('V');
    expect(anexoDaAtividade(SERVICO, 0.28, null)).toBe('III');
    expect(anexoDaAtividade(SERVICO, null, null)).toBeNull();
    expect(anexoDaAtividade('Atividade que eu não conheço', 0.4)).toBeNull();
    // o anexo escrito no extrato vale mais que o fator r do cabeçalho (28/12/2026)
    expect(anexoDaAtividade('Prestação de Serviços, exceto para o exterior - Não sujeitos ao fator “r” e tributados pelo Anexo III, sem retenção', 0.1, 'V')).toBe('III');
    expect(anexoDaAtividade('Prestação de Serviços, exceto para o exterior - Sujeitos ao Anexo IV, com retenção/substituição tributária de ISS', 0.59, 'III')).toBe('IV');
  });
});

describe('as conferências do extrato', () => {
  const ler = (d: Dados) => lerExtratoPgdas(extrato(d)) as ExtratoPgdas;
  const codigos = (e: ExtratoPgdas, nivel?: string) => conferirExtrato(e).filter(a => !nivel || a.nivel === nivel).map(a => a.codigo);

  it('um extrato que fecha não tem erro nem aviso (só o "sem pagamento", que é informação)', () => {
    expect(codigos(ler(A), 'erro')).toEqual([]);
    expect(codigos(ler(A), 'aviso')).toEqual([]);
    expect(codigos(ler(A))).toEqual(['SEM_PAGAMENTO']);
  });

  it('exportação: a alíquota fecha com o RBT12 do mercado interno e o aviso diz isso', () => {
    const av = conferirExtrato(ler(B));
    expect(av.filter(a => a.nivel !== 'info')).toEqual([]);
    expect(av.map(a => a.codigo)).toContain('ALIQUOTA_PELO_MERCADO_INTERNO');
  });

  it('os meses não somam o RBT12: erro, e diz quanto somam', () => {
    const e = ler({ ...A, rbt12: [541000, 0, 541000] });
    expect(codigos(e, 'erro')).toContain('RBT12_INTERNO');
    expect(conferirExtrato(e).find(a => a.codigo === 'RBT12_INTERNO')?.texto).toContain('540.000,00');
  });

  it('o mercado externo não fecha, ou o interno + externo não dá o total', () => {
    expect(codigos(ler({ ...B, rbt12: [480000, 21000, 501000] }), 'erro')).toEqual(['RBT12_EXTERNO']);
    expect(codigos(ler({ ...B, rbt12: [480000, 20000, 510000] }), 'erro')).toEqual(['RBT12_TOTAL']);
  });

  it('as atividades não somam a receita do período', () => {
    expect(codigos(ler({ ...A, rpa: 51000 }), 'erro')).toContain('RECEITA_DAS_ATIVIDADES');
  });

  it('os tributos de uma atividade não somam o total dela', () => {
    const quebrada: Dados = { ...A, atividades: [{ ...A.atividades[0], tributos: [163.73, 143.27, 558.33, 121.16, 1776.51, 0, 0, 1330.33, 4100] }, A.atividades[1]] };
    expect(codigos(ler(quebrada), 'erro')).toContain('TRIBUTOS_DA_ATIVIDADE');
  });

  it('o principal do DAS não é o total declarado', () => {
    expect(codigos(ler({ ...A, das: { numero: '1', principal: 4800 } }), 'erro')).toEqual(['DAS_PRINCIPAL']);
  });

  it('alíquota fora da tabela do anexo: aviso com o que daria', () => {
    const cara: Dados = { ...B, atividades: [{ ...B.atividades[0], tributos: [117.36, 74.68, 245.59, 53.13, 800.16, 682.8, 160.03, 0, 2400] }] };
    const e = ler({ ...cara, das: { numero: '1', principal: 2400 } });
    const aviso = conferirExtrato(e).find(a => a.codigo === 'ALIQUOTA_DIFERENTE');
    expect(aviso?.nivel).toBe('aviso');
    expect(aviso?.texto).toContain('2.133,75');
  });

  it('atividade que não reconheço: informa e não confere a alíquota', () => {
    const e = ler({ ...B, atividades: [{ ...B.atividades[0], descricao: 'Atividade exótica de teste' }] });
    expect(codigos(e)).toContain('ANEXO_NAO_RECONHECIDO');
    expect(codigos(e, 'aviso')).toEqual([]);
  });

  it('sem atividade lida e sem total: erros, em vez de passar em branco', () => {
    const vazio = lerExtratoPgdas('Extrato do Simples Nacional\nCNPJ Básico: 11.222.333 Nome Empresarial: X LTDA\nData de Abertura: 01/01/2020 Regime de Apuração: Competência Optante pelo Simples Nacional: Sim\nPeríodo de Apuração (PA): 09/2026\n(RBT12) 1,00 0,00 1,00') as ExtratoPgdas;
    expect(codigos(vazio, 'erro')).toEqual(expect.arrayContaining(['SEM_ATIVIDADES', 'SEM_TOTAL']));
  });
});

describe('o extrato detalhado com o CNPJ com letras', () => {
  it('o básico e o estabelecimento ficam inteiros', () => {
    const e = lerExtratoPgdas(extrato(A).replaceAll('11.222.333/0001-81', '12.ABC.345/01DE-35').replace('CNPJ Básico: 11.222.333', 'CNPJ Básico: 12.ABC.345'))!;
    expect(e.cnpjBasico).toBe('12ABC345');
    expect(e.estabelecimentos[0].cnpj).toBe('12ABC34501DE35');
  });
});
