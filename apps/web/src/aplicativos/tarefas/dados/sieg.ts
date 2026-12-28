// O SIEG no Fiscal (06/10/2026): as contagens de notas do mês e as saídas (a sequência), que o robô do PC do escritório
// grava (Entregas/scripts/sieg.js), e o pedido de baixar as saídas de uma empresa. Interface + a versão de exemplo; a do
// banco é sieg.firestore.ts.
import { lcdpr, tarefas as t } from '@nads/core';

export interface PedidoSieg {
  status: string; andamento: string; erro: string; em: string;
  /** o "Baixar XMLs" pronto: quantos arquivos, quantos novos, onde, e quantas notas */
  resultado?: { arquivos: number; novos: number; pasta: string; emitidas: number; recebidas: number; zip?: string; jaSalvos?: number };
  /** o .zip dos XMLs para quem pediu (08/10/2026): o robô entrega antes de ler as notas e salvar no Drive; fica 1 dia */
  zip?: { nome: string; partes: string[]; bytes: number; /** o CNPJ ou CPF da empresa: separa o serviço prestado do tomado (28/12/2026) */ doc?: string };
  /** entregue pelo Drive (28/12/2026): o que o mês todo do SIEG trouxe a mais depois, por trás (o .zip guardado já foi refeito) */
  conferido?: { notas: number; canceladas: number };
  /** 'tomados' = o .zip só tem os CT-e e as NFS-e (28/12/2026); sem ele, tem o mês todo */
  notas?: 'tomados';
  /** o id do pedido (para baixar o .zip uma vez só) */
  id?: string;
  /** o andamento de verdade (08/10/2026): a porcentagem, a fase e os números que o robô grava enquanto trabalha */
  pct?: number;
  fase?: 'baixando' | 'entregando' | 'nads' | 'drive' | 'pronto';
  numeros?: { xmls: number; novos: number; jaSalvos: number; doDrive: number; doCliente?: number; deOutros?: number };
  /** o Drive por trás (09/10/2026): o pedido já está pronto para a pessoa e o robô ainda grava os XMLs novos */
  drive?: { total: number; feitos: number; pronto: boolean; erro?: string; /** ainda conferindo o que já está no Drive: o total não vale (31/10/2026) */ conferindo?: boolean };
}

/**
 * O .zip deste pedido ainda serve, sem ir de novo ao SIEG (28/12/2026: "se já tá no drive pq puxa 2 vezes?")? O robô guarda por 24
 * horas; o do mês todo serve para tudo, o dos tomados só para os tomados.
 */
export function zipServe(p: PedidoSieg | null, notas: 'tudo' | 'tomados', agora = Date.now()): boolean {
  return !!p?.zip && p.status === 'concluido' && agora - Date.parse(p.em) < 24 * 60 * 60 * 1000 && (p.notas !== 'tomados' || notas === 'tomados');
}

/** A situação das notas na SEFAZ (15/10/2026): o pedido e o que o robô da VM achou, nota a nota, pela chave. */
export type SituacaoNaSefaz = 'autorizada' | 'cancelada' | 'denegada' | 'nao-encontrada' | 'erro' | 'outro-estado';
export interface PedidoSituacao {
  status: string; erro: string; em: string; feitas: number; total: number;
  resultado: null | {
    contagem: Record<SituacaoNaSefaz, number>;
    /** as que não batem com o SIEG (até 300) */
    divergentes: { chave: string; tipo: string; numero: string; serie: string; valor: number; sieg: string; sefaz: SituacaoNaSefaz; cStat: string; motivo: string }[];
    maisDivergentes: number;
  };
}

/** O que se pede ao robô: baixar as saídas (a sequência) ou contar as notas do mês agora (sem esperar a madrugada). */
export type TipoDePedidoSieg = 'saidas' | 'contagem' | 'xmls' | 'xmlsCliente' | 'zipFaltam';

export interface RepoSieg {
  exemplos: boolean;
  /** o robô do SIEG: ligado (com as credenciais) e quando bateu o ponto */
  /** o robô do SIEG: ligado, o último sinal (em), o que está fazendo agora ('livre' = nada) e quantos pedidos esperam */
  robo(): { carregado: boolean; ligado: boolean; motivo: string; em: string; situacao: string; naFila: number };
  contagem(codigo: string, competencia: string): { carregada: boolean; dados: t.sieg.ContagemSieg | null };
  /** as contagens e as saídas de todos os clientes do mês, numa consulta só (o Painel do Fiscal; 09/10/2026), pelo código */
  doMes(competencia: string): { carregado: boolean; contagens: Map<string, t.sieg.ContagemSieg>; saidas: Map<string, t.sieg.SaidasSieg> };
  /**
   * o faturamento fiel do Simples pela Receita (25/11/2026): o resumo do PGDAS-D de cada empresa (pgdas/{código}), que o
   * robô do e-CAC grava. Uma leitura por empresa, uma vez por sessão (sem ouvir a coleção), pelo código.
   */
  pgdas(): { carregado: boolean; empresas: Map<number, t.pgdas.PgdasDaEmpresa> };
  /**
   * as pendências das certidões (01/12/2026: "quero que apareça na tela da pessoa responsável pela empresa"): só as empresas
   * com pendência no resumo (certidoes/{código}), uma consulta por órgão, uma vez por sessão (sem ouvir a coleção)
   */
  pendenciasDasCertidoes(): { carregado: boolean; lista: t.certidoes.PendenciaDaCertidao[] };
  saidas(codigo: string, competencia: string): { carregadas: boolean; dados: t.sieg.SaidasSieg | null };
  /** o último pedido desta empresa e mês, de cada tipo (sem tipo = baixar as saídas) */
  pedido(codigo: string, competencia: string, tipo?: TipoDePedidoSieg): PedidoSieg | null;
  pedirSaidas(codigo: string, competencia: string): Promise<void>;
  /** o "Contar agora" (07/10/2026: "tem como ter um botão para puxar na hora?"): o robô conta as notas desta empresa no mês */
  pedirContagem(codigo: string, competencia: string): Promise<void>;
  /** o "Baixar XMLs do SIEG" (07/10/2026): o robô baixa todos os XMLs do mês para a pasta do cliente e grava o resumo */
  /** notas 'tomados' (28/12/2026): só os CT-e e as NFS-e, se o nads já tem o resumo do mês (senão o robô baixa tudo) */
  pedirXmls(codigo: string, competencia: string, notas?: 'tudo' | 'tomados'): Promise</** o id do pedido */ string>;
  /** o resumo das notas do último "Baixar XMLs" (siegNotas) */
  notas(codigo: string, competencia: string): { carregadas: boolean; dados: t.sieg.NotasSieg | null };
  /**
   * os XMLs que o cliente mandou (08/10/2026: "um botão juntamente à importação do Alterdata para importar os XMLs que os
   * clientes mandam"): o texto de cada XML vai ao robô, que fica com os do cliente, lança no nads e salva no Drive
   */
  enviarXmlsDoCliente(codigo: string, competencia: string, xmls: string[]): Promise<void>;
  // (a lista vazia = puxar os XMLs do mês da pasta do cliente no Drive: o robô lê lá; 09/10/2026)
  /** o .zip das notas que estão nos XMLs e faltam no Alterdata (08/10/2026): o robô pega essas chaves no SIEG e entrega */
  pedirZipFaltam(codigo: string, competencia: string, chaves: string[]): Promise<void>;
  /** a situação das notas emitidas do mês na SEFAZ (15/10/2026): o último pedido desta empresa e mês, e pedir de novo */
  situacao(codigo: string, competencia: string): PedidoSituacao | null;
  pedirSituacao(codigo: string, competencia: string): Promise<void>;
  /** os bytes do .zip que o robô entregou no pedido */
  baixarZip(zip: NonNullable<PedidoSieg['zip']>): Promise<Uint8Array>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

/** A conferência do IBS/CBS de exemplo (TESTE; 21/11/2026): uma emitida com a redução da cesta básica esquecida. */
function ibsCbsDeExemplo(competencia: string): t.sieg.ConferenciaIbsCbs {
  const [a, m] = competencia.split('-');
  return {
    em: new Date().toISOString(), versao: '1.7.2 (exemplo)',
    emitidas: { conferidas: 2, certas: 1, divergentes: 1, semGrupo: 0, naoConferidas: 0, baseDiferente2026: 2 },
    recebidas: { conferidas: 1, certas: 1, divergentes: 0, semGrupo: 0, naoConferidas: 0, baseDiferente2026: 1 },
    notas: [{
      chave: '', numero: '1002', tipo: 'NF-e', data: '12/' + m + '/' + a, lado: 'emitida', nome: 'CLIENTE EXEMPLO (TESTE)', situacao: 'divergente', simples: false, naoConferidos: [],
      divergencias: [
        { item: 2, campo: 'alíquota efetiva da CBS (redução)', naNota: 'sem redução', calculadora: '0,00%' },
        { item: 2, campo: 'CBS', naNota: '1,80', calculadora: '0,00' },
        { item: 2, campo: 'IBS da UF', naNota: '0,20', calculadora: '0,00' },
      ],
    }],
    cortadas: 0,
  };
}

/** Os XMLs de exemplo (TESTE): duas NF-e emitidas com itens, uma recebida, uma NFS-e com ISS e IRRF retidos e uma
 * NFS-e tomada com retenções (para a REINF). */
function xmlsDeExemplo(competencia: string): Pick<t.sieg.NotasSieg, 'emitidas' | 'recebidas' | 'resumo'> {
  const [a, m] = competencia.split('-');
  const dia = (d: number) => String(d).padStart(2, '0') + '/' + m + '/' + a;
  const eu = { doc: '11222333000181', nome: 'EMPRESA (TESTE)' };
  const cli = { doc: '44555666000172', nome: 'CLIENTE EXEMPLO (TESTE)' };
  const forn = { doc: '77888999000163', nome: 'FORNECEDOR EXEMPLO (TESTE)' };
  return {
    resumo: 5,
    emitidas: [
      { tipo: 'NF-e', chave: 'T1', numero: 'T901', serie: '1', data: dia(3), emitente: eu, destinatario: cli, valor: 1500,
        itens: [{ ncm: '21069090', cfop: '5102', cst: '000', cest: '', valor: 1000, icms: 180, cstPis: '01' }, { ncm: '22021000', cfop: '5405', cst: '060', cest: '0300700', valor: 500, cstPis: '04' }] },
      { tipo: 'NF-e', chave: 'T2', numero: 'T902', serie: '1', data: dia(9), emitente: eu, destinatario: cli, valor: 800,
        itens: [{ ncm: '21069090', cfop: '5102', cst: '000', cest: '', valor: 800, icms: 144, cstPis: '01' }] },
      { tipo: 'NFS-e', chave: '', numero: 'T77', serie: '', data: dia(12), emitente: eu, destinatario: cli, valor: 3000, nbs: '1.1506.10.00',
        descricao: 'Consultoria em gestão (TESTE)', retencoes: [{ imposto: 'ISS', valor: 150 }, { imposto: 'IRRF', valor: 45 }] },
      // as notas de multa e juros (22/12/2026): uma da T901 e uma de uma venda de outro mês
      { tipo: 'NF-e', chave: 'TM1', numero: 'T903', serie: '1', data: dia(20), emitente: eu, destinatario: cli, valor: 37.5, multaJuros: 'debito', origem: ['T1'] },
      { tipo: 'NF-e', chave: 'TM2', numero: 'T904', serie: '1', data: dia(22), emitente: eu, destinatario: cli, valor: 112.8, multaJuros: 'debito', origem: ['31260811222333000181550010000008711000000010'] },
    ],
    recebidas: [
      { tipo: 'NF-e', chave: 'T3', numero: 'T501', serie: '1', data: dia(5), emitente: forn, destinatario: eu, valor: 2200,
        itens: [{ ncm: '39232990', cfop: '6102', cst: '090', cest: '', valor: 2200, icms: 264 }] },
      { tipo: 'NF-e', chave: 'TM3', numero: 'T540', serie: '1', data: dia(25), emitente: forn, destinatario: eu, valor: 48.4, multaJuros: 'debito', origem: ['T3'] },
      // uma compra com frete (o Rateio de frete; 22/10/2026): os números da planilha do Fiscal, 600 tributado e 400 com ST, frete de 500
      { tipo: 'NF-e', chave: 'T4', numero: 'T502', serie: '1', data: dia(8), emitente: forn, destinatario: eu, valor: 1536, frete: 500, desconto: 0,
        itens: [{ ncm: '39241000', cfop: '2102', cst: '000', cest: '', valor: 600, icms: 72 }, { ncm: '39241000', cfop: '2403', cst: '010', cest: '', valor: 200, st: 20, ipi: 10 },
          { ncm: '69120000', cfop: '2403', cst: '010', cest: '', valor: 100, st: 6 }, { ncm: '70134900', cfop: '2403', cst: '060', cest: '', valor: 100 }] },
      // os CT-e do Rateio de frete (23/10/2026: o frete vem do CT-e): o da T502 (os números da planilha), um que leva duas
      // notas e um de antes do resumo 5 (sem as notas: a pessoa marca)
      { tipo: 'CT-e', chave: 'T7', numero: 'T701', serie: '1', data: dia(8), emitente: { doc: '33444555000166', nome: 'TRANSPORTADORA EXEMPLO (TESTE)' }, destinatario: eu, valor: 500, icms: 60, cfop: '2353', nfes: ['T4'] },
      { tipo: 'CT-e', chave: 'T8', numero: 'T702', serie: '1', data: dia(9), emitente: { doc: '33444555000166', nome: 'TRANSPORTADORA EXEMPLO (TESTE)' }, destinatario: eu, valor: 180.37, icms: 21.64, cfop: '2353', nfes: ['T3', 'T6'] },
      { tipo: 'CT-e', chave: 'T9', numero: 'T703', serie: '1', data: dia(12), emitente: { doc: '88999000000111', nome: 'RAPIDO LOG (TESTE)' }, destinatario: eu, valor: 90, cfop: '2353' },
      // a antecipação do ICMS do ES (22/10/2026): uma compra de SP a 7% com IPI, por CST, e uma com ICMS-ST
      { tipo: 'NF-e', chave: 'T6', numero: 'T213719', serie: '1', data: dia(6), emitente: { doc: '61222333000144', nome: 'AUTOPECAS SP (TESTE)' }, destinatario: eu, valor: 7902.76,
        itens: [{ ncm: '87083090', cfop: '6102', cst: '000', cest: '', valor: 4433.52, ipi: 144.08, bc: 4433.52, aliq: 7, icms: 310.35 },
          { ncm: '87089990', cfop: '6102', cst: '500', cest: '', valor: 1400.5, ipi: 45.51, bc: 1400.5, aliq: 7, icms: 98.04 },
          { ncm: '84213100', cfop: '6102', cst: '100', cest: '', valor: 1820, ipi: 59.15, bc: 1820, aliq: 4, icms: 72.8 }] },
      { tipo: 'NF-e', chave: 'T7', numero: 'T15093', serie: '1', data: dia(18), emitente: { doc: '61222333000144', nome: 'AUTOPECAS SP (TESTE)' }, destinatario: eu, valor: 1312.4,
        itens: [{ ncm: '40111000', cfop: '6403', cst: '010', cest: '1600100', valor: 1100, bc: 1100, aliq: 12, icms: 132, st: 80.4 }] },
      // uma NFS-e tomada com INSS e IRRF/PIS/COFINS/CSLL retidos (a REINF: R-2010 e R-4020)
      { tipo: 'NFS-e', chave: '', numero: 'T88', serie: '', data: dia(15), emitente: forn, destinatario: eu, valor: 4000, nbs: '1.0501.10.00',
        descricao: 'Limpeza e conservação (TESTE)', retencoes: [{ imposto: 'INSS', valor: 440 }, { imposto: 'IRRF', valor: 60 }, { imposto: 'PIS', valor: 26 }, { imposto: 'COFINS', valor: 120 }, { imposto: 'CSLL', valor: 40 }] },
    ],
  };
}

/** As notas de exemplo do produtor rural (o LCDPR, 11/11/2026; o resumo 6, com a entrada, a IE da fazenda e os produtos):
 * combustível, adubo e peças que as regras de NCM pegam, duas do mesmo fornecedor sem regra (REVISAR), uma cancelada, a
 * nota de entrada da venda do café (fica de fora) e um frete tomado. */
function xmlsDoProdutorDeExemplo(competencia: string): Pick<t.sieg.NotasSieg, 'emitidas' | 'recebidas' | 'resumo'> {
  const [a, m] = competencia.split('-');
  const dia = (d: number) => String(d).padStart(2, '0') + '/' + m + '/' + a;
  const eu = { doc: '52998224725', nome: 'PRODUTOR RURAL (TESTE)' };
  const posto = { doc: '11222333000181', nome: 'POSTO DO TREVO (TESTE)' };
  const coop = { doc: '22333444000172', nome: 'COOPERATIVA AGRO (TESTE)' };
  const loja = { doc: '33444555000163', nome: 'LOJA DE ELETRICA (TESTE)' };
  const it = (ncm: string, valor: number) => ({ ncm, cfop: '5102', cst: '000', cest: '', valor });
  const nota = (numero: string, d: number, emitente: { doc: string; nome: string }, valor: number, itens: ReturnType<typeof it>[], produto: string, extra: Partial<t.sieg.NotaDoSieg> = {}): t.sieg.NotaDoSieg =>
    ({ tipo: 'NF-e', chave: 'L' + numero, numero, serie: '1', data: dia(d), emitente, destinatario: eu, valor, itens, produto, ieDest: '0011288860080', ...extra });
  return {
    resumo: 6,
    emitidas: [],
    recebidas: [
      nota('T4101', 3, posto, 1850.4, [it('27101921', 1850.4)], 'OLEO DIESEL S10'),
      nota('T4102', 17, posto, 920, [it('27101921', 900), it('34031900', 20)], 'OLEO DIESEL S10 | GRAXA', { ieDest: '0011288860404' }),
      nota('T880', 8, coop, 12400, [it('31052000', 12000), it('38089329', 400)], 'ADUBO NPK 20-05-20 | HERBICIDA'),
      nota('T881', 22, coop, 3150.75, [it('84314990', 3150.75)], 'LAMINA DE ARADO'),
      nota('T55', 10, loja, 486.2, [it('94054090', 486.2)], 'REFLETOR LED'),
      nota('T56', 25, loja, 129.9, [it('94054090', 129.9)], 'LAMPADA LED'),
      nota('T882', 12, coop, 700, [it('31052000', 700)], 'ADUBO NPK', { cancelada: true }),
      nota('T9001', 28, { doc: '44555666000154', nome: 'TRADING DE CAFE (TESTE)' }, 98000, [it('09011110', 98000)], 'CAFE ARABICA', { entrada: true }),
      { tipo: 'CT-e', chave: 'LC1', numero: 'T310', serie: '1', data: dia(8), emitente: { doc: '55666777000145', nome: 'TRANSPORTES DO CAMPO (TESTE)' }, destinatario: eu, valor: 640 },
    ],
  };
}

/** Nos exemplos: contagens inventadas e uma sequência com dois buracos e uma cancelada (o pedido "baixa" em 2 s). */
export function criarSiegMemoria(): RepoSieg {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const saidas = new Map<string, t.sieg.SaidasSieg>();
  const pedidos = new Map<string, PedidoSieg>();
  const situacoes = new Map<string, PedidoSituacao>();
  const contadasAgora = new Map<string, t.sieg.ContagemSieg>();
  const notasBaixadas = new Map<string, t.sieg.NotasSieg>();
  const agora = () => new Date().toISOString();
  return {
    exemplos: true,
    robo: () => ({ carregado: true, ligado: true, motivo: '', em: agora(), situacao: 'livre', naFila: 0 }),
    contagem: (codigo, competencia) => ({
      carregada: true,
      dados: contadasAgora.get(codigo + '_' + competencia)
        || { codigo, competencia, em: agora(), emitidas: { NFe: 214, NFCe: 0, NFSe: 3, CTe: 0, CFe: 0 }, recebidas: { NFe: 87, NFCe: 0, NFSe: 5, CTe: 12, CFe: 0 } },
    }),
    saidas: (codigo, competencia) => ({ carregadas: true, dados: saidas.get(codigo + '_' + competencia) || null }),
    // nos exemplos: duas pendências (a 10 com débito na prefeitura, a 23 com impedimento no FGTS)
    pendenciasDasCertidoes: () => ({ carregado: true, lista: t.certidoes.ordenarPendencias([
      { codigo: 10, orgao: 'municipal', texto: 'Débito na Prefeitura de Taiobeiras (a validação da certidão deu POSITIVO).', em: agora(), empresa: '' },
      { codigo: 23, orgao: 'fgts', texto: 'Constam impedimentos na CAIXA para a comprovação da regularidade do empregador no FGTS.', em: agora(), empresa: '' },
    ]) }),
    // nos exemplos: a 10 e a 23 com o PGDAS-D dos últimos meses (a 23 com valor diferente do SIEG, para ver a fonte)
    pgdas: () => {
      const empresas = new Map<number, t.pgdas.PgdasDaEmpresa>();
      const hoje = new Date();
      for (const [codigo, base] of [[10, 50100], [23, 91500]] as const) {
        const meses: Record<string, t.pgdas.MesDoPgdas> = {};
        for (let i = 1; i <= 13; i++) {
          const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
          const c = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
          const receita = Math.round(base * (0.8 + (((d.getMonth() + 1) * 7) % 5) / 10) * 100) / 100;
          meses[c] = { competencia: c, receita, interno: receita, externo: 0, rbt12: i === 1 ? base * 12 : null, declaracao: null, transmitidaEm: null, origem: i === 1 ? 'extrato' : 'anteriores', consultadoEm: agora() };
        }
        empresas.set(codigo, { codigo, cnpj: '', nome: '', fonte: t.pgdas.FONTE_RECEITA, consultadoEm: agora(), meses });
      }
      return { carregado: true, empresas };
    },
    // nos exemplos: uns clientes com notas e um com buraco na sequência
    doMes: competencia => {
      const contagens = new Map<string, t.sieg.ContagemSieg>();
      const saidas = new Map<string, t.sieg.SaidasSieg>();
      for (const [codigo, n] of [['901', 214], ['902', 37], ['903', 0]] as const) {
        contagens.set(codigo, { codigo, competencia, em: agora(), emitidas: { NFe: n, NFCe: 0, NFSe: 0, CTe: 0, CFe: 0 }, recebidas: { NFe: Math.round(n / 2), NFCe: 0, NFSe: 1, CTe: 0, CFe: 0 } });
      }
      saidas.set('901', { codigo: '901', competencia, em: agora(), series: [{ modelo: '55', serie: '1', numeros: [1, 2, 3, 5, 6, 9], canceladas: [6], valor: 1000 }] });
      // o faturamento dos clientes (21/10/2026): umas empresas da lista com as saídas de cada mês (o valor muda com o mês;
      // a 58 não tem em mês par, para a tela mostrar o vazio)
      const mes = Number(competencia.slice(5, 7)) || 1;
      for (const [codigo, base] of [['10', 48250.4], ['15', 12890.1], ['23', 98100], ['51', 5320.75], ['58', 22400]] as const) {
        if (codigo === '58' && mes % 2 === 0) continue;
        saidas.set(codigo, { codigo, competencia, em: agora(), series: [{ modelo: '55', serie: '1', numeros: [1, 2, 3, 4], canceladas: [], valor: Math.round(base * (0.8 + ((mes * 7) % 5) / 10) * 100) / 100 }] });
      }
      return { carregado: true, contagens, saidas };
    },
    // como a contagem: os XMLs de exemplo já estão "baixados" (as tabelas de verificação aparecem sem pedir)
    notas(codigo, competencia) {
      const k = codigo + '_' + competencia;
      // o produtor rural (o LCDPR) começa sem nada baixado: o "Puxar do SIEG" pede e traz as notas dele
      if (lcdpr.temLcdpr(Number(codigo))) return { carregadas: true, dados: notasBaixadas.get(k) || null };
      if (!notasBaixadas.has(k)) notasBaixadas.set(k, { codigo, competencia, em: agora(), pasta: 'Claudio Secretario/' + competencia + '/EMPRESA ' + codigo, arquivos: 4, novos: 4, ...xmlsDeExemplo(competencia), ibsCbs: ibsCbsDeExemplo(competencia) });
      return { carregadas: true, dados: notasBaixadas.get(k)! };
    },
    async enviarXmlsDoCliente(codigo, competencia, xmls) {
      const k = codigo + '_' + competencia;
      const em = agora();
      const id = 'exemplo-cliente-' + em;
      const passo = (ms: number, fase: NonNullable<PedidoSieg['fase']>, pct: number, andamento: string, novos = 0) => setTimeout(() => {
        pedidos.set('xmlsCliente|' + k, { id, status: 'processando', andamento, erro: '', em, fase, pct, numeros: { xmls: xmls.length + 4, novos, jaSalvos: 4, doDrive: 4, doCliente: xmls.length, deOutros: 0 } });
        mudou();
      }, ms);
      pedidos.set('xmlsCliente|' + k, { id, status: 'pendente', andamento: '', erro: '', em });
      mudou();
      passo(500, 'baixando', 30, 'Lendo os XMLs que o cliente enviou');
      passo(1200, 'nads', 82, 'Lendo as notas no nads');
      passo(1800, 'drive', 92, 'Salvando no Drive', Math.ceil(xmls.length / 2));
      setTimeout(() => {
        pedidos.set('xmlsCliente|' + k, { id, status: 'concluido', andamento: '', erro: '', em, fase: 'pronto', pct: 100,
          numeros: { xmls: xmls.length + 4, novos: xmls.length, jaSalvos: 4, doDrive: 4, doCliente: xmls.length, deOutros: 0 },
          resultado: { arquivos: xmls.length + 4, novos: xmls.length, pasta: 'Claudio Secretario/' + competencia + '/EMPRESA ' + codigo, emitidas: 3, recebidas: 1 } });
        mudou();
      }, 2600);
    },
    async pedirZipFaltam(codigo, competencia, chaves) {
      const k = codigo + '_' + competencia;
      const em = agora();
      const id = 'exemplo-faltam-' + em;
      pedidos.set('zipFaltam|' + k, { id, status: 'pendente', andamento: '', erro: '', em });
      mudou();
      setTimeout(() => {
        pedidos.set('zipFaltam|' + k, { id, status: 'concluido', andamento: '', erro: '', em, pct: 100, fase: 'pronto',
          zip: { nome: 'Faltam no Alterdata ' + competencia + ' - ' + codigo + '.zip', partes: ['exemplo'], bytes: 22 } });
        mudou();
      }, 1200 + chaves.length * 10);
    },
    // nos exemplos o .zip vem vazio (um zip sem arquivos)
    baixarZip: async () => new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    async pedirXmls(codigo, competencia, notas) {
      const k = codigo + '_' + competencia;
      const em = agora();
      // o .zip entra junto com o "Lendo as notas" (o robô entrega antes), e o pedido novo tem outro id (baixa de novo)
      const id = 'exemplo-' + em;
      const zip = { nome: 'SIEG ' + competencia + ' - EMPRESA ' + codigo + '.zip', partes: ['exemplo'], bytes: 22 };
      const so = notas === 'tomados' ? { notas } : {};
      // como o robô: a porcentagem, a fase e os números, de segundo em segundo (60 do Drive, 44 novos)
      type Fase = NonNullable<PedidoSieg['fase']>;
      const passo = (ms: number, fase: Fase, pct: number, andamento: string, numeros = { xmls: 0, novos: 0, jaSalvos: 0, doDrive: 0 }) => setTimeout(() => {
        pedidos.set('xmls|' + k, { id, ...so, status: 'processando', andamento, erro: '', em, fase, pct, numeros, ...(pct >= 80 ? { zip } : {}) });
        mudou();
      }, ms);
      pedidos.set('xmls|' + k, { id, ...so, status: 'pendente', andamento: '', erro: '', em });
      mudou();
      passo(500, 'baixando', 3, 'Conferindo o que já está no Drive');
      passo(1200, 'baixando', 12, 'Já no Drive: 60 XMLs · baixando NF-e', { xmls: 0, novos: 0, jaSalvos: 0, doDrive: 60 });
      for (let i = 1; i <= 5; i++) passo(1200 + i * 450, 'baixando', 12 + i * 11, 'Baixando NF-e do portal', { xmls: 0, novos: 0, jaSalvos: 0, doDrive: 60 });
      passo(3800, 'entregando', 76, 'Entregando o .zip (parte 1 de 1)', { xmls: 104, novos: 0, jaSalvos: 0, doDrive: 60 });
      passo(4300, 'nads', 82, 'Lendo as notas no nads', { xmls: 104, novos: 0, jaSalvos: 0, doDrive: 60 });
      for (let i = 1; i <= 4; i++) passo(4600 + i * 300, 'drive', 84 + i * 3, 'Salvando no Drive (' + i * 11 + ' de 44)', { xmls: 104, novos: i * 11, jaSalvos: 60, doDrive: 60 });
      setTimeout(() => {
        const pasta = 'Claudio Secretario/' + competencia + '/EMPRESA ' + codigo;
        notasBaixadas.set(k, { codigo, competencia, em: agora(), pasta, arquivos: 104, novos: 104, ...(lcdpr.temLcdpr(Number(codigo)) ? xmlsDoProdutorDeExemplo(competencia) : xmlsDeExemplo(competencia)) });
        pedidos.set('xmls|' + k, { id, ...so, status: 'concluido', andamento: '', erro: '', em, zip, fase: 'pronto', pct: 100, numeros: { xmls: 104, novos: 44, jaSalvos: 60, doDrive: 60 }, resultado: { arquivos: 104, novos: 44, jaSalvos: 60, pasta, zip: zip.nome, emitidas: 62, recebidas: 38 } });
        mudou();
      }, 6200);
      return id;
    },
    pedido: (codigo, competencia, tipo = 'saidas') => pedidos.get(tipo + '|' + codigo + '_' + competencia) || null,
    async pedirContagem(codigo, competencia) {
      const k = codigo + '_' + competencia;
      const em = agora();
      pedidos.set('contagem|' + k, { status: 'pendente', andamento: '', erro: '', em });
      mudou();
      setTimeout(() => { pedidos.set('contagem|' + k, { status: 'processando', andamento: 'emitidas', erro: '', em }); mudou(); }, 700);
      setTimeout(() => { pedidos.set('contagem|' + k, { status: 'processando', andamento: 'recebidas', erro: '', em }); mudou(); }, 1600);
      setTimeout(() => {
        contadasAgora.set(k, { codigo, competencia, em: agora(), emitidas: { NFe: 220, NFCe: 0, NFSe: 3, CTe: 0, CFe: 0 }, recebidas: { NFe: 90, NFCe: 0, NFSe: 5, CTe: 12, CFe: 0 } });
        pedidos.set('contagem|' + k, { status: 'concluido', andamento: '', erro: '', em });
        mudou();
      }, 2600);
    },
    situacao: (codigo, competencia) => situacoes.get(codigo + '_' + competencia) || null,
    async pedirSituacao(codigo, competencia) {
      // nos exemplos: finge a consulta (3 cupons; um cancelado na SEFAZ que no SIEG estava autorizado)
      const k = codigo + '_' + competencia;
      situacoes.set(k, { status: 'processando', erro: '', em: agora(), feitas: 0, total: 3, resultado: null });
      mudou();
      setTimeout(() => {
        situacoes.set(k, { status: 'concluido', erro: '', em: agora(), feitas: 3, total: 3, resultado: {
          contagem: { autorizada: 2, cancelada: 1, denegada: 0, 'nao-encontrada': 0, erro: 0, 'outro-estado': 0 },
          divergentes: [{ chave: '31251011222333000181650010000040121000040125', tipo: 'NFC-e', numero: '4012', serie: '1', valor: 38.9, sieg: 'autorizada', sefaz: 'cancelada', cStat: '101', motivo: 'Cancelamento de NF-e homologado (TESTE)' }],
          maisDivergentes: 0,
        } });
        mudou();
      }, 2200);
    },
    async pedirSaidas(codigo, competencia) {
      const k = codigo + '_' + competencia;
      pedidos.set('saidas|' + k, { status: 'processando', andamento: 'NF-e: 50 notas', erro: '', em: agora() });
      mudou();
      setTimeout(() => {
        const numeros = Array.from({ length: 60 }, (_, i) => 1001 + i).filter(n => n !== 1017 && n !== 1042);
        saidas.set(k, { codigo, competencia, em: agora(), series: [{ modelo: '55', serie: '1', numeros, canceladas: [1033], valor: 184250.4 }] });
        pedidos.set('saidas|' + k, { status: 'concluido', andamento: '', erro: '', em: agora() });
        mudou();
      }, 2000);
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
