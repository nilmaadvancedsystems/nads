// O leitor de comprovantes do Infinitus (17/12/2026): os modelos dos bancos medidos num corpus de comprovantes reais, aqui
// com a mesma estrutura de linhas e nomes, CPF/CNPJ, contas, valores e códigos inventados.
import { describe, expect, it } from 'vitest';
import { lerComprovante } from './regras/comprovantes';

const SICOOB_BOLETO = [
  'SICOOB - SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL', 'SISBR - SISTEMA DE INFORMÁTICA DO SICOOB', 'COMPROVANTE DE',
  '01/10/2026 08:00:02', 'PAGAMENTO DE BOLETO', 'Cooperativa : 1234-5 / CC EXEMPLO LTDA. - SICOOB EXEMPLO', 'Conta : 11.111-1',
  'Cliente : EMPRESA CLIENTE LTDA', 'Linha digitável : 11122.33344 55566.677788 99900.011122 3 44440000123456',
  'Número do documento : 10200000', 'Tipo documento : Título', 'Beneficiário :', 'Nome/Razão Social : BETA ALIMENTOS LTDA',
  'Nome Fantasia : BETA ALIMENTOS', 'CPF/CNPJ : 11.222.333/0001-44', 'Pagador :', 'Nome/Razão social : EMPRESA CLIENTE LTDA',
  'Nome fantasia : EMPRESA CLIENTE', 'CPF/CNPJ : 99.888.777/0001-66', 'Datas :', 'Realizado : 01/09/2026 às 08:00:03',
  'Pagamento : 02/09/2026', 'Vencimento : 02/09/2026', 'Valores :', 'Documento : R$ 1.234,56', 'Desconto/Abatimento : R$ 0,00',
  'Juros/Multa : R$ 10,00', 'Pago : R$ 1.244,56', 'Situação : Efetivado', 'OUVIDORIA SICOOB: 08001234567',
].join('\n');

const sicoobPix = (nome: string, doc: string, valor: string) => [
  'SICOOB - SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL', 'SISBR - SISTEMA DE INFORMÁTICA DO SICOOB',
  '01/10/2026 COMPROVANTE DE EFETIVAÇÃO DE DEBITO PIX 08:00:01', 'Tipo Pagamento : CHAVE', 'Pagador',
  'Instituição COOPERATIVA DE CRÉDITO EXEMPLO LTDA', 'Nome EMPRESA CLIENTE LTDA', 'CPF/CNPJ **.888.777/0001-**', 'Destinatário',
  'Nome ' + nome, 'CPF/CNPJ ' + doc, 'Instituição/Banco BANCO EXEMPLO S.A.', 'Dados do pagamento',
  'Data do pagamento 2026-09-03 09:08:07.123', 'Valor ' + valor, 'ID Transação E00000000202609030000AbCdEfGhIjK',
  'Situação do pagamento Finalizado com sucesso', 'OUVIDORIA SICOOB : 08001234567',
].join('\n');

const SICOOB_TRANSFERENCIA = [
  'SICOOB - SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL', 'COMPROVANTE DE TRANSFERÊNCIA', '01/10/2026 08:00:04',
  'ENTRE CONTAS CORRENTES', 'Data do agendamento : 21/09/2026', 'Data do lançamento : 21/09/2026', 'Valor : R$ 7.250,00',
  'Natureza : TRANSF.INTERC.PIX', 'Débito :', 'Cooperativa : 1234-5 / SICOOB EXEMPLO',
  'Conta : 11.111-1 / EMPRESA CLIENTE LTDA', 'Crédito :', 'Cooperativa : 5678-9 / SICOOB OUTRA',
  'Conta : 2.222-2 / OFICINA EXEMPLO LTDA', 'Autenticação : AAAA1111-BBBB-2222-CCCC-333344445555', 'OUVIDORIA SICOOB: 08001234567',
].join('\n');

const BB_PIX = [
  'SISBB - SISTEMA DE INFORMACOES BANCO DO BRASIL', '02/10/2026 - AUTOATENDIMENTO - 08.00.00', 'Comprovante Pix',
  'CLIENTE: EMPRESA CLIENTE LT', 'AGENCIA: 1111-1 CONTA: 22.222-2', '================================================',
  'ID: E0000000020260904000000000000000', 'CNPJ DO PAGADOR: 99.888.777/0001-66', 'VALOR: R$3.210,00', 'TARIFA: R$0,00',
  'DATA: 04/09/2026 - 08:00:00', '------------------------------------------------', 'PAGO PARA: Joao A Pereira Lima',
  'CPF: ***.123.456-**', 'CHAVE PIX: 01234567890', 'INSTITUICAO: 00000000 BCO EXEMPLO S.A.', 'DOCUMENTO: 123123',
].join('\n');

const BB_PIX_QR = [
  'SISBB - SISTEMA DE INFORMACOES BANCO DO BRASIL', 'Comprovante Pix', 'CLIENTE: EMPRESA CLIENTE LT', 'PAGAMENTO VIA QR CODE',
  'CNPJ DO PAGADOR: 99.888.777/0001-66', 'VALOR: R$12.960,00', 'DATA: 29/09/2026 - 08:00:00', 'DEVEDOR: EMPRESA CLIENTE',
  'CNPJ DO DEVEDOR: 99.***.***/****-66', 'PAGO PARA: Distribuidora Exemplo de Petroleo', 'CNPJ: 1.234.567/0001-95',
].join('\n');

const BB_TITULOS = [
  '01/12/2026 - BANCO DO BRASIL - 08:00:06', 'COMPROVANTE DE PAGAMENTO DE TITULOS', 'CLIENTE: EMPRESA CLIENTE LTDA',
  'BANCO EXEMPLO S.A.', '00190000090000000000000000000000000000000012345', 'BENEFICIARIO:', 'FORNECEDOR EXEMPLO LTDA',
  'CNPJ: 22.333.444/0001-55', 'PAGADOR:', 'EMPRESA CLIENTE LTDA', 'CNPJ: 99.888.777/0001-66', 'DATA DE VENCIMENTO 25/11/2026',
  'DATA DO PAGAMENTO 23/11/2026', 'VALOR DO DOCUMENTO 437,25', 'VALOR COBRADO 437,25',
].join('\n');

const bbConvenio = (convenio: string) => [
  '15/07/2026 - AUTO-ATENDIMENTO - 09.10.11', 'COMPROVANTE DE AGENDAMENTO', 'CLIENTE: EMPRESA CLIENTE LTDA',
  'Convenio ' + convenio, 'Agente Arrecadador: CNC 001 Banco do Brasil S.A.', 'Codigo de Barras 85800000001-2 11112222333-4',
  '55556666777-8 99990000111-2', 'Data do pagamento 31/07/2026', 'Numero do Documento 01.02.03040.5060708-9', 'Valor Total 1.234,56',
].join('\n');

const BB_TRANSFERENCIA = [
  '01/12/2026 - BANCO DO BRASIL - 08:00:05', 'COMPROVANTE DE TRANSFERENCIA', 'DE CONTA CORRENTE P/ CONTA CORRENTE',
  'CLIENTE: EMPRESA CLIENTE LTDA', 'AGENCIA: 9999-1 CONTA: 11.111-1', 'DATA DA TRANSFERENCIA 30/11/2026',
  'NR. DOCUMENTO 20.200.000.000.123', 'VALOR TOTAL 2.315,40', '****** TRANSFERIDO PARA:', 'CLIENTE: MARIA EXEMPLO DA SILVA',
  'AGENCIA: 9999-1 CONTA: 12.345-6',
].join('\n');

const CAIXA_BOLETO = [
  '2ª Via - Comprovante de Pagamento de Boleto', 'Via Internet Banking CAIXA', 'Banco Recebedor: CAIXA ECONÔMICA FEDERAL',
  'Pagador Final / Efetivo', 'CPF/CNPJ: 99.888.777/0001-66', 'Nome: EMPRESA CLIENTE LT', 'Beneficiário original / Cedente',
  'Nome Fantasia: LUBRIFICANTES EXEMPLO LTDA', 'Nome/Razão Social: LUBRIFICANTES EXEMPLO LTDA', 'CPF/CNPJ: 33.444.555/0001-66',
  'Pagador Sacado', 'Nome/Razão Social: EMPRESA CLIENTE LTDA', 'Data do Vencimento: 17/09/2026',
  'Data de Efetivação / Agendamento: 17/09/2026', 'Valor Pago (R$): 318,40', 'Código da operação: 12345678901',
].join('\n');

const DAE_MG = [
  'Data do Vencimento Data do Pagamento', 'SECRETARIA DE ESTADO DE 12/06/2026 12/07/2026', 'FAZENDA DE MINAS GERAIS',
  'Comprovante de Pagamento das Receitas Estaduais Inscrição Estadual 000000000.00-00', 'EMPRESA CLIENTE LTDA',
  'Município: UF Telefone: Nº Documento (autuação, dívida ativa e parcelamento)', 'CIDADE EXEMPLO MG 00.123456789-01',
  'Órgão: SECRET EST FAZENDA-DAE ON LINE', 'Receita: 0101-0 ICMS DIFERENCA DE ALIQUOTA', 'Linha Digitável : 85600000000 1 11100022233 4 44455566677 8 88899900011 2',
  'TOTAL R$ 47,15', 'Data do Pagamento: 12/07/2026 00:00', 'MOD.: 01.02.03 Emitido em: 05/09/2026 08:00:00',
].join('\n');

describe('o leitor nos modelos dos bancos (17/12/2026)', () => {
  it('boleto Sicoob: a data do "Pagamento :" (não a emissão do PDF), o valor pago e a razão social sem o rótulo', () => {
    // os juros do "Juros/Multa :" vão para o campo dos juros (17/12/2026); o valor é o pago
    expect(lerComprovante(SICOOB_BOLETO)).toEqual({ data: '2026-09-02', valor: 124456, favorecido: 'BETA ALIMENTOS LTDA', documento: '11222333000144', tipo: 'boleto', juros: 1000 });
  });
  it('Pix Sicoob: a data ISO, o valor sem ponto de milhar e sem o telefone da Ouvidoria como CPF', () => {
    expect(lerComprovante(sicoobPix('Ana Exemplo de Souza', '***.111.222-**', '2468,13'))).toEqual({ data: '2026-09-03', valor: 246813, favorecido: 'ANA EXEMPLO DE SOUZA', documento: '', tipo: 'pix' });
    // "Valor 1000,00" lia 000,00 e a página sumia
    expect(lerComprovante(sicoobPix('Ana Exemplo de Souza', '***.111.222-**', '1000,00'))?.valor).toBe(100000);
  });
  it('Pix Sicoob para MEI: o começo do CNPJ antes do nome sai; o título "Dados do pagamento" não é nome', () => {
    expect(lerComprovante(sicoobPix('12 345 678 FULANO DE TAL', '**.345.678/0001-**', '3975,00'))).toMatchObject({ favorecido: 'FULANO DE TAL', valor: 397500, documento: '' });
  });
  it('transferência Sicoob: o favorecido é o da "Conta" depois do "Crédito :"', () => {
    expect(lerComprovante(SICOOB_TRANSFERENCIA)).toEqual({ data: '2026-09-21', valor: 725000, favorecido: 'OFICINA EXEMPLO LTDA', documento: '', contaDestino: '2222', tipo: 'pix' });
  });
  it('Pix BB: "PAGO PARA"; o CPF mascarado não vira a chave Pix', () => {
    expect(lerComprovante(BB_PIX)).toEqual({ data: '2026-09-04', valor: 321000, favorecido: 'JOAO A PEREIRA LIMA', documento: '', conta: '22222', tipo: 'pix' });
  });
  it('Pix BB por QR code: o CNPJ sem o zero da esquerda volta a ter 14 dígitos', () => {
    expect(lerComprovante(BB_PIX_QR)).toMatchObject({ favorecido: 'DISTRIBUIDORA EXEMPLO DE PETROLEO', documento: '01234567000195', valor: 1296000 });
  });
  it('BB "PAGAMENTO DE TITULOS" é boleto', () => {
    expect(lerComprovante(BB_TITULOS)).toEqual({ data: '2026-11-23', valor: 43725, favorecido: 'FORNECEDOR EXEMPLO LTDA', documento: '22333444000155', tipo: 'boleto' });
  });
  it('guia no BB por convênio: sem CPF/CNPJ do código de barras; a da Fazenda estadual também é guia', () => {
    // 17/12/2026 (o laboratório): o convênio é o favorecido (as regras do cliente usam "Convenio RFB-DARF")
    expect(lerComprovante(bbConvenio('RFB-DARF CODIGO DE BARRAS'))).toEqual({ data: '2026-07-31', valor: 123456, favorecido: 'CONVENIO RFB-DARF', documento: '', tipo: 'guia' });
    expect(lerComprovante(bbConvenio('SECRET. FAZENDA MG'))).toMatchObject({ documento: '', tipo: 'guia' });
  });
  it('transferência BB: "TRANSFERIDO PARA:" e o nome depois do "CLIENTE:"', () => {
    expect(lerComprovante(BB_TRANSFERENCIA)).toEqual({ data: '2026-11-30', valor: 231540, favorecido: 'MARIA EXEMPLO DA SILVA', documento: '', conta: '11111', contaDestino: '12345', tipo: 'transferencia' });
  });
  it('boleto CAIXA: o cedente, não o "Banco Recebedor"; o código da operação não é CPF', () => {
    expect(lerComprovante(CAIXA_BOLETO)).toEqual({ data: '2026-09-17', valor: 31840, favorecido: 'LUBRIFICANTES EXEMPLO LTDA', documento: '33444555000166', tipo: 'boleto' });
  });
  it('DAE de MG: o número da guia e a linha digitável não são CPF', () => {
    expect(lerComprovante(DAE_MG)).toEqual({ data: '2026-07-12', valor: 4715, favorecido: '', documento: '', tipo: 'guia' });
  });
});

describe('o que não é comprovante de pagamento sai null (17/12/2026)', () => {
  it('a aplicação e o resgate', () => {
    expect(lerComprovante(['COMPROVANTE DE APLICACAO', 'BB RF CP Empresa Agil', 'Data 10/09/2026', 'Valor R$ 5.000,00'].join('\n'))).toBeNull();
    expect(lerComprovante(['Resgate de fundo de investimento', 'Data 10/09/2026', 'Valor resgatado R$ 5.000,00'].join('\n'))).toBeNull();
  });
  it('o extrato', () => {
    expect(lerComprovante(['Extrato de Conta Corrente', 'Cliente EMPRESA EXEMPLO', 'Dia Histórico Valor', '31/07/2026 Saldo Anterior 0,00 (+)',
      '01/08/2026 Pix-Recebido QR Code 437,25 (+)', '01/08 09:45 00001234567890 FULANO EXEMPLO'].join('\n'))).toBeNull();
  });
  it('um Pix que fala de aplicação na descrição continua comprovante', () => {
    expect(lerComprovante(['Comprovante de Pix', 'Valor R$ 100,00', 'Data do pagamento 05/09/2026', 'Destino', 'Nome FORNECEDOR EXEMPLO LTDA',
      'CNPJ 12.345.678/0001-90', 'Descrição: aplicacao de verniz na loja'].join('\n'))).toMatchObject({ valor: 10000, tipo: 'pix' });
  });
});

describe('o leitor não perde o que já lia (17/12/2026, a revisão)', () => {
  const pixComChave = (chave: string) => ['Comprovante de Pix', 'Valor R$ 100,00', 'Data do pagamento 05/09/2026', 'Destino',
    'Nome FORNECEDOR EXEMPLO LTDA', 'Chave: ' + chave].join('\n');
  it('a chave Pix CNPJ (ou CPF com os pontos) é o documento de quem recebe; 11 dígitos soltos (celular?) não', () => {
    expect(lerComprovante(pixComChave('12.345.678/0001-95'))?.documento).toBe('12345678000195');
    expect(lerComprovante(pixComChave('12345678000195'))?.documento).toBe('12345678000195');
    expect(lerComprovante(pixComChave('123.456.789-09'))?.documento).toBe('12345678909');
    expect(lerComprovante(pixComChave('38999990000'))?.documento).toBe('');
  });
  it('o telefone sai da linha, o CNPJ da mesma linha fica', () => {
    const t = ['Comprovante de pagamento de boleto', 'Valor pago R$ 100,00', 'Beneficiário', 'FORNECEDOR EXEMPLO LTDA',
      'CNPJ 12.345.678/0001-95 Fone (31) 3333-4444', 'SAC 0800 123 4567'].join('\n');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'FORNECEDOR EXEMPLO LTDA', documento: '12345678000195' });
  });
  it('o rodapé que fala do extrato e o resgate automático para cobrir o pagamento não descartam o comprovante', () => {
    expect(lerComprovante(['Comprovante de Pix', 'Valor R$ 100,00', 'Data do pagamento 05/09/2026', 'Destino', 'Nome FORNECEDOR EXEMPLO LTDA',
      'O valor aparecerá no extrato de conta corrente'].join('\n'))).toMatchObject({ valor: 10000, favorecido: 'FORNECEDOR EXEMPLO LTDA' });
    expect(lerComprovante(['Resgate automático da aplicação para cobrir o pagamento', 'Comprovante de pagamento de boleto',
      'Beneficiário', 'FORNECEDOR EXEMPLO LTDA', 'Data do pagamento 05/09/2026', 'Valor pago R$ 100,00'].join('\n'))).toMatchObject({ valor: 10000, tipo: 'boleto' });
  });
  it('"das" no fim da linha não faz guia; "Pagamento de DAS" faz', () => {
    expect(lerComprovante(['Comprovante de Pix', 'Valor R$ 100,00', 'Informações das', 'partes', 'Destino', 'Nome FULANO DAS'].join('\n'))?.tipo).toBe('pix');
    expect(lerComprovante(['Comprovante', 'Pagamento de DAS', 'Valor R$ 100,00'].join('\n'))?.tipo).toBe('guia');
  });
  it('o nome que começa por número continua inteiro', () => {
    expect(lerComprovante(['Comprovante de Pix', 'Valor R$ 100,00', 'Destino', 'Nome 4 RODAS PECAS LTDA'].join('\n'))?.favorecido).toBe('4 RODAS PECAS LTDA');
  });
});

// O BB escaneado (17/12/2026, o teste com o leitor novo): o texto que o OCR da tela dá, com a folha torta (o valor numa linha
// à parte, acima ou abaixo do rótulo) e as letras trocadas. Nomes, CNPJs, valores, números do documento, hora e autenticação
// inventados (17/12/2026: saíram os que tinham vindo do OCR de um comprovante de verdade).
const bbEscaneado = (o: { data?: string; documento?: string; cobrado?: string; final?: string[]; beneficiario?: string; cnpj?: string } = {}) => [
  '08/09/2026 * BANCO DO BRASIL 10:20:30', 'COMPROVANTE DE PAGAMENTO DE TITULOS', 'CLIENTE: EMPRESA CLIENTE LT',
  'AGENCIA: 1111-1 CONTA: 22.222-2', 'BANCO EXEMPLO S.A.', '00190000090000000000000000000000000000000012345',
  'RENEFICIARIO:', o.beneficiario ?? 'DISTRIBUIDORA EXEMPLO DE PE', 'NOME FANTASIA:', 'DISTRIBUIDORA EXEMPLO', 'CNPJ: ' + (o.cnpj ?? '12.345.678/0001-90'),
  ...(o.final ?? ['BENEFICIÁRIO FINAL:', 'DISTRIBUIDORA EXEMPLO DE PETROLEO', 'CNPJ: 12.345.678/0001-90']),
  'PAGADOR:', 'EMPRESA CLIENTE LTDA', 'CNPJ: 99.888.777/0001-66', '45.678', 'NR. DOCUMENTO', '05/09/2026', 'DATA DE VENCIMENTO',
  o.data ?? '08/09/2026', 'DATA DO PAGAMENTO', o.documento ?? '12.345,00', 'VALOR DO DOCUMENTO', o.cobrado ?? '12.345,00', 'VALOR COBRADO',
  '1.AAA.BBB.CCC.DDD.EEE', 'NR. AUTENTICACAO', 'Central de Atendimento BB',
].join('\n');

describe('o BB escaneado, pelo OCR (17/12/2026)', () => {
  it('o valor e a data na linha de cima do rótulo; o beneficiário final igual ao beneficiário', () => {
    expect(lerComprovante(bbEscaneado())).toEqual({ data: '2026-09-08', valor: 1234500, favorecido: 'DISTRIBUIDORA EXEMPLO DE PETROLEO', documento: '12345678000190', conta: '22222', tipo: 'boleto' });
  });
  it('o valor na linha de baixo do rótulo (a folha torta para o outro lado)', () => {
    const t = ['COMPROVANTE DE PAGAMENTO DE TITULOS', 'BENEFICIARIO:', 'FORNECEDOR EXEMPLO LTDA', 'PAGADOR:', 'EMPRESA CLIENTE LTDA',
      'NR. DOCUMENTO', '34.567', 'DATA DE VENCIMENTO', '20/09/2026', 'DATA DO PAGAMENTO', '21/09/2026', 'VALOR DO DOCUMENTO', '25.000,00',
      'VALOR COBRADO', '25.000,00', 'Central de Atendimento BB'].join('\n');
    expect(lerComprovante(t)).toMatchObject({ data: '2026-09-21', valor: 2500000, favorecido: 'FORNECEDOR EXEMPLO LTDA' });
  });
  it('o valor é o cobrado (o que saiu da conta); a diferença para o do documento vai para os juros', () => {
    expect(lerComprovante(bbEscaneado({ documento: '20.000,00', cobrado: '20.060,00' }))).toMatchObject({ valor: 2006000, juros: 6000 });
    const t = ['COMPROVANTE DE PAGAMENTO DE TITULOS', 'BENEFICIARIO: FORNECEDOR EXEMPLO LTDA', 'DATA DO PAGAMENTO 21/09/2026',
      'VALOR DO DOCUMENTO 20.000,00 VALOR COBRADO 20.060,00'].join('\n');
    expect(lerComprovante(t)).toMatchObject({ valor: 2006000, juros: 6000 });
    expect(lerComprovante(['COMPROVANTE DE PAGAMENTO DE TITULOS', 'BENEFICIARIO: FORNECEDOR EXEMPLO LTDA', '12.345,00 VALOR DO DOCUMENTO'].join('\n'))?.valor).toBe(1234500);
  });
  it('a data que não existe não vale: a próxima da linha, senão sem data (não chuta a emissão nem o vencimento)', () => {
    expect(lerComprovante(bbEscaneado({ data: '88/09/2026' }))?.data).toBe('');
    expect(lerComprovante(['Comprovante de Pix', 'Valor R$ 100,00', 'DATA DO PAGAMENTO 31/02/2026 02/03/2026'].join('\n'))?.data).toBe('2026-03-02');
    expect(lerComprovante(['Comprovante de Pix', 'Valor R$ 100,00', 'Data do pagamento 2026-13-01', 'Emitido em 05/09/2026'].join('\n'))?.data).toBe('');
  });
  it('"LIDA" no fim do nome é o LTDA; o CNPJ com o começo comido pelo OCR fica vazio', () => {
    const t = bbEscaneado({ beneficiario: 'POSTO EXEMPLO COMBUSTIVEIS LIDA', cnpj: 'OR .345.678/0001-90', final: [] });
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'POSTO EXEMPLO COMBUSTIVEIS LTDA', documento: '' });
  });
  it('"LIDA" só vira LTDA em nome de empresa: a pessoa com CPF (ou sem palavra de empresa) continua LIDA', () => {
    const pix = (nome: string, doc: string) => ['Comprovante de Pix', 'Valor R$ 100,00', 'Data do pagamento 05/09/2026', 'Destino', 'Nome ' + nome, doc].join('\n');
    expect(lerComprovante(pix('MARIA LIDA', 'CPF 123.456.789-09'))?.favorecido).toBe('MARIA LIDA');
    expect(lerComprovante(pix('MARIA LIDA', 'CPF ***.456.789-**'))?.favorecido).toBe('MARIA LIDA');
    expect(lerComprovante(pix('COMERCIO EXEMPLO LIDA', 'CPF 123.456.789-09'))?.favorecido).toBe('COMERCIO EXEMPLO LIDA');
    expect(lerComprovante(pix('EXEMPLO E EXEMPLO LIDA', 'CNPJ 12.345.678/0001-95'))?.favorecido).toBe('EXEMPLO E EXEMPLO LTDA');
    expect(lerComprovante(pix('TRANSPORTES EXEMPLO LTOA', 'CNPJ **.345.678/0001-**'))?.favorecido).toBe('TRANSPORTES EXEMPLO LTDA');
    expect(lerComprovante(pix('EXEMPLO LIDA ME', 'CNPJ **.345.678/0001-**'))?.favorecido).toBe('EXEMPLO LTDA ME');
    expect(lerComprovante(pix('EXEMPLO S.A. LIDA', ''))?.favorecido).toBe('EXEMPLO S.A. LTDA');
  });
});

describe('o beneficiário final (17/12/2026)', () => {
  const boleto = (final: string[]) => ['COMPROVANTE DE PAGAMENTO DE TITULOS', 'CLIENTE: EMPRESA CLIENTE LTDA', 'BENEFICIARIO:',
    'INTERMEDIADORA EXEMPLO DE PAGAMENTOS', 'CNPJ: 11.111.111/0001-11', ...final, 'PAGADOR:', 'EMPRESA CLIENTE LTDA',
    'CNPJ: 99.888.777/0001-66', 'DATA DO PAGAMENTO 10/09/2026', 'VALOR DO DOCUMENTO 500,00', 'VALOR COBRADO 500,00'].join('\n');
  it('no pagamento por intermediário (o Mercado Pago, a factoring), o favorecido e o CNPJ são do beneficiário final', () => {
    expect(lerComprovante(boleto(['BENEFICIARIO FINAL:', 'FORNECEDOR DE VERDADE LTDA', 'CNPJ: 22.222.222/0001-22']))).toMatchObject({ favorecido: 'FORNECEDOR DE VERDADE LTDA', documento: '22222222000122' });
  });
  it('o nome na mesma linha do rótulo; sem o CPF/CNPJ dele, o documento fica vazio (não o do intermediário)', () => {
    expect(lerComprovante(boleto(['BENEFICIARIO FINAL: FORNECEDOR DE VERDADE LTDA']))).toMatchObject({ favorecido: 'FORNECEDOR DE VERDADE LTDA', documento: '' });
  });
  it('o "FINAL" do rótulo não é o nome', () => {
    const t = ['COMPROVANTE DE PAGAMENTO DE TITULOS', 'BENEFICIARIO FINAL:', 'FORNECEDOR EXEMPLO LTDA', 'CNPJ: 22.222.222/0001-22',
      'DATA DO PAGAMENTO 10/09/2026', 'VALOR COBRADO 500,00'].join('\n');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'FORNECEDOR EXEMPLO LTDA', documento: '22222222000122' });
  });
  it('quando o banco repete o pagador como beneficiário final, fica o beneficiário', () => {
    expect(lerComprovante(boleto(['BENEFICIARIO FINAL:', 'EMPRESA CLIENTE LTDA', 'CNPJ: 99.888.777/0001-66']))).toMatchObject({ favorecido: 'INTERMEDIADORA EXEMPLO DE PAGAMENTOS', documento: '11111111000111' });
  });
  it('o final só com o CNPJ, sem nome: o documento é o dele e o nome que fica é o do beneficiário (o intermediário)', () => {
    expect(lerComprovante(boleto(['BENEFICIARIO FINAL:', 'CNPJ: 22.222.222/0001-22']))).toMatchObject({ favorecido: 'INTERMEDIADORA EXEMPLO DE PAGAMENTOS', documento: '22222222000122' });
  });
  it('o pagador com o nome ou o CNPJ estragado pelo OCR ainda é o pagador; o nome parecido de outro não', () => {
    const escaneado = (pagador: string[], final: string[], cliente = 'EMPRESA CLIENTE COMBUSTIVEIS LT') => ['COMPROVANTE DE PAGAMENTO DE TITULOS', 'CLIENTE: ' + cliente,
      'RENEFICIARIO:', 'INTERMEDIADORA EXEMPLO DE PAGAMENTOS', 'CNPJ: 11.111.111/0001-11', 'BENEFICIARIO FINAL:', ...final, 'PAGADOR:', ...pagador,
      'DATA DO PAGAMENTO 10/09/2026', 'VALOR COBRADO 500,00'].join('\n');
    const intermediario = { favorecido: 'INTERMEDIADORA EXEMPLO DE PAGAMENTOS', documento: '11111111000111' };
    const final = ['EMPRESA CLIENTE COMBUSTIVEIS LTDA', 'CNPJ: 99.888.777/0001-66'];
    // uma letra do nome trocada e o CNPJ do pagador ilegível
    expect(lerComprovante(escaneado(['EMPRESA CLIENTE COMAUSTIVEIS LTDA', 'CNPJ: 9S.888.777/0001-66'], final, 'OUTRA CONTA'))).toMatchObject(intermediario);
    // a letra que virou número e um dígito do CNPJ trocado
    expect(lerComprovante(escaneado(['EMPRESA CL1ENTE COMBUSTIVEIS LTDA', 'CNPJ: 99.888.771/0001-66'], final, 'OUTRA CONTA'))).toMatchObject(intermediario);
    // só o "CLIENTE:" do cabeçalho, cortado pelo banco e com a letra trocada
    expect(lerComprovante(escaneado(['CNPJ: 9S.888.777/0001-66'], final, 'EMPRESA CL1ENTE COMBUSTIVEIS LT'))).toMatchObject(intermediario);
    // outro nome, mesmo parecido, é o fornecedor de verdade
    const outro = (nome: string) => lerComprovante(escaneado(['POSTO SAO JOAO COMBUSTIVEIS LTDA'], [nome, 'CNPJ: 22.222.222/0001-22'], 'OUTRA CONTA'));
    expect(outro('POSTO SAO JOSE COMBUSTIVEIS LTDA')).toMatchObject({ favorecido: 'POSTO SAO JOSE COMBUSTIVEIS LTDA', documento: '22222222000122' });
    expect(outro('POSTO SAO JOAO LUBRIFICANTES LTDA')).toMatchObject({ favorecido: 'POSTO SAO JOAO LUBRIFICANTES LTDA', documento: '22222222000122' });
    // o mesmo nome com outro CNPJ (a filial) continua sendo outro
    expect(lerComprovante(escaneado(['EMPRESA CLIENTE COMBUSTIVEIS LTDA', 'CNPJ: 99.888.777/0001-66'], ['EMPRESA CLIENTE COMBUSTIVEIS LTDA', 'CNPJ: 99.888.777/0002-47'], 'OUTRA CONTA')))
      .toMatchObject({ favorecido: 'EMPRESA CLIENTE COMBUSTIVEIS LTDA', documento: '99888777000247' });
  });
  it('boleto Sicoob: "Beneficiário final :" com a razão social', () => {
    const t = SICOOB_BOLETO.replace('Pagador :', 'Beneficiário final :\nNome/Razão social : FORNECEDOR FINAL EXEMPLO LTDA\nCPF/CNPJ : 33.333.333/0001-33\nPagador :');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'FORNECEDOR FINAL EXEMPLO LTDA', documento: '33333333000133', valor: 124456 });
  });
  it('no recebido o beneficiário final não muda quem pagou', () => {
    const t = ['Pix recebido', 'Valor R$ 100,00', 'Data 05/09/2026', 'Pagador', 'Nome CLIENTE EXEMPLO DA SILVA', 'Beneficiário final', 'Nome OUTRO EXEMPLO'].join('\n');
    expect(lerComprovante(t)).toMatchObject({ recebido: true, favorecido: 'CLIENTE EXEMPLO DA SILVA' });
  });
});

describe('os juros, a multa e o desconto (17/12/2026)', () => {
  const titulo = (...campos: string[]) => ['COMPROVANTE DE PAGAMENTO DE TITULOS', 'BENEFICIARIO: FORNECEDOR EXEMPLO LTDA', 'DATA DO PAGAMENTO 21/09/2026', ...campos].join('\n');
  it('os rótulos com 0,00 não escondem a diferença entre o cobrado e o documento', () => {
    expect(lerComprovante(titulo('VALOR DO DOCUMENTO 500,00', 'DESCONTO 0,00', 'JUROS/MULTA 0,00', 'VALOR COBRADO 510,00'))).toMatchObject({ valor: 51000, juros: 1000 });
    const menos = lerComprovante(titulo('VALOR DO DOCUMENTO 500,00', 'JUROS 0,00', 'VALOR COBRADO 490,00'));
    expect(menos).toMatchObject({ valor: 49000, desconto: 1000 });
    expect(menos?.juros).toBeUndefined();
  });
  it('a frase do boleto que fala de juros e multa não é o campo', () => {
    const l = lerComprovante(titulo('VALOR COBRADO 500,00', 'Apos o vencimento cobrar juros de 1% ao mes, R$ 0,10 por dia', 'Multa 2,00% apos o vencimento', 'Nao conceder desconto de R$ 5,00'));
    expect(l).toMatchObject({ valor: 50000 });
    expect([l?.juros, l?.multa, l?.desconto]).toEqual([undefined, undefined, undefined]);
  });
  it('os campos de cada modelo: com dois-pontos, com (R$), "Valor dos juros" e os dois nomes num campo só', () => {
    expect(lerComprovante(titulo('Juros (R$): 1,50', 'Multa (R$): 2,00', 'Desconto (R$): 0,00', 'Abatimento (R$): 3,00', 'Valor Pago (R$): 500,50'))).toMatchObject({ valor: 50050, juros: 150, multa: 200, desconto: 300 });
    expect(lerComprovante(titulo('Valor dos juros : R$ 1,50', 'Valor da multa : R$ 2,00', 'Outros encargos : R$ 0,25', 'Valor do desconto : R$ 0,00', 'Valor pago : R$ 503,75'))).toMatchObject({ valor: 50375, juros: 175, multa: 200 });
    expect(lerComprovante(titulo('(-) Desconto / Abatimento 4,00', '(+) Mora / Multa 6,00', 'Valor cobrado 502,00'))).toMatchObject({ valor: 50200, juros: 600, desconto: 400 });
  });
  it('tudo numa linha só: o documento, os juros e o cobrado', () => {
    expect(lerComprovante(titulo('Valor do documento 1.000,00 Juros 10,00 Valor cobrado 1.010,00'))).toMatchObject({ valor: 101000, juros: 1000 });
    expect(lerComprovante(titulo('Valor do documento 1.000,00 Juros 10,00 Multa 20,00 Desconto 5,00 Valor cobrado 1.025,00'))).toMatchObject({ valor: 102500, juros: 1000, multa: 2000, desconto: 500 });
    // o valor dos juros e o da tarifa não são o valor do comprovante
    expect(lerComprovante(titulo('Valor dos juros 10,00 Valor da tarifa 1,50', 'TOTAL R$ 1.010,00'))?.valor).toBe(101000);
  });
});
