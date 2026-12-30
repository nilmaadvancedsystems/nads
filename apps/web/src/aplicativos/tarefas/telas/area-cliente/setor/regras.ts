// As regras da Área do Cliente por setor (30/12/2026: "redesenha isso do zero… Area do cliente para quem trabalha no dp e do
// fiscal/contabil, sao diferentes, separe por setor isso / Nao quero nada inutil, tudo usual"). Só contas, sem tela e sem
// banco: de que setor é cada pedido e cada arquivo que o cliente manda, de quem é a vez, há quanto tempo espera e o que
// fazer em seguida; o mês de cada empresa (o que chegou, o que falta conferir) e os documentos do DP que o cliente recebe.
// O que a Área do Cliente manda está em docs/area-do-cliente/contrato.md; o texto de cada pedido é lido por
// @nads/core/areaCliente/chegada.ts.
import { areaCliente as ac } from '@nads/core';
import type { ChamadoNaEquipe, RecebidoDoCliente } from '../../../dados/areaCliente';
import { TEXTO_DO_CANCELAMENTO } from '../../../../cliente/dados/pedidosFeitos';

export type Setor = 'dp' | 'fiscal' | 'contabil';
/** Os três setores (30/12/2026: "extrato e comprovante e com o contabil, igual os esquemas de pastas do drive, separe em 3 setores"). */
export const TRES_SETORES: readonly { valor: Setor; rotulo: string }[] = [{ valor: 'dp', rotulo: 'DP' }, { valor: 'fiscal', rotulo: 'Fiscal' }, { valor: 'contabil', rotulo: 'Contábil' }];
/** Como era antes da novidade `area-cliente-tres-setores`: o Fiscal e o Contábil numa visão só. */
export const SETORES: readonly { valor: Setor; rotulo: string }[] = [{ valor: 'dp', rotulo: 'DP' }, { valor: 'fiscal', rotulo: 'Fiscal e Contábil' }];

/** A visão em que a pessoa abre: a do setor dela; sem os três setores, o Contábil abre na do Fiscal. */
export const setorDaPessoa = (departamento: string | null | undefined, tres = false): Setor =>
  (departamento === 'dp' ? 'dp' : tres && departamento === 'contabil' ? 'contabil' : 'fiscal');
/** De que setores é a visão: sem os três setores, a do Fiscal mostra também o que é do Contábil. */
export const setoresDaVisao = (setor: Setor, tres: boolean): readonly Setor[] => (setor === 'fiscal' && !tres ? ['fiscal', 'contabil'] : [setor]);

const semAcento = (s: string) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------- de que setor é ----------

/** As guias do DP (a Sona segue a mesma divisão: FGTS e INSS com o DP, o resto com o Fiscal). */
const GUIA_DO_DP = /\b(fgts|inss|gps|grrf|grf|dctf ?web|e-?social|previdenci\w*|folha|pro-?labore)\b/;
export const setorDoImposto = (nome: string): Setor => (GUIA_DO_DP.test(semAcento(nome)) ? 'dp' : 'fiscal');

/** Os documentos do mês que são do Fiscal: as notas e o faturamento, que no Drive ficam em FISCAL › DOCUMENTOS FISCAIS. */
const DOCUMENTO_DO_FISCAL = new Set(['entradas', 'saidas', 'nfse', 'cupons', 'faturamento', 'cte', 'tomados']);
/**
 * De que setor é o documento do mês, como nas pastas do Drive: as notas, do Fiscal; o extrato e os comprovantes de cada banco
 * (CONTÁBIL › EXTRATOS), os lucros, as contas e despesas, as situações especiais e os outros, do Contábil.
 */
export const setorDoDocumento = (item: string): Setor => (DOCUMENTO_DO_FISCAL.has(item) ? 'fiscal' : 'contabil');
/** O mesmo pelo nome escrito no aviso do cliente ('Notas de entrada', 'Extrato Sicoob'). */
const setorDoNomeDoDocumento = (nome: string): Setor => (/\b(notas?|nfs?-?e|cupo(m|ns)|ct-?e|faturamento|servicos? tomados?)\b/.test(semAcento(nome)) ? 'fiscal' : 'contabil');

/** As palavras do Contábil e as do Fiscal nos pedidos soltos. */
const ASSUNTO_DO_CONTABIL = /\b(balancete|balanco|dre|extrato|razao|contabil\w*|lucros?|dividendos?|emprestimo|financiamento|consorcio|contrato|locacao|aluguel|seguro|veiculo|banco|bancari\w*|imposto de renda|irpf)\b/;
const ASSUNTO_DO_FISCAL = /\b(notas?|nfs?-?e|xml|guias?|impostos?|das|icms|iss|pis|cofins|darf|dae|sped|simples nacional|cupo(m|ns)|faturamento|parcelamento)\b/;

/** As palavras que dizem que um pedido solto (dúvida, documento, outro) é do DP. */
const ASSUNTO_DO_DP = /\b(holerite|contracheque|folha|fgts|inss|ferias|rescis\w*|admiss\w*|demiss\w*|funcionari\w*|empregad\w*|13o|decimo|e-?social|pro-?labore|atestado|ponto|vale[- ]transporte|salario)\b/;

export type TipoDoPedido = 'admissao' | 'ferias' | 'demissao' | 'recalculo' | 'envio' | 'outro';
export const ROTULO_DO_PEDIDO: Record<TipoDoPedido, string> = {
  admissao: 'Admissão', ferias: 'Férias', demissao: 'Demissão', recalculo: 'Recálculo de guia', envio: 'Documentos do mês', outro: 'Pedido',
};

export interface EnvioAvisado { /** 'aaaa-mm' */ competencia: string; documentos: { nome: string; arquivos: number }[] }

/** O primeiro texto do cliente: é ele que diz o que foi pedido. */
export const textoDoPedido = (c: Pick<ChamadoNaEquipe, 'mensagens'>): string => c.mensagens.find(m => m.de === 'cliente')?.texto ?? '';

/** O aviso "Enviar para a contabilidade" do Enviar documentos, lido do pedido pelo leitor do core (envioDeDocumentos.ts); null nos outros pedidos. */
export function envioAvisado(c: Pick<ChamadoNaEquipe, 'tipo' | 'titulo' | 'mensagens'>): EnvioAvisado | null {
  if (!ac.ehEnvioDeDocumentos(c)) return null;
  // o título diz o mês; as linhas ("Notas de entrada: 3 arquivos") vêm do texto que o cliente mandou
  const e = ac.envioDoTexto(textoDoPedido(c)) ?? ac.envioDoTexto(c.titulo.trim());
  if (!e) return null;
  return { competencia: e.mes.slice(3) + '-' + e.mes.slice(0, 2), documentos: e.documentos.map(d => ({ nome: d.documento, arquivos: d.arquivos })) };
}

export function tipoDoPedido(c: Pick<ChamadoNaEquipe, 'tipo' | 'titulo' | 'mensagens'>): TipoDoPedido {
  if (c.tipo === 'admissao' || c.tipo === 'ferias' || c.tipo === 'demissao') return c.tipo;
  if (ac.ehRecalculo(c)) return 'recalculo';
  return envioAvisado(c) ? 'envio' : 'outro';
}

/**
 * Os setores que têm de ver o pedido. O pedido do RH é do DP; o recálculo vai pelo imposto de cada guia (com FGTS e DAS no
 * mesmo pedido, aparece nos dois, cada um com as suas guias); o aviso de envio é de quem confere os documentos dele (as notas,
 * o Fiscal; o banco, o Contábil); o resto vai pelo assunto e, sem ele dizer, fica com o Fiscal.
 */
export function setoresDoPedido(c: Pick<ChamadoNaEquipe, 'tipo' | 'titulo' | 'mensagens'>): Setor[] {
  const tipo = tipoDoPedido(c);
  if (tipo === 'admissao' || tipo === 'ferias' || tipo === 'demissao') return ['dp'];
  if (tipo === 'envio') {
    const setores = [...new Set(envioAvisado(c)!.documentos.map(d => setorDoNomeDoDocumento(d.nome)))];
    return setores.length ? setores.sort() : ['contabil', 'fiscal'];
  }
  if (tipo === 'recalculo') {
    const setores = [...new Set(ac.guiasDoRecalculo(textoDoPedido(c)).map(g => setorDoImposto(g.imposto)))];
    return setores.length ? setores.sort() : ['fiscal'];
  }
  const assunto = semAcento(c.titulo + ' ' + textoDoPedido(c));
  return [ASSUNTO_DO_DP.test(assunto) ? 'dp' : ASSUNTO_DO_CONTABIL.test(assunto) ? 'contabil' : 'fiscal'];
}

/** As guias do recálculo que são do setor (no pedido misto, cada setor vê as suas). */
export const guiasDoSetor = (c: Pick<ChamadoNaEquipe, 'mensagens'>, setor: Setor): ac.GuiaDoRecalculo[] =>
  ac.guiasDoRecalculo(textoDoPedido(c)).filter(g => setorDoImposto(g.imposto) === setor);

/** O arquivo: o do Enviar documentos vai pelo documento; o comprovante de guia, pelo imposto; o resto, pelo nome e pelo tipo (sem dizer, Contábil › OUTROS DOCUMENTOS). */
export function setorDoRecebido(r: Pick<RecebidoDoCliente, 'nome' | 'guia'> & { tipo?: RecebidoDoCliente['tipo'] }): Setor {
  const a = ac.arquivoDaRelacao(r.nome);
  if (a) return setorDoDocumento(a.item);
  if (r.guia) return setorDoImposto(r.guia);
  const nome = semAcento(r.nome.replace(/[_.]+/g, ' '));
  if (ASSUNTO_DO_DP.test(nome)) return 'dp';
  if (ASSUNTO_DO_CONTABIL.test(nome)) return 'contabil';
  return r.tipo === 'nota' || ASSUNTO_DO_FISCAL.test(nome) ? 'fiscal' : 'contabil';
}

// ---------- de quem é a vez e há quanto tempo ----------

export type Vez = 'equipe' | 'cliente';
export type Tom = 'ok' | 'atencao' | 'atrasado';

/** O cliente cancelou o pedido na Área (a resposta fixa que a tela dele manda). */
export const canceladoPeloCliente = (c: Pick<ChamadoNaEquipe, 'mensagens'>): boolean =>
  c.mensagens.some(m => m.de === 'cliente' && m.texto.trim() === TEXTO_DO_CANCELAMENTO);

/** De quem é a vez: quem falou por último decide; o aberto espera a equipe; null = concluído. */
export function vezDoPedido(c: Pick<ChamadoNaEquipe, 'situacao' | 'mensagens'>): Vez | null {
  if (c.situacao === 'concluido') return null;
  if (c.situacao === 'aberto') return 'equipe';
  const ultima = c.mensagens[c.mensagens.length - 1];
  if (c.situacao === 'respondido') return ultima?.de === 'cliente' ? 'equipe' : 'cliente';
  return ultima?.de === 'escritorio' ? 'cliente' : 'equipe';
}

/** Dias inteiros desde `iso` (0 = hoje). */
export function diasDesde(iso: string, agora: Date): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.floor((agora.getTime() - t) / 864e5)) : 0;
}

/** A equipe tem um dia para pegar e três para não atrasar; o cliente, três e sete. */
const LIMITES: Record<Vez, { atencao: number; atrasado: number }> = { equipe: { atencao: 1, atrasado: 3 }, cliente: { atencao: 3, atrasado: 7 } };
export const tomDaEspera = (vez: Vez, dias: number): Tom => (dias >= LIMITES[vez].atrasado ? 'atrasado' : dias >= LIMITES[vez].atencao ? 'atencao' : 'ok');
export const textoDaEspera = (dias: number) => (dias <= 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : 'há ' + dias + ' dias');

// ---------- a linha de cada pedido ----------

export interface LinhaDoPedido {
  chave: string;
  id: string;
  codigo: number | null;
  empresa: string;
  tipo: TipoDoPedido;
  /** 'Admissão', 'Férias', 'Recálculo de guia'… */
  oQue: string;
  /** de quem é ou o que é: 'Maria Souza', '2 guias', o título do pedido */
  titulo: string;
  /** quando e o resto: 'Vendedora · começa em 05/01/2027', 'DAS 11/2026 e ICMS 11/2026' */
  detalhe: string;
  /** como o cliente está vendo o pedido do RH ('' nos outros): 'Enviada', 'Vista pelo DP', 'Atendida' */
  noCliente: string;
  /** o que fazer agora: 'Abrir o pedido', 'Conferir os documentos', 'Concluir: o cliente cancelou'… */
  proximo: string;
  vez: Vez | null;
  cancelado: boolean;
  /** desde quando está parado com quem tem a vez (ISO) */
  desde: string;
  dias: number;
  tom: Tom;
}

const campo = (p: ac.PedidoLido, rotulo: string) => p.campos.find(x => x.rotulo === rotulo)?.valor ?? '';
const juntar = (partes: (string | false | null | undefined)[], com = ' · ') => partes.filter(Boolean).join(com);
const lista = (nomes: readonly string[], n = 3) => (nomes.length <= n ? nomes.join(nomes.length === 2 ? ' e ' : ', ') : nomes.slice(0, n).join(', ') + ' e mais ' + (nomes.length - n));
const mmAaaa = (competencia: string) => competencia.slice(5, 7) + '/' + competencia.slice(0, 4);

/** De quem é e quando, lido do texto que a Área do Cliente monta. */
function quemEQuando(c: ChamadoNaEquipe, tipo: TipoDoPedido, setor: Setor): { titulo: string; detalhe: string } {
  const p = ac.pedidoEmCampos(textoDoPedido(c));
  if (tipo === 'admissao') {
    return { titulo: campo(p, 'Nome completo') || c.titulo, detalhe: juntar([campo(p, 'Cargo'), campo(p, 'Início') && 'começa em ' + campo(p, 'Início')]) };
  }
  if (tipo === 'ferias') {
    return { titulo: campo(p, 'Funcionário') || c.titulo, detalhe: juntar([campo(p, 'Início') && 'a partir de ' + campo(p, 'Início'), campo(p, 'Dias') && campo(p, 'Dias') + ' dias']) };
  }
  if (tipo === 'demissao') {
    return { titulo: campo(p, 'Funcionário') || c.titulo, detalhe: juntar([campo(p, 'Último dia') && 'último dia ' + campo(p, 'Último dia'), campo(p, 'Motivo')]) };
  }
  if (tipo === 'recalculo') {
    const guias = guiasDoSetor(c, setor);
    if (!guias.length) return { titulo: c.titulo, detalhe: '' };
    return {
      titulo: guias.length === 1 ? guias[0].imposto + ' ' + guias[0].competencia : guias.length + ' guias',
      detalhe: guias.length === 1 ? guias[0].valor + ' · pagar em ' + guias[0].pagarEm : lista(guias.map(g => g.imposto + ' ' + g.competencia)) + ' · pagar em ' + lista([...new Set(guias.map(g => g.pagarEm))]),
    };
  }
  if (tipo === 'envio') {
    const e = envioAvisado(c)!;
    return { titulo: 'Documentos de ' + mmAaaa(e.competencia), detalhe: lista(e.documentos.map(d => d.nome)) };
  }
  return { titulo: c.titulo, detalhe: '' };
}

/** O que fazer agora, olhando os passos do DP e quem falou por último. */
function proximoPasso(c: ChamadoNaEquipe, tipo: TipoDoPedido, vez: Vez | null, cancelado: boolean): string {
  if (!vez) return '';
  if (cancelado) return 'Concluir: o cliente cancelou';
  if (vez === 'cliente') return 'Esperando o cliente responder';
  const ultima = c.mensagens[c.mensagens.length - 1];
  if (c.mensagens.length > 1 && ultima?.de === 'cliente') return 'Responder ao cliente';
  const passos = ac.passosDoTipo(c.tipo);
  if (passos.length) {
    const falta = passos.find(p => !c.passos[p]);
    // o primeiro passo ("Pedido recebido") é abrir: é aí que o cliente passa a ler "Vista pelo DP"
    return !falta ? 'Concluir o pedido' : falta === passos[0] ? 'Abrir o pedido' : falta;
  }
  if (tipo === 'recalculo') return 'Recalcular e mandar a guia nova';
  if (tipo === 'envio') return 'Conferir os documentos';
  return 'Responder ao cliente';
}

/** Desde quando o pedido está parado com quem tem a vez: a última fala do outro lado (ou a criação). */
function desdeQuando(c: ChamadoNaEquipe, vez: Vez | null): string {
  if (!vez) return c.atualizadoEm || c.criadoEm;
  const doOutro = vez === 'equipe' ? 'cliente' : 'escritorio';
  // as falas seguidas de quem espera contam da primeira (o cliente que escreveu três vezes espera desde a primeira)
  let desde = '';
  for (let i = c.mensagens.length - 1; i >= 0 && c.mensagens[i].de === doOutro; i--) desde = c.mensagens[i].em;
  return desde || c.atualizadoEm || c.criadoEm;
}

export function linhaDoPedido(c: ChamadoNaEquipe, setor: Setor, agora: Date): LinhaDoPedido {
  const tipo = tipoDoPedido(c);
  const vez = vezDoPedido(c);
  const cancelado = !!vez && canceladoPeloCliente(c);
  const etapa = ac.etapaNoCliente(c);
  const desde = desdeQuando(c, vez);
  const dias = diasDesde(desde, agora);
  return {
    chave: 'pedido:' + c.id, id: c.id, codigo: c.codigos[0] ?? null, empresa: c.empresa, tipo, oQue: ROTULO_DO_PEDIDO[tipo],
    ...quemEQuando(c, tipo, setor),
    noCliente: etapa == null ? '' : ac.ETAPAS_NO_CLIENTE[etapa],
    // o cancelado é sempre da equipe: falta só concluir
    proximo: proximoPasso(c, tipo, vez, cancelado), vez: cancelado ? 'equipe' : vez, cancelado, desde, dias,
    tom: vez ? tomDaEspera(cancelado ? 'equipe' : vez, dias) : 'ok',
  };
}

// ---------- os arquivos para conferir ----------

/** O arquivo ainda espera a equipe: nem aprovado nem recusado. */
export const esperaConferir = (r: Pick<RecebidoDoCliente, 'aprovado' | 'recusa'>): boolean => !r.aprovado && !r.recusa;

/** Arquivo solto com mais de 30 dias sai da fila (continua em Documentos do mês e no Drive). */
const SOLTO_ATE_DIAS = 30;

export interface LinhaDoMes {
  chave: string;
  codigo: number;
  empresa: string;
  /** 'aaaa-mm' */
  competencia: string;
  /** quantos arquivos esperam o visto (um pacote em partes conta um) */
  paraConferir: number;
  /** o que chegou: 'Notas de entrada', 'Extrato Sicoob' */
  documentos: string[];
  /** o aviso "Enviar para a contabilidade" deste mês que ainda está aberto ('' = o cliente não avisou); com mais de um, o mais novo */
  avisoId: string;
  /** todos os avisos abertos deste mês, o mais novo primeiro (o cliente que manda mais arquivos avisa de novo) */
  avisoIds: string[];
  desde: string;
  dias: number;
  tom: Tom;
}

export interface LinhaDoArquivo {
  chave: string;
  id: string;
  codigo: number;
  empresa: string;
  nome: string;
  /** 'Comprovante do FGTS 10/2026', 'Comprovante', 'Outro documento' */
  oQue: string;
  desde: string;
  dias: number;
  tom: Tom;
}

export interface FilaDoSetor {
  /** o que espera a equipe, o mais antigo primeiro */
  pedidos: LinhaDoPedido[];
  /** Fiscal e Contábil: os meses com arquivo para conferir */
  meses: LinhaDoMes[];
  /** os arquivos soltos (comprovante, outro documento) sem o visto */
  arquivos: LinhaDoArquivo[];
  /** o que a equipe respondeu e o cliente ainda não */
  comOCliente: LinhaDoPedido[];
  /** os concluídos, o mais novo primeiro */
  concluidos: LinhaDoPedido[];
}

const maisAntigoPrimeiro = <T extends { desde: string }>(a: T, b: T) => a.desde.localeCompare(b.desde);

/**
 * A fila do setor. `conferido(codigo, competencia, item)`: a equipe já deu o visto no documento do mês (o cadastro da empresa);
 * `banco(codigo, id)`: o nome do banco no cadastro, para o arquivo dizer "Extrato Sicoob".
 */
export function filaDoSetor(d: {
  setor: Setor; chamados: readonly ChamadoNaEquipe[]; recebidos: readonly RecebidoDoCliente[]; agora: Date;
  conferido?: (codigo: number, competencia: string, item: string) => boolean; banco?: (codigo: number, id: string) => string;
  /** os três setores separados (a novidade); sem isso, a visão do Fiscal traz também o que é do Contábil */
  tres?: boolean;
}): FilaDoSetor {
  const { setor, agora } = d;
  const visao = setoresDaVisao(setor, !!d.tres);
  const doSetor = d.chamados.filter(c => setoresDoPedido(c).some(s => visao.includes(s)));
  const linhas = doSetor.map(c => linhaDoPedido(c, setor, agora));
  const fila: FilaDoSetor = {
    pedidos: linhas.filter(l => l.vez === 'equipe' && l.tipo !== 'envio').sort(maisAntigoPrimeiro),
    meses: [], arquivos: [],
    comOCliente: linhas.filter(l => l.vez === 'cliente').sort(maisAntigoPrimeiro),
    concluidos: linhas.filter(l => !l.vez).sort((a, b) => b.desde.localeCompare(a.desde)),
  };

  const pendentes = d.recebidos.filter(r => esperaConferir(r) && visao.includes(setorDoRecebido(r)));
  const { lotes, soltos } = ac.lotesDaRelacao(
    pendentes.filter(r => { const a = ac.arquivoDaRelacao(r.nome); return !a || !d.conferido?.(r.codigo, a.competencia, a.item); }), d.banco,
  );
  // o aviso "Enviar para a contabilidade" entra na linha do mês da empresa; sem arquivo esperando, a linha existe só por ele
  const avisos = setor !== 'dp' ? doSetor.filter(c => vezDoPedido(c) && tipoDoPedido(c) === 'envio') : [];
  // o mais novo primeiro: é o que traz a lista completa do mês
  avisos.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  const meses = new Map<string, LinhaDoMes>();
  for (const l of lotes) {
    const dias = diasDesde(l.desde, agora);
    meses.set(l.codigo + ':' + l.competencia, { chave: 'mes:' + l.codigo + ':' + l.competencia, codigo: l.codigo, empresa: l.empresa, competencia: l.competencia,
      paraConferir: l.quantos, documentos: l.documentos, avisoId: '', avisoIds: [], desde: l.desde, dias, tom: tomDaEspera('equipe', dias) });
  }
  for (const c of avisos) {
    const e = envioAvisado(c)!;
    const documentos = e.documentos.map(x => x.nome).filter(n => visao.includes(setorDoNomeDoDocumento(n)));
    for (const codigo of c.codigos.length ? [c.codigos[0]] : []) {
      const chave = codigo + ':' + e.competencia;
      const ja = meses.get(chave);
      if (ja) { ja.avisoId ||= c.id; ja.avisoIds.push(c.id); continue; }
      const dias = diasDesde(c.criadoEm, agora);
      meses.set(chave, { chave: 'mes:' + chave, codigo, empresa: c.empresa, competencia: e.competencia, paraConferir: 0, documentos,
        avisoId: c.id, avisoIds: [c.id], desde: c.criadoEm, dias, tom: tomDaEspera('equipe', dias) });
    }
  }
  fila.meses = [...meses.values()].sort(maisAntigoPrimeiro);
  fila.arquivos = soltos.filter(r => diasDesde(r.recebidoEm, agora) <= SOLTO_ATE_DIAS).map(r => {
    const dias = diasDesde(r.recebidoEm, agora);
    return { chave: 'arquivo:' + r.id, id: r.id, codigo: r.codigo, empresa: r.empresa, nome: r.nome,
      oQue: r.guia || (ac.TIPOS_DE_ENVIO.find(t => t.valor === r.tipo)?.rotulo ?? 'Arquivo'), desde: r.recebidoEm, dias, tom: tomDaEspera('equipe', dias) };
  }).sort(maisAntigoPrimeiro);
  return fila;
}

/** Quantas coisas esperam a equipe (o número da aba; zero não aparece). */
export const aFazer = (f: FilaDoSetor): number => f.pedidos.length + f.meses.length + f.arquivos.length;

// ---------- o mês de cada empresa (Fiscal e Contábil) ----------

/** O que o cadastro da empresa diz sobre a relação de documentos. */
export interface RelacaoDaEmpresa {
  /** o passo a passo do Enviar documentos está ligado para a empresa */
  ligada: boolean;
  empresa: ac.EmpresaDaRelacao;
  desmarcados: readonly string[];
  /** os vistos da equipe: '2026-11:entradas' */
  conferidos: readonly string[];
}

export interface ItemDoMes {
  item: { id: string; rotulo: string };
  situacao: ac.SituacaoNaRelacao;
  arquivos: { r: RecebidoDoCliente; nome: string }[];
  /** o arquivo aprovado já confere: o visto não sai por aqui */
  peloArquivo: boolean;
}

export interface MesDaEmpresa {
  codigo: number;
  nome: string;
  itens: ItemDoMes[];
  conferidos: number;
  paraConferir: number;
  /** o que ainda não chegou (o recusado volta a faltar) */
  faltam: number;
  /** tudo conferido */
  completa: boolean;
  ligada: boolean;
  /** 'Checklist desligado', '2 para conferir · faltam 3', 'Tudo conferido' */
  resumo: string;
}

/** A relação do mês de uma empresa: o que ela pede, o que chegou e o que a equipe já conferiu. */
export function mesDaEmpresa(e: { codigo: number; nome: string }, rel: RelacaoDaEmpresa, recebidos: readonly RecebidoDoCliente[], competencia: string): MesDaEmpresa {
  const envios = recebidos.filter(r => r.codigo === e.codigo);
  const itens = ac.relacaoDaEmpresa(rel.empresa, rel.desmarcados, competencia);
  const linha = (item: { id: string; rotulo: string }, arquivos: readonly RecebidoDoCliente[], nome: (n: string) => string): ItemDoMes => {
    const marcado = rel.conferidos.includes(competencia + ':' + item.id);
    // um arquivo aprovado não confere os outros do mesmo documento que ainda esperam (o cliente continua lendo "conferido")
    const noCliente = ac.situacaoDoItem(envios, item.id, competencia, marcado);
    const situacao = !marcado && noCliente === 'conferido' && arquivos.some(esperaConferir) ? 'enviado' : noCliente;
    return { item: { id: item.id, rotulo: item.rotulo }, situacao, arquivos: arquivos.map(r => ({ r, nome: nome(r.nome) })), peloArquivo: !marcado && situacao === 'conferido' };
  };
  const linhas = itens.map(i => linha(i, ac.enviosDoItem(envios, i.id, competencia) as RecebidoDoCliente[], ac.nomeNaListaDaRelacao));
  // as situações especiais (veículo, empréstimo, sócio…): só as que o cliente mandou no mês
  for (const f of ac.especiaisDoMes(envios, competencia)) linhas.push(linha(f.item, f.arquivos, ac.nomeSemPrefixoDaRelacao));
  // o que chegou por um documento que a relação não pede mais não some
  for (const f of ac.foraDaRelacaoDoMes(envios, itens, competencia)) linhas.push(linha(f.item, f.arquivos, ac.nomeNaListaDaRelacao));
  const conta = (s: ac.SituacaoNaRelacao) => linhas.filter(l => l.situacao === s).length;
  const conferidos = conta('conferido'), paraConferir = conta('enviado'), faltam = conta('falta') + conta('recusado');
  const completa = linhas.length > 0 && conferidos === linhas.length;
  return {
    codigo: e.codigo, nome: e.nome, itens: linhas, conferidos, paraConferir, faltam, completa, ligada: rel.ligada,
    resumo: juntar([!rel.ligada && 'Checklist desligado', paraConferir > 0 && paraConferir + ' para conferir', rel.ligada && faltam > 0 && (faltam === 1 ? 'falta 1' : 'faltam ' + faltam)])
      || (completa ? 'Tudo conferido' : ''),
  };
}

export type FiltroDoMes = 'conferir' | 'faltando' | 'completas' | 'todas';
export const FILTROS_DO_MES: readonly { valor: FiltroDoMes; rotulo: string }[] = [
  { valor: 'conferir', rotulo: 'Para conferir' }, { valor: 'faltando', rotulo: 'Faltando documento' }, { valor: 'completas', rotulo: 'Completas' },
];
export const noFiltroDoMes = (m: MesDaEmpresa, f: FiltroDoMes): boolean =>
  f === 'todas' || (f === 'conferir' ? m.paraConferir > 0 : f === 'faltando' ? m.ligada && m.faltam > 0 : m.completa);

/** As empresas do mês em ordem: as que têm arquivo para conferir primeiro, depois as incompletas, e as completas no fim. */
export const ordemDoMes = (a: MesDaEmpresa, b: MesDaEmpresa) => b.paraConferir - a.paraConferir || Number(a.completa) - Number(b.completa) || a.codigo - b.codigo;

// ---------- os documentos do DP que o cliente recebe ----------

export interface ArquivoDoDpNaPasta { id: string; nome: string; pasta: string; tamanho: number }

export interface DpDaEmpresa {
  codigo: number;
  nome: string;
  /** o que está na Área do Cliente neste mês, na ordem em que o cliente vê */
  grupos: { categoria: ac.CategoriaDoDp; rotulo: string; arquivos: ArquivoDoDpNaPasta[] }[];
  total: number;
  /** 'Folha de pagamento, Recibos de pagamento e FGTS' ('' = nada no mês) */
  resumo: string;
}

/** O que o cliente recebe do DP no mês: os arquivos da pasta DEPARTAMENTO PESSOAL da empresa, pela categoria que a Área mostra. */
export function dpDaEmpresa(e: { codigo: number; nome: string }, arquivos: readonly ArquivoDoDpNaPasta[]): DpDaEmpresa {
  const doDp = arquivos.filter(a => ac.ehDoDp(a.pasta));
  const grupos = ac.ORDEM_DAS_CATEGORIAS_DP.map(categoria => ({
    categoria, rotulo: ac.ROTULO_DA_CATEGORIA_DP[categoria],
    arquivos: doDp.filter(a => ac.categoriaDoArquivoDp(a.nome, a.pasta) === categoria).sort((x, y) => x.nome.localeCompare(y.nome)),
  })).filter(g => g.arquivos.length);
  const nomes = grupos.map(g => g.rotulo);
  return { codigo: e.codigo, nome: e.nome, grupos, total: doDp.length,
    resumo: nomes.length <= 1 ? nomes.join('') : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] };
}

/** O mês que fechou: é o que a equipe está juntando. */
export function mesAnterior(agora: Date): string {
  const d = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
export const mesDeHoje = (agora: Date): string => agora.getFullYear() + '-' + String(agora.getMonth() + 1).padStart(2, '0');

// ---------- o planilhão (30/12/2026) ----------
// "Depois coloque um planilhao com o check de cada um que foi conferido e aceito, para que todos os setores tenham acesso a suas
// empresas": uma linha por empresa, uma coluna por documento, os três setores lado a lado.

/** O que a casa do planilhão mostra. 'nada' = a empresa não manda esse documento. */
export type SituacaoNaCasa = 'nada' | 'falta' | 'conferir' | 'recusado' | 'conferido';

export interface CasaDoPlanilhao {
  coluna: string;
  situacao: SituacaoNaCasa;
  /** os documentos da casa: com dois bancos, os dois extratos ficam na mesma */
  itens: ItemDoMes[];
  /** '1/2': com mais de um documento, quantos já foram conferidos ('' = um só, ou nenhum conferido, ou todos) */
  parte: string;
  /** o que a casa diz ao passar o mouse: 'Extrato Sicoob: conferido · Extrato Itaú: falta' */
  dica: string;
}
export interface ColunaDoPlanilhao { id: string; rotulo: string; setor: Setor }
export interface LinhaDoPlanilhao { codigo: number; nome: string; casas: CasaDoPlanilhao[] }

const COLUNAS: readonly (ColunaDoPlanilhao & { tem: (item: string) => boolean })[] = [
  { id: 'entradas', rotulo: 'Entradas', setor: 'fiscal', tem: i => i === 'entradas' },
  { id: 'saidas', rotulo: 'Saídas', setor: 'fiscal', tem: i => i === 'saidas' },
  { id: 'nfse', rotulo: 'NFS-e', setor: 'fiscal', tem: i => i === 'nfse' },
  { id: 'outras-notas', rotulo: 'Outras notas', setor: 'fiscal', tem: i => setorDoDocumento(i) === 'fiscal' && !['entradas', 'saidas', 'nfse'].includes(i) },
  { id: 'extrato', rotulo: 'Extratos', setor: 'contabil', tem: i => /^extrato(-|$)/.test(i) },
  { id: 'comprovantes', rotulo: 'Comprovantes', setor: 'contabil', tem: i => /^comprovantes(-|$)/.test(i) },
  { id: 'distribuicao', rotulo: 'Lucros', setor: 'contabil', tem: i => i === 'distribuicao' },
  { id: 'outros', rotulo: 'Outros', setor: 'contabil', tem: i => setorDoDocumento(i) === 'contabil' && !/^(extrato|comprovantes)(-|$)|^distribuicao$/.test(i) },
];
const SITUACAO_ESCRITA: Record<ac.SituacaoNaRelacao, string> = { falta: 'falta', recusado: 'recusado', enviado: 'para conferir', conferido: 'conferido' };

/** A casa pelo que pede ação primeiro: conferir, depois o recusado, depois o que falta; só fica conferida com tudo conferido. */
export function casaDoPlanilhao(coluna: string, itens: ItemDoMes[], ligada: boolean): CasaDoPlanilhao {
  const tem = (s: ac.SituacaoNaRelacao) => itens.some(i => i.situacao === s);
  const conferidos = itens.filter(i => i.situacao === 'conferido').length;
  const situacao: SituacaoNaCasa = tem('enviado') ? 'conferir' : tem('recusado') ? 'recusado' : tem('falta') ? (ligada ? 'falta' : conferidos ? 'conferido' : 'nada') : itens.length ? 'conferido' : 'nada';
  return { coluna, itens, situacao, parte: ligada && conferidos > 0 && conferidos < itens.length ? conferidos + '/' + itens.length : '',
    dica: itens.map(i => i.item.rotulo + ': ' + SITUACAO_ESCRITA[i.situacao]).join(' · ') };
}

/** O planilhão do mês: só as colunas que alguma empresa usa, na ordem Fiscal, Contábil. */
export function planilhao(meses: readonly MesDaEmpresa[]): { colunas: ColunaDoPlanilhao[]; linhas: LinhaDoPlanilhao[] } {
  const usadas = COLUNAS.filter(c => meses.some(m => m.itens.some(i => c.tem(i.item.id))));
  return {
    colunas: usadas.map(({ id, rotulo, setor }) => ({ id, rotulo, setor })),
    linhas: meses.map(m => ({ codigo: m.codigo, nome: m.nome, casas: usadas.map(c => casaDoPlanilhao(c.id, m.itens.filter(i => c.tem(i.item.id)), m.ligada)) })),
  };
}

/** O filtro do planilhão olha só as colunas do setor de quem está vendo. */
export function linhaNoFiltro(l: LinhaDoPlanilhao, colunas: readonly ColunaDoPlanilhao[], setor: Setor, f: FiltroDoMes): boolean {
  const minhas = l.casas.filter((c, i) => colunas[i].setor === setor && c.situacao !== 'nada');
  if (f === 'todas') return true;
  if (f === 'conferir') return minhas.some(c => c.itens.some(i => i.situacao === 'enviado'));
  if (f === 'faltando') return minhas.some(c => c.itens.some(i => i.situacao === 'falta' || i.situacao === 'recusado'));
  return minhas.length > 0 && minhas.every(c => c.situacao === 'conferido');
}
/** Quem tem documento do setor para conferir primeiro; o resto pelo código. */
export const ordemDoPlanilhao = (colunas: readonly ColunaDoPlanilhao[], setor: Setor) => (a: LinhaDoPlanilhao, b: LinhaDoPlanilhao) =>
  Number(linhaNoFiltro(b, colunas, setor, 'conferir')) - Number(linhaNoFiltro(a, colunas, setor, 'conferir')) || a.codigo - b.codigo;

/** As colunas do DP no planilhão: o que já está na pasta do mês e o cliente vê no RH da Área dele. */
export const COLUNAS_DO_DP: readonly { id: string; rotulo: string; tem: (c: ac.CategoriaDoDp) => boolean }[] = [
  { id: 'folha', rotulo: 'Folha', tem: c => c === 'folha' || c === 'recibo' },
  { id: 'pro-labore', rotulo: 'Pró-labore', tem: c => c === 'pro-labore' },
  { id: 'fgts', rotulo: 'FGTS', tem: c => c === 'fgts' },
  { id: 'inss', rotulo: 'INSS', tem: c => c === 'inss' },
  { id: 'outros-dp', rotulo: 'Outros', tem: c => !['folha', 'recibo', 'pro-labore', 'fgts', 'inss'].includes(c) },
];
