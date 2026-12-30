// As mudanças do Lançatudo, como funções puras (o estado de antes → o novo): as regras da empresa, o que a pessoa decide
// numa linha (e o que o nads aprende com isso) e o registro das exportações.
import type { ComprovanteDoLancatudo } from './comprovantes';
import type { ConfigDoLancatudo, DecisaoDaLinha, PartidaDaLinha, ExportacaoFeita, LinhaDoRegistro, MesDoLancatudo, NotaAssociada, RegraDoLancatudo } from '../tipos';
import { ehChave, limparDocumento } from '../../formatos';
import { chaveLembrada, historicoLimpo } from './motor';

/** A decisão ainda diz alguma coisa? (senão sai do documento) */
const temAlgo = (d: DecisaoDaLinha) => d.conta !== undefined || !!d.historico || d.codHistorico !== undefined || !!d.documento || !!d.ignorar || !!d.partidas?.length;

export const configVazia = (): ConfigDoLancatudo => ({ regras: [], lembradas: {} });
export const mesVazio = (competencia: string): MesDoLancatudo => ({ competencia, decisoes: {}, exportacoes: [] });

/** Os campos que a pessoa preenche numa regra. */
export type DadosDaRegra = Omit<RegraDoLancatudo, 'id' | 'criadaEm' | 'por'>;

/** O que falta para a regra valer (null = pode gravar). */
export function problemaDaRegra(r: DadosDaRegra): string | null {
  if (!r.expressao.trim()) return r.tipo === 'favorecido' ? 'Informe o nome ou o CPF/CNPJ do favorecido.' : 'Informe o texto que aparece no histórico do banco.';
  if (!r.expressao.replace(/[*\s]/g, '')) return 'A expressão não pode ser só *.';
  if (!/^\d+$/.test(r.conta.trim())) return 'Informe o código reduzido da conta (só números).';
  if (r.codHistorico && !/^\d{1,10}$/.test(r.codHistorico.trim())) return 'O código do histórico tem só números (até 10).';
  return null;
}

const novoId = (agora: Date, existentes: readonly { id: string }[]) => {
  const base = 'r' + agora.getTime().toString(36);
  let id = base, n = 1;
  while (existentes.some(r => r.id === id)) id = base + '-' + n++;
  return id;
};

const limpa = (r: DadosDaRegra): DadosDaRegra => ({
  tipo: r.tipo, expressao: r.expressao.trim(), sentido: r.sentido, conta: r.conta.trim(), comHistoricoDoExtrato: !!r.comHistoricoDoExtrato,
  ...(r.descricao?.trim() ? { descricao: r.descricao.trim() } : {}),
  ...(r.banco ? { banco: r.banco } : {}),
  ...(r.historico?.trim() ? { historico: r.historico.trim().slice(0, 250) } : {}),
  ...(r.codHistorico?.trim() ? { codHistorico: r.codHistorico.trim() } : {}),
});

export function criarRegra(c: ConfigDoLancatudo, dados: DadosDaRegra, agora: Date, por: string): ConfigDoLancatudo {
  const r: RegraDoLancatudo = { ...limpa(dados), id: novoId(agora, c.regras), criadaEm: agora.toISOString(), por };
  return { ...c, regras: [...c.regras, r] };
}

/** Altera a regra: quem criou continua o mesmo; a alteração fica em alteradaEm/alteradaPor (18/11/2026: "coloca o nome de quem criou"). */
export function editarRegra(c: ConfigDoLancatudo, id: string, dados: DadosDaRegra, por: string, agora?: Date): ConfigDoLancatudo {
  if (!c.regras.some(r => r.id === id)) return c;
  const em = (agora || new Date()).toISOString();
  return { ...c, regras: c.regras.map(r => (r.id === id ? { ...limpa(dados), id, criadaEm: r.criadaEm, por: r.por || por, alteradaEm: em, alteradaPor: por } : r)) };
}

/** Exclui a regra: as linhas que ela conciliava voltam a ficar sem conta (ou caem na próxima regra que casar). */
export function excluirRegras(c: ConfigDoLancatudo, ids: readonly string[]): ConfigDoLancatudo {
  const fora = new Set(ids);
  return { ...c, regras: c.regras.filter(r => !fora.has(r.id)) };
}

function comDecisao(m: MesDoLancatudo, banco: string, chave: string, mudar: (d: DecisaoDaLinha | undefined) => DecisaoDaLinha | null): MesDoLancatudo {
  const doBanco = { ...(m.decisoes[banco] || {}) };
  const nova = mudar(doBanco[chave]);
  if (nova) doBanco[chave] = nova; else delete doBanco[chave];
  return { ...m, decisoes: { ...m.decisoes, [banco]: doBanco } };
}

/** A pessoa escolhe a conta das linhas (uma ou várias): grava a decisão e o nads aprende a conta do favorecido. */
export function escolherConta(m: MesDoLancatudo, c: ConfigDoLancatudo, banco: string, linhas: readonly (Pick<LinhaDoRegistro, 'chave' | 'historicoDoBanco' | 'valor'> & { textoParaAprender?: string })[], conta: string, agora: Date, por: string,
  /** o CNPJ da própria empresa: nunca vira a chave do favorecido (17/12/2026) */ cnpjDaEmpresa?: string):
  { mes: MesDoLancatudo; config: ConfigDoLancatudo } {
  const em = agora.toISOString();
  let mes = m;
  const lembradas = { ...c.lembradas };
  for (const l of linhas) {
    mes = comDecisao(mes, banco, l.chave, d => ({ ...d, conta, em, por }));
    // com o comprovante, o CPF/CNPJ dele vira a chave (18/11/2026)
    const k = chaveLembrada(l.textoParaAprender || l.historicoDoBanco, l.valor, cnpjDaEmpresa);
    // o "Não oferecer de novo" fica com a mesma conta (o OK e o confirmar regravam a lembrada); trocar a conta o tira (18/12/2026)
    const ant = k ? lembradas[k] : undefined;
    if (k && conta) lembradas[k] = { conta, exemplo: historicoLimpo(l.textoParaAprender || l.historicoDoBanco).slice(0, 120), em, por, ...(ant?.conta === conta && ant.semRegra ? { semRegra: true } : {}) };
  }
  return { mes, config: { ...c, lembradas } };
}

/** O que a janela da linha grava de uma vez (o Gravar do "Lançamentos (Cadastramento)"). */
export interface RascunhoDaLinha { conta: string; historico: string; codHistorico: string; documento: string; /** sem = não mexe nas partidas */ partidas?: PartidaDaLinha[] }

/**
 * Grava a janela da linha: a conta (trocada, o nads aprende o favorecido; vazia, a linha fica sem conta), o histórico (igual
 * ao automático, não fica guardado) e o código do histórico padrão. Só o que mudou em relação à linha como estava.
 */
export function gravarLinha(m: MesDoLancatudo, c: ConfigDoLancatudo, banco: string, linha: Pick<LinhaDoRegistro, 'chave' | 'historicoDoBanco' | 'valor' | 'conta' | 'historico' | 'codHistorico' | 'documento' | 'partidas'> & { origem?: LinhaDoRegistro['origem']; textoParaAprender?: string },
  r: RascunhoDaLinha, agora: Date, por: string, cnpjDaEmpresa?: string): { mes: MesDoLancatudo; config: ConfigDoLancatudo } {
  let mes = m, config = c;
  const conta = r.conta.trim();
  // a sugerida pelo razão gravada como está vira escolhida (18/11/2026: "não tem como eu resolver esse 'sugerido'?")
  if (conta !== (linha.conta || '') || (conta && linha.origem === 'razao')) {
    if (conta) ({ mes, config } = escolherConta(mes, config, banco, [linha], conta, agora, por, cnpjDaEmpresa));
    else mes = removerConta(mes, banco, linha.chave, agora, por);
  }
  const historico = r.historico.trim();
  if (historico !== linha.historico) mes = editarHistorico(mes, banco, linha.chave, historico, agora, por);
  const cod = r.codHistorico.trim();
  if (cod !== (linha.codHistorico || '')) mes = comDecisao(mes, banco, linha.chave, d => ({ ...(d || { em: '', por: '' }), codHistorico: cod, em: agora.toISOString(), por }));
  const documento = r.documento.trim().slice(0, 20);
  if (documento !== (linha.documento || '')) {
    mes = comDecisao(mes, banco, linha.chave, d => {
      const nova: DecisaoDaLinha = { ...(d || { em: '', por: '' }), em: agora.toISOString(), por };
      if (documento) nova.documento = documento; else delete nova.documento;
      return temAlgo(nova) ? nova : null;
    });
  }
  if (r.partidas) {
    const novas = r.partidas.filter(x => x.valor > 0 || x.conta.trim()).map(x => ({ tipo: x.tipo, conta: x.conta.trim(), valor: Math.round(x.valor) }));
    if (JSON.stringify(novas) !== JSON.stringify(linha.partidas || [])) {
      mes = comDecisao(mes, banco, linha.chave, d => {
        const nova: DecisaoDaLinha = { ...(d || { em: '', por: '' }), em: agora.toISOString(), por };
        if (novas.length) nova.partidas = novas; else delete nova.partidas;
        return temAlgo(nova) ? nova : null;
      });
    }
  }
  return { mes, config };
}

/** Tira a conta da linha (fica sem conta, mesmo com regra ou conta aprendida). */
export function removerConta(m: MesDoLancatudo, banco: string, chave: string, agora: Date, por: string): MesDoLancatudo {
  return comDecisao(m, banco, chave, d => ({ ...d, conta: '', em: agora.toISOString(), por }));
}

/** Volta a linha ao automático (regra, conta aprendida ou sugestão), mantendo o histórico editado. */
export function voltarAoAutomatico(m: MesDoLancatudo, banco: string, chave: string): MesDoLancatudo {
  return comDecisao(m, banco, chave, d => {
    if (!d) return null;
    const resto: DecisaoDaLinha = { ...d };
    delete resto.conta;
    return temAlgo(resto) ? resto : null;
  });
}

/** Troca o histórico da linha (vazio = volta ao do extrato ou da regra). */
export function editarHistorico(m: MesDoLancatudo, banco: string, chave: string, historico: string, agora: Date, por: string): MesDoLancatudo {
  const h = historico.trim().slice(0, 250);
  return comDecisao(m, banco, chave, d => {
    const nova: DecisaoDaLinha = { ...(d || { em: '', por: '' }), em: agora.toISOString(), por };
    if (h) nova.historico = h; else delete nova.historico;
    return temAlgo(nova) ? nova : null;
  });
}

/** Tira a linha da exportação (ou volta com ela). */
export function ignorarLinha(m: MesDoLancatudo, banco: string, chave: string, ignorar: boolean, agora: Date, por: string): MesDoLancatudo {
  return comDecisao(m, banco, chave, d => {
    const nova: DecisaoDaLinha = { ...(d || { em: '', por: '' }), em: agora.toISOString(), por };
    if (ignorar) nova.ignorar = true; else delete nova.ignorar;
    return temAlgo(nova) ? nova : null;
  });
}

/** Esquece a conta aprendida de um favorecido. */
export function esquecerLembrada(c: ConfigDoLancatudo, chave: string): ConfigDoLancatudo {
  if (!(chave in c.lembradas)) return c;
  const lembradas = { ...c.lembradas };
  delete lembradas[chave];
  return { ...c, lembradas };
}

/**
 * O "Não oferecer de novo" da conta aprendida (18/12/2026): a oferta de virar regra não volta para este favorecido, em nenhum
 * banco. Sem a chave, ou já dispensada, devolve a mesma config (nada a gravar).
 */
export function dispensarOferta(c: ConfigDoLancatudo, chave: string): ConfigDoLancatudo {
  const l = c.lembradas[chave];
  if (!l || l.semRegra) return c;
  return { ...c, lembradas: { ...c.lembradas, [chave]: { ...l, semRegra: true } } };
}

/** O Desfazer do "Não oferecer de novo" (18/12/2026): a oferta volta. Sem a chave, ou não dispensada, devolve a mesma config. */
export function voltarAOferecer(c: ConfigDoLancatudo, chave: string): ConfigDoLancatudo {
  const l = c.lembradas[chave];
  if (!l?.semRegra) return c;
  const resto = { ...l };
  delete resto.semRegra;
  return { ...c, lembradas: { ...c.lembradas, [chave]: resto } };
}

/** Guarda a exportação (as mais novas primeiro; até 200 no mês), com as chaves das linhas que saíram (sem repetir). */
export function registrarExportacao(m: MesDoLancatudo, e: ExportacaoFeita): MesDoLancatudo {
  const x: ExportacaoFeita = { ...e };
  if (e.chaves) x.chaves = [...new Set(e.chaves.filter(k => typeof k === 'string' && !!k))]; else delete x.chaves;
  return { ...m, exportacoes: [x, ...m.exportacoes].slice(0, 200) };
}

/**
 * Para onde a linha já foi (17/12/2026): 'alterdata' = o .xls baixado ou o robô (os dois acabam no Alterdata); 'sci' = a
 * planilha do SCI ou os Lançamentos do SCI. A Simples Conferência não conta (não importa nada).
 */
export type SistemaDaExportacao = 'alterdata' | 'sci';
const DESTINOS_DO_SISTEMA: Record<SistemaDaExportacao, readonly ExportacaoFeita['destino'][]> = {
  alterdata: ['arquivo', 'alterdata'], sci: ['sci', 'lancamentos'],
};

/**
 * As chaves das linhas do banco que já foram para o sistema no mês (17/12/2026: o robô só barra a planilha idêntica byte a
 * byte, e a 2ª exportação com uma linha a mais levava o mês inteiro de novo). As exportações antigas, sem chaves, não contam.
 */
export function linhasJaExportadas(m: MesDoLancatudo, banco: string, sistema: SistemaDaExportacao): Set<string> {
  const destinos = DESTINOS_DO_SISTEMA[sistema];
  const r = new Set<string>();
  for (const e of m.exportacoes) if (e.banco === banco && destinos.includes(e.destino)) for (const k of e.chaves || []) r.add(k);
  return r;
}

/** Separa as linhas que ainda não foram das que já foram (a próxima exportação leva só as novas; a tela avisa das outras). */
export function separarJaExportadas<T extends Pick<LinhaDoRegistro, 'chave'>>(linhas: readonly T[], jaExportadas: ReadonlySet<string>): { novas: T[]; jaExportadas: T[] } {
  const novas: T[] = [], ja: T[] = [];
  for (const l of linhas) (jaExportadas.has(l.chave) ? ja : novas).push(l);
  return { novas, jaExportadas: ja };
}

/**
 * O código contábil da conta bancária, escolhido no Lançatudo (18/11/2026: "tem que ter como configurar por aqui as contas"):
 * só dígitos; vazio tira. Vale quando o Cadastro não tem o código dessa conta.
 */
export function definirContaDoBanco(c: ConfigDoLancatudo, banco: string, conta: string): ConfigDoLancatudo {
  const codigo = conta.replace(/\D/g, '');
  const contas = { ...(c.contasDosBancos || {}) };
  if (codigo) contas[banco] = codigo; else delete contas[banco];
  return { ...c, contasDosBancos: contas };
}

/** O código contábil da conta bancária: o do Cadastro; sem ele, o escolhido no Lançatudo. */
export function contaDoBancoNaConfig(c: ConfigDoLancatudo, banco: string, doCadastro: string | undefined): string {
  return (doCadastro || '').trim() || c.contasDosBancos?.[banco] || '';
}

/** Os comprovantes do banco no mês. */
export function comprovantesDoMes(m: MesDoLancatudo, banco: string): ComprovanteDoLancatudo[] {
  return m.comprovantes?.[banco] || [];
}

/**
 * O mesmo comprovante? O mesmo arquivo do Drive e a mesma página (o PDF com vários comprovantes, um por página, 16/12/2026);
 * dois arquivos do Drive diferentes nunca são o mesmo, ainda que o nome, o valor e o dia batam (17/12/2026); o nome com valor e
 * data só vale quando falta o driveId (o mesmo arquivo enviado duas vezes do computador). 18/12/2026: exportado (o levar para
 * outro mês ou banco usa o mesmo critério).
 */
export function mesmoComprovante(a: Pick<ComprovanteDoLancatudo, 'pagina' | 'parte' | 'driveId' | 'nome' | 'valor' | 'data'>, b: Pick<ComprovanteDoLancatudo, 'pagina' | 'parte' | 'driveId' | 'nome' | 'valor' | 'data'>): boolean {
  if (a.pagina !== b.pagina || a.parte !== b.parte) return false; // 17/12/2026: a parte, senão o 2º comprovante da mesma página sumia
  if (a.driveId && b.driveId) return a.driveId === b.driveId;
  return a.nome === b.nome && a.valor === b.valor && a.data === b.data;
}

/**
 * Guarda os comprovantes lidos (18/11/2026): o mesmo arquivo do Drive, ou o mesmo nome com o mesmo valor e data, não entra
 * duas vezes. Devolve quantos entraram.
 */
export function adicionarComprovantes(m: MesDoLancatudo, banco: string, novos: readonly ComprovanteDoLancatudo[]): { mes: MesDoLancatudo; entraram: number } {
  const atuais = comprovantesDoMes(m, banco);
  const lista = [...atuais];
  for (const c of novos) if (!lista.some(x => mesmoComprovante(x, c))) lista.push(c);
  return { mes: { ...m, comprovantes: { ...(m.comprovantes || {}), [banco]: lista } }, entraram: lista.length - atuais.length };
}

export function removerComprovante(m: MesDoLancatudo, banco: string, id: string): MesDoLancatudo {
  return { ...m, comprovantes: { ...(m.comprovantes || {}), [banco]: comprovantesDoMes(m, banco).filter(c => c.id !== id) } };
}

/**
 * A pessoa diz de qual linha é o comprovante ('' = volta ao automático). Uma linha, um comprovante: o que estava nela sai.
 * 17/12/2026 (a folha em lote): com o valor da linha, os que já estavam ficam quando a soma de todos com este não passa do
 * valor da linha (a pessoa monta o lote um a um; a tela diz se a soma confere); passando, este fica sozinho, como antes.
 * `doLote` (17/12/2026): os comprovantes do lote automático da linha; ligar mais um não desmancha o lote: eles ganham a linha
 * (viram lote à mão) e entram na mesma conta da soma. Ligar à mão numa linha recusada tira a recusa.
 */
export function ligarComprovante(m: MesDoLancatudo, banco: string, id: string, chave: string, valorDaLinha?: number, doLote: readonly string[] = []): MesDoLancatudo {
  const todos = comprovantesDoMes(m, banco);
  const este = todos.find(c => c.id === id);
  const fixar = new Set(chave ? doLote.filter(x => x !== id) : []);
  const naLinha = (c: ComprovanteDoLancatudo) => c.id !== id && (c.linha === chave || fixar.has(c.id));
  const juntos = chave && este ? todos.filter(naLinha) : [];
  const cabe = valorDaLinha !== undefined && !!este?.valor && juntos.every(c => c.valor > 0)
    && juntos.reduce((s, c) => s + c.valor, este.valor) <= Math.abs(valorDaLinha);
  return { ...m, comprovantes: { ...(m.comprovantes || {}), [banco]: todos.map(c => {
    if (c.id !== id) {
      if (!chave || !naLinha(c)) return c;
      if (cabe) return c.linha === chave ? c : { ...c, linha: chave };
      return c.linha === chave ? { ...c, linha: undefined } : c;
    }
    const x = { ...c };
    if (chave) {
      x.linha = chave;
      const r = (x.recusadas || []).filter(k => k !== chave);
      if (r.length) x.recusadas = r; else delete x.recusadas;
    } else delete x.linha;
    return x;
  }) } };
}

/**
 * A pessoa tira o comprovante da linha (17/12/2026: o lote automático errado): ele perde a linha, se era dela, e a linha fica
 * recusada (o automático não o põe mais nela, nem um para um nem em lote). `restoDoLote`: os outros comprovantes do lote dessa
 * linha, que ficam nela à mão (o lote continua, agora dizendo quanto falta), em vez de se espalharem pelo automático.
 */
export function recusarComprovante(m: MesDoLancatudo, banco: string, id: string, chave: string, restoDoLote: readonly string[] = []): MesDoLancatudo {
  const resto = new Set(restoDoLote.filter(x => x !== id));
  return { ...m, comprovantes: { ...(m.comprovantes || {}), [banco]: comprovantesDoMes(m, banco).map(c => {
    if (c.id === id) {
      const x: ComprovanteDoLancatudo = { ...c, recusadas: [...(c.recusadas || []).filter(k => k !== chave), chave] };
      if (x.linha === chave) delete x.linha;
      return x;
    }
    return resto.has(c.id) && !c.linha ? { ...c, linha: chave } : c;
  }) } };
}

/** A nota associada a uma linha do extrato (17/12/2026), ou null. */
export function notaDaLinha(m: MesDoLancatudo, banco: string, chave: string): NotaAssociada | null {
  return m.notas?.[banco]?.[chave] || null;
}

/** O que distingue uma nota da outra: a da tela (emissão, total e as parcelas) ou a gravada na linha (o número de parcelas, o valor e o vencimento). */
export interface NotaComparavel {
  chave?: string; numero: string; cnpj: string; modelo?: string;
  emissao?: string; total?: number;
  parcelas?: number | readonly unknown[]; vencimento?: string; valor?: number;
}
const ehNfse = (n: NotaComparavel) => n.modelo === 'NFS-e';
const deUmaParcela = (n: NotaComparavel) => (typeof n.parcelas === 'number' ? n.parcelas : n.parcelas?.length) === 1;
// a gravada não guarda a emissão nem o total: com uma parcela só, o vencimento e o valor dela são eles ('' e 0 = não se sabe)
const emissaoDaNota = (n: NotaComparavel) => n.emissao || (deUmaParcela(n) && n.vencimento) || '';
const totalDaNota = (n: NotaComparavel) => n.total || (deUmaParcela(n) && n.valor) || 0;

/**
 * A chave gravada na nota associada: a de acesso ou, sem ela, o número com o CNPJ. A NFS-e vem do SIEG sem chave e tem numeração
 * própria (30/12/2026): leva também o modelo, a emissão e o total. A gravada antes, só número|CNPJ, dá a mesma chave que a da tela.
 */
export function chaveDaNota(n: NotaComparavel): string {
  const simples = n.numero + '|' + n.cnpj;
  if (n.chave && n.chave !== simples) return n.chave;
  return ehNfse(n) ? [simples, 'NFS-e', emissaoDaNota(n), totalDaNota(n)].join('|') : simples;
}

/**
 * A mesma nota (17/12/2026, NB-03): pela chave de acesso quando as duas têm a de 44 posições; senão pelo número (sem os zeros à
 * esquerda) e o CNPJ/CPF. A nota do XML pode vir sem a chave e a gravada antes pode ser 'número|CNPJ': as duas são a mesma.
 * 30/12/2026: a NFS-e 500 nunca é a NF-e 500 do mesmo fornecedor, e duas NFS-e 500 de emissão ou total diferentes são duas (a
 * numeração reinicia no ano). Só quando os dois lados têm o dado; sem ele, vale o número e o CNPJ.
 */
export function mesmaNota(a: NotaComparavel, b: NotaComparavel): boolean {
  const de44 = (c?: string) => !!c && ehChave(c);
  if (de44(a.chave) && de44(b.chave)) return a.chave === b.chave;
  const num = (n: string) => n.trim().replace(/^0+(?=.)/, '');
  if (num(a.numero) !== num(b.numero) || limparDocumento(a.cnpj) !== limparDocumento(b.cnpj)) return false;
  if (!a.modelo || !b.modelo) return true;
  if (ehNfse(a) !== ehNfse(b)) return false;
  if (!ehNfse(a)) return true;
  const difere = <T>(x: T, y: T) => !!x && !!y && x !== y;
  return !difere(emissaoDaNota(a), emissaoDaNota(b)) && !difere(totalDaNota(a), totalDaNota(b));
}

/**
 * Associa a nota à linha (troca a que havia); null tira. A parcela fica numa linha só (17/12/2026, NB-01: a mesma parcela em duas
 * linhas saía em duas baixas): associar numa linha tira a mesma parcela de qualquer outra linha do mês, de qualquer conta.
 */
export function associarNota(m: MesDoLancatudo, banco: string, chave: string, nota: NotaAssociada | null): MesDoLancatudo {
  const notas: Record<string, Record<string, NotaAssociada>> = {};
  for (const [b, linhas] of Object.entries(m.notas || {})) {
    notas[b] = {};
    for (const [l, n] of Object.entries(linhas)) {
      if (nota && n.parcela === nota.parcela && mesmaNota(n, nota) && !(b === banco && l === chave)) continue;
      notas[b][l] = n;
    }
  }
  const doBanco = notas[banco] || {};
  if (nota) doBanco[chave] = nota; else delete doBanco[chave];
  notas[banco] = doBanco;
  return { ...m, notas };
}

/**
 * As linhas de cada nota já associada (a chave da nota + a parcela → a chave da linha): para marcar a nota como "paga". Também pelo
 * número e CNPJ (17/12/2026, NB-03): a nota do XML sem a chave acha a associação gravada com a chave do SIEG. E pela chave de hoje
 * (30/12/2026): duas gravadas como número|CNPJ, a NF-e e a NFS-e, ficam as duas.
 */
export function linhasDasNotas(m: MesDoLancatudo, banco: string): Map<string, string> {
  const r = new Map<string, string>();
  for (const [linha, n] of Object.entries(m.notas?.[banco] || {})) {
    r.set(chaveDaNota(n) + '|' + n.parcela, linha);
    const pelaNumero = n.numero + '|' + n.cnpj + '|' + n.parcela;
    if (!r.has(pelaNumero)) r.set(pelaNumero, linha);
  }
  return r;
}

/** Onde uma parcela foi paga: o mês, a conta bancária e a linha do extrato. */
export interface ParcelaPaga { competencia: string; banco: string; linha: string; nota: NotaAssociada }
/** As parcelas pagas de vários meses, de todas as contas: achar(nota, parcela) devolve onde ela já foi associada. */
export interface ParcelasPagas { achar(n: NotaComparavel, parcela: number): ParcelaPaga[] }

/**
 * As parcelas já pagas nos meses dados, em todas as contas bancárias (17/12/2026, NB-02: a nota de outubro paga em outubro voltava
 * "sem pagamento" em novembro, e a paga no Sicoob era sugerida de novo no Efí). A tela passa o mês aberto e os da janela das notas.
 */
export function parcelasPagas(meses: readonly MesDoLancatudo[]): ParcelasPagas {
  const porNumero = new Map<string, ParcelaPaga[]>();
  const num = (numero: string, parcela: number) => numero.trim().replace(/^0+(?=.)/, '') + '|' + parcela;
  for (const m of meses) for (const [banco, linhas] of Object.entries(m.notas || {})) for (const [linha, nota] of Object.entries(linhas)) {
    const k = num(nota.numero, nota.parcela);
    porNumero.set(k, [...(porNumero.get(k) || []), { competencia: m.competencia, banco, linha, nota }]);
  }
  return { achar: (n, parcela) => (porNumero.get(num(n.numero, parcela)) || []).filter(p => mesmaNota(p.nota, n)) };
}
