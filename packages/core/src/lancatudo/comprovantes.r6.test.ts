// O leitor de comprovantes na rodada 6 do laboratório do Infinitus (17/12/2026): os achados de 11 empresas/meses reais, aqui
// com a mesma estrutura de linhas e nomes, CPF/CNPJ, contas, valores, códigos de barras e autenticações INVENTADOS.
import { describe, expect, it } from 'vitest';
import { casarComprovantes, lerComprovante, pareceExtrato } from './regras/comprovantes';

const juntar = (...l: string[]) => l.join('\n');
const pixBB = (pagoPara: string[]) => juntar('Comprovante Pix', 'CLIENTE: EMPRESA EXEMPLO LTDA', 'PAGAMENTO VIA QR CODE',
  'ID: E0000000020260423000000000000000', 'CNPJ DO PAGADOR: 123*********45', 'VALOR: R$1.234,56', 'DATA: 23/04/2026 - 16:28:00',
  '------------------------------------------------', ...pagoPara, 'INSTITUICAO: 00000000 BANCO FICTICIO S.A.',
  'CNPJ DO DEVEDOR: 11.***.***/****-77');

describe('o CNPJ do BB sem os zeros da esquerda (441-S1, 417-S3, doc-S6-2)', () => {
  it('12 dígitos ("123.456/0001-49"): volta a ter 14, só com os dígitos verificadores certos', () => {
    expect(lerComprovante(pixBB(['PAGO PARA: Orgao Publico Ficticio', 'CNPJ: 123.456/0001-49'])))
      .toMatchObject({ favorecido: 'ORGAO PUBLICO FICTICIO', documento: '00123456000149', tipo: 'pix', valor: 123456, data: '2026-04-23' });
    expect(lerComprovante(pixBB(['PAGO PARA: Orgao Publico Ficticio', 'CNPJ: 123.456/0001-48']))!.documento).toBe('');
  });
  it('13 dígitos (um zero cortado) continua valendo, e com o dígito verificador errado não vale', () => {
    expect(lerComprovante(pixBB(['PAGO PARA: Fornecedor Exemplo', 'CNPJ: 1.234.567/0001-95']))!.documento).toBe('01234567000195');
    expect(lerComprovante(pixBB(['PAGO PARA: Fornecedor Exemplo', 'CNPJ: 1.234.567/0001-94']))!.documento).toBe('');
  });
});

describe('o CNPJ do OCR com espaço antes do ponto ou um dígito sobrando (doc-S6-3)', () => {
  const boleto = (cnpj: string) => juntar('Comprovante de', 'pagamento', '10/03/2026 - BANCO DO BRASIL - 10:00:00', 'PAGAMENTO DE TITULOS',
    'BENEFICIARIO:', 'FULANO COMERCIO LTDA', 'NOME FANTASIA:', 'FULANO COMERCIO LTDA', 'CNPJ: ' + cnpj, 'PAGADOR :',
    'EMPRESA TESTE LTDA', 'CNPJ: 98.765.432/0001-98', 'VALOR COBRADO: R$ 1.000,00');
  it('o espaço antes do ponto sai', () => {
    expect(lerComprovante(boleto('1.234 .567/0001-95'))!.documento).toBe('01234567000195');
  });
  it('o dígito sobrando depois do verificador sai', () => {
    expect(lerComprovante(boleto('1.234.567/0001-955'))!.documento).toBe('01234567000195');
  });
  it('com o dígito verificador errado fica sem documento, nunca o do pagador', () => {
    expect(lerComprovante(boleto('11.234 .567/0001-95'))!.documento).toBe('');
  });
});

describe('o CPF inteiro na chave Pix, conferido com o CPF mascarado (doc-S6-1, 506-S1)', () => {
  const pix = (cpf: string | null, chave: string) => juntar('Comprovante Pix', 'CLIENTE: EMPRESA EXEMPLO LTDA', 'VALOR: R$1.234,56',
    'DATA: 04/02/2026 - 14:47:35', '------------------------------------------------', 'PAGO PARA: Fulano B De Tal',
    ...(cpf ? ['CPF: ' + cpf] : []), 'CHAVE PIX: ' + chave, 'INSTITUICAO: 00000000 BANCO EXEMPLO S.A');
  it('a chave que casa com o miolo do CPF mascarado e tem os dígitos verificadores certos é o CPF', () => {
    expect(lerComprovante(pix('***.982.247-**', '52998224725'))).toMatchObject({ favorecido: 'FULANO B DE TAL', documento: '52998224725', tipo: 'pix' });
    expect(lerComprovante(pix('***.456.789-**', '12345678909'))!.documento).toBe('12345678909');
  });
  it('o celular, a chave com o dígito errado e a chave sem o CPF mascarado continuam sem documento', () => {
    expect(lerComprovante(pix('***.982.247-**', '11987654321'))!.documento).toBe('');
    expect(lerComprovante(pix('***.456.789-**', '12345678900'))!.documento).toBe('');
    expect(lerComprovante(pix(null, '52998224725'))!.documento).toBe('');
  });
});

describe('o beneficiário final de mesmo nome com o CNPJ ilegível (doc-S6-4)', () => {
  const boleto = (final: string[]) => juntar('Banco do Brasil', '28/09/2026 - BANCO DO BRASIL 08:37:46', 'COMPROVANTE DE PAGAMENTO DE TITULOS',
    'CLIENTE: POSTO EXEMPLO', 'AGENCIA: 1111-1 CONTA: 22.222-2', 'BCO SANTANDER (BRASIL) S.A.', 'BENEFICIARIO:', 'ALFA COMBUSTIVEIS LTDA',
    'NOME FANTASIA: ALFA', 'CNPJ: 12.345.678/0001-95', ...final, 'PAGADOR :', 'POSTO EXEMPLO COMBUSTIVEIS LTDA', 'CNPJ: 98.765.432/0001-98',
    'DATA DO PAGAMENTO 28/09/2026', 'VALOR COBRADO 33.000,00');
  it('fica o CNPJ do beneficiário (o do final estragado pelo OCR, ou sem a linha)', () => {
    const esperado = { favorecido: 'ALFA COMBUSTIVEIS LTDA', documento: '12345678000195' };
    expect(lerComprovante(boleto(['BENEFICIARIO FINAL:', 'ALFA COMBUSTIVEIS LTDA', 'CNPJ: 123B.345.678/0001-95']))).toMatchObject(esperado);
    expect(lerComprovante(boleto(['BENEFICIARIO FINAL:', 'ALFA COMBUSTIVEIS LTDA']))).toMatchObject(esperado);
    // o rótulo do beneficiário estragado pelo OCR ("BENFFICIARIO:", o caso real)
    const ocr = boleto(['BENEFICIARIO FINAL:', 'ALFA COMBUSTIVEIS LTDA', 'CNPJ: 123B.345.678/0001-95']).replace('BENEFICIARIO:', 'BENFFICIARIO:');
    expect(lerComprovante(ocr)).toMatchObject(esperado);
  });
  it('o final de outro nome, sem documento, continua sem documento', () => {
    expect(lerComprovante(boleto(['BENEFICIARIO FINAL:', 'BETA DISTRIBUIDORA LTDA'])))
      .toMatchObject({ favorecido: 'BETA DISTRIBUIDORA LTDA', documento: '' });
  });
});

describe('o ano lido errado pelo OCR (412-S1)', () => {
  const boleto = (cabecalho: string, pagamento: string) => juntar(cabecalho + ' - BANCO DO BRASIL - 13:32:04', 'COMPROVANTE DE PAGAMENTO DE TITULOS',
    'CLIENTE: EMPRESA TESTE LTDA', 'AGENCIA: 1234-5 CONTA: 99.999-0', 'BCO BRADESCO S.A.', 'BENEFICIARIO:', 'FORNECEDOR EXEMPLO S A',
    'CNPJ: 12.345.678/0001-95', 'DATA DO VENCIMENTO 08/04/2026', 'DATA DO PAGAMENTO ' + pagamento, 'VALOR COBRADO 119,93');
  it('"2826" volta a ser 2026 quando outra data do texto confirma, e casa com a linha', () => {
    const c = lerComprovante(boleto('88/04/2826', '08/04/2826'))!;
    expect(c.data).toBe('2026-04-08');
    const m = casarComprovantes([{ chave: 'l5', data: '2026-04-08', valor: -11993 }], [{ ...c, id: 'x', nome: 'x', em: '', por: '' }]);
    expect(m.get('l5')).toBeDefined();
    expect(lerComprovante(boleto('23/04/2026', '23/04/2626'))!.data).toBe('2026-04-23');
  });
  it('o ano fora da janela sem outra data que confirme deixa o comprovante sem data', () => {
    const t = juntar('Comprovante Pix', 'VALOR: R$ 119,93', 'DATA DO PAGAMENTO 08/04/2826', 'PAGO PARA: FULANO DE TAL');
    expect(lerComprovante(t)!.data).toBe('');
  });
});

describe('o valor do boleto pelo código de barras (412-S2)', () => {
  // a linha digitável inventada, com os dígitos verificadores certos: fator 1410 (08/04/2026) e o valor 1.234,56
  const LINHA = '23793391000999990014689999000303514100000123456';
  const boleto = (linha: string, doc: string, cobrado: string) => juntar('08/04/2026 - BANCO DO BRASIL - 10:00:00', '000000000 0002',
    'COMPROVANTE DE PAGAMENTO DE TITULOS', 'CLIENTE: EMPRESA TESTE LTDA', 'AGENCIA: 0000-0 CONTA: 00.000-0', 'BCO BRADESCO S.A.', linha,
    'BENEFICIARIO:', 'FORNECEDOR TESTE S A', 'NOME FANTASIA:', 'FORNECEDOR TESTE S A', 'CNPJ: 11.***.***/0001-11', 'NR. DOCUMENTO 12.345',
    'DATA DE VENCIMENTO 08/04/2026', 'DATA DO PAGAMENTO 08/04/2026', 'VALOR DO DOCUMENTO ' + doc, 'VALOR COBRADO ' + cobrado,
    'NR.AUTENTICACAO 1.234.5A6.789.ABC.D12');
  it('o OCR trocou um dígito do valor (e letras no meio do código): vale o do código de barras', () => {
    const ocr = LINHA.slice(0, 30) + 'O' + LINHA.slice(31, 33).replace('5', 'S') + LINHA.slice(33);
    expect(lerComprovante(boleto(ocr, '1.284,56', '1.284,56'))).toMatchObject({ valor: 123456, tipo: 'boleto' });
    expect(lerComprovante(boleto(LINHA, '1.284,56', '1.284,56'))).toMatchObject({ valor: 123456 });
  });
  it('o código com o dígito verificador errado não vale', () => {
    const errada = LINHA.slice(0, 5) + '0' + LINHA.slice(6);
    expect(lerComprovante(boleto(errada, '1.284,56', '1.284,56'))!.valor).toBe(128456);
  });
  it('o pago com juros (o cobrado maior que o documento) continua o cobrado', () => {
    expect(lerComprovante(boleto(LINHA, '1.234,56', '1.244,56'))).toMatchObject({ valor: 124456, juros: 1000 });
  });
});

describe('o DAS do Sicoob é guia (309-S2, 279-S2)', () => {
  const das = juntar('SICOOB - SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL', 'SISBR - SISTEMA DE INFORMÁTICA DO SICOOB', 'COMPROVANTE DE',
    '10/04/2026 09:00:00', 'PAGAMENTO SIMPLES NACIONAL', 'ORIGEM DA OPERAÇÃO', 'BANCO: 756 - AG: 0001 - BANCOOB PAB - AGENCIA BR',
    'Operação : 03/26 - Recebimento DAS', 'Natureza da operação : CRÉDITO', 'Número da autenticação : 11112222', 'Data do pagamento : 20/03/2026',
    'Código de barras : 85810000012 34560328260 20032026017 11111111111', 'Valor total : R$ 1.234,56',
    'Autenticação : AAAA1111-2222-3333-4444-555566667777', 'Controle interno : 999999', 'OUVIDORIA SICOOB: 08000000000', 'v1.0.4.0');
  it('tipo guia, favorecido SIMPLES NACIONAL, sem documento', () => {
    expect(lerComprovante(das)).toMatchObject({ tipo: 'guia', valor: 123456, data: '2026-03-20', documento: '', favorecido: 'SIMPLES NACIONAL' });
  });
  it('o boleto do Sicoob continua boleto', () => {
    const boleto = juntar('COMPROVANTE DE', 'PAGAMENTO DE BOLETO', 'Cliente : EMPRESA EXEMPLO LTDA', 'Linha digitável : 75691.11111 11111.111111 11111.111111 1 11110000012345',
      'Beneficiário :', 'Nome/Razão Social : FORNECEDOR EXEMPLO LTDA', 'CPF/CNPJ : 12.345.678/0001-95', 'Pagador :', 'Nome/Razão social : EMPRESA EXEMPLO LTDA',
      'Datas :', 'Pagamento : 22/04/2026', 'Valores :', 'Pago : R$ 123,45');
    expect(lerComprovante(boleto)).toMatchObject({ tipo: 'boleto', favorecido: 'FORNECEDOR EXEMPLO LTDA' });
  });
});

describe('a transferência "Debitado / Creditado" do BB (417-S4)', () => {
  it('o favorecido é o Creditado; tipo transferência', () => {
    const t = juntar('G1234567890123456', '01/10/2026 13:28:25', 'Entre contas correntes BB', 'Debitado', 'Nome ALFA COMERCIO LTDA', 'Agência 1234-5',
      'Conta corrente 11111-1', 'Creditado', 'Nome JOANA MARIA SOUZA', 'Agência 1234-5', 'Conta corrente 22222-2', 'Valor 250,00', 'Data Nesta data');
    const c = lerComprovante(t)!;
    expect(c).toMatchObject({ valor: 25000, favorecido: 'JOANA MARIA SOUZA', tipo: 'transferencia', data: '2026-10-01' });
    expect(c.recebido).toBeUndefined();
  });
});

describe('o favorecido que começa com "Banco" (279-S1)', () => {
  it('"PAGO PARA: Banco de ..." do Pix do BB', () => {
    const t = juntar('Comprovante Pix', 'CLIENTE: EMPRESA EXEMPLO LTDA', 'PAGAMENTO VIA QR CODE', 'VALOR: R$1.234,56', 'DATA: 10/04/2026 - 10:00:00',
      '------------------------------------------------', 'PAGO PARA: Banco de Fomento do Estado Exemplo', 'CNPJ: 12.345.678/0001-95',
      'INSTITUICAO: 00000000 BCO EXEMPLO S.A.', '------------------------------------------------');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'BANCO DE FOMENTO DO ESTADO EXEMPLO', documento: '12345678000195' });
  });
  it('"Nome/Razão Social : BANCO COOPERATIVO ..." do boleto do Sicoob', () => {
    const t = juntar('COMPROVANTE DE', 'PAGAMENTO DE BOLETO', 'Cliente : EMPRESA EXEMPLO LTDA', 'Beneficiário :', 'Nome/Razão Social : BANCO COOPERATIVO EXEMPLO S.A.',
      'Nome Fantasia : BANCO COOPERATIVO EXEMPLO S.A.', 'CPF/CNPJ : 98.765.432/0001-98', 'Pagador :', 'Nome/Razão social : EMPRESA EXEMPLO LTDA',
      'CPF/CNPJ : 44.555.666/0001-81', 'Datas :', 'Pagamento : 22/04/2026', 'Valores :', 'Valor pago : 2.296,04');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'BANCO COOPERATIVO EXEMPLO S.A', documento: '98765432000198' });
  });
  it('o banco como rótulo ("Banco : 001 - ...") e o banco solto na linha de baixo continuam fora', () => {
    const ted = juntar('COMPROVANTE DE', 'TRANSFERÊNCIA', 'Crédito :', 'Banco : 001 - BANCO EXEMPLO S.A.', 'Agência : 1234', 'Conta : 55555-5',
      'Nome : FULANO EXEMPLO', 'CPF/CNPJ : 529.982.247-25', 'Valor : R$ 100,00', 'Data : 05/04/2026');
    expect(lerComprovante(ted)!.favorecido).toBe('FULANO EXEMPLO');
    const solto = juntar('Comprovante de Pix', 'Valor R$ 100,00', 'Data do pagamento 05/04/2026', 'Favorecido:', 'BANCO DO BRASIL', 'MARIA EXEMPLO SOUZA');
    expect(lerComprovante(solto)!.favorecido).toBe('MARIA EXEMPLO SOUZA');
  });
});

// 18/12/2026 (rodada 8): o extrato do banco posto na pasta de comprovantes; a tela diz "coloque em Extratos"
describe('pareceExtrato: o mesmo critério da recusa do leitor', () => {
  it('o extrato de conta corrente, pelo título ou pelo saldo anterior com as linhas de data', () => {
    const extrato = juntar('Extrato de Conta Corrente', 'Agência 0001-9 Conta 12345-6', 'Saldo Anterior 0,00', '01/04 Pix - Recebido 10,00', '02/04 Tarifa 1,00', '03/04 Pix - Enviado 5,00');
    expect(pareceExtrato(extrato)).toBe(true);
    expect(lerComprovante(extrato)).toBeNull();
    expect(pareceExtrato(juntar('Banco Exemplo', 'Saldo Anterior 0,00', '01/04 Pix 10,00', '02/04 Tarifa 1,00', '03/04 Pix 5,00'))).toBe(true);
  });
  it('o comprovante não parece extrato', () => {
    expect(pareceExtrato(juntar('Comprovante de Pix', 'Valor R$ 100,00', 'Data do pagamento 05/04/2026', 'Favorecido: MARIA EXEMPLO'))).toBe(false);
  });
});
