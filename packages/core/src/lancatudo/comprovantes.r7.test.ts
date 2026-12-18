// Os comprovantes e o casamento na rodada 7 do laboratório do Infinitus (18/12/2026): a conta do comprovante (duas contas no
// mesmo banco), o repetido com o nome estragado pelo OCR, a guia DARF do Sicoob, a conta de consumo da CAIXA e o valor com
// espaço na vírgula. Nomes, CPF/CNPJ, contas, valores e autenticações INVENTADOS, na mesma forma dos reais.
import { describe, expect, it } from 'vitest';
import { casarComprovantes, comprovantesDeOutraConta, lerComprovante, type ComprovanteDoLancatudo } from './regras/comprovantes';
import { comprovantesRepetidos } from './regras/repetidos';
import { documentoDoMes, mesDoDocumento } from './regras/documento';

const juntar = (...l: string[]) => l.join('\n');

/** a transferência do BB entre duas contas: o cabeçalho é a conta de onde saiu, o "TRANSFERIDO PARA" a de destino */
const transferenciaBB = (de: string, para: string, valor: string) => juntar('06/10/2026 - BANCO DO BRASIL - 09:43:00',
  '111111111 SEGUNDA VIA 0001', 'COMPROVANTE DE TRANSFERENCIA', 'DE CONTA CORRENTE P/ CONTA CORRENTE', 'CLIENTE: EMPRESA EXEMPLO LTDA',
  'AGENCIA: 1234-5 CONTA: ' + de, '================================================', 'DATA DA TRANSFERENCIA 06/10/2026',
  'NR. DOCUMENTO 111.222.000.033.444', 'VALOR TOTAL ' + valor, '****** TRANSFERIDO PARA:', 'CLIENTE: EMPRESA EXEMPLO FILIAL',
  'AGENCIA: 1234-5 CONTA: ' + para, 'NR. AUTENTICACAO 1.ABC.DEF.123.456.789');

describe('a conta do comprovante (CMP-2)', () => {
  it('o cabeçalho do BB dá a conta de onde saiu, não a de destino; sem o DV e sem os zeros', () => {
    expect(lerComprovante(transferenciaBB('12.345-6', '98.765-4', '1.000,00'))).toMatchObject({ conta: '12345', valor: 100000, tipo: 'transferencia' });
  });
  it('a agência estragada pelo OCR não atrapalha', () => {
    const t = transferenciaBB('12.345-6', '98.765-4', '1.000,00').replace('AGENCIA: 1234-5 CONTA: 12', 'AGENCIA: G234-X CONTA: 12');
    expect(lerComprovante(t)!.conta).toBe('12345');
  });
  it('a "Conta de débito" do Bradesco e da CAIXA (com o valor na linha de baixo)', () => {
    const bradesco = juntar('Comprovante de Transação Bancária', 'Conta de débito: Agência: 1234 | Conta: 7654321-0 | Tipo: Conta-Corrente',
      'Favorecido: FORNECEDOR FICTICIO LTDA', 'Valor: R$ 500,00', 'Data de débito: 10/09/2026');
    expect(lerComprovante(bradesco)!.conta).toBe('7654321');
    const caixa = juntar('Comprovante de Pagamento com código', 'de barras', 'Conta de débito:', '1234 / 1292 / 000012345678-9',
      'Convênio:', 'ARRECADACAO FICTICIA', 'Valor:', '96,01', 'Data de débito:', '08/09/2026');
    expect(lerComprovante(caixa)!.conta).toBe('12345678');
  });
  it('o "Entre contas correntes BB": a conta do pedaço Debitado', () => {
    const t = juntar('06/10/2026 09:43:01', 'Entre contas correntes BB', 'Debitado', 'Nome EMPRESA EXEMPLO LTDA', 'Agência 1234-5',
      'Conta corrente 12345-6', 'Creditado', 'Nome EMPRESA EXEMPLO FILIAL', 'Agência 1234-5', 'Conta corrente 98765-4', 'Valor 1.000,00', 'Data Nesta data');
    expect(lerComprovante(t)).toMatchObject({ conta: '12345', valor: 100000 });
  });
  it('sem conta legível, fica sem o campo', () => {
    const pix = juntar('Comprovante Pix', 'PAGO PARA: Fulano Ficticio', 'VALOR: R$ 10,00', 'DATA: 01/10/2026 - 10:00:00');
    expect(lerComprovante(pix)).not.toHaveProperty('conta');
  });
});

const comp = (id: string, o: Partial<ComprovanteDoLancatudo>): ComprovanteDoLancatudo =>
  ({ id, nome: id + '.pdf', data: '2026-10-06', valor: 1000, favorecido: 'FORNECEDOR', documento: '', tipo: 'pix', em: '', por: '', ...o });

describe('o casamento com a conta do extrato (CMP-2)', () => {
  // o extrato da conta 98.765-4: três saídas desta conta e uma entrada de terceiro com o mesmo valor da transferência da outra conta
  const linhas = [
    { chave: 's1', data: '2026-10-06', valor: -1000, historico: 'Pix enviado' },
    { chave: 's2', data: '2026-10-06', valor: -2000, historico: 'Pix enviado' },
    { chave: 's3', data: '2026-10-06', valor: -3000, historico: 'Pix enviado' },
    { chave: 'e1', data: '2026-10-06', valor: 50000, historico: 'Transferência recebida FULANO' },
  ];
  const desta = [comp('a', { conta: '98765', valor: 1000 }), comp('b', { conta: '98765', valor: 2000 }), comp('c', { conta: '98765', valor: 3000 })];
  // o comprovante da outra conta (12.345-6), de mesmo valor da entrada
  const daOutra = comp('x', { conta: '12345', valor: 50000, tipo: 'transferencia', favorecido: 'EMPRESA EXEMPLO FILIAL' });

  it('com a conta do Cadastro, o da outra conta não casa (nem com a entrada)', () => {
    const casados = casarComprovantes(linhas, [...desta, daOutra], '98765-4');
    expect(casados.get('e1')).toBeUndefined();
    expect(casados.get('s1')?.id).toBe('a');
  });
  it('sem a conta do Cadastro, a conta vem dos comprovantes que casaram', () => {
    expect(casarComprovantes(linhas, [...desta, daOutra]).get('e1')).toBeUndefined();
    expect(comprovantesDeOutraConta([...desta, daOutra], '', id => ['a', 'b', 'c'].includes(id))).toEqual(new Map([['x', '12345']]));
  });
  it('a conta igual com um dígito trocado pelo OCR, sem conta legível ou ligado à mão: casa como antes', () => {
    for (const x of [comp('x', { conta: '98785', valor: 50000, recebido: true }), comp('x', { valor: 50000 }), comp('x', { conta: '12345', valor: 50000, linha: 'e1' })])
      expect(casarComprovantes(linhas, [...desta, x], '98765-4').get('e1')?.id).toBe('x');
  });
  it('o Pix que o cliente manda do banco dele (a conta dele no cabeçalho, a do extrato no "PAGO PARA") casa, e só com a entrada', () => {
    const t = juntar('Comprovante Pix', 'CLIENTE: CLIENTE FICTICIO LTDA', 'AGENCIA: 0001-9 CONTA: 55.555-5', 'VALOR: R$500,00',
      'DATA: 06/10/2026 - 19:34:46', 'PAGO PARA: Empresa Exemplo', 'AGENCIA: 1234 - CONTA: 00000000000000987654');
    const lido = lerComprovante(t)!;
    expect(lido).toMatchObject({ conta: '55555', contaDestino: '98765' });
    const doCliente = { ...comp('p', lido), valor: 50000 };
    const comSaida = [...linhas, { chave: 's9', data: '2026-10-06', valor: -50000, historico: 'Pix enviado' }];
    expect(casarComprovantes(comSaida, [...desta, doCliente], '98765-4').get('e1')?.id).toBe('p');
    expect(comprovantesDeOutraConta([...desta, doCliente], '98765-4').size).toBe(0);
  });
  it('a transferência da outra conta da empresa PARA esta casa com a entrada, mesmo com 3+ comprovantes da outra conta', () => {
    const daEmpresa = (id: string, valor: number) => comp(id, { conta: '12345', contaDestino: '98765', valor, tipo: 'transferencia', favorecido: 'EMPRESA EXEMPLO LTDA' });
    const lista = [...desta, daEmpresa('t1', 50000), daEmpresa('t2', 7), daEmpresa('t3', 8)];
    expect(casarComprovantes(linhas, lista, '98765-4').get('e1')?.id).toBe('t1');
    expect(comprovantesDeOutraConta(lista, '98765-4').size).toBe(0);
    // e nunca com a saída desta conta de mesmo valor
    const comSaida = [{ chave: 's9', data: '2026-10-06', valor: -50000, historico: 'Pix enviado' }];
    expect(casarComprovantes(comSaida, lista, '98765-4').get('s9')).toBeUndefined();
  });
  it('sem a conta do Cadastro e com poucos casados, não adivinha', () => {
    expect(casarComprovantes(linhas, [desta[0], daOutra]).get('e1')?.id).toBe('x');
  });
  it('a TED enviada desta conta não casa com a entrada de outra pessoa (a cópia da transferência entre as contas)', () => {
    const copia = comp('t', { conta: '98765', valor: 50000, tipo: 'transferencia', favorecido: 'EMPRESA EXEMPLO LTDA' });
    expect(casarComprovantes(linhas, [...desta, copia], '98765-4').get('e1')).toBeUndefined();
    // sem a conta do extrato, como antes
    expect(casarComprovantes(linhas, [copia]).get('e1')?.id).toBe('t');
  });
});

describe('o repetido com o nome estragado pelo OCR (CMP-3)', () => {
  // dois códigos de barras de boleto inventados, com o dígito verificador certo
  const BOLETO_A = '34198100000000100001111111111111111111111111', BOLETO_B = '34193100000000100009999999999999999999999999';
  const r = (id: string, o: Partial<ComprovanteDoLancatudo>) => ({ id, data: '2026-09-08', valor: 10000, favorecido: '', documento: '', ...o });
  it('uma letra trocada numa palavra de 6+ letras é a mesma pessoa', () => {
    const rep = comprovantesRepetidos([
      r('digital', { favorecido: 'POSTO EXEMPLO COMBUSTIVEIS LTDA', documento: '11222333000181' }),
      r('escaneado', { favorecido: 'POSTO EXEMPLO COMRBUSTIVEIS LTDA' }),
    ], id => id === 'digital');
    expect(rep.get('escaneado')).toBe('digital');
  });
  it('o nome ilegível do OCR no mesmo dia, contra o que casou, é repetido', () => {
    const lista = [r('bom', { favorecido: 'AGROPECUARIA FICTICIA LTDA', documento: '11222333000181' }), r('ocr', { favorecido: 'RSS' })];
    expect(comprovantesRepetidos(lista, id => id === 'bom').get('ocr')).toBe('bom');
    // em outro dia, ou com o identificador diferente, ou quando o principal não casou: não
    expect(comprovantesRepetidos([lista[0], r('ocr', { favorecido: 'RSS', data: '2026-09-09' })], id => id === 'bom').has('ocr')).toBe(false);
    expect(comprovantesRepetidos([{ ...lista[0], identificador: 'barras:' + BOLETO_A }, r('ocr', { favorecido: 'RSS', identificador: 'barras:' + BOLETO_B })], id => id === 'bom').has('ocr')).toBe(false);
    expect(comprovantesRepetidos(lista, () => false).has('ocr')).toBe(false);
  });
  it('o código de barras que não fecha (o OCR pôs um dígito) não diz que é outro pagamento', () => {
    const lista = [r('digital', { favorecido: 'POSTO EXEMPLO COMBUSTIVEIS LTDA', documento: '11222333000181', identificador: 'barras:' + BOLETO_A }),
      r('escaneado', { favorecido: 'POSTO EXEMPLO COMRBUSTIVEIS LTDA', identificador: 'barras:' + BOLETO_A.slice(0, 20) + '7' + BOLETO_A.slice(20) })];
    expect(comprovantesRepetidos(lista, id => id === 'digital').get('escaneado')).toBe('digital');
    // os dois códigos que fecham e são diferentes continuam dois pagamentos
    expect(comprovantesRepetidos([lista[0], { ...lista[1], identificador: 'barras:' + BOLETO_B }], id => id === 'digital').has('escaneado')).toBe(false);
  });
  it('outra pessoa com nome legível continua outro pagamento', () => {
    const lista = [r('a', { favorecido: 'AGROPECUARIA FICTICIA LTDA', documento: '11222333000181' }), r('b', { favorecido: 'MADEIRAS EXEMPLO' })];
    expect(comprovantesRepetidos(lista, id => id === 'a').has('b')).toBe(false);
  });
});

describe('a guia sem quem recebe (CMP-5)', () => {
  const guia = (titulo: string) => juntar('SICOOB - SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL', 'COMPROVANTE DE', '26/03/2026 15:05:39', titulo,
    'AGÊNCIA ARRECADADOR : CNC 756 BANCO COOPERATIVO BRASIL', 'DATA DE PAGAMENTO : 23/03/2026', 'VALOR TOTAL : R$ 1.234,56',
    'CI : 1111/222222 - EMPRESA FICTICIA LTDA');
  it('o "PAGAMENTO DARF" vira o favorecido DARF; a GPS e o FGTS também', () => {
    expect(lerComprovante(guia('PAGAMENTO DARF'))).toMatchObject({ favorecido: 'DARF', documento: '', tipo: 'guia', valor: 123456 });
    expect(lerComprovante(guia('PAGAMENTO GPS'))!.favorecido).toBe('GPS');
    expect(lerComprovante(guia('COMPROVANTE DE PAGAMENTO DE FGTS'))!.favorecido).toBe('FGTS');
  });
});

describe('a conta de consumo da CAIXA (CMP-6)', () => {
  const conta = (empresa: string[]) => juntar('14/09/2026, 07:55', 'Comprovante de pagamento de água, luz, telefone e gás', 'Via Internet',
    'Nome: EMPRESA FICTICIA LTDA', 'Conta de débito: 01234 1292 000012345678-9', ...empresa, 'Valor: 164,11', 'Data de débito: 14/09/2026');
  it('o favorecido é a "Empresa:" e o tipo é boleto', () => {
    expect(lerComprovante(conta(['Empresa: AGUA FICTICIA CIA SAN']))).toMatchObject({ favorecido: 'AGUA FICTICIA CIA SAN', tipo: 'boleto', valor: 16411, data: '2026-09-14' });
    expect(lerComprovante(conta(['Empresa:', 'LUZ FICTICIA DISTRIB']))!.favorecido).toBe('LUZ FICTICIA DISTRIB');
  });
  it('a "Empresa: ... | CNPJ" do Bradesco continua sendo quem paga', () => {
    const bradesco = juntar('Comprovante de pagamento de água, luz', 'Empresa: EMPRESA FICTICIA LTDA | CNPJ: 11.222.333/0001-81', 'Valor: R$ 50,00', 'Data: 10/09/2026');
    expect(lerComprovante(bradesco)!.favorecido).toBe('');
  });
  it('o convênio com o nome na linha de baixo e a palavra estragada pelo OCR', () => {
    const guia = (rotulo: string) => juntar('Comprovante de', 'Pagamento com código de barras', rotulo, 'ARRECADACAO FICTICIA MG', 'Valor:', '96,01', 'Data de débito:', '08/09/2026');
    expect(lerComprovante(guia('Convênio:'))!.favorecido).toBe('CONVENIO ARRECADACAO FICTICIA MG');
    expect(lerComprovante(guia('Conv€nio:'))!.favorecido).toBe('CONVENIO ARRECADACAO FICTICIA MG');
  });
});

describe('o espaço do OCR na vírgula do valor (CMP-9)', () => {
  const titulo = (doc: string, cobrado: string) => juntar('COMPROVANTE DE PAGAMENTO DE TITULOS', 'BENEFICIARIO:', 'LUBRIFICANTES FICTICIOS LTDA',
    'DATA DO PAGAMENTO 03/03/2026', 'VALOR DO DOCUMENTO ' + doc, 'VALOR COBRADO ' + cobrado);
  it('"1234, 56" e "1.234 ,56" na linha do valor', () => {
    expect(lerComprovante(titulo('1.234, 56', '1234, 56'))!.valor).toBe(123456);
    expect(lerComprovante(titulo('1.234 ,56', '1.234 ,56'))!.valor).toBe(123456);
  });
  it('com o espaço do OCR, o valor do documento que não confirma o cobrado deixa sem valor (melhor que o errado)', () => {
    expect(lerComprovante(titulo('134, 56', '1234, 56'))).toBeNull();
    // com juros de verdade (a diferença cabe), vale
    expect(lerComprovante(titulo('1.200, 00', '1234, 56'))).toMatchObject({ valor: 123456, juros: 3456 });
  });
  it('fora da linha do valor não junta', () => {
    expect(lerComprovante(juntar('PAGO PARA: Fulano Ficticio', 'NR 12, 34', 'VALOR: R$ 10,00'))!.valor).toBe(1000);
  });
});

// 18/12/2026 (revisão da rodada 7): os casos que ficaram de fora
describe('a conta do comprovante gravado no banco (CMP-2 na tela)', () => {
  it('a conta e a conta de destino voltam ao ler o mês do banco', () => {
    const c = comp('x', { conta: '12345', contaDestino: '98765', valor: 50000 });
    const mes = mesDoDocumento(documentoDoMes({ competencia: '2026-10', decisoes: {}, exportacoes: [], comprovantes: { b1: [c] }, notas: {} }), '2026-10');
    expect(mes.comprovantes!.b1[0]).toMatchObject({ conta: '12345', contaDestino: '98765' });
    // e o de outra conta sai do casamento depois de recarregar
    expect(comprovantesDeOutraConta([{ ...c, contaDestino: undefined }], '98765-4').has('x')).toBe(true);
  });
});

describe('o espaço do OCR sem conferência (CMP-9)', () => {
  it('sem a linha do valor do documento e sem código de barras, o valor com o espaço do OCR não vale', () => {
    expect(lerComprovante(juntar('COMPROVANTE DE PAGAMENTO DE TITULOS', 'BENEFICIARIO:', 'LUBRIFICANTES FICTICIOS LTDA',
      'DATA DO PAGAMENTO 03/03/2026', 'VALOR COBRADO 1234, 56'))).toBeNull();
  });
  it('o desconto do rótulo fecha a conta, mesmo maior que a metade', () => {
    const t = juntar('COMPROVANTE DE PAGAMENTO DE TITULOS', 'BENEFICIARIO:', 'LUBRIFICANTES FICTICIOS LTDA', 'DATA DO PAGAMENTO 03/03/2026',
      'VALOR DO DOCUMENTO 1.000, 00', 'DESCONTO 600,00', 'VALOR COBRADO 400, 00');
    expect(lerComprovante(t)).toMatchObject({ valor: 40000, desconto: 60000 });
    // o rótulo que não fecha a conta: sem valor
    expect(lerComprovante(t.replace('DESCONTO 600,00', 'DESCONTO 100,00'))).toBeNull();
  });
});

describe('a Empresa: com o CNPJ na linha de baixo (CMP-6)', () => {
  it('é a de quem paga: não vira o favorecido', () => {
    const t = juntar('Comprovante de pagamento de concessionarias', 'Empresa: EMPRESA FICTICIA LTDA', 'CNPJ: 11.222.333/0001-81', 'Valor: R$ 50,00', 'Data: 10/09/2026');
    expect(lerComprovante(t)!.favorecido).toBe('');
    expect(lerComprovante(t.replace('CNPJ: ', ''))!.favorecido).toBe('');
  });
});

describe('o repetido sem nome nenhum (CMP-3)', () => {
  it('a cópia ilegível é só o nome estragado; o sem nome segue a regra de sempre (mesmoPagamento)', () => {
    const r = (id: string, o: Partial<ComprovanteDoLancatudo>) => ({ id, data: '2026-09-08', valor: 10000, favorecido: '', documento: '', ...o });
    const lista = [r('bom', { favorecido: 'AGROPECUARIA FICTICIA LTDA', documento: '11222333000181', identificador: 'nsu:1' }), r('vazio', { identificador: 'autenticacao:ABC' })];
    expect(comprovantesRepetidos(lista, id => id === 'bom').get('vazio')).toBe('bom');
  });
});
