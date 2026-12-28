// O Registro do Lançatudo: as linhas do extrato do banco no mês, cada uma com a contrapartida. Ordem de quem manda na
// conta: a pessoa (na linha) > a regra > a conta aprendida do favorecido > a sugestão pelo razão já importado (esta só
// sugere: a linha fica "sugerida" até a pessoa confirmar). O que já está no razão do mês (importado no Extrator) fica
// marcado e fora da exportação: já foi lançado no Alterdata.
import { casarComprovantes, textoParaAprender, textoParaAsRegras, type ComprovanteDoLancatudo } from './comprovantes';
import type { ContaDoPlano } from '../../empresas/cadastro/tipos';
import { bancoDoArquivo } from '../../extratudo/extrator/regras/bancos';
import { conferir } from '../../extratudo/extrator/regras/conferencia';
import { pontaSemOExtratoDoMes } from '../../extratudo/extrator/regras/situacaoDoBanco';
import { sugestoesPorPendente } from '../../extratudo/extrator/regras/lancamentosParaOSistema';
import type { EmpresaExtrator, Lancamento, LancamentoDoArquivo } from '../../extratudo/extrator/tipos';
import { normalizarTexto } from '../../formatos';
import type { ConfigDoLancatudo, DecisaoDaLinha, LinhaDoRegistro, OrigemDaConta, RegraDoLancatudo, SituacaoDaLinha, TotaisDoRegistro } from '../tipos';
import { idDaChave } from './documento';
import { problemaDasPartidas } from './partidas';
import { chaveLembrada, contarLinhasDasRegras, ehDaAplicacaoAutomatica, historicoLimpo, historicoPelaRegra, regraDaLinha, semOPagador } from './motor';

/**
 * A contagem das regras não depende das decisões: o Registro é refeito a cada conta escolhida e contar de novo custava meio
 * segundo nas empresas grandes (17/12/2026). Guarda a última (as mesmas regras, o mesmo banco, os mesmos textos e valores).
 */
let ultimaContagem: { regras: readonly RegraDoLancatudo[]; chave: string; vezes: Map<string, number> } | null = null;
function vezesGuardadas(regras: readonly RegraDoLancatudo[], linhas: { textos: string[]; valor: number }[], banco: string): Map<string, number> {
  const chave = banco + '\u0001' + linhas.map(l => l.valor + '\u0002' + l.textos.join('\u0002')).join('\u0001');
  if (ultimaContagem && ultimaContagem.regras === regras && ultimaContagem.chave === chave) return ultimaContagem.vezes;
  const vezes = contarLinhasDasRegras(regras, linhas, banco);
  ultimaContagem = { regras, chave, vezes };
  return vezes;
}

/** O que o Extrator tem de um banco para o mês. */
export interface DadosDoBanco {
  /** as linhas do extrato no mês, na ordem do arquivo */
  extrato: Lancamento[];
  /** o razão da conta no mês (vazio = ainda não importado) */
  razaoDoMes: Lancamento[];
  /** o razão da conta em todos os meses com contrapartida: os modelos da sugestão */
  modelos: Lancamento[];
  /** o razão veio com os sinais trocados (o do Alterdata vem sempre: crédito positivo) */
  razaoInvertido: boolean;
  /** o razão do mês veio do robô (o do Alterdata): os sinais são trocados mesmo sem nenhuma contrapartida (28/12/2026) */
  razaoDoRobo?: boolean;
  /** o extrato do mês é só a ponta de um PDF de outro mês, até este dia: falta o do mês (17/12/2026) */
  ponta?: string;
}

const doLado = (e: EmpresaExtrator, banco: string, primeiro: string, lado: 'banco' | 'sistema') =>
  e.arquivos.filter(a => a.lado === lado && bancoDoArquivo(a, primeiro) === banco);

const comId = (l: readonly Lancamento[], prefixo: string): LancamentoDoArquivo[] =>
  l.map((x, i) => ({ ...x, id: prefixo + i, idArquivo: prefixo, lado: prefixo === 'b' ? 'banco' : 'sistema' }));

/** O extrato e o razão de um banco da empresa no mês ('aaaa-mm'), como o Extrator guardou. */
export function dadosDoBanco(e: EmpresaExtrator, banco: string, primeiro: string, competencia: string): DadosDoBanco {
  const extratos = doLado(e, banco, primeiro, 'banco');
  const razoes = doLado(e, banco, primeiro, 'sistema');
  const extrato = extratos.flatMap(a => a.lancamentos.filter(l => l.data.startsWith(competencia)));
  const razaoDoMes = razoes.flatMap(a => a.lancamentos.filter(l => l.data.startsWith(competencia)));
  const modelos = razoes.flatMap(a => a.lancamentos.filter(l => !!l.conta));
  // o sentido do razão pela conferência do último mês que tem os dois lados (o do Alterdata, sem mês para comparar, inverte)
  let razaoInvertido = modelos.length > 0;
  const mesesDoRazao = [...new Set(razoes.flatMap(a => a.lancamentos.map(l => l.data.slice(0, 7))))].sort().reverse();
  for (const mes of mesesDoRazao) {
    const b = extratos.flatMap(a => a.lancamentos.filter(l => l.data.startsWith(mes)));
    if (!b.length) continue;
    const s = razoes.flatMap(a => a.lancamentos.filter(l => l.data.startsWith(mes)));
    razaoInvertido = conferir(comId(b, 'b'), comId(s, 's')).sistemaInvertido;
    break;
  }
  // o "10-2026.pdf" com os primeiros dias de novembro: o Registro de novembro sairia só com eles, calado (17/12/2026)
  const ponta = pontaSemOExtratoDoMes(e, banco, primeiro, competencia);
  return { extrato, razaoDoMes, modelos, razaoInvertido, ...(ponta ? { ponta } : {}) };
}

/** Os meses ('aaaa-mm') com extrato do banco no Extrator, o mais novo primeiro (para a tela oferecer quando o mês escolhido não tem). */
export function mesesComExtrato(e: EmpresaExtrator, banco: string, primeiro: string): string[] {
  const meses = new Set<string>();
  for (const a of doLado(e, banco, primeiro, 'banco')) for (const l of a.lancamentos) meses.add(l.data.slice(0, 7));
  return [...meses].sort().reverse();
}

/**
 * A chave de cada linha: o dia, o valor, o histórico (sem acento, sem caixa) e a ocorrência (a 2ª tarifa igual no mesmo
 * dia é outra linha), num resumo curto (vira nome de campo no banco). Sobrevive à releitura do extrato, que troca os
 * arquivos e as posições.
 */
export function chavesDasLinhas(l: readonly Lancamento[]): string[] {
  const vistas = new Map<string, number>();
  return l.map(x => {
    const base = x.data + '|' + x.valor + '|' + normalizarTexto(x.historico).slice(0, 80);
    const n = (vistas.get(base) || 0) + 1;
    vistas.set(base, n);
    return idDaChave(base) + '-' + n;
  });
}

export interface EntradaDoRegistro {
  dados: DadosDoBanco;
  banco: string;
  /** o código contábil da conta do banco (Cadastro › Contas bancárias) */
  contaDoBanco: string;
  config: ConfigDoLancatudo;
  /** as decisões do mês neste banco, pela chave da linha */
  decisoes: Readonly<Record<string, DecisaoDaLinha>>;
  /** o plano de contas da empresa (sem plano, qualquer código vale) */
  plano: readonly ContaDoPlano[] | null;
  /** os comprovantes do banco no mês (18/11/2026): casam com as linhas e ajudam a achar a conta */
  comprovantes?: readonly ComprovanteDoLancatudo[];
  /** o número da conta bancária no Cadastro (18/12/2026): o comprovante de outra conta do mesmo banco não casa (casarComprovantes) */
  contaDoExtrato?: string;
  /** o CNPJ da própria empresa (17/12/2026): no histórico, nunca é o favorecido da chave aprendida */
  cnpjDaEmpresa?: string;
  /**
   * a razão social da própria empresa (17/12/2026, 292-S2): a regra de favorecido com o nome dela perde das outras, e o nome
   * dela sai do texto das regras mesmo sem o "Transferência Pix" na frente. Sem ela, só o CNPJ serve de âncora.
   */
  razaoDaEmpresa?: string;
}

/** O que está errado na conta, pelo plano (null = nada). */
export function problemaDaConta(conta: string, plano: readonly ContaDoPlano[] | null, porCodigo?: ReadonlyMap<string, ContaDoPlano>): string | null {
  if (!plano?.length) return null;
  const c = (porCodigo || new Map(plano.map(x => [x.codigo, x]))).get(conta);
  if (!c) return 'A conta ' + conta + ' não está no plano de contas';
  if (c.sintetica) return 'A conta ' + conta + ' é de título (sintética): não recebe lançamento';
  return null;
}

/** As linhas do Registro do banco no mês. */
export function montarRegistro(p: EntradaDoRegistro): LinhaDoRegistro[] {
  const { dados, config, decisoes, plano } = p;
  const porCodigo = new Map((plano || []).map(c => [c.codigo, c]));
  const propria = { cnpj: p.cnpjDaEmpresa, razaoSocial: p.razaoDaEmpresa };
  const chaves = chavesDasLinhas(dados.extrato);
  // na linha paga em lote (casados.lotes, 17/12/2026) o `comp` fica vazio: as regras e o que o nads aprende olham só o banco
  const casados = casarComprovantes(dados.extrato.map((l, i) => ({ chave: chaves[i], data: l.data, valor: l.valor, historico: l.historico })), p.comprovantes || [], p.contaDoExtrato);

  // o que já está no razão do mês: o mesmo valor no mesmo dia (o "ok" da conferência); a contrapartida que o razão tem (a
  // coluna Contrapartida do razão da conciliação do Alterdata) é a conta da linha
  // (null = conferida pelo total do dia ou pelo lote: está no razão, repartida em vários lançamentos)
  const noRazao = new Map<number, Lancamento | null>();
  if (dados.razaoDoMes.length) {
    const conf = conferir(comId(dados.extrato, 'b'), comId(dados.razaoDoMes, 's'), 3, !!dados.razaoDoRobo);
    // o crédito da cobrança que o razão tem cliente a cliente não tem um par só: ficava como conciliado e saía de novo na
    // exportação (28/12/2026)
    for (const l of conf.linhas) if (l.situacao === 'ok' && l.extrato) noRazao.set(Number(l.extrato.id.slice(1)), l.sistema ? dados.razaoDoMes[Number(l.sistema.id.slice(1))] : null);
  }

  // a sugestão pelo razão só para as que ficaram sem conta (a conta é calculada antes)
  type Escolha = { conta: string | null; nome: string; origem: OrigemDaConta | null; regra?: string; lembrada?: string; historico: string; codHistorico: string };
  // sem o bloco do pagador (a própria empresa) no texto das regras, e a regra da própria empresa abaixo das outras (292-S2,
  // 17/12/2026); com comprovante, as regras olham também o nome e o CPF/CNPJ dele
  const textos = dados.extrato.map((l, i) => {
    const base = semOPagador(l.historico, p.cnpjDaEmpresa, p.razaoDaEmpresa);
    const comp = casados.get(chaves[i]);
    return { base, comComp: comp ? textoParaAsRegras(base, comp) : null };
  });
  // quantas linhas do mês cada regra casa: entre as que casam a mesma linha, vence a mais específica (17/12/2026)
  const vezes = vezesGuardadas(config.regras, dados.extrato.map((l, i) => ({ valor: l.valor, textos: textos[i].comComp ? [textos[i].base, textos[i].comComp!] : [textos[i].base] })), p.banco);
  const semAplicacao = config.regras.filter(x => !ehDaAplicacaoAutomatica(x));
  const escolhas: Escolha[] = dados.extrato.map((l, i) => {
    const d = decisoes[chaves[i]];
    const historicoDoBanco = historicoLimpo(l.historico);
    const comp = casados.get(chaves[i]);
    // as regras olham também o nome e o CPF/CNPJ do comprovante; o histórico do lançamento continua o do banco. A da
    // aplicação automática olha só o histórico do banco: "APLIC SERVICOS LTDA" no comprovante não é aplicação (17/12/2026)
    const lr = { ...l, historico: textos[i].base };
    const r = (textos[i].comComp ? regraDaLinha(semAplicacao, { ...lr, historico: textos[i].comComp! }, p.banco, propria, vezes) : null)
      || regraDaLinha(config.regras, lr, p.banco, propria, vezes);
    // a pessoa trocou (ou tirou) a conta da regra: o histórico e o código do histórico da regra não valem mais, volta o do
    // banco (17/12/2026: o IOF corrigido saía com "Aplicação financeira"); com a mesma conta da regra, continuam
    const rh = d && d.conta !== undefined && d.conta !== r?.conta ? null : r;
    const historicoBase = rh ? historicoPelaRegra(rh, l.historico) : historicoDoBanco;
    const historico = d?.historico?.trim() || historicoBase;
    const codHistorico = d?.codHistorico !== undefined ? d.codHistorico : rh?.codHistorico || '';
    if (d && d.conta !== undefined) return { conta: d.conta || null, nome: '', origem: d.conta ? 'pessoa' : null, historico, codHistorico };
    if (r) return { conta: r.conta, nome: '', origem: 'regra', regra: r.id, historico, codHistorico };
    const k = chaveLembrada(textoParaAprender(l.historico, comp), l.valor, p.cnpjDaEmpresa);
    // com o CPF/CNPJ no comprovante, a chave é a dele: cair no histórico do banco ("PIX EMITIDO OUTRA IF", o mesmo para
    // qualquer fornecedor) dava a conta de outro (17/12/2026); sem o documento, o histórico do banco continua valendo
    const k0 = comp && !comp.documento ? chaveLembrada(l.historico, l.valor, p.cnpjDaEmpresa) : null;
    // a chave que achou fica na linha (18/12/2026): é por ela que se contam as vezes para a conta aprendida virar regra
    const chaveL = k && config.lembradas[k] ? k : k0 && config.lembradas[k0] ? k0 : null;
    if (chaveL) return { conta: config.lembradas[chaveL].conta, nome: '', origem: 'lembrada', lembrada: chaveL, historico, codHistorico };
    return { conta: null, nome: '', origem: null, historico, codHistorico };
  });

  // a conta do razão do mês vale para a linha que já está nele (o que o Alterdata já tem lançado)
  for (const [i, doRazao] of noRazao) {
    if (doRazao?.conta && doRazao.conta !== p.contaDoBanco) escolhas[i] = { ...escolhas[i], conta: doRazao.conta, nome: doRazao.historico, origem: 'lancada', regra: undefined, lembrada: undefined };
  }
  const semConta = escolhas.map((e, i) => (e.conta === null && !(decisoes[chaves[i]]?.conta === '') && !noRazao.has(i) ? i : -1)).filter(i => i >= 0);
  if (semConta.length && dados.modelos.length) {
    const pend = semConta.map(i => ({ data: dados.extrato[i].data, valor: dados.extrato[i].valor, historico: dados.extrato[i].historico }));
    const sug = sugestoesPorPendente(pend, dados.modelos, p.contaDoBanco, dados.razaoInvertido);
    sug.forEach((s, j) => {
      if (!s) return;
      escolhas[semConta[j]] = { ...escolhas[semConta[j]], conta: s.conta, nome: s.nomeDaConta, origem: 'razao' };
    });
  }

  return dados.extrato.map((l, i) => {
    const e = escolhas[i];
    const d = decisoes[chaves[i]];
    const partidas = d?.partidas?.length ? d.partidas : undefined;
    // a contrapartida (ou a partida) na conta do próprio banco sairia D e C na mesma conta (17/12/2026)
    const doBanco = (c: string) => (c && c === p.contaDoBanco ? 'A conta ' + c + ' é a do próprio banco: escolha a contrapartida' : null);
    // a linha com valor 0 (o "saldo anterior" lido como lançamento) não vira lançamento: fica pendente (17/12/2026)
    const problema = (l.valor === 0 ? 'Linha sem valor no extrato' : null)
      || (e.conta ? doBanco(e.conta) || problemaDaConta(e.conta, plano, porCodigo) : null)
      || (partidas ? problemaDasPartidas(l.valor, partidas) || partidas.map(x => doBanco(x.conta.trim()) || problemaDaConta(x.conta, plano, porCodigo)).find(Boolean) || null : null);
    const comp = casados.get(chaves[i]);
    const lote = casados.lotes.get(chaves[i]);
    let situacao: SituacaoDaLinha;
    if (noRazao.has(i)) situacao = 'no-razao';
    else if (d?.ignorar) situacao = 'ignorada';
    else if (!e.conta || problema) situacao = 'pendente';
    else situacao = e.origem === 'razao' ? 'sugerida' : 'conciliada';
    return {
      chave: chaves[i], data: l.data, valor: l.valor, historicoDoBanco: l.historico,
      historico: e.historico, codHistorico: e.codHistorico, documento: d?.documento || '', contaDoBanco: p.contaDoBanco,
      conta: e.conta, nomeDaConta: (e.conta && porCodigo.get(e.conta)?.nome) || e.nome || '',
      origem: e.origem, ...(d && d.conta !== undefined ? { contaEscolhida: true } : {}), ...(e.regra ? { regra: e.regra } : {}), ...(e.lembrada && e.origem === 'lembrada' ? { lembrada: e.lembrada } : {}), situacao, ...(problema ? { problema } : {}), ...(partidas ? { partidas } : {}),
      ...(noRazao.get(i) ? { doRazao: lancamentoDoRazao(noRazao.get(i)!) } : {}),
      ...(noRazao.has(i) && d?.ignorar ? { tiradaNoRazao: true as const } : {}),
      ...(comp ? {
        comprovante: { id: comp.id, nome: comp.nome, ...(comp.driveId ? { driveId: comp.driveId } : {}), favorecido: comp.favorecido, documento: comp.documento, tipo: comp.tipo },
        ...(comp.documento ? { textoParaAprender: textoParaAprender(l.historico, comp) } : {}),
      } : {}),
      ...(lote ? { lote: lote.map(c => ({ id: c.id, nome: c.nome, ...(c.driveId ? { driveId: c.driveId } : {}), ...(c.pagina ? { pagina: c.pagina } : {}), favorecido: c.favorecido, documento: c.documento, tipo: c.tipo, valor: c.valor })) } : {}),
    };
  });
}

/**
 * O lançamento do razão como a pessoa lê: no razão da conciliação do Alterdata, o histórico é o nome da conta e o texto vem no
 * complemento; no do robô do servidor, o histórico é o texto.
 */
function lancamentoDoRazao(l: Lancamento): NonNullable<LinhaDoRegistro['doRazao']> {
  return { data: l.data, valor: Math.abs(l.valor), conta: l.conta || '', historico: (l.complemento || l.historico || '').trim() };
}

/** Até onde vai o extrato do banco no mês e os comprovantes do mês que ficam fora dele. */
export interface FaixaDoExtrato {
  /** a primeira e a última data ('aaaa-mm-dd') do extrato no mês */
  de: string;
  ate: string;
  /** os comprovantes do mês com a data fora da faixa (mais a folga do casamento); null = nenhum */
  fora: { quantos: number; de: string; ate: string } | null;
}

const somarDias = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

/**
 * A faixa do extrato do banco no mês ('aaaa-mm') e os comprovantes do mês fora dela (279-S4, 17/12/2026): o extrato
 * exportado com "Periodo: 01/04 a 01/04" e comprovantes até 30/04 passava por mês inteiro ("100% pronto"). A folga é a do
 * casamento (3 dias). null = sem extrato no mês. Só avisa: quem decide é a tela.
 */
export function faixaDoExtratoNoMes(extrato: readonly Pick<Lancamento, 'data'>[], comprovantes: readonly Pick<ComprovanteDoLancatudo, 'data'>[] | undefined, competencia: string): FaixaDoExtrato | null {
  const datas = extrato.map(l => l.data).filter(d => d.startsWith(competencia)).sort();
  if (!datas.length) return null;
  const de = datas[0], ate = datas[datas.length - 1];
  const limiteDe = somarDias(de, -3), limiteAte = somarDias(ate, 3);
  const foraDatas = (comprovantes || []).map(c => c.data).filter(d => d && d.startsWith(competencia) && (d < limiteDe || d > limiteAte)).sort();
  return { de, ate, fora: foraDatas.length ? { quantos: foraDatas.length, de: foraDatas[0], ate: foraDatas[foraDatas.length - 1] } : null };
}

/** Os números do Registro. */
export function totaisDoRegistro(linhas: readonly LinhaDoRegistro[]): TotaisDoRegistro {
  const t: TotaisDoRegistro = { linhas: linhas.length, conciliadas: 0, sugeridas: 0, pendentes: 0, ignoradas: 0, noRazao: 0, entradas: 0, saidas: 0 };
  for (const l of linhas) {
    if (l.situacao === 'conciliada') t.conciliadas++;
    else if (l.situacao === 'sugerida') t.sugeridas++;
    else if (l.situacao === 'pendente') t.pendentes++;
    else if (l.situacao === 'ignorada') t.ignoradas++;
    else t.noRazao++;
    if (l.valor > 0) t.entradas += l.valor; else t.saidas -= l.valor;
  }
  return t;
}

/** Quanto do mês está pronto (0 a 100): as conciliadas, as ignoradas e as que já estão no razão sobre todas. */
export function percentualConciliado(t: TotaisDoRegistro): number {
  return t.linhas ? Math.floor(((t.conciliadas + t.ignoradas + t.noRazao) / t.linhas) * 100) : 0;
}
