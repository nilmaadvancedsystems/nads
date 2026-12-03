// A conta do fornecedor pelos anos anteriores (03/12/2026: "verifique o lcdpr que foi transmitido e resolva os problemas
// de leitura errada"): o movimento do LCDPR do Alterdata diz em que conta cada fornecedor caiu; a nota nova dele vai para
// a mesma conta. Fornecedores e CNPJs fictícios (os CNPJs têm os dígitos verificadores certos).
import { describe, expect, it } from 'vitest';
import {
  cadastrosDoDocumento, cadastrosDoMovimento, cnpjDoTexto, cnpjValido, comContaDosAnosAnteriores, configPadrao, fornecedorDosAnosAnteriores, lancamentoGuardado,
  HISTORICO_SEM_REGRA, type Lancamento,
} from '.';

const PECAS = '11222333000181'; // 11.222.333/0001-81
const AGRO = '11444777000161'; // 11.444.777/0001-61
const CAB = ['', 'Status conciliação', 'Data', 'Lançamento automático', 'Contrapartida', 'Descrição', 'Valor', 'Histórico', 'Descrição histórico', 'Saldo', 'Observação'];
const linha = (data: string, conta: string, nome: string, cod: string, texto: string) => ['Falso', 'Não conciliado', data, '', conta, nome, '100', cod, texto, '0', ''];

const MOVIMENTO = [
  CAB,
  // a loja de peças: 3 vezes na 875, 1 na 784 (75%)
  linha('01/06/2023', '875', 'Maquinas Equip. Conservacao e Reparos', '00066', 'Pelo serviço/aquisiçao de peças conf nota fiscal nº 10 PECAS FICTICIAS LTDA 11.222.333/0001-81'),
  linha('02/07/2023', '875', 'Maquinas Equip. Conservacao e Reparos', '00066', 'Pelo serviço/aquisiçao de peças conf nota fiscal nº 11 PECAS FICTICIAS LTDA 11.222.333/0001-81'),
  linha('03/08/2024', '875', 'Maquinas Equip. Conservacao e Reparos', '00066', 'Pelo serviço/aquisiçao de peças conf nota fiscal nº 12 PECAS FICTICIAS LTDA-11.222.333/0001-81'),
  linha('04/09/2024', '784', 'Conservacao e Manutencao', '00176', 'Pela compra de material p/conservação conf nota fiscal 13 PECAS FICTICIAS LTDA 11.222.333/0001-81'),
  // a loja agro: metade numa conta, metade na outra (não vale)
  linha('05/01/2025', '722', 'Adubos', '96337', 'Pela compra de adubos conf. nota fiscal 1 AGRO FICTICIA 11.444.777/0001-61'),
  linha('06/02/2025', '812', 'Uso e Consumo', '00044', 'Pela compra de materiais conf nota fiscal 2 AGRO FICTICIA 11.444.777/0001-61'),
  // uma vez só (não vale) e um CNPJ com o dígito errado (não conta)
  linha('07/03/2025', '924', 'Combustiveis', '00061', 'Pela compra de combustíveis conf. nota fiscal 3 POSTO FICTICIO 11.555.666/0001-00'),
  linha('08/03/2025', '924', 'Combustiveis', '00061', 'Pela compra de combustíveis conf. nota fiscal 4 POSTO ERRADO 11.222.333/0001-82'),
  linha('09/03/2025', '924', 'Combustiveis', '00061', 'Pela compra de combustíveis conf. nota fiscal 5 POSTO ERRADO 11.222.333/0001-82'),
];

const lanc = (o: Partial<Lancamento>): Lancamento => ({
  id: 1, origem: 'NF', data: '2026-11-05', documento: '99', cnpj: PECAS, fornecedor: 'PECAS FICTICIAS LTDA', categoria: 'Conservação e Manutenção (peças)',
  contaDeved: '784', contaCred: '35', codHist: '00066', historico: 'texto da regra', valor: 50, imovel: '001', tipoDoc: '1', tipoLanc: '2',
  produto: '', ncm: '84833090', revisar: false, origemRegra: 'NCM', ...o,
});

describe('o CNPJ no texto do histórico', () => {
  it('acha o CNPJ com ou sem pontuação e confere os dígitos', () => {
    expect(cnpjValido(PECAS)).toBe(true);
    expect(cnpjValido('11222333000182')).toBe(false);
    expect(cnpjValido('11111111111111')).toBe(false);
    expect(cnpjDoTexto('... LTDA 11.222.333/0001-81')).toBe(PECAS);
    expect(cnpjDoTexto('... LTDA-11.222.333/0001-81')).toBe(PECAS);
    expect(cnpjDoTexto('NF 2023000190 e 11222333000181')).toBe(PECAS);
  });
  it('não pega CPF, número de nota nem CNPJ com dígito errado', () => {
    expect(cnpjDoTexto('JOSE FICTICIO 123.456.789-09')).toBe('');
    expect(cnpjDoTexto('NFSe 2023000190 - JOSE')).toBe('');
    expect(cnpjDoTexto('POSTO 11.222.333/0001-82')).toBe('');
  });
});

describe('os fornecedores do movimento', () => {
  const c = cadastrosDoMovimento(MOVIMENTO, 'movimento.xls', '2026-12-03T12:00:00Z');
  it('só o que caiu na mesma conta em 75% das vezes, 2 vezes ou mais', () => {
    expect(c.fornecedores).toEqual([{ cnpj: PECAS, conta: '875', codHist: '00066', usos: 3, total: 4 }]);
  });
  it('vai e volta do banco', () => {
    const d = cadastrosDoDocumento(JSON.parse(JSON.stringify(c)));
    expect(d.fornecedores).toEqual(c.fornecedores);
    expect(cadastrosDoDocumento({ historicos: [], contas: [] }).fornecedores).toEqual([]);
    expect(cadastrosDoDocumento({ fornecedores: [{ cnpj: '123', conta: '875' }, { cnpj: PECAS, conta: '' }] }).fornecedores).toEqual([]);
  });
  it('diz o fornecedor do lançamento', () => {
    expect(fornecedorDosAnosAnteriores({ cnpj: '11.222.333/0001-81' }, c)?.conta).toBe('875');
    expect(fornecedorDosAnosAnteriores({ cnpj: AGRO }, c)).toBeNull();
    expect(fornecedorDosAnosAnteriores({ cnpj: '' }, c)).toBeNull();
  });
});

describe('a conta dos anos anteriores nos lançamentos', () => {
  const c = cadastrosDoMovimento(MOVIMENTO, 'movimento.xls', '');
  const cats = configPadrao().categorias;

  it('a nota do fornecedor vai para a conta de antes, com o histórico daquela vez', () => {
    const [l] = comContaDosAnosAnteriores([lanc({})], c, cats);
    expect(l).toMatchObject({ contaDeved: '875', codHist: '00066', origemRegra: 'Fornecedor', revisar: false });
    expect(l.historico).toMatch(/^Pelo serviço\/aquisiçao de peças conf nota fiscal nº/);
    expect(l.historico).toContain('99 - PECAS FICTICIAS LTDA');
  });
  it('tira de REVISAR', () => {
    const [l] = comContaDosAnosAnteriores([lanc({ contaDeved: '', codHist: '', categoria: '', historico: HISTORICO_SEM_REGRA, revisar: true, origemRegra: 'Nenhuma' })], c, cats);
    expect(l).toMatchObject({ contaDeved: '875', revisar: false, origemRegra: 'Fornecedor' });
    expect(l.historico).not.toBe(HISTORICO_SEM_REGRA);
  });
  it('o CT-e da transportadora também', () => {
    const [l] = comContaDosAnosAnteriores([lanc({ origem: 'CTe', contaDeved: '805', origemRegra: 'Padrão CT-e' })], c, cats);
    expect(l.contaDeved).toBe('875');
  });
  it('não mexe no que foi feito ou escolhido à mão, no que já está na conta e em quem não tem histórico', () => {
    const manual = lanc({ origem: 'Manual' });
    const escolhido = lanc({ origemRegra: 'Manual' });
    const certo = lanc({ contaDeved: '875' });
    const outro = lanc({ cnpj: AGRO });
    const antes = [manual, escolhido, certo, outro];
    expect(comContaDosAnosAnteriores(antes, c, cats)).toBe(antes);
  });
  it('sem o histórico do código, usa o modelo da categoria; sem ela, o genérico da NF', () => {
    const semModelo = { ...c, historicos: [] };
    // a 875 com o 00066 é a categoria "Máquinas/Equip. Conservação e Reparos" do padrão
    expect(comContaDosAnosAnteriores([lanc({})], semModelo, cats)[0]).toMatchObject({ categoria: 'Máquinas/Equip. Conservação e Reparos', historico: 'Pelo serviço/aquisição de peças para conservação e manutenção de máquinas/equipamentos conf. nota fiscal nº 99 - PECAS FICTICIAS LTDA' });
    const semCategoria = { fornecedores: [{ cnpj: PECAS, conta: '896', codHist: '', usos: 2, total: 2 }], historicos: [] };
    expect(comContaDosAnosAnteriores([lanc({})], semCategoria, cats)[0]).toMatchObject({ categoria: '', codHist: '', historico: 'Pela compra conforme NF nº 99 - PECAS FICTICIAS LTDA' });
    const comCategoria = { fornecedores: [{ cnpj: PECAS, conta: '924', codHist: '00061', usos: 2, total: 2 }], historicos: [] };
    const [l] = comContaDosAnosAnteriores([lanc({})], comCategoria, cats);
    expect(l.categoria).toBe('Combustíveis e Lubrificantes');
    expect(l.historico).toBe('Pela compra de combustíveis/lubrificantes conf. nota fiscal 99 - PECAS FICTICIAS LTDA - 11.222.333/0001-81');
  });
  it('a origem "Fornecedor" fica guardada no mês', () => {
    const [l] = comContaDosAnosAnteriores([lanc({ id: 3 })], c, cats);
    expect(lancamentoGuardado(JSON.parse(JSON.stringify(l)), '2026-11')?.origemRegra).toBe('Fornecedor');
  });
});
