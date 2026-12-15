// Os papéis do produtor (09/12/2026): a página digitalizada lida e o confronto com o SIEG. Textos no jeito do OCR; notas,
// CNPJs e CPFs fictícios.
import { describe, expect, it } from 'vitest';
import {
  baseDoMes, chaveValida, chavesDoTexto, confrontarPapeis, documentosDoTexto, lerPagina, linhaDoBoleto, numeroCurto, referenciaDoTexto, ultimoDiaDoMes, vencimentoDoFator, type Lancamento, type PaginaLida,
} from '.';

function chave(semDv: string) { for (let d = 0; d < 10; d++) if (chaveValida(semDv + d)) return semDv + d; throw new Error('sem dígito'); }
const FORNECEDOR = '11222333000181';
const OUTRO = '11444777000161';
const PRODUTOR = '52998224725';
const NF = chave('31' + '2610' + FORNECEDOR + '55' + '001' + '000004624' + '1' + '12345678');
const CTE = chave('29' + '2610' + OUTRO + '57' + '001' + '000005241' + '1' + '12345678');
const emGrupos = (k: string) => k.replace(/(.{4})/g, '$1 ').trim();

const lanc = (o: Partial<Lancamento> = {}): Lancamento => ({
  id: baseDoMes('2026-10') + 1, origem: 'NF', data: '2026-10-05', documento: '4624', cnpj: FORNECEDOR, fornecedor: 'PECAS FICTICIAS', categoria: '', contaDeved: '875', contaCred: '35',
  codHist: '', historico: 'x', valor: 159.21, imovel: '001', tipoDoc: '1', tipoLanc: '2', produto: '', ncm: '', revisar: false, origemRegra: 'NCM', chave: NF, ...o,
});

const DANFE = `DANFE Documento Auxiliar da Nota Fiscal Eletrônica 0 - ENTRADA 1 - SAÍDA 1
Nº 000.004.624 SÉRIE 1
CHAVE DE ACESSO
${emGrupos(NF)}
NATUREZA DA OPERAÇÃO VENDA CNPJ 11.222.333/0001-81
DESTINATÁRIO / REMETENTE PRODUTOR FICTICIO 529.982.247-25 DATA DA EMISSÃO 05/10/2026
VALOR TOTAL DOS PRODUTOS 165,00 VALOR TOTAL DA NOTA 159,21`;

const BOLETO = `Local de pagamento PAGÁVEL EM QUALQUER BANCO Vencimento 21/10/2026
Beneficiário PECAS FICTICIAS 11.222.333/0001-81
Data documento 05/10/2026 Nº documento 55530 Espécie doc DM
(=) Valor documento 159,21
Pagador PRODUTOR FICTICIO CPF 529.982.247-25
75691.43203 01011.297303 00553.001017 1 16060000015921`;

const NFSE = `DANFSe v2.0 Documento Auxiliar da NFS-e
NÚMERO DA NFS-E COMPETÊNCIA DA NFS-E
2600000000242 01/10/2026
PRESTADOR / FORNECEDOR CNPJ / CPF / NIF 11.444.777/0001-61
TOMADOR DO SERVIÇO 529.982.247-25
VALOR TOTAL DA NFS-E VALOR DA OPERAÇÃO / SERVIÇO R$ 2.454,48
VALOR LÍQUIDO DA NFS-e R$ 2.454,48`;

const ler = (texto: string, pagina = 1, o: { codigos?: string[] } = {}) => lerPagina(texto, { arquivo: 'lote.pdf', pagina, produtor: PRODUTOR, ...o });

describe('a página lida', () => {
  it('acha a chave escrita em grupos, com o espaço que o OCR inventa', () => {
    expect(chavesDoTexto('CHAVE DE ACESSO ' + emGrupos(NF))).toEqual([NF]);
    expect(chavesDoTexto(emGrupos(NF).replace(' ', '  '))).toEqual([NF]);
    // um dígito trocado pelo OCR não vira chave
    expect(chavesDoTexto(emGrupos(NF.slice(0, 10) + (NF[10] === '1' ? '2' : '1') + NF.slice(11)))).toEqual([]);
    expect(chavesDoTexto('75691.43203 01011.297303 00553.001017 1 16060000015921')).toEqual([]);
    // a chave com os traços e a barra do CNPJ
    const comTracos = NF.slice(0, 2) + '-' + NF.slice(2, 6) + '-' + NF.slice(6, 8) + '.' + NF.slice(8, 11) + '.' + NF.slice(11, 14) + '/' + NF.slice(14, 18) + '-' + NF.slice(18, 20) + '-' + NF.slice(20, 22) + '-' + NF.slice(22, 25) + '-' + NF.slice(25, 28) + '.' + NF.slice(28, 31) + '.' + NF.slice(31, 34) + '-' + NF.slice(34, 37) + '.' + NF.slice(37, 40) + '.' + NF.slice(40, 43) + '-' + NF.slice(43);
    expect(chavesDoTexto('CHAVE DE ACESSO DA NF-e ' + comTracos)).toEqual([NF]);
    // partida em duas linhas, com a 2ª metade antes da 1ª (o DACTE lido em colunas)
    const g = emGrupos(CTE).split(' ');
    expect(chavesDoTexto('Normal ' + g.slice(6).join(' ') + '\n' + g.slice(0, 6).join(' ') + '\nREFORMAÇÕES DO CT-E')).toEqual([CTE]);
  });
  it('os CNPJs e os CPFs válidos, sem repetir', () => {
    expect(documentosDoTexto('11.222.333/0001-81 e 11222333000181 e 529.982.247-25 e 11.222.333/0001-82')).toEqual([FORNECEDOR, PRODUTOR]);
  });
  it('a DANFE: a chave, o fornecedor, o número, a data e o valor da nota', () => {
    expect(ler(DANFE)).toMatchObject({ tipo: 'NF-e', chave: NF, documentos: [FORNECEDOR], numero: '4624', emissao: '2026-10-05', valor: 159.21 });
  });
  it('o código de barras lido pela tela vale antes do texto', () => {
    expect(ler('página borrada', 1, { codigos: [CTE] })).toMatchObject({ tipo: 'CT-e', chave: CTE, documentos: [OUTRO], numero: '5241' });
  });
  it('o boleto: o valor e o vencimento pela linha digitável, o número do documento', () => {
    expect(linhaDoBoleto(BOLETO)).toEqual({ linha: '75691432030101129730300553001017116060000015921', vencimento: '2026-10-21', valor: 159.21 });
    expect(ler(BOLETO)).toMatchObject({ tipo: 'Boleto', documentos: [FORNECEDOR], numero: '55530', valor: 159.21, vencimento: '2026-10-21' });
  });
  it('o fator de vencimento recomeçou em 1000 em 22/02/2025; 0 é sem vencimento', () => {
    expect(vencimentoDoFator(1000)).toBe('2025-02-22');
    expect(vencimentoDoFator(1593)).toBe('2026-10-08');
    expect(vencimentoDoFator(0)).toBe('');
  });
  it('a NFS-e: o número nacional, o prestador e o valor líquido', () => {
    expect(ler(NFSE)).toMatchObject({ tipo: 'NFS-e', chave: '', documentos: [OUTRO], numero: '2600000000242', valor: 2454.48 });
    expect(numeroCurto('2600000000242')).toBe('242');
    expect(numeroCurto('2401/2026')).toBe('2401');
    expect(numeroCurto('000056')).toBe('56');
  });
});

describe('o confronto com o SIEG', () => {
  const nf = ler(DANFE, 1), boleto = ler(BOLETO, 2), nfse = ler(NFSE, 3);

  it('a nota do SIEG bate, e o boleto dela vem junto (com o vencimento)', () => {
    const c = confrontarPapeis([nf, boleto], [lanc()], ['2026-10']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0]).toMatchObject({ situacao: 'bate', chave: NF, vencimento: '2026-10-21' });
    expect(c.documentos[0].boletos.map(b => b.pagina)).toEqual([2]);
    expect(c.soNoSieg).toEqual([]);
  });
  it('a folha passada duas vezes é um documento só, com as duas páginas', () => {
    const c = confrontarPapeis([nf, boleto, { ...nf, pagina: 3 }, { ...boleto, pagina: 4 }], [lanc()], ['2026-10']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0].paginas.map(p => p.pagina)).toEqual([1, 3]);
    expect(c.documentos[0].boletos.map(p => p.pagina)).toEqual([2, 4]);
  });
  it('a nota já marcada aparece como marcada', () => {
    const c = confrontarPapeis([nf], [lanc({ emissao: '2026-10-05', data: '2026-10-21' })], ['2026-10']);
    expect(c.documentos[0].situacao).toBe('marcada');
  });
  it('a nota de um mês que não está aberto pede para puxar o mês', () => {
    const c = confrontarPapeis([nf], [], ['2026-11']);
    expect(c.documentos[0].situacao).toBe('foraDoSieg');
    expect(c.mesesParaPuxar).toEqual(['2026-10']);
  });
  it('a NFS-e só no papel, e as do SIEG que não vieram no papel', () => {
    const outra = lanc({ id: baseDoMes('2026-10') + 2, documento: '777', chave: undefined, valor: 50 });
    const c = confrontarPapeis([nf, nfse], [lanc(), outra], ['2026-10']);
    expect(c.documentos.map(d => d.situacao)).toEqual(['bate', 'soNoPapel']);
    expect(c.documentos[1]).toMatchObject({ documento: OUTRO, numero: '2600000000242', valor: 2454.48 });
    expect(c.soNoSieg.map(l => l.documento)).toEqual(['777']);
  });
  it('a NFS-e já lançada à mão acha o lançamento pelo CNPJ e o número curto, e já está marcada', () => {
    const manual = lanc({ id: baseDoMes('2026-10') + 3, origem: 'Manual', documento: '242', cnpj: OUTRO, chave: undefined, valor: 2454.48 });
    expect(confrontarPapeis([nfse], [manual], ['2026-10']).documentos[0]).toMatchObject({ situacao: 'marcada', lancamento: { id: manual.id } });
  });
  it('a NF-e com chave lançada à mão (o lançamento não leva a chave) acha o lançamento pelo CNPJ e o número: já está marcada, não "só no papel"', () => {
    const manual = lanc({ id: baseDoMes('2026-10') + 4, origem: 'Manual', documento: '4624', cnpj: FORNECEDOR, chave: undefined, valor: 159.21 });
    // o papel sem o valor lido (como na tela: a nota sem R$): só o CNPJ e o número acham o lançamento
    const c = confrontarPapeis([{ ...nf, valor: 0 }], [manual], ['2026-10']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0]).toMatchObject({ situacao: 'marcada', lancamento: { id: manual.id } });
  });
  it('o boleto sem a nota no papel acha a nota do SIEG pelo CNPJ e o valor', () => {
    const c = confrontarPapeis([boleto], [lanc()], ['2026-10']);
    expect(c.documentos[0]).toMatchObject({ tipo: 'Boleto', situacao: 'bate', vencimento: '2026-10-21', lancamento: { documento: '4624' } });
  });
  it('o valor da nota que o OCR não leu: o boleto vai para a única nota do mesmo fornecedor (e dá o valor)', () => {
    const semValor = { ...nf, valor: 0 };
    const c = confrontarPapeis([semValor, boleto], [], ['2026-09']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0]).toMatchObject({ situacao: 'foraDoSieg', valor: 159.21, vencimento: '2026-10-21' });
    // com duas notas do mesmo fornecedor e o valor que não bate, o boleto fica sozinho
    const outraNf: PaginaLida = { ...nf, chave: '', numero: '4625', valor: 0, pagina: 5 };
    const d = confrontarPapeis([semValor, outraNf, boleto], [], ['2026-09']);
    expect(d.documentos.some(x => x.tipo === 'Boleto')).toBe(true);
  });
  it('o boleto que não deu para ler é para passar de novo', () => {
    const borrado = ler('Local de pagamento ... Beneficiário ...', 7);
    expect(borrado.tipo).toBe('Boleto');
    expect(confrontarPapeis([borrado], [], []).documentos[0].situacao).toBe('semLeitura');
  });
  it('o MDF-e vai junto do CT-e que ele leva; sem a folha do CT-e, acha o CT-e do SIEG por ele', () => {
    const MDFE = chave('29' + '2610' + OUTRO + '58' + '001' + '000000125' + '1' + '12345678');
    const damdfe = ler(`DAMDFE - Documento Auxiliar de Manifesto Eletronico de Documentos Fiscais
Chave de Acesso
${emGrupos(MDFE)}
Documentos Chaves de acesso
${CTE}`, 8);
    expect(damdfe).toMatchObject({ tipo: 'MDF-e', chave: MDFE, referencias: [CTE] });
    const dacte = ler(`DACTE ${emGrupos(CTE)} VALOR TOTAL DO SERVIÇO 8.960,00`, 7);
    expect(dacte).toMatchObject({ tipo: 'CT-e', chave: CTE, valor: 8960 });
    const doCte = lanc({ id: baseDoMes('2026-10') + 5, origem: 'CTe', documento: '5241', cnpj: OUTRO, chave: CTE, valor: 8960 });
    const junto = confrontarPapeis([dacte, damdfe], [doCte], ['2026-10']);
    expect(junto.documentos).toHaveLength(1);
    expect(junto.documentos[0]).toMatchObject({ situacao: 'bate', chave: CTE });
    expect(junto.documentos[0].boletos.map(p => p.pagina)).toEqual([8]);
    const sozinho = confrontarPapeis([damdfe], [doCte], ['2026-10']);
    expect(sozinho.documentos[0]).toMatchObject({ tipo: 'CT-e', situacao: 'bate', chave: CTE, lancamento: { documento: '5241' } });
  });
  it('o DACTE que escreve a chave da NF-e de origem fica com a chave dele', () => {
    expect(ler(`DACTE Documentos originários NF-e ${NF}\nCHAVE DE ACESSO ${emGrupos(CTE)}`)).toMatchObject({ tipo: 'CT-e', chave: CTE, referencias: [NF] });
  });
  it('o DACTE sem a chave dele lida não vira a NF-e citada (a da origem): fica como CT-e, pelo número e o CNPJ do transportador', () => {
    const dacte = ler(['DACTE Documento Auxiliar do Conhecimento de Transporte Eletrônico', 'N 5241 SÉRIE 1', 'CNPJ/CPF: 11.444.777/0001-61', 'Documentos originários NF-e ' + NF, 'VALOR A RECEBER 1.234,50'].join('\n'));
    expect(dacte).toMatchObject({ tipo: 'CT-e', chave: '', referencias: [NF], valor: 1234.5 });
    const transp = lanc({ id: baseDoMes('2026-10') + 5, origem: 'CTe', documento: '5241', cnpj: OUTRO, chave: undefined, valor: 1234.5 });
    const c = confrontarPapeis([dacte], [lanc(), transp], ['2026-10']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0]).toMatchObject({ tipo: 'CT-e', lancamento: { documento: '5241' } });
  });
  it('o valor da nota pela coluna do rótulo, não o desconto do começo da linha', () => {
    const p = ler(`DANFE NOTA FISCAL ELETRÔNICA 11.222.333/0001-81
VALOR DO FRETE VALOR DO SEGURO DESCONTO OUTRAS DESPESAS VALOR DO IPI VALOR TOTAL DA NOTA
0,00 0,00 2,00 0,00 0,00 27,00`);
    expect(p.valor).toBe(27);
  });
  it('a DANFE sem a chave lida acha a nota do SIEG pelo CNPJ e o "Nº 000.001.490"', () => {
    const p = ler(`DANFE DOCUMENTO AUXILIAR DA NOTA FISCAL ELETRÔNICA
Nº 000.001.490 SÉRIE 1
CNPJ 11.222.333/0001-81 DATA DA EMISSÃO 06/10/2026`);
    expect(p).toMatchObject({ tipo: 'NF-e', chave: '', numero: '1490', documentos: [FORNECEDOR] });
    const l = lanc({ documento: '1490', chave: undefined, valor: 420, data: '2026-10-06' });
    expect(confrontarPapeis([p], [l], ['2026-10']).documentos[0]).toMatchObject({ situacao: 'bate', valor: 420 });
    // o mês dela não foi puxado: puxar
    expect(confrontarPapeis([p], [], ['2026-11'])).toMatchObject({ documentos: [{ situacao: 'foraDoSieg' }], mesesParaPuxar: ['2026-10'] });
  });
  it('a página solta com o valor de uma nota (o CIOT do frete) vai junto dela', () => {
    const ciot = ler('CONTRATO DE FRETE CIOT 520040374945 VALOR DO FRETE 159,21', 4);
    expect(ciot.tipo).toBe('Outro');
    const c = confrontarPapeis([nf, ciot], [lanc()], ['2026-10']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0].boletos.map(p => p.pagina)).toEqual([4]);
  });
  it('o MDF-e sem a chave do CT-e lida vai para o CT-e do mesmo transportador', () => {
    const MDFE = chave('29' + '2610' + OUTRO + '58' + '001' + '000000125' + '1' + '12345678');
    const damdfe = ler(`DAMDFE ${emGrupos(MDFE)} Documentos Chaves de acesso 3126102892714800 borrado`, 8);
    const dacte = ler(`DACTE ${emGrupos(CTE)} VALOR TOTAL DO SERVIÇO 8.960,00`, 7);
    const c = confrontarPapeis([dacte, damdfe], [], ['2026-11']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0].boletos.map(p => p.tipo)).toEqual(['MDF-e']);
  });
  it('o CT-e sem a chave lida (um dígito borrado) e o MDF-e com a chave dele viram um documento só', () => {
    const MDFE = chave('29' + '2610' + OUTRO + '58' + '001' + '000000125' + '1' + '12345678');
    const DESTINATARIO = '11222333000181';
    // o OCR pegou primeiro o CNPJ do destinatário
    const dacte = ler(`DACTE Nº 000.005.241 Série 001 CHAVE DE ACESSO 2926 10?? borrado
DESTINATÁRIO ${DESTINATARIO.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')} EMITENTE 11.444.777/0001-61 VALOR TOTAL DO SERVIÇO 8.960,00`, 3);
    expect(dacte).toMatchObject({ tipo: 'CT-e', chave: '', numero: '5241', documentos: [DESTINATARIO, OUTRO] });
    const damdfe = ler(`DAMDFE ${emGrupos(MDFE)} Documentos Chaves de acesso ${CTE}`, 4);
    const c = confrontarPapeis([dacte, damdfe], [], ['2026-11']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0]).toMatchObject({ chave: CTE, documento: OUTRO, situacao: 'foraDoSieg' });
    expect(c.documentos[0].boletos.map(p => p.tipo)).toEqual(['MDF-e']);
    // e sem o MDF-e, o CT-e do SIEG é achado pelo número e por algum CNPJ da folha
    const doCte = lanc({ id: baseDoMes('2026-10') + 6, origem: 'CTe', documento: '5241', cnpj: OUTRO, chave: CTE, valor: 8960 });
    expect(confrontarPapeis([dacte], [doCte], ['2026-10']).documentos[0]).toMatchObject({ situacao: 'bate', documento: OUTRO });
  });
  it('o boleto da matriz vai para a nota da filial (a raiz do CNPJ), e o boleto sem CNPJ lido vai pelo valor', () => {
    const filial = '11222333000262';
    const daFilial = { ...nf, documentos: [filial], valor: 159.21 };
    expect(confrontarPapeis([daFilial, boleto], [], ['2026-09']).documentos).toHaveLength(1);
    const semCnpj = { ...boleto, documentos: [] };
    const c = confrontarPapeis([{ ...nf, documentos: [OUTRO] }, semCnpj], [], ['2026-09']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0].boletos).toHaveLength(1);
  });
  it('um algarismo só não é o número da nota (é a série ou o "1 - SAÍDA")', () => {
    expect(ler('DANFE 0 - ENTRADA N 1 - SAÍDA 11.222.333/0001-81').numero).toBe('');
  });
  it('a conta de luz (NF3-e da Cemig): a chave do modelo 66, o valor pelo código de arrecadação, o vencimento; nunca "puxar o mês"', () => {
    const NF3E = chave('31' + '2610' + OUTRO + '66' + '001' + '012345678' + '1' + '12345678');
    // o código de arrecadação: 8 (arrecadação), 3 (energia), 6 (valor em reais), o dígito, o valor 00000123456 (R$ 1.234,56)
    const conta = ler(`CEMIG DISTRIBUIÇÃO S.A. CNPJ 11.444.777/0001-61
DOCUMENTO AUXILIAR DA NOTA FISCAL DE ENERGIA ELÉTRICA ELETRÔNICA
CHAVE DE ACESSO ${emGrupos(NF3E)}
VENCIMENTO 20/10/2026 TOTAL A PAGAR R$ 1.234,56
83640000012-1 34560048000-2 10000000000-3 12345678901-4`, 1);
    expect(conta).toMatchObject({ tipo: 'Conta', chave: NF3E, documentos: [OUTRO], valor: 1234.56, vencimento: '2026-10-20' });
    expect(confrontarPapeis([conta], [], [])).toMatchObject({ documentos: [{ situacao: 'soNoPapel', vencimento: '2026-10-20', valor: 1234.56 }], mesesParaPuxar: [] });
    // sem a chave lida: a Cemig pelo nome, o valor pelo rótulo
    expect(ler('CEMIG CONTA DE ENERGIA VENCIMENTO 20/10/2026 TOTAL A PAGAR 1.234,56')).toMatchObject({ tipo: 'Conta', valor: 1234.56, vencimento: '2026-10-20', emitente: 'CEMIG DISTRIBUICAO S.A.' });
  });
  it('o mês de referência da conta (a data do lançamento é o último dia dele) e a conta já lançada à mão', () => {
    expect(referenciaDoTexto('REFERENTE A: OUT/2026')).toBe('2026-10');
    expect(referenciaDoTexto('Mês/Ano 09/2026 Vencimento 20/10/2026')).toBe('2026-09');
    expect(referenciaDoTexto('REF. SETEMBRO/26')).toBe('2026-09');
    expect(referenciaDoTexto('VENCIMENTO 20/10/2026')).toBe('');
    expect(ultimoDiaDoMes('2026-09')).toBe('2026-09-30');
    expect(ultimoDiaDoMes('2028-02')).toBe('2028-02-29');
    const conta = ler('CEMIG 11.444.777/0001-61 REFERENTE A: SET/2026 VENCIMENTO 20/10/2026 TOTAL A PAGAR 1.234,56');
    expect(conta.referencia).toBe('2026-09');
    const lancada = lanc({ id: baseDoMes('2026-09') + 1, origem: 'Manual', data: '2026-09-30', documento: '', cnpj: OUTRO, chave: undefined, valor: 1234.56 });
    expect(confrontarPapeis([conta], [lancada], ['2026-09']).documentos[0]).toMatchObject({ situacao: 'marcada' });
  });
  it('a nota paga em três boletos: os três vão junto dela e viram as parcelas (o boleto de outra nota, não)', () => {
    const parcela = (n: number, valor: string, venc: string) => ler(`Local de pagamento Vencimento ${venc}
Beneficiário PECAS FICTICIAS 11.222.333/0001-81 Data documento 05/10/2026 Nº documento F54624/${n} Valor documento ${valor}`, 10 + n);
    const outra = ler(`Local de pagamento Vencimento 21/08/2026 Beneficiário PECAS FICTICIAS 11.222.333/0001-81
Data documento 29/07/2026 Nº documento 10386-P01 Valor documento 50,00`, 20);
    const doSieg = lanc({ valor: 159.21, data: '2026-10-05' });
    const c = confrontarPapeis([nf, parcela(1, '53,07', '05/11/2026'), parcela(3, '53,07', '05/01/2027'), parcela(2, '53,07', '05/12/2026'), outra], [doSieg], ['2026-10']);
    const d = c.documentos.find(x => x.chave === NF)!;
    expect(d.parcelas.map(p => [p.valor, p.vencimento])).toEqual([[53.07, '2026-11-05'], [53.07, '2026-12-05'], [53.07, '2027-01-05']]);
    expect(c.documentos.some(x => x.tipo === 'Boleto' && x.numero === '10386')).toBe(true);
  });
  it('a DANFE que o OCR não leu (nem chave nem número) acha a nota do SIEG pela soma dos boletos', () => {
    const borrada = ler('DANFE borrada 11.222.333/0001-81 sem mais nada', 1);
    expect(borrada).toMatchObject({ tipo: 'NF-e', chave: '', numero: '' });
    const parcela = (n: number, valor: string, venc: string) => ler(`Local de pagamento Vencimento ${venc}
Beneficiário PECAS FICTICIAS 11.222.333/0001-81 Nº documento F5${n} Valor documento ${valor}`, 1 + n);
    const doSieg = lanc({ valor: 6623.32 });
    const outra = lanc({ id: baseDoMes('2026-10') + 7, documento: '10045', chave: undefined, valor: 5061.69 });
    const c = confrontarPapeis([borrada, parcela(1, '2.207,77', '01/07/2026'), parcela(2, '2.207,77', '29/07/2026'), parcela(3, '2.207,78', '26/08/2026')], [doSieg, outra], ['2026-10']);
    expect(c.documentos).toHaveLength(1);
    expect(c.documentos[0]).toMatchObject({ situacao: 'bate', valor: 6623.32, lancamento: { documento: '4624' } });
    expect(c.documentos[0].parcelas).toHaveLength(3);
  });
  it('sem os valores dos boletos lidos, o número da nota dentro do número do boleto ("F59985/1") acha a nota', () => {
    const borrada = ler('DANFE borrada 11.222.333/0001-81', 1);
    const b1 = ler('Local de pagamento Beneficiário 11.222.333/0001-81 Nº documento F54624/1 Valor documento ilegível', 2);
    const doSieg = lanc({ valor: 6623.32 });
    const outra = lanc({ id: baseDoMes('2026-10') + 7, documento: '10045', chave: undefined, valor: 5061.69 });
    expect(confrontarPapeis([borrada, b1], [doSieg, outra], ['2026-10']).documentos[0]).toMatchObject({ situacao: 'bate', lancamento: { documento: '4624' } });
  });
  it('a nota já dividida em parcelas aparece como marcada (pelas parcelas)', () => {
    const borrada = ler('DANFE borrada 11.222.333/0001-81', 1);
    const b1 = ler('Local de pagamento Beneficiário 11.222.333/0001-81 Nº documento F54624/1 Valor documento 53,07', 2);
    const p = (n: number) => lanc({ id: baseDoMes('2026-11') + n, chave: undefined, valor: 53.07, parcela: n + '/3', emissao: '2026-10-05', data: '2026-11-0' + n });
    expect(confrontarPapeis([borrada, b1], [p(1), p(2), p(3)], ['2026-10', '2026-11']).documentos[0]).toMatchObject({ situacao: 'marcada' });
  });
  it('o CNPJ com a vírgula do OCR e o que gruda depois', () => {
    expect(documentosDoTexto('18,460.972/0008-091E: PINTO')).toEqual(['18460972000809']);
  });
  it('a página em branco é para passar de novo', () => {
    const branca: PaginaLida = ler('RECIBO DO PAGADOR', 9);
    expect(confrontarPapeis([branca], [], []).documentos[0].situacao).toBe('semLeitura');
  });
});
