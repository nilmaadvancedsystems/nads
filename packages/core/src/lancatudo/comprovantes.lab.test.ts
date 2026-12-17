// O leitor de comprovantes no laboratório do Infinitus (17/12/2026): os achados das 13 empresas/meses reais, aqui com a mesma
// estrutura de linhas e nomes, CPF/CNPJ, contas, valores, códigos de barras e autenticações INVENTADOS.
import { describe, expect, it } from 'vitest';
import { identificadorDoComprovante, lerComprovante, repartirComprovantes, textoParaAsRegras } from './regras/comprovantes';
import { expressaoCasa } from './regras/motor';
import { comprovantesRepetidos } from './regras/repetidos';

const juntar = (...l: string[]) => l.join('\n');

describe('o fim do pedaço e o beneficiário final (289-S2, 380-S3)', () => {
  const sicoob = (final: string[], emissora = '') => juntar('COMPROVANTE DE', 'PAGAMENTO DE BOLETO', 'Cliente : EMPRESA EXEMPLO LTDA',
    ...(emissora ? ['Instituição emissora : ' + emissora] : []), 'Tipo documento : Título', 'Beneficiário :',
    'Nome/Razão Social : INTERMEDIARIO PAGAMENTOS SA', 'Nome Fantasia : INTERMEDIARIO PAGAMENTOS SA', 'CPF/CNPJ : 11.222.333/0001-81',
    'Pagador :', 'Nome/Razão social : EMPRESA EXEMPLO LTDA', 'Nome fantasia : EMPRESA EXEMPLO LTDA', 'CPF/CNPJ : 44.555.666/0001-02',
    ...final, 'Datas :', 'Realizado : 28/01/2026 às 14:40:01', 'Pagamento : 28/01/2026', 'Vencimento : 28/01/2026', 'Valores :',
    'Documento : R$ 1.234,56', 'Pago : R$ 1.234,56', 'Situação : Efetivado');
  it('o título "Datas :" não vira o favorecido; o número da nota sai do nome do final', () => {
    expect(lerComprovante(sicoob(['Beneficiário final :', 'Nome/Razão social : FORNECEDOR EXEMPLO NF123456', 'CPF/CNPJ : 77.888.999/0001-03'])))
      .toMatchObject({ favorecido: 'FORNECEDOR EXEMPLO', documento: '77888999000103' });
  });
  it('o final sem nome aceito para no "Datas :": fica o nome do beneficiário com o documento do final', () => {
    expect(lerComprovante(sicoob(['Beneficiário final :', 'Nome/Razão social : 123456 7890', 'CPF/CNPJ : 77.888.999/0001-03'])))
      .toMatchObject({ favorecido: 'INTERMEDIARIO PAGAMENTOS SA', documento: '77888999000103' });
  });
  it('o banco cobrador como beneficiário final (o Itaú, a instituição emissora) não toma o lugar do fornecedor', () => {
    const final = ['Beneficiário final :', 'Nome/Razão social : BANCO EXEMPLO S/A', 'Nome fantasia : BANCO EXEMPLO S/A', 'CPF/CNPJ : 60.111.222/0001-04'];
    const esperado = { favorecido: 'INTERMEDIARIO PAGAMENTOS SA', documento: '11222333000181', valor: 123456 };
    expect(lerComprovante(sicoob(final, '60111222'))).toMatchObject(esperado);
    // sem a instituição emissora, pelo nome do banco
    expect(lerComprovante(sicoob(final))).toMatchObject(esperado);
  });
});

describe('o Pix rejeitado não é pagamento (568-S1, 174-S3)', () => {
  const bb = (...meio: string[]) => juntar('SISBB - SISTEMA DE INFORMACOES BANCO DO BRASIL', '01/11/2026 - AUTOATENDIMENTO - 10.00.00',
    'Comprovante Pix Rejeitado', 'CLIENTE: EMPRESA TESTE LTDA', 'AGENCIA: 1234-5 CONTA: 99.999-9', 'SOBRE A TRANSACAO',
    'ID: E00000000202610021945AAAAAAAAAAA', 'CNPJ DO PAGADOR: 11.***.***/0001-00', 'VALOR: R$ 7.000,00', 'DATA: 02/10/2026', 'DOCUMENTO: 100201',
    ...meio, 'PAGO PARA: Fulano de Tal Exemplo', 'CPF: ***.456.789-**', 'Informacoes, reclamacoes, cancelamento de produtos e servicos.');
  it('rejeitado pelo recebedor, pelo PSP ou "não efetuado": null', () => {
    expect(lerComprovante(bb('PIX REJEITADO', 'MOTIVO', 'CONTA DO RECEBEDOR INEXISTENTE'))).toBeNull();
    expect(lerComprovante(bb('PIX REJEITADO', 'MOTIVO PAGAMENTO REJEITADO PELO PSP DO RECEBEDOR'))).toBeNull();
    expect(lerComprovante(bb('PIX REJEITADO', 'MOTIVO ERRO. PIX NAO EFETUADO.'))).toBeNull();
    expect(lerComprovante(juntar('Comprovante de TED', 'TED DEVOLVIDA', 'Favorecido: FULANO DE TAL', 'Valor R$ 100,00', 'Data 05/09/2026'))).toBeNull();
  });
  it('o Pix normal com o mesmo rodapé ("cancelamento de produtos") continua lido', () => {
    expect(lerComprovante(bb().replace('Comprovante Pix Rejeitado', 'Comprovante Pix'))).toMatchObject({ valor: 700000, favorecido: 'FULANO DE TAL EXEMPLO', tipo: 'pix' });
  });
});

describe('o rótulo do recebedor em texto livre e o pedaço sem nome (568-S2)', () => {
  const t = (motivo: string) => juntar('SISBB - SISTEMA DE INFORMACOES BANCO DO BRASIL', 'CLIENTE: EMPRESA EXEMPLO LTDA',
    'CNPJ DO PAGADOR: 11.222.333/0001-81', 'VALOR: R$7.000,00', 'DATA: 02/10/2026 - 19:45:23', motivo,
    'PAGO PARA: 44.555.666 FULANO DE TAL SILVA', 'CNPJ: 44.555.666/0001-02', 'INSTITUICAO: 18236120 BANCO EXEMPLO - IP');
  it('a linha do "MOTIVO ... RECEBEDOR" não é o rótulo; o pedaço só com o documento não para a busca', () => {
    expect(lerComprovante(t('MOTIVO CONTA DO RECEBEDOR INEXISTENTE.'))).toMatchObject({ favorecido: 'FULANO DE TAL SILVA', documento: '44555666000102' });
    expect(lerComprovante(t('AVISO CONFIRA O NOME DO RECEBEDOR'))).toMatchObject({ favorecido: 'FULANO DE TAL SILVA', documento: '44555666000102' });
  });
});

describe('o nome com número (568-S3, 413-2, 413-S3)', () => {
  const pix = (n: string) => juntar('COMPROVANTE DE PIX', 'DATA: 16/03/2026', 'VALOR: R$ 1.956,00', 'PAGO PARA: ' + n, 'CNPJ: 12.345.678/0001-95',
    'CHAVE PIX: 12345678000195', 'INSTITUICAO: 12345678 CC EXEMPLO');
  it('o número no fim do nome do MEI sai do nome; o documento é o da linha com rótulo, não o número colado ao nome', () => {
    expect(lerComprovante(pix('Fulano de Tal Exemplo 123456789'))).toMatchObject({ favorecido: 'FULANO DE TAL EXEMPLO', documento: '12345678000195' });
    expect(lerComprovante(pix('Fulano de Tal Exemplo 98765432100'))).toMatchObject({ favorecido: 'FULANO DE TAL EXEMPLO', documento: '12345678000195' });
    expect(lerComprovante(pix('12.345.678 Fulano de Tal Exemplo'))).toMatchObject({ favorecido: 'FULANO DE TAL EXEMPLO', documento: '12345678000195' });
  });
  it('o número curto no meio do nome ("POSTO TESTE 101 LTDA - ME") não derruba o nome', () => {
    const t = juntar('TRANSFERENCIA', 'DATA DA TRANSFERENCIA 10/10/2026', '****** TRANSFERIDO DE:', 'CLIENTE: EMPRESA EXEMPLO LTDA',
      'AGENCIA: 1234-5 CONTA: 11.111-1', '****** TRANSFERIDO PARA:', 'CLIENTE: POSTO TESTE 101 LTDA - ME', 'AGENCIA: 9876-0 CONTA: 22.222-2',
      'VALOR TOTAL 1.234,56');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'POSTO TESTE 101 LTDA - ME', valor: 123456, data: '2026-10-10' });
  });
});

describe('o débito automático do BB (237-1)', () => {
  const debito = (data: string) => juntar('SISBB - SISTEMA DE INFORMACOES BANCO DO BRASIL', '10/04/2026 - AUTO ATENDIMENTO - 09.15.22', '011110111122',
    'COMPROVANTE DE DEBITO AUTOMATICO', 'CLIENTE: COMERCIO EXEMPLO LTDA', 'AGENCIA: 1234-5 CONTA: 98.765-4', '================================================',
    'CONVENIO: 001234 SEGURADORA EXEMPLO', 'NR.REMESSA: 000111 RETORNO/SEQ: 000222/00333', 'AUTORIZACAO DEBITO: 12345678901234567890',
    'DATA PREVISTA DO DEBITO: ' + data, 'DATA DO DEBITO: ' + data, 'VALOR DO DEBITO R$ 250,00', 'HISTORICO LANCAMENTO: DEBITO AUTORIZADO',
    '================================================', 'NR. AUTENTICACAO: 1.AAA.BBB.CCC.DDD.EEE');
  it('a data com pontos é a do débito (não a emissão); o convênio é o favorecido', () => {
    expect(lerComprovante(debito('05.03.2026'))).toMatchObject({ data: '2026-03-05', valor: 25000, favorecido: 'CONVENIO SEGURADORA EXEMPLO', documento: '' });
  });
  it('os números com pontos que não são data continuam fora', () => {
    expect(lerComprovante(juntar('Comprovante de Pix', 'Valor R$ 100,00', 'NR. DOCUMENTO 20.200.000.000.123', 'Data do pagamento 05/09/2026'))?.data).toBe('2026-09-05');
    expect(lerComprovante(juntar('Comprovante de Pix', 'Valor R$ 100,00', 'Protocolo 01.02.0304', 'Data 05/09/2026'))?.data).toBe('2026-09-05');
  });
});

describe('a TED do Sicoob (363-S4)', () => {
  it('"Nº Instituição/Banco" e "Nº ISPB" são rótulos; o nome é o do "Nome :"', () => {
    const t = juntar('Sicoob', 'EFETIVACAO DE TED', 'Data do lancamento : 21/01/2026', 'Valor : R$ 1.234,56', 'Débito :', 'Cooperativa : 1234',
      'Conta : 11.111-1', 'Nome : EMPRESA PAGADORA LTDA', 'Crédito :', 'Nº Instituição/Banco : 1-BANCO DO BRASIL S.A.', 'Nº ISPB : 00000000',
      'Agência : 1234-EXEMPLO', 'Conta : 99999-9', 'Tipo da conta : CC-CONTA CORRENTE', 'Nome : FORNECEDOR EXEMPLO LTDA', 'CPF/CNPJ : 12.345.678/0001-90');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'FORNECEDOR EXEMPLO LTDA', documento: '12345678000190' });
  });
});

describe('o convênio é o favorecido (292-S3, 363-S5)', () => {
  const sicoob = (convenio: string) => juntar('SICOOB - SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL', 'COMPROVANTE', 'DE PAGAMENTO DE CONVÊNIO',
    'Cooperativa : 1234 / SICOOB EXEMPLO', 'Conta : 99.999-9 / EMPRESA FICTICIA LTDA', 'Convênio : ' + convenio,
    'Código de barras : 83600000001-9 97390138000-1 00000000000-0 00000000000-0', 'Número do agendamento : 12345678', 'Código NSU : 123456789012',
    'Data do pagamento : 10/03/2026', 'Valor do documento : R$ 197,39', 'Valor total : R$ 197,39',
    'Autenticação : ABCD1234-0000-0000-0000-000000000000', 'Observação : luz 03/2026');
  it('o nome do convênio, sem CPF/CNPJ', () => {
    const lido = lerComprovante(sicoob('LUZ DISTRIB - XX'));
    expect(lido).toMatchObject({ favorecido: 'CONVENIO LUZ DISTRIB - XX', documento: '', valor: 19739, data: '2026-03-10' });
    // a regra de favorecido do cliente (o nome do convênio, com ou sem a palavra "Convênio") casa com o texto das regras
    const texto = textoParaAsRegras('DÉB.CNV.EN.ELET.GAS luz', lido!);
    expect(expressaoCasa({ tipo: 'favorecido', expressao: 'LUZ DISTRIB - XX' }, texto)).toBe(true);
    expect(expressaoCasa({ tipo: 'favorecido', expressao: 'Convenio LUZ DISTRIB - XX' }, texto)).toBe(true);
    expect(lerComprovante(sicoob('UF IPVA - GA 1A 1B'))?.favorecido).toBe('CONVENIO UF IPVA - GA 1A 1B');
  });
});

describe('o Bradesco NET Empresa (380-S1, 380-S2, 174-S1, 174-S2)', () => {
  const bradesco = (titulo: string) => juntar('Comprovante de Transação Bancária', titulo, 'Data da operação: 10/04/2026',
    'N° de controle: 123.456.789.012.345.678 | Documento: 0001234', 'Conta de débito: Agência: 1234 | Conta: 1234567-8 | Tipo: Conta-Corrente',
    'Empresa: empresa exemplo ltda me | CNPJ: 012.345.678/0001-95', 'Código de barras: 23790 12345 67890 123456 78901 234567 8 12340000123456',
    'Banco destinatário: 237 - BCO BRADESCO S.A.', 'Razão Social FORNECEDOR EXEMPLO LTDA', 'Beneficiário:', 'Nome Fantasia FORNECEDOR EXEMPLO LTDA',
    'Beneficiário:', 'CPF/CNPJ Beneficiário: 011.222.333/0001-81', 'Razão Social Não informado', 'Beneficiário Final:',
    'CPF/CNPJ Beneficiário Não informado', 'Final:', 'Instituição Recebedora: 237 - BANCO BRADESCO S.A.', 'Nome do Pagador: EMPRESA EXEMPLO LTDA',
    'CPF/CNPJ do Pagador: 012.345.678/0001-95', 'Data de débito: 10/04/2026', 'Valor total: R$ 1.234,56', 'Descrição: NF 123',
    'Ouvidoria 0800 000 0000 Atendimento de segunda a sexta-feira, das 8h às 18h, exceto feriados.');
  it('o CNPJ de 15 dígitos (o zero a mais na frente) e o tipo boleto apesar do "das 8h" da ouvidoria', () => {
    expect(lerComprovante(bradesco('Boleto de Cobrança'))).toMatchObject({ favorecido: 'FORNECEDOR EXEMPLO LTDA', documento: '11222333000181', tipo: 'boleto', valor: 123456 });
  });
  it('a razão social (na linha de cima do "Beneficiário:") vale mais que o nome fantasia ou o "Não informado"', () => {
    const t = (fantasia: string) => bradesco('Boleto de Cobrança').replace('Nome Fantasia FORNECEDOR EXEMPLO LTDA', 'Nome Fantasia ' + fantasia);
    expect(lerComprovante(t('FORNECEDOR FANTASIA'))?.favorecido).toBe('FORNECEDOR EXEMPLO LTDA');
    expect(lerComprovante(t('Não informado'))?.favorecido).toBe('FORNECEDOR EXEMPLO LTDA');
  });
  it('o beneficiário final do Bradesco: a razão social na linha de cima e o "CPF/CNPJ Beneficiário" de baixo', () => {
    const t = bradesco('Boleto de Cobrança').replace('Razão Social Não informado', 'Razão Social DISTRIBUIDORA FINAL LTDA')
      .replace('CPF/CNPJ Beneficiário Não informado', 'CPF/CNPJ Beneficiário 011.444.777/0001-61');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'DISTRIBUIDORA FINAL LTDA', documento: '11444777000161' });
  });
  it('o CNPJ de 15 dígitos com os dígitos verificadores errados (o OCR) fica vazio, não errado', () => {
    expect(lerComprovante(bradesco('Boleto de Cobrança').replace('011.222.333/0001-81', '061.222.333/0001-81'))?.documento).toBe('');
  });
  it('o DAS de verdade continua guia', () => {
    expect(lerComprovante(juntar('Comprovante', 'Pagamento de DAS', 'DAS do Simples Nacional', 'Valor R$ 100,00'))?.tipo).toBe('guia');
    expect(lerComprovante(juntar('Comprovante', 'das 08 de setembro', 'DAS 12345678901234567', 'Valor R$ 100,00'))?.tipo).toBe('guia');
  });
});

describe('a CAIXA escaneada (237-S2, 237-S3, 237-S4)', () => {
  it('o "Banco Recebedor" partido pelo OCR, o nome de banco e o rótulo "Mome" não viram favorecido', () => {
    const a = juntar('Comprovante de', 'Pagamento de', 'Boleto', 'Ba neo', 'Recebedor: ; 9,', 'CAIXA ECONÓMICA', 'FEDERAL !', 'Pagador Final', '/ Efetivo',
      'CPF/CNPJ:', '98.765.432/0001-10', 'Nome:', 'EMPRESA PAGADORA LT', 'Beneficiário original / Cedente', 'Nome Fantasia:', 'FORNECEDOR EXEMPLO LTDA',
      'Nome/Razão Social:', 'FORNECEDOR EXEMPLO LTDA', 'CPF/CNP9;', '12,345.678/0001-90', 'Data de Efetivação / Agendamento:', '08/09/2026', 'Valor Pago (R$):', '334,80');
    expect(lerComprovante(a)).toMatchObject({ favorecido: 'FORNECEDOR EXEMPLO LTDA', valor: 33480, data: '2026-09-08' });
    const b = juntar('Banco Recebedor:', 'CAIXA ECONÔMICA FEDERAL', 'Beneficiário original / Cedente', 'Mome Fantasia:', 'FORNECEDOR EXEMPLO LTDA',
      'Mome/Razão Social:', 'FORNECEDOR EXEMPLO LTDA', 'CPF/CNPJ:', '12.345.678/0001-90', 'Data de Efetivação / Agendamento:', '08/09/2026', 'Valor Pago (R$):', '290,00');
    expect(lerComprovante(b)).toMatchObject({ favorecido: 'FORNECEDOR EXEMPLO LTDA', documento: '12345678000190' });
    const c = juntar('Banco a', 'Recebedor: . AAA', 'CANA ECONÔMICA', 'Pagador Final / FEDERAL', 'Beneficiário original /', 'Cedente', 'Nome Fantasia:',
      'Nome/Razão SUPER EXEMPLO', 'Social: AGROPECUARIA LTDA', 'Data do pagamento 17/09/2026', 'Valor Pago (R$):', '980,00');
    expect(lerComprovante(c)?.favorecido).toBe('SUPER EXEMPLO');
  });
  it('a palavra solta ("LTDA", "ORIGINAL /") não é nome', () => {
    const t = juntar('Comprovante de Pagamento de Boleto', 'Beneficiário original /', 'Cedente', 'Nome Fantasia:', 'FULANA DE TAL EXEMPLO',
      'CPF/CNPJ:', '12.345.678/0001-90', 'Pagador Sacado', 'Nome/Razão Social:', 'EMPRESA PAGADORA', 'LTDA ME', 'Data do pagamento 08/09/2026', 'Valor Pago (R$): 1.400,00');
    expect(lerComprovante(t)).toMatchObject({ favorecido: 'FULANA DE TAL EXEMPLO', documento: '12345678000190' });
  });
  const caixa = (efetivacao: string[]) => juntar('Comprovante de Pagamento de Boleto', 'Via Internet Banking CAIXA', 'Banco Recebedor: CAIXA ECONOMICA',
    'FEDERAL', 'Pagador Final / Efetivo', 'CPF/CNPJ:', '11.222.333/0001-81', 'Nome: EMPRESA PAGADORA', 'LTDA',
    'Representação numérica do código de barras: 11111.11111 22222.222222 33333.333333 4', 'Beneficiário Final', 'Nome/Razão Social:',
    'FORNECEDOR EXEMPLO LTDA', 'CPF/CNPJ:', '44.555.666/0001-00', 'Data do Vencimento:', '15/09/2026', ...efetivacao, 'Valor Nominal do Boleto:', '245,00',
    'Juros (R$):', '0,00', 'Multa (R$):', '0,00', 'Desconto (R$):', '0,00', 'Abatimento (R$):', '0,00', 'Valor Calculado', '(R$):', '245,00',
    'Valor Pago (R$):', '245,00', 'Data/hora da operação:', '10/09/2026 14:29:19', 'Código da operação:', '12345');
  it('a data é a da efetivação, não o vencimento da linha de cima', () => {
    expect(lerComprovante(caixa(['Data de Efetivação /', 'Agendamento: 10/09/2026']))?.data).toBe('2026-09-10');
    expect(lerComprovante(caixa(['Data de', 'Efetivação / Agendamento:', '10/09/2026']))?.data).toBe('2026-09-10');
  });
  it('o valor com vírgula no milhar ("5,894,49", o OCR trocou o ponto)', () => {
    const darf = (valor: string) => juntar('COMPROVANTE DE PAGAMENTO DE DARF NUMERADO', 'Agente arrecadador:', 'BANCO EXEMPLO', 'Data do pagamento:',
      '17/09/2026', 'Numero do documento:', '07000000000000000', 'Valor total:', valor, 'Autenticacao: 123456789');
    expect(lerComprovante(darf('5,894,49'))).toMatchObject({ data: '2026-09-17', valor: 589449, tipo: 'guia' });
    expect(lerComprovante(darf('R$ 5,894,49'))?.valor).toBe(589449);
    expect(lerComprovante(darf('1.234,56'))?.valor).toBe(123456);
    expect(lerComprovante(darf('10,00'))?.valor).toBe(1000);
  });
});

describe('o identificador do pagamento e os repetidos (363-S2)', () => {
  const ipva = (barras: string, ag: string, nsu: string, aut: string) => juntar('COMPROVANTE', '01/04/2026 10:00:01', 'DE PAGAMENTO DE CONVÊNIO',
    'Cooperativa : 9999 / COOP EXEMPLO', 'Conta : 11.111-1 / EMPRESA FICTICIA LTDA', 'Convênio : UF IPVA - GA 1A 1B', 'Código de barras : ' + barras,
    'Data do pagamento : 06/02/2026', 'Valor pago : 35,62', 'Nº agendamento : ' + ag, 'NSU : ' + nsu, 'Autenticação : ' + aut);
  const a = ipva('85600000000 35620000000 60300000000 11111110269', '10000001', '100000000001', 'AAAA1111 06/02/2026 11:44:23');
  const b = ipva('85600000000 35620000000 60300000000 22222220269', '10000002', '100000000002', 'BBBB2222 06/02/2026 11:46:05');
  const comp = (id: string, t: string) => ({ id, ...lerComprovante(t)!, identificador: identificadorDoComprovante(t) });
  it('o código de barras primeiro, depois o NSU, a autenticação, o agendamento', () => {
    expect(identificadorDoComprovante(a)).toBe('barras:85600000000356200000006030000000011111110269');
    expect(identificadorDoComprovante(juntar('Comprovante', 'NSU : 123456789012', 'Autenticação : XYZ12345'))).toBe('nsu:123456789012');
    expect(identificadorDoComprovante(juntar('Comprovante', 'Autenticação :', 'AAAA1111-BBBB-2222'))).toBe('autenticacao:AAAA1111BBBB2222');
    expect(identificadorDoComprovante(juntar('Comprovante', 'Valor R$ 1,00'))).toBe('');
    // o título do BB: o código de barras sem rótulo, numa linha só de números
    expect(identificadorDoComprovante(juntar('COMPROVANTE DE PAGAMENTO DE TITULOS', '00190000090000000000000000000000000000000012345', 'NR. AUTENTICACAO A.BBB')))
      .toBe('barras:00190000090000000000000000000000000000000012345');
  });
  it('a autenticação do escaneado com uma letra trocada ou cortada é a mesma; outra autenticação é outro pagamento', () => {
    const pix = (aut: string) => ({ id: aut, data: '2026-09-21', valor: 990000, favorecido: 'FORNECEDOR EXEMPLO', documento: '', identificador: 'autenticacao:' + aut });
    expect(comprovantesRepetidos([pix('3D7E1BE406B8FE22'), pix('3D7E1BE406')], () => false).size).toBe(1);
    expect(comprovantesRepetidos([pix('062B3CC724424BB8'), pix('862B3CC724424BB8')], () => false).size).toBe(1);
    expect(comprovantesRepetidos([pix('4448B40F2C38114A'), pix('1DC51C90E84A7306')], () => false).size).toBe(0);
  });
  it('duas guias de mesmo valor e dia, com códigos diferentes, não são repetidas; o mesmo código é', () => {
    expect(comprovantesRepetidos([comp('a', a), comp('b', b)], () => false).size).toBe(0);
    // o escaneado com um dígito do código de barras trocado pelo OCR continua o mesmo pagamento
    const escaneado = a.replace('11111110269', '11111118269');
    expect([...comprovantesRepetidos([comp('a', a), comp('c', escaneado)], () => false)]).toEqual([['c', 'a']]);
  });
});

describe('dois comprovantes na mesma página (289-S1)', () => {
  const bloco = (hora: string, nome: string, doc: string, pagamento: string, pago: string, aut: string) => ['SICOOB - SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL',
    'SISBR - SISTEMA DE INFORMÁTICA DO SICOOB', 'COMPROVANTE DE', '01/03/2026 ' + hora, 'PAGAMENTO DE BOLETO', 'Cliente : EMPRESA TESTE LTDA', 'Beneficiário :',
    'Nome/Razão Social : ' + nome, 'CPF/CNPJ : ' + doc, 'Pagador :', 'Nome/Razão social : EMPRESA TESTE LTDA', 'CPF/CNPJ : 22.222.222/0001-22',
    'Pagamento : ' + pagamento, 'Pago : R$ ' + pago, 'Autenticação : ' + aut];
  const um = bloco('10:00:00', 'PECAS ALFA LTDA', '11.111.111/0001-11', '06/02/2026', '144,08', 'aaaa-1111');
  const dois = bloco('10:00:01', 'ACOS BETA LTDA', '33.333.333/0001-33', '05/02/2026', '3.201,63', 'bbbb-2222');
  it('parte nos blocos que se repetem, cada um com o seu valor', () => {
    const pedacos = repartirComprovantes(juntar('01/03/2026, 10:00 Sicoob | Internet Banking', ...um, ...dois, 'https://exemplo/comprovantes 3/38'));
    expect(pedacos).toHaveLength(2);
    expect(pedacos.map(lerComprovante)).toEqual([
      expect.objectContaining({ data: '2026-02-06', valor: 14408, favorecido: 'PECAS ALFA LTDA', documento: '11111111000111' }),
      expect.objectContaining({ data: '2026-02-05', valor: 320163, favorecido: 'ACOS BETA LTDA', documento: '33333333000133' }),
    ]);
  });
  it('um comprovante só, as duas vias iguais ou um pedaço sem valor: o texto inteiro', () => {
    expect(repartirComprovantes(juntar(...um))).toEqual([juntar(...um)]);
    expect(repartirComprovantes(juntar(...um, ...um))).toEqual([juntar(...um, ...um)]);
    const semValor = juntar(...um, 'SICOOB - SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL', 'Fale com a sua cooperativa');
    expect(repartirComprovantes(semValor)).toEqual([semValor]);
  });
});
