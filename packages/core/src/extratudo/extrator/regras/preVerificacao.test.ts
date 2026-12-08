import { describe, expect, it } from 'vitest';
import { bancoDoTexto, contasDoTexto, deOutraConta, deOutroBanco, nomeDeOutroDocumento, preVerificarExtrato, preVerificarOfx } from './preVerificacao';
import type { Lancamento } from '../tipos';

const lanc = (...historicos: string[]) => historicos.map((historico, i) => ({ data: '2026-03-0' + (i + 1), historico, valor: i % 2 ? -10 : 10 })) as Lancamento[];
const tipo = (texto: string, l = lanc('PIX RECEBIDO', 'TARIFA'), ocr = false) => preVerificarExtrato(texto, l, ocr)?.tipo ?? null;

describe('o extrato da conta passa', () => {
  it('com título e saldo, mesmo citando a fatura e a aplicação', () => {
    expect(tipo('Extrato de conta corrente Agência 1 Conta 2 Saldo anterior 10,00 Pagamento de fatura cartão Aplicação automática')).toBeNull();
  });
  it('sem título, com o saldo do dia', () => {
    expect(tipo('Banco Exemplo 01/03 PIX 10,00 SALDO DO DIA 20,00')).toBeNull();
  });
  it('a coluna Saldo, repetida', () => {
    expect(tipo('Data Histórico Valor Saldo 01/03 PIX 10,00 Saldo 20,00')).toBeNull();
  });
  it('o Bradesco com a coluna do investimento e o saldo (a amostra do Drive, 10/11/2026)', () => {
    expect(tipo('Extrato de: Ag: 1 | CC: 2 Total Disponível (R$) Investimento sem Baixa Saldo bruto em 01/03 Saldo Anterior 10,00')).toBeNull();
  });
  it('o BB com o título da conta e sem a palavra saldo', () => {
    expect(tipo('Consultas - Extrato de conta corrente Agência 1 Conta 2 01/03 PIX 10,00')).toBeNull();
  });
  it('o consolidado, com a conta e os fundos', () => {
    expect(tipo('Extrato consolidado Mês: Março/2026 > CONTA CORRENTE Saldo anterior 1,00 > FUNDOS saldo bruto em 31/03')).toBeNull();
  });
  it('o escaneado que o OCR leu sem o saldo', () => {
    expect(tipo('Banco Exemplo 01/03 PIX 10,00', lanc('PIX'), true)).toBeNull();
  });
});

describe('o que não é extrato fica de fora', () => {
  it('a fatura, que não tem saldo da conta', () => {
    expect(tipo('Resumo da fatura Total desta fatura 100,00 Vencimento 10/03')).toBe('fatura');
  });
  it('a fatura com "saldo fatura anterior" não vira extrato', () => {
    expect(tipo('Fatura do cartão Vencimento 10/03 Pagamento mínimo 10,00 Saldo fatura anterior 5,00')).toBe('fatura');
  });
  it('a aplicação, mesmo com saldo', () => {
    expect(tipo('Extrato de investimento Fundo Exemplo Saldo anterior 100,00 Saldo final 101,00', lanc('APLICACAO', 'RENDIMENTO', 'IR'))).toBe('aplicacao');
  });
  it('o empréstimo', () => {
    expect(tipo('Evolução contratual Contrato 123 Saldo devedor 500,00')).toBe('emprestimo');
  });
  it('a cobrança, a maquininha, o comprovante e a nota, sem saldo', () => {
    expect(tipo('Relatório de cobrança Títulos 01/03 10,00')).toBe('cobranca');
    expect(tipo('Relatório de vendas Bandeira 01/03 10,00')).toBe('maquininha');
    expect(tipo('Comprovante de pagamento 01/03 10,00')).toBe('comprovante');
    expect(tipo('DANFE Documento auxiliar 01/03 10,00')).toBe('nota');
  });
  it('o comprovante impresso da tela do BB, com o cabeçalho da consulta', () => {
    expect(tipo('Consultas - Extrato de conta corrente 01/03 - BANCO - 10:00 COMPROVANTE DE TED CLIENTE: EXEMPLO')).toBe('comprovante');
  });
  it('o boleto', () => {
    expect(tipo('Beneficiário Exemplo Pagador Exemplo 12345.67890 12345.678901 12345.678901 1 12345678901234')).toBe('boleto');
  });
  it('tem data e valor, mas nada de saldo', () => {
    expect(tipo('Relação de despesas 01/03 Aluguel 10,00')).toBe('sem-saldo');
  });
});

describe('o resto da porta de entrada', () => {
  it('o OFX de cartão e o de investimento', () => {
    expect(preVerificarOfx('<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS>')?.tipo).toBe('fatura');
    expect(preVerificarOfx('<OFX><INVSTMTMSGSRSV1><INVSTMTRS>')?.tipo).toBe('aplicacao');
    expect(preVerificarOfx('<OFX><BANKMSGSRSV1><STMTRS>')).toBeNull();
  });
  it('o nome do arquivo', () => {
    expect(nomeDeOutroDocumento('Fatura 03-2026.pdf')).toBe(true);
    expect(nomeDeOutroDocumento('APLICAÇÃO 03-2026.pdf')).toBe(true);
    expect(nomeDeOutroDocumento('03-2026.pdf')).toBe(false);
    expect(nomeDeOutroDocumento('Extrato Sicoob 03-2026.pdf')).toBe(false);
  });
});

describe('o banco do arquivo pelo cabeçalho (12/11/2026)', () => {
  it('diz o banco quando o topo cita um só', () => {
    expect(bancoDoTexto('Relatório de movimentações CloudWalk Instituição de Pagamento Agência 0001 Saldo')).toBe('infinitepay');
    expect(bancoDoTexto('EXTRATO CONSOLIDADO agosto/2026 Prezado Cliente, O Santander tem soluções financeiras')).toBe('santander');
    expect(bancoDoTexto('Extrato de conta corrente Agência 1 Conta 2 Saldo anterior')).toBeNull();
    expect(bancoDoTexto('Santander e Bradesco no mesmo cabeçalho')).toBeNull();
    expect(bancoDoTexto('x '.repeat(400) + 'PIX recebido do Santander')).toBeNull();
  });
  it('o lançamento não diz o banco (01/12/2026, a 66: o Bradesco sem o nome no topo e a TED da PagSeguro no 1º dia)', () => {
    const bradesco = 'Extrato Consolidado / Por Período EMPRESA EXEMPLO LTDA | CNPJ: 090.909.177/0001-06 Agência | Conta Total Disponível (R$) '
      + '02557 | 0551042-2 Extrato de: Ag: 2557 | CC: 0551042-2 | Entre 01/01/2026 e 31/01/2026 Data Lançamento Dcto. Crédito (R$) Débito (R$) Saldo (R$) '
      + '29/01/2026 SALDO ANTERIOR 0,00 30/01/2026 TED-TRANSF ELET DISPON 6498031 1.700,05 REMET.PAGSEGURO INTERNET L';
    expect(bancoDoTexto(bradesco)).toBeNull();
    expect(deOutroBanco(bancoDoTexto(bradesco), 'bradesco')).toBe(false);
    // o cabeçalho com o banco continua valendo
    expect(bancoDoTexto('PagBank Extrato da conta Agência 0001 Data Descrição Valor 01/02 Pix recebido BRADESCO')).toBe('pagbank');
  });
  it('outro banco só quando os dois são conhecidos e diferentes', () => {
    expect(deOutroBanco('infinitepay', 'santander')).toBe(true);
    expect(deOutroBanco('santander', 'santander')).toBe(false);
    expect(deOutroBanco(undefined, 'santander')).toBe(false);
    expect(deOutroBanco('santander', 'banco')).toBe(false);
  });
});

describe('o extrato de outra conta', () => {
  const bradesco = 'Extrato de: Ag: | CC: 01/07/2026 31/07/2026 2557 0551042-2 Entre e Agência Conta Total Disponível (R$) Total (R$) 02557 0551042-2 279.451,65 279.451,65 Data Lançamento Dcto. Crédito (R$) 01/07/2026 PIX 11111-1 200,00';
  it('lê a conta do cabeçalho, sem CNPJ, CPF, CEP, telefone, data, valor nem o que vem nos lançamentos', () => {
    expect(contasDoTexto(bradesco)).toEqual(['0551042-2']);
    expect(contasDoTexto('EMPRESA LTDA CNPJ 03.149.551/0001-00 CPF 123.456.789-01 CEP 39400-000 Tel 3821-1234 em 01-07-2026 Agência 1234-5 Conta 12.345-X Saldo 1.234,56 Saldo anterior 99999-9')).toEqual(['1234-5', '12.345-X']);
  });
  it('avisa só quando nenhum número é o da conta do cadastro', () => {
    expect(deOutraConta(['0551042-2'], '0003671-4')).toBe('0551042-2');
    expect(deOutraConta(['0003671-4'], '3671-4')).toBeNull();
    expect(deOutraConta(['0003671-4'], '3671')).toBeNull();
    expect(deOutraConta(['1234-5', '12.345-X'], '12345-x')).toBeNull();
    // a operação ou a agência na frente da conta
    expect(deOutraConta(['003.00001234-5'], '1234-5')).toBeNull();
    // só a agência com dígito, ou sem conta no cadastro: não dá para dizer
    expect(deOutraConta(['1234-5'], '98765-4')).toBeNull();
    expect(deOutraConta(['0551042-2'], '')).toBeNull();
    expect(deOutraConta(undefined, '0003671-4')).toBeNull();
  });
});
