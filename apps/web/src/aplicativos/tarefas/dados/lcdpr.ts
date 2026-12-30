// O Importador LCDPR dentro da empresa (16/10/2026: "quero integrar no app o importador lcpr e o entregas, só que preciso
// que fique tudo no visual igual para não destoar do app"; "coloque o lcdpr como parte da empresa 62 de carlos lucas
// apenas"): as regras e os cadastros ficam no MESMO documento da página antiga do Entregas (lcdpr/config), que continua
// funcionando junto. Os lançamentos importados ficam mês a mês (11/11/2026) em lcdprEmpresas/{empresa}/meses/{AAAA-MM}, e a
// conta de pagamento lembrada de cada fornecedor em lcdprEmpresas/{empresa}; os históricos e as contas do movimento do
// Alterdata em lcdprEmpresas/{empresa}/cadastros/alterdata.
// Interface + a versão de exemplo; a do banco é lcdpr.firestore.ts.
import { lcdpr } from '@nads/core';

export interface ConfigDoLcdpr {
  carregada: boolean;
  config: lcdpr.ConfigLcdpr;
  /** o documento ainda não existe no banco: valem os padrões (a primeira mudança grava tudo) */
  semDocumento: boolean;
  /** por que não deu para ler (ex.: a regra do banco não deixa) */
  erro: string;
}

/** Um rascunho de lançamento à mão (lcdprEmpresas/{empresa}/rascunhos/{id}): fica salvo enquanto a pessoa escreve; sai dali quando for gravado no mês ou descartado. */
export interface RascunhoSalvo { id: string; rascunho: lcdpr.RascunhoDoLancamento; atualizadoEm: string; atualizadoPor: string }
/** Os rascunhos da empresa, ao vivo (11/12/2026). */
export interface RascunhosNoBanco { carregados: boolean; itens: RascunhoSalvo[] }

/** Um mês do LCDPR (lcdprEmpresas/{empresa}/meses/{AAAA-MM}), ao vivo. */
export interface MesNoBanco {
  /** o mês chegou do banco (o erro não marca: o mês que não abriu não é um mês vazio) */
  carregado: boolean;
  mes: lcdpr.MesDoLcdpr;
  /** a mudança ainda não foi para o banco (as mudanças seguidas vão juntas, de segundo em segundo) */
  salvando: boolean;
  erro: string;
}

/** Os históricos e as contas aprendidos do movimento do Alterdata (lcdprEmpresas/{empresa}/cadastros/alterdata), ao vivo. */
export interface CadastrosNoBanco { carregados: boolean; cadastros: lcdpr.CadastrosDoAlterdata }

/** A conta de pagamento lembrada de cada fornecedor da empresa (lcdprEmpresas/{empresa}), ao vivo. */
export interface ContasNoBanco { carregadas: boolean; contas: lcdpr.ContasDosFornecedores }

/** O LCDPR que foi para o Alterdata, ano a ano, que o robô tira do backup (lcdprEmpresas/{empresa}/alterdata/{AAAA}; 03/12/2026). */
export interface AlterdataNoBanco { carregado: boolean; anos: lcdpr.AnoDoAlterdata[]; erro: string }

export interface FolhaNoBanco { carregada: boolean; itens: lcdpr.ItemDaFolha[] }
export const FOLHA_JA_LANCADA = 'Esse já foi lançado agora há pouco.';

/** o documento ainda não chegou do banco: gravar por cima apagaria o que está lá (30/12/2026) */
export const MES_NAO_CHEGOU = 'O mês ainda não chegou do banco. Nada foi salvo. Tente de novo em um instante.';
export const CONTAS_NAO_CHEGARAM = 'As contas dos fornecedores ainda não chegaram do banco. O lançamento continua valendo.';
export const REGRAS_NAO_CHEGARAM = 'As regras do LCDPR ainda não chegaram do banco. Nada foi salvo.';
/** sem resposta do servidor, e este computador não tem o documento guardado: não dá para saber se ele existe */
export const SEM_CONEXAO = 'Sem conexão com o banco. O nads tenta de novo sozinho.';

/** a nota não está mais onde estava (outra pessoa mexeu) */
export const NOTA_SUMIU = 'Essa nota mudou de lugar agora há pouco. Procure de novo.';

/** a página ficou esperando e o Claude do PC não pegou */
export const SEM_O_PC = 'O Claude do PC do escritório não respondeu. Confira se o PC está ligado com o robô (claude-do-pc).';

export interface RepoLcdpr {
  readonly exemplos: boolean;
  /** as regras e os cadastros, ao vivo (pedir já começa a ouvir) */
  config(): ConfigDoLcdpr;
  /** grava o documento inteiro (como a página antiga faz) */
  salvar(c: lcdpr.ConfigLcdpr): Promise<void>;
  /** o mês da empresa (11/11/2026: o controle mês a mês), ao vivo */
  mes(empresa: number, competencia: string): MesNoBanco;
  /** grava o mês (a tela já mostra na hora; o banco recebe a última versão de segundo em segundo). O erro chega em aoFalhar. */
  salvarMes(m: lcdpr.MesDoLcdpr, aoFalhar: (msg: string) => void): void;
  /**
   * Marca o dia e o banco em que a nota foi paga (07/12/2026); paga em outro mês, ela vai para ele. Os dois meses são
   * gravados de uma vez (ou nenhum). Devolve o lançamento como ficou (o id muda com o mês).
   */
  pagar(empresa: number, id: number, p: lcdpr.PagamentoDaNota): Promise<lcdpr.Lancamento>;
  /** a conta lembrada de cada fornecedor */
  contas(empresa: number): ContasNoBanco;
  salvarContas(empresa: number, contas: lcdpr.ContasDosFornecedores): Promise<void>;
  /** os históricos e as contas do Alterdata (11/11/2026) */
  cadastros(empresa: number): CadastrosNoBanco;
  salvarCadastros(empresa: number, c: lcdpr.CadastrosDoAlterdata): Promise<void>;
  /** os anos do LCDPR transmitido (do backup do Alterdata), ao vivo; só leitura: quem grava é o robô */
  alterdata(empresa: number): AlterdataNoBanco;
  /** a folha e as guias do DP para marcar (lcdprEmpresas/{empresa}/folha/{AAAA}), ao vivo; quem grava é o robô */
  folha(empresa: number): FolhaNoBanco;
  /** os rascunhos de lançamento à mão da empresa, ao vivo (fora do mês: não entram em total nem na planilha até gravar) */
  rascunhos(empresa: number): RascunhosNoBanco;
  /** grava o rascunho (a janela manda a cada mudança, com um intervalo curto) */
  salvarRascunho(empresa: number, id: string, r: lcdpr.RascunhoDoLancamento): Promise<void>;
  /** tira o rascunho (gravado no mês ou descartado) */
  excluirRascunho(empresa: number, id: string): Promise<void>;
  /** cria o lançamento de um item do DP no mês em que foi pago (numa transação: não repete) */
  lancarFolha(empresa: number, l: Omit<lcdpr.Lancamento, 'id'>): Promise<lcdpr.Lancamento>;
  /**
   * O que está escrito à mão na página digitalizada (10/12/2026: o OCR do navegador não lê letra de caneta): a imagem vai
   * para o Claude do PC do escritório (lcdprEmpresas/{empresa}/leiturasAMao; robo/lcdpr-anotacoes-claude.js) e volta a
   * resposta dele (o JSON em texto; core: lcdpr.anotacaoDaResposta). Erro: o PC não respondeu ou não leu.
   */
  lerAMao(empresa: number, p: { imagem: Blob; arquivo: string; pagina: number }): Promise<string>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

/**
 * O LCDPR do Alterdata nos exemplos: o ano passado e este, mês a mês, com os fornecedores das notas de exemplo do SIEG
 * (dados/sieg.ts). Para a conferência mostrar cada caso: o diesel e o adubo na mesma conta que o NCM dá; a lâmina de arado
 * na 875 (o NCM manda para a 784); a loja de elétrica sempre na 812 (no nads fica em REVISAR); a segunda nota do posto
 * não foi lançada; a energia elétrica só existe no Alterdata; o frete na 805.
 */
export function anosDoAlterdataDeExemplo(hoje = new Date()): lcdpr.AnoDoAlterdata[] {
  const ate = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
  const meses = lcdpr.mesesAte(ate, 12 + hoje.getMonth() + 1);
  const posto = '11222333000181', coop = '22333444000172', loja = '33444555000163', frete = '55666777000145';
  const l = (mes: string, dia: number, conta: string, contaNome: string, valor: number, documento: string, cnpj: string, historico: string): lcdpr.LancamentoDoAlterdata =>
    ({ data: mes + '-' + String(dia).padStart(2, '0'), conta, contaNome, contrapartida: '35', contrapartidaNome: 'Caixa', valor, historico, documento, imovel: '001', tipoLanc: '2', tipoDoc: '1', cnpj });
  const porAno = new Map<string, lcdpr.LancamentoDoAlterdata[]>();
  for (const mes of meses) {
    const lista = [
      l(mes, 3, '924', 'Combustiveis e Lubrificantes', 1850.4, 'T4101', posto, 'Pela compra de combustíveis/lubrificantes conf. nota fiscal T4101 - POSTO DO TREVO (TESTE)'),
      l(mes, 8, '722', 'Adubos, Fertilizantes, Defensivos', 12400, 'T880', coop, 'Pela compra de adubos, defensivos e fertilizantes conf. nota fiscal T880 - COOPERATIVA AGRO (TESTE)'),
      l(mes, 22, '875', 'Maquinas Equip. Conservacao e Reparos', 3150.75, '', coop, 'Pelo serviço/aquisiçao de peças conf nota fiscal nº T881 COOPERATIVA AGRO (TESTE)'),
      l(mes, 10, '812', 'Uso e Consumo', 486.2, 'T55', loja, 'Pela compra de materiais para uso e consumo conforme nota fiscal T55 - LOJA DE ELETRICA (TESTE)'),
      l(mes, 25, '812', 'Uso e Consumo', 129.9, 'T56', loja, 'Pela compra de materiais para uso e consumo conforme nota fiscal T56 - LOJA DE ELETRICA (TESTE)'),
      l(mes, 2, '966', 'Energia Eletrica', 52.91, '', '', 'Pagamento de Energia Elétrica ref. ' + mes.slice(5) + mes.slice(0, 4)),
      l(mes, 8, '805', 'Fretes e Carretos', 640, 'T310', frete, 'Pelo valor de fretes s/ CTe nº T310 - TRANSPORTES DO CAMPO (TESTE)'),
    ];
    const ano = mes.slice(0, 4);
    porAno.set(ano, [...(porAno.get(ano) || []), ...lista]);
  }
  return [...porAno].map(([ano, lancamentos]) => ({ ano, origem: 'backup de exemplo', geradoEm: hoje.toISOString(), quantos: lancamentos.length, total: lancamentos.reduce((t, x) => t + x.valor, 0), lancamentos }));
}

function folhaDeExemplo(hoje = new Date()): lcdpr.ItemDaFolha[] {
  const [atual, passado, antes] = lcdpr.mesesAte(hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0'), 3);
  const i = (tipo: lcdpr.TipoDaFolha, imovel: string, competencia: string, data: string, valor: number, conferir = false): lcdpr.ItemDaFolha =>
    ({ id: tipo + '-' + imovel + '-' + competencia, tipo, imovel, competencia, data, valor, ...(conferir ? { conferir } : {}) });
  return [
    i('folha', '001', antes, passado + '-05', 18250), i('folha', '002', antes, passado + '-05', 7410), i('folha', '001', passado, atual + '-01', 18500), i('folha', '002', passado, atual + '-01', 7300),
    i('ferias', '001', passado, passado + '-12', 2933.33), i('rescisao', '003', passado, passado + '-22', 4120.5),
    i('fgts', '001', antes, lcdpr.vencimentoDaGuia(antes), 2890.4), i('fgts', '001', passado, lcdpr.vencimentoDaGuia(passado), 3015.77, true),
  ];
}

/** Nos exemplos: os padrões da página antiga, com um CPF de produtor fictício; nada vai para o banco. */
export function criarLcdprMemoria(): RepoLcdpr {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const inicial = lcdpr.configPadrao();
  inicial.config.cpfProdutor = '52998224725';
  let estado: ConfigDoLcdpr = { carregada: true, config: inicial, semDocumento: false, erro: '' };
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const meses = new Map<string, MesNoBanco>();
  const contas = new Map<number, ContasNoBanco>();
  const cadastros = new Map<number, CadastrosNoBanco>();
  const alterdata = new Map<number, AlterdataNoBanco>();
  const folhas = new Map<number, FolhaNoBanco>();
  const rascunhosDe = new Map<number, RascunhosNoBanco>();
  const rascunhosDaEmpresa = (empresa: number): RascunhosNoBanco => {
    if (!rascunhosDe.has(empresa)) rascunhosDe.set(empresa, { carregados: true, itens: [] });
    return rascunhosDe.get(empresa)!;
  };
  return {
    exemplos: true,
    cadastros(empresa) {
      if (!cadastros.has(empresa)) cadastros.set(empresa, { carregados: true, cadastros: lcdpr.cadastrosVazios() });
      return cadastros.get(empresa)!;
    },
    async salvarCadastros(empresa, c) { cadastros.set(empresa, { carregados: true, cadastros: c }); mudou(); },
    // nos exemplos, só a empresa com LCDPR tem o que veio do backup
    alterdata(empresa) {
      if (!alterdata.has(empresa)) alterdata.set(empresa, { carregado: true, anos: lcdpr.temLcdpr(empresa) ? anosDoAlterdataDeExemplo() : [], erro: '' });
      return alterdata.get(empresa)!;
    },
    config: () => estado,
    async salvar(c) { estado = { ...estado, config: c }; mudou(); },
    // nos exemplos, o mês começa vazio (o "Puxar do SIEG" traz as notas de exemplo) e fica só na memória
    mes(empresa, competencia) {
      const k = empresa + '_' + competencia;
      if (!meses.has(k)) meses.set(k, { carregado: true, mes: lcdpr.mesVazio(empresa, competencia), salvando: false, erro: '' });
      return meses.get(k)!;
    },
    salvarMes(m) { meses.set(m.empresa + '_' + m.competencia, { carregado: true, mes: m, salvando: false, erro: '' }); mudou(); },
    // nos exemplos: a folha de duas fazendas, as férias, uma rescisão e o FGTS dos dois últimos meses
    folha(empresa) {
      if (!folhas.has(empresa)) folhas.set(empresa, { carregada: true, itens: lcdpr.temLcdpr(empresa) ? folhaDeExemplo() : [] });
      return folhas.get(empresa)!;
    },
    async lancarFolha(empresa, l) {
      const r = lcdpr.juntarFolha(this.mes(empresa, l.data.slice(0, 7)).mes, l);
      if (!r) throw new Error(FOLHA_JA_LANCADA);
      this.salvarMes(r.mes, () => undefined);
      return r.lancamento;
    },
    async pagar(empresa, id, p) {
      const [de, para] = [lcdpr.mesDoId(id), p.data.slice(0, 7)].map(c => this.mes(empresa, c).mes);
      const r = lcdpr.marcarPagamento(de, para, id, p);
      if (!r) throw new Error(NOTA_SUMIU);
      this.salvarMes(r.origem, () => undefined);
      this.salvarMes(r.destino, () => undefined);
      return r.lancamento;
    },
    contas(empresa) {
      if (!contas.has(empresa)) contas.set(empresa, { carregadas: true, contas: {} });
      return contas.get(empresa)!;
    },
    async salvarContas(empresa, c) { contas.set(empresa, { carregadas: true, contas: c }); mudou(); },
    // nos exemplos, nada vai para o PC: a página volta sem anotação
    async lerAMao() { return '{"anotacao": null, "banco": null, "dia": null}'; },
    rascunhos: rascunhosDaEmpresa,
    async salvarRascunho(empresa, id, rascunho) {
      const a = rascunhosDaEmpresa(empresa);
      rascunhosDe.set(empresa, { carregados: true, itens: [...a.itens.filter(x => x.id !== id), { id, rascunho: JSON.parse(JSON.stringify(rascunho)), atualizadoEm: new Date().toISOString(), atualizadoPor: 'exemplo' }] });
      mudou();
    },
    async excluirRascunho(empresa, id) {
      const a = rascunhosDaEmpresa(empresa);
      rascunhosDe.set(empresa, { carregados: true, itens: a.itens.filter(x => x.id !== id) });
      mudou();
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
