// Ações: tudo que a pessoa faz na Conferência e muda a empresa.
// No original cada ação mudava emp() no lugar, em ~40 lugares, e chamava save()
// (que regravava o documento inteiro). Aqui cada ação é uma função pura:
// recebe a empresa, devolve a empresa nova. Quem guarda é o repositório.
import { lancN, nomeNorm } from '../formatos';
import { SERV_CAT, SV } from './tabelas/servicos';
import type { Conta, Empresa, TipoDeNotas, EstadoVerificacao, FiltroMovimento, Nota, NotaServico, RegistroImportacao, TipoNotaFiscal, TipoServico } from './tipos';
import { registrarHist } from './regras/auditoria';
import { verifChave } from './regras/conciliacao';
import { chaveDoPeriodo, contasDaNatureza, empresaNuncaAberta, listaTipo } from './regras/empresa';
import { assinaturaBalancete, type ModoImportacao } from './regras/importacao';
import { catDoPart, catFixa, chaveContaCat, participantesDasNotas } from './regras/servicos';
import { contaCertaDoServico } from './regras/sugestaoDeConta';
import type { TipoVista } from './regras/vendaVista';

type Periodo = Pick<FiltroMovimento, 'dataDe' | 'dataAte' | 'meses'>;

function produzir(e: Empresa, fn: (x: Empresa) => void): Empresa {
  const x = structuredClone(e);
  fn(x);
  return x;
}

const ROTULO_TIPO: Record<TipoNotaFiscal, string> = { entradas: 'Entradas', saidas: 'Saídas' };

// ---------- entrar / sair ----------
/** Primeira abertura: fica marcada a pergunta do "Apagar ao sair". */
export function aoEntrar(e: Empresa): Empresa {
  return empresaNuncaAberta(e) ? produzir(e, x => { x.avisoBalPendente = true; }) : e;
}

/** Ao sair, com "Apagar ao sair" ligado, o balancete é descartado (o resto fica). */
export function aoSair(e: Empresa, agora: Date): Empresa {
  if (!e.contas.length || e.autoLimparBalancete === false) return e;
  return produzir(e, x => {
    x.importHistorico.push({ ts: agora.toISOString(), tipo: 'Balancete', qtd: x.contas.length, acao: 'excluido', auto: true });
    x.contas = [];
  });
}

export function definirPrestaServico(e: Empresa, sim: boolean): Empresa {
  return produzir(e, x => { x.prestaServico = sim; });
}

export function definirAutoLimpar(e: Empresa, ligado: boolean): Empresa {
  return produzir(e, x => { x.autoLimparBalancete = ligado; x.avisoBalPendente = false; });
}

// ---------- importação ----------
export function importarBalancete(e: Empresa, lista: Conta[], agora: Date, aviso?: string): Empresa {
  return produzir(e, x => {
    x.contas = lista;
    for (const l of x.dp) {
      if (!l.travado) continue;
      const a = lista.find(c => c.codigo === l.conta);
      if (a) { l.nome = a.nome; l.dc = a.dc; }
    }
    // impressão digital do plano: fica guardada (não some ao sair) pra comparar com o próximo
    x.balanceteAssinatura = assinaturaBalancete(lista);
    x.balanceteAssinaturaTs = agora.toISOString();
    const reg: RegistroImportacao = { ts: agora.toISOString(), tipo: 'Balancete', qtd: lista.length, acao: 'importado' };
    if (aviso !== undefined) { reg.forcado = true; reg.aviso = aviso; }
    x.importHistorico.push(reg);
  });
}

export function apagarBalancete(e: Empresa, agora: Date): Empresa {
  return produzir(e, x => {
    x.importHistorico.push({ ts: agora.toISOString(), tipo: 'Balancete', qtd: x.contas.length, acao: 'excluido' });
    x.contas = [];
  });
}

export function importarNotas(e: Empresa, tipo: TipoNotaFiscal, notas: Nota[], adicionadas: number, modo: ModoImportacao, agora: Date): Empresa {
  return produzir(e, x => {
    const reg: RegistroImportacao = { ts: agora.toISOString(), tipo: ROTULO_TIPO[tipo], qtd: adicionadas, acao: 'importado' };
    if (modo === 'sobrepor') { reg.modo = 'sobreposto'; reg.substituidas = x[tipo].length; }
    x[tipo] = notas;
    x.importHistorico.push(reg);
  });
}

export function apagarNotas(e: Empresa, tipo: TipoNotaFiscal, agora: Date): Empresa {
  return produzir(e, x => {
    x.importHistorico.push({ ts: agora.toISOString(), tipo: ROTULO_TIPO[tipo], qtd: x[tipo].length, acao: 'excluido' });
    x[tipo] = [];
  });
}

/** Marca (ou desmarca) que a empresa não teve notas daquele tipo no período (Clara, 29/10/2026). */
export function marcarSemNotas(e: Empresa, tipo: TipoDeNotas, meses: readonly string[], sem: boolean): Empresa {
  const chave = chaveDoPeriodo(meses);
  if (!chave) return e;
  return produzir(e, x => {
    const m = { ...(x.semNotasNoPeriodo || {}) };
    if (sem) m[tipo] = chave; else delete m[tipo];
    if (Object.keys(m).length) x.semNotasNoPeriodo = m; else delete x.semNotasNoPeriodo;
  });
}

/** Marca (ou desmarca) um mês sem notas daquele tipo: o aviso do mês faltando deixa de acusar. */
export function marcarMesSemNotas(e: Empresa, tipo: TipoDeNotas, mes: string, sem: boolean): Empresa {
  if (!/^\d{4}-\d{2}$/.test(mes)) return e;
  return produzir(e, x => {
    const todos = { ...(x.mesesSemNotas || {}) };
    const lista = (todos[tipo] || []).filter(m => m !== mes);
    if (sem) lista.push(mes);
    if (lista.length) todos[tipo] = lista.sort(); else delete todos[tipo];
    if (Object.keys(todos).length) x.mesesSemNotas = todos; else delete x.mesesSemNotas;
  });
}

export function importarServicos(e: Empresa, tipo: TipoServico, notas: NotaServico[], adicionadas: number, modo: ModoImportacao, agora: Date): Empresa {
  const campo = SV[tipo].campo;
  return produzir(e, x => {
    const reg: RegistroImportacao = { ts: agora.toISOString(), tipo: SV[tipo].rotulo, qtd: adicionadas, acao: 'importado' };
    if (modo === 'sobrepor') { reg.modo = 'sobreposto'; reg.substituidas = x[campo].length; }
    x[campo] = notas;
    x.importHistorico.push(reg);
  });
}

export function apagarServicos(e: Empresa, tipo: TipoServico, agora: Date): Empresa {
  const campo = SV[tipo].campo;
  return produzir(e, x => {
    x.importHistorico.push({ ts: agora.toISOString(), tipo: SV[tipo].rotulo, qtd: x[campo].length, acao: 'excluido' });
    x[campo] = [];
  });
}

// ---------- cadastro: naturezas × contas ----------
export function vincularConta(e: Empresa, k: string, codigo: string): Empresa {
  return produzir(e, x => {
    const atuais = contasDaNatureza(x, k).slice();
    if (atuais.indexOf(codigo) < 0) atuais.push(codigo);
    x.naturezaConta[k] = atuais;
    delete x.naoContabil[k];
  });
}

export function desvincularConta(e: Empresa, k: string, codigo: string): Empresa {
  return produzir(e, x => {
    const atuais = contasDaNatureza(x, k).filter(c => c !== codigo);
    // no serviço, a lista vazia guarda que a pessoa tirou a conta: o adaptarServicos não liga de novo
    if (atuais.length || k.startsWith('serv|')) x.naturezaConta[k] = atuais; else delete x.naturezaConta[k];
  });
}

export function marcarNaoContabil(e: Empresa, k: string, marcar: boolean): Empresa {
  return produzir(e, x => { if (marcar) x.naoContabil[k] = true; else delete x.naoContabil[k]; });
}

/** Uma nota que não vai para o Contábil (o Verificar por conta tira ela da conferência), ou volta; fica no histórico. */
export function marcarNotaNaoContabil(e: Empresa, chave: string, marcar: boolean, texto: string, agora: Date): Empresa {
  if (!!(e.naoContabilNotas || {})[chave] === marcar) return e;
  return produzir(e, x => {
    const m = { ...(x.naoContabilNotas || {}) };
    if (marcar) m[chave] = true; else delete m[chave];
    x.naoContabilNotas = m;
    x.confHistorico = registrarHist(x.confHistorico, 'naocontabil|' + chave, texto, marcar, agora, 'verificacao');
  });
}

export function alternarVendaVista(e: Empresa): Empresa {
  return produzir(e, x => { x.vendaVista.ativo = !x.vendaVista.ativo; });
}

/** Grava (ou remove, com valor vazio) o lançamento à vista/a prazo de um CFOP de venda. */
export function gravarLancVista(e: Empresa, k: string, t: TipoVista, valor: string): { empresa: Empresa; mudou: boolean; mensagem: string } {
  const novo = String(valor || '').replace(/\D/g, '');
  const rot = t === 'prazo' ? 'Lançamento a prazo' : 'Lançamento à vista';
  const atual = ((t === 'prazo' ? e.vendaVista.prazo : e.vendaVista.lancs) || {})[k] || '';
  if (novo === atual) return { empresa: e, mudou: false, mensagem: '' };
  const empresa = produzir(e, x => {
    const v = x.vendaVista;
    if (!v.prazo) v.prazo = {};
    const l = t === 'prazo' ? v.prazo : v.lancs;
    if (novo) l[k] = novo; else delete l[k];
  });
  return { empresa, mudou: true, mensagem: novo ? rot + ': ' + novo + '.' : rot + ' removido.' };
}

// ---------- cadastro: serviços ----------
export function colocarNaCategoria(e: Empresa, t: TipoServico, cat: string, nome: string): Empresa {
  if (catFixa(t, nome)) return e; // Honorário é permanente
  return produzir(e, x => {
    const m = (x.servCat[t] = x.servCat[t] || {});
    m[nomeNorm(nome)] = { cat, nome };
  });
}

export function tirarDaCategoria(e: Empresa, t: TipoServico, nome: string): Empresa {
  // fica guardado na geral (e não apagado): o adaptarServicos não põe de novo o que a pessoa tirou
  return produzir(e, x => { const m = (x.servCat[t] = x.servCat[t] || {}); m[nomeNorm(nome)] = { cat: 'geral', nome }; });
}

/**
 * O Cadastro › Tomados/Prestados se arruma sozinho (Vitor, 07/12/2026, a "Locação de sistemas" da 237 sem conta vinculada: "já adapta
 * direto lá na config de cadastros, ao invés de eu adicionar manualmente"):
 *   - o fornecedor novo com todas as notas no lançamento de um tipo (503 = Locação de sistemas) entra nesse tipo;
 *   - o tipo com notas e sem conta ganha a conta do plano, quando só uma serve.
 * O que a pessoa já escolheu ou tirou não muda. feitos: o que mudou, para o aviso; nada a fazer devolve a mesma empresa.
 */
export function adaptarServicos(e: Empresa): { empresa: Empresa; feitos: string[] } {
  const feitos: string[] = [];
  if (!e.contas.length) return { empresa: e, feitos };
  let nova = e;
  for (const t of ['tomados', 'prestados'] as const) {
    const parts = participantesDasNotas(nova, t);
    for (const k of Object.keys(parts)) {
      const p = parts[k];
      if (catFixa(t, p.nome) || Object.hasOwn((nova.servCat || {})[t] || {}, k)) continue;
      const lancs = Object.keys(p.lancs);
      const cats = lancs.length === 1 && lancs[0] !== SV[t].lancPadrao ? SERV_CAT[t].filter(x => x.lanc === lancs[0] && x.id !== 'geral' && !x.travado) : [];
      if (cats.length !== 1 || listaTipo(nova, t).some(n => nomeNorm(n.nome) === k && !lancN(n.lanc))) continue;
      nova = colocarNaCategoria(nova, t, cats[0].id, p.nome);
      feitos.push(p.nome + ' → ' + cats[0].nome);
    }
    const usadas = new Set(Object.keys(parts).map(k => catDoPart(nova, t, parts[k].nome)));
    for (const cat of SERV_CAT[t]) {
      const chave = chaveContaCat(t, cat.id);
      if (!usadas.has(cat.id) || nova.naturezaConta[chave] !== undefined) continue;
      const conta = contaCertaDoServico(t, cat.id, nova.contas);
      if (!conta) continue;
      nova = vincularConta(nova, chave, conta.codigo);
      feitos.push(cat.nome + ' → ' + conta.codigo + ' — ' + conta.nome);
    }
  }
  return { empresa: nova, feitos };
}

/** O tipo opcional de serviço que a empresa tem (o "Adicionar tipo"; 01/12/2026). */
export function adicionarTipoDeServico(e: Empresa, t: TipoServico, id: string): Empresa {
  return produzir(e, x => {
    const atuais = ((x.servTipos || {})[t] || []).slice();
    if (atuais.indexOf(id) < 0) atuais.push(id);
    x.servTipos = { ...(x.servTipos || {}), [t]: atuais };
  });
}

/** Tira o tipo que a empresa adicionou (a conta e os fornecedores ficam: com eles, o tipo continua aparecendo). */
export function tirarTipoDeServico(e: Empresa, t: TipoServico, id: string): Empresa {
  return produzir(e, x => {
    const atuais = ((x.servTipos || {})[t] || []).filter(c => c !== id);
    x.servTipos = { ...(x.servTipos || {}), [t]: atuais };
  });
}

// ---------- lançamentos automáticos ----------
export function gravarDp(e: Empresa, lanc: string, codigo: string): Empresa {
  return produzir(e, x => {
    const ex = x.dp.find(l => l.lanc === lanc);
    if (!codigo) { if (ex) x.dp = x.dp.filter(l => l.lanc !== lanc); return; }
    const conta = x.contas.find(c => c.codigo === codigo);
    if (ex) { ex.conta = codigo; ex.nome = conta ? conta.nome : ''; ex.dc = conta ? conta.dc : 'D'; }
    else x.dp.push({ lanc, conta: codigo, nome: conta ? conta.nome : '', dc: conta ? conta.dc : 'D', travado: true });
  });
}

export function aplicarSugestoesDp(e: Empresa, sugestoes: { lanc: string; conta: Conta }[]): Empresa {
  return produzir(e, x => { for (const s of sugestoes) x.dp.push({ lanc: s.lanc, conta: s.conta.codigo, nome: s.conta.nome, dc: s.conta.dc, travado: true }); });
}

// ---------- movimento: marcas ----------
/** Nota fora do padrão (ou o grupo) marcada como corrigida. chaves = "tipo|chave da nota". */
export function marcarCorrigido(e: Empresa, chaves: string[], marcado: boolean, chaveHist: string, texto: string, agora: Date): Empresa {
  return produzir(e, x => {
    for (const key of chaves) {
      const pos = x.divResolvidos.indexOf(key);
      if (marcado) { if (pos < 0) x.divResolvidos.push(key); } else if (pos >= 0) x.divResolvidos.splice(pos, 1);
    }
    x.confHistorico = registrarHist(x.confHistorico, chaveHist, texto, marcado, agora, 'divergencia');
  });
}

/** Marca sozinho as naturezas que bateram com o balancete. */
export function marcarAutomaticos(e: Empresa, itens: { chave: string; texto: string }[], agora: Date): Empresa {
  if (!itens.length) return e;
  return produzir(e, x => {
    for (const it of itens) {
      if (x.confMarcados.indexOf(it.chave) > -1 || x.confAutoRecusados.indexOf(it.chave) > -1) continue;
      x.confMarcados.push(it.chave);
      x.confAutoMarcados.push(it.chave);
      x.confHistorico.push({ ts: agora.toISOString(), chave: it.chave, texto: it.texto, acao: 'marcado', origem: 'automatico' });
    }
  });
}

/** Auditoria › Remover: tira a marcação automática e ela não volta sozinha. */
export function removerMarcaAutomatica(e: Empresa, chave: string, texto: string, agora: Date): Empresa {
  return produzir(e, x => {
    let p = x.confMarcados.indexOf(chave); if (p > -1) x.confMarcados.splice(p, 1);
    p = x.confAutoMarcados.indexOf(chave); if (p > -1) x.confAutoMarcados.splice(p, 1);
    if (x.confAutoRecusados.indexOf(chave) < 0) x.confAutoRecusados.push(chave);
    x.confHistorico.push({ ts: agora.toISOString(), chave, texto, acao: 'desmarcado', origem: 'manual' });
  });
}

/** Resultado do Verificar por conta (Ok / Conferido / desfeito), por período. */
export function gravarVerificacao(e: Empresa, p: Periodo, conta: string, estado: EstadoVerificacao | null, texto: string, agora: Date): Empresa {
  const ch = verifChave(p, conta);
  const antes = (e.verifConta || {})[ch] || null;
  if (antes === estado) return e;
  return produzir(e, x => {
    if (estado) x.verifConta[ch] = estado; else delete x.verifConta[ch];
    x.confHistorico = registrarHist(x.confHistorico, 'verif|' + ch, texto, !!estado, agora, 'verificacao');
  });
}
