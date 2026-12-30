// O checklist nos Detalhes da tarefa (Vitor, 02/12/2026: "Na descrição da tarefa, coloque a opção check list"). Os itens
// ficam no próprio texto da descrição, uma linha cada, no jeito do Markdown ("- [ ] fazer" e "- [x] feito"): o banco, as
// regras do Firestore, o histórico e o limite de tamanho não mudam, e quem lê o texto puro (o aviso, a lista dos
// colaboradores) ainda entende. Aqui só separar o texto dos itens e juntar de volta; a tela é que desenha as caixinhas.
import { DUAS_CASAS } from '../../formatos';

export interface ItemDoChecklist {
  feito: boolean; texto: string;
  /** quem responde por este item, na tarefa em conjunto (o uid; Vitor, 10/12/2026: "no checklist o criador da tarefa deve colocar
   *  quem e o responsavel em cada linha"); gravado no fim da linha como " @{uid}" */
  quem?: string;
  /** o título em cima dele ("9000 CLIENTES": a sintética do balancete; Vitor, 11/12/2026: "coloca como titulo"); no texto, uma linha
   *  ":: 9000 CLIENTES" antes do primeiro item, e ":: " sozinha onde o grupo acaba */
  grupo?: string;
}

/** a linha do título de um grupo de itens */
const GRUPO = /^::(?: (.*))?$/;

/** o responsável no fim da linha do item: " @{uid}" */
const QUEM = /^(.*?) ?@\{([A-Za-z0-9_-]{1,128})\}$/;
export interface DescricaoComChecklist { texto: string; itens: ItemDoChecklist[] }

/** "- [ ] texto", "* [x] texto" ou "[ ] texto" (com ou sem o traço; o x maiúsculo ou minúsculo) */
const LINHA = /^\s*(?:[-*]\s*)?\[( |x|X)\]\s?(.*)$/;

/** a descrição → o texto livre (as outras linhas, na ordem) e os itens do checklist (na ordem em que aparecem) */
export function separar(descricao: string): DescricaoComChecklist {
  const texto: string[] = [];
  const itens: ItemDoChecklist[] = [];
  let grupo = '';
  for (const linha of (descricao || '').split('\n')) {
    const m = LINHA.exec(linha);
    const g = m ? null : GRUPO.exec(linha);
    // o fim do item fica como está: cortar ali comia o espaço de quem está digitando (03/12/2026)
    if (m) {
      const q = QUEM.exec(m[2]);
      itens.push({ feito: m[1] !== ' ', ...(q ? { texto: q[1], quem: q[2] } : { texto: m[2] }), ...(grupo ? { grupo } : {}) });
    }
    else if (g) grupo = (g[1] || '').trim();
    else texto.push(linha);
  }
  // a linha em branco que separa o texto dos itens é do juntar, não do texto
  if (itens.length && texto.length && texto[texto.length - 1] === '' && texto.length > 1) texto.pop();
  return { texto: itens.length ? texto.join('\n') : descricao || '', itens };
}

/** a mesma descrição com todos os itens desmarcados, sem mexer no resto (a próxima da recorrente; 28/12/2026) */
export const desmarcarTudo = (descricao: string): string =>
  descricao.split('\n').map(l => (LINHA.test(l) ? l.replace(/\[[xX]\]/, '[ ]') : l)).join('\n');

/** o texto livre e os itens → a descrição gravada (o texto primeiro, depois os itens, cada um na sua linha) */
export function juntar(texto: string, itens: readonly ItemDoChecklist[]): string {
  if (!itens.length) return texto;
  let grupo = '';
  const linhas = itens.map(i => {
    const g = (i.grupo || '').replace(/\s+/g, ' ').trim(), titulo = g === grupo ? '' : g ? ':: ' + g + '\n' : '::\n';
    grupo = g;
    return titulo + '- [' + (i.feito ? 'x' : ' ') + '] ' + i.texto.replace(/\s*\n\s*/g, ' ') + (i.quem ? ' @{' + i.quem + '}' : '');
  });
  return (texto ? texto + '\n\n' : '') + linhas.join('\n');
}

/**
 * As contas da sintética no checklist, cada uma embaixo do título do grupo dela: a que já está fica como está (o check, a observação,
 * o responsável) e só vai para o grupo; as outras entram. Os grupos vão para o fim, na ordem das contas.
 */
export function comContasEmGrupo(itens: readonly ItemDoChecklist[], contas: readonly { conta: Parameters<typeof itemDaConta>[0]; grupo: string }[]): ItemDoChecklist[] {
  const grupoDe = new Map(contas.map(x => [x.conta.codigo, x.grupo]));
  const grupos = [...new Set(contas.map(x => x.grupo))];
  const codigo = (i: ItemDoChecklist) => contaDoItem(i.texto)?.codigo ?? '';
  const destino = (i: ItemDoChecklist) => grupoDe.get(codigo(i)) ?? i.grupo ?? '';
  const ja = new Set(itens.map(codigo));
  return [
    ...itens.filter(i => !grupos.includes(destino(i))),
    ...grupos.flatMap(grupo => [
      ...itens.filter(i => destino(i) === grupo).map(i => ({ ...i, grupo })),
      ...contas.filter(x => x.grupo === grupo && !ja.has(x.conta.codigo)).map(x => ({ feito: false, texto: itemDaConta(x.conta), grupo })),
    ]),
  ];
}

/** quantos itens feitos de quantos (o "2/5" ao lado do rótulo) */
export function progresso(itens: readonly ItemDoChecklist[]): { feitos: number; total: number } {
  return { feitos: itens.filter(i => i.feito).length, total: itens.length };
}

/** o maior item que a tela deixa escrever */
export const MAIOR_ITEM = 300;

/**
 * A conta do balancete que quem recebe a tarefa vai revisar, como item do checklist (Vitor, 03/12/2026: o Contábil importa o
 * balancete ao delegar, marca as contas e escreve a observação de cada uma): "Revisar 21303 Rescisões a pagar (483,29 D): não
 * zera, conferir o TRCT". Sem observação, só a conta e o saldo; o que passar do tamanho do item é cortado no fim.
 */
export function itemDaConta(conta: { codigo: string; nome: string; valor: number; dc: 'D' | 'C' }, observacao = ''): string {
  const saldo = DUAS_CASAS.format(Math.abs(conta.valor)) + (Math.abs(conta.valor) >= 0.005 ? ' ' + conta.dc : '');
  const nome = conta.nome.replace(/\s+/g, ' ').trim();
  const obs = observacao.replace(/\s+/g, ' ').trim();
  const texto = 'Revisar ' + conta.codigo + (nome && nome !== conta.codigo ? ' ' + nome : '') + ' (' + saldo + ')' + (obs ? ': ' + obs : '');
  // com a marca de quem escreveu, cortar no fim comeria a marca e o comentário viraria o de outra pessoa
  return AUTOR.test(obs) ? texto : texto.slice(0, MAIOR_ITEM);
}

/** O item de conta do balancete, separado (a tela desenha o código, a conta, o saldo e a observação cada um no seu lugar). */
export interface ContaDoItem { codigo: string; nome: string; saldo: string; dc: '' | 'D' | 'C'; observacao: string }

const ITEM_DA_CONTA = /^Revisar (\d[\d.]*)(?: (.+?))? \((\d{1,3}(?:\.\d{3})*,\d{2})(?: ([DC]))?\)(?:: ?(.*))?$/;

/**
 * O item "Revisar 21303 Rescisões a pagar (483,29 D): não zera" separado (Vitor, 04/12/2026: "quando for balancete, tem como
 * fazer algo mais bonito? … conta (tem que ter algo para copiar), conta, saldo e observação mais separados"). O texto gravado
 * continua o mesmo; null quando o item não é de conta.
 */
export function contaDoItem(texto: string): ContaDoItem | null {
  const m = ITEM_DA_CONTA.exec(texto || '');
  if (!m) return null;
  return { codigo: m[1], nome: (m[2] || '').trim(), saldo: m[3], dc: (m[4] as 'D' | 'C') || '', observacao: (m[5] || '').trim() };
}

/** O item de conta de volta para o texto, com a observação nova (a conta e o saldo ficam como estavam). */
export function itemComObservacao(conta: ContaDoItem, observacao: string): string {
  const obs = observacao.replace(/\s*\n\s*/g, ' ');
  const texto = 'Revisar ' + conta.codigo + (conta.nome ? ' ' + conta.nome : '') + ' (' + conta.saldo + (conta.dc ? ' ' + conta.dc : '') + ')' + (obs.trim() ? ': ' + obs : '');
  // com a observação de cada pessoa, cortar no fim comeria a de outra: ali cada uma tem o seu limite
  return AUTOR.test(obs) ? texto : texto.slice(0, MAIOR_ITEM);
}

/**
 * O balancete importado de novo (Vitor, 11/12/2026: "reimportar, se tiver importado, da o aviso que o check sera perdido"): as contas
 * do checklist ficam com o saldo novo e sem o check; os comentários, o responsável e os outros itens ficam como estavam.
 */
export function comBalanceteNovo(descricao: string, contas: readonly Parameters<typeof itemDaConta>[0][]): string {
  const { texto, itens } = separar(descricao);
  return juntar(texto, itens.map(i => {
    const era = contaDoItem(i.texto);
    if (!era) return i;
    const nova = contas.find(x => x.codigo === era.codigo);
    const novo = nova && contaDoItem(itemDaConta(nova));
    return { ...i, feito: false, ...(novo ? { texto: itemComObservacao(novo, era.observacao) } : {}) };
  }));
}

/** a marca que começa a observação de cada pessoa, dentro da observação da conta: "@obs{uid|2026-12-11T11:20Z} texto" (a hora de
 * quando escreveu, em UTC; sem ela, não se sabe quando) */
const AUTOR = /@obs\{([A-Za-z0-9_-]{1,128})(?:\|([0-9T:Z-]{1,20}))?\}/;

/** A observação da conta por pessoa: a sem autor (a de antes, que não diz quem escreveu) e a de cada um, na ordem. */
export interface ObservacoesDaConta { semAutor: string; porPessoa: { uid: string; texto: string; em?: string }[] }

/**
 * A observação separada por quem escreveu (Vitor, 11/12/2026: "Tem observacoes que eu faco e que clara faz, tem como separar
 * isso?"): "olhar @obs{u1} Muito alto @obs{u2} Conferido" → a sem autor "olhar", a da u1 e a da u2.
 */
export function observacoesDaConta(observacao: string): ObservacoesDaConta {
  const partes = (observacao || '').split(new RegExp(AUTOR.source, 'g'));
  const porPessoa: ObservacoesDaConta['porPessoa'] = [];
  for (let i = 1; i < partes.length; i += 3) {
    const em = partes[i + 1], texto = partes[i + 2].trim();
    porPessoa.push({ uid: partes[i], texto, ...(em ? { em } : {}) });
  }
  return { semAutor: partes[0].trim(), porPessoa };
}

/** As observações de volta para o texto da conta (a vazia sai; a sem autor vem primeiro). */
export function juntarObservacoes({ semAutor, porPessoa }: ObservacoesDaConta): string {
  // quem escrever a própria marca no texto não se passa por outra pessoa; e o limite é o de cada um
  const limpo = (t: string) => t.replace(new RegExp(AUTOR.source, 'g'), '').replace(/\s+/g, ' ').trim().slice(0, MAIOR_ITEM);
  return [limpo(semAutor), ...porPessoa.filter(x => limpo(x.texto)).map(x => '@obs{' + x.uid + (x.em ? '|' + x.em : '') + '} ' + limpo(x.texto))].filter(Boolean).join(' ');
}

/** A hora de agora como vai na marca (até o minuto). */
export const horaDaObservacao = (agora = new Date()) => agora.toISOString().slice(0, 16) + 'Z';

/** O comentário novo no fim; a pessoa pode ter mais de um (Vitor, 11/12/2026: "deixa ver mais e adicionar comentario"). */
export function comComentario(observacao: string, uid: string, texto: string, em?: string): string {
  const o = observacoesDaConta(observacao);
  return juntarObservacoes({ ...o, porPessoa: [...o.porPessoa, { uid, texto, ...(em ? { em } : {}) }] });
}

/** O comentário n (a ordem do porPessoa) com o texto trocado, de quem é e quando ficam; vazio: excluído. */
export function comComentarioTrocado(observacao: string, n: number, texto: string): string {
  const o = observacoesDaConta(observacao);
  return juntarObservacoes({ ...o, porPessoa: o.porPessoa.map((x, k) => (k === n ? { ...x, texto } : x)) });
}

/** A sem autor passa a ser o primeiro comentário da pessoa. */
export function comAutor(observacao: string, uid: string): string {
  const o = observacoesDaConta(observacao);
  return juntarObservacoes({ semAutor: '', porPessoa: [{ uid, texto: o.semAutor }, ...o.porPessoa] });
}

/**
 * O que mudou no checklist, uma linha por mudança (Vitor, 11/12/2026: "separar quem fez o que da tarefa"): marcou, desmarcou,
 * observou, incluiu ou tirou. Vai para o histórico, que diz quem e quando; a conta é achada pelo código.
 */
export function mudancasDoChecklist(antes: string, depois: string): string[] {
  const chave = (i: ItemDoChecklist) => { const x = contaDoItem(i.texto); return x ? 'conta ' + x.codigo : i.texto.trim(); };
  const nome = (i: ItemDoChecklist) => nomeNoHistorico(i.texto);
  const eram = separar(antes).itens, sao = separar(depois).itens.filter(i => i.texto.trim());
  const linhas: string[] = [];
  for (const i of sao) {
    const era = eram.find(x => chave(x) === chave(i));
    if (!era) { linhas.push('Incluiu ' + nome(i)); continue; }
    if (era.feito !== i.feito) linhas.push((i.feito ? 'Marcou ' : 'Desmarcou ') + nome(i));
    const a = contaDoItem(era.texto), b = contaDoItem(i.texto);
    if (a && b && a.observacao !== b.observacao) {
      // o texto novo, de quem mudou a sua (a marca de quem escreveu fica de fora)
      const velhas = observacoesDaConta(a.observacao), novas = observacoesDaConta(b.observacao);
      // (dar um autor à de antes não é mudança de texto)
      const eram = [velhas.semAutor, ...velhas.porPessoa.map(x => x.texto)];
      const mudou = novas.porPessoa.find(x => !eram.includes(x.texto))?.texto
        ?? (novas.semAutor && !eram.includes(novas.semAutor) ? novas.semAutor : '');
      linhas.push(mudou ? 'Observou em ' + nome(i) + ': ' + mudou : 'Mudou a observação de ' + nome(i));
    }
  }
  for (const i of eram) if (i.texto.trim() && !sao.some(x => chave(x) === chave(i))) linhas.push('Tirou ' + nome(i));
  return linhas;
}

/** O nome do item no histórico: a conta pelo código e nome, o resto pelo texto. */
export function nomeNoHistorico(textoDoItem: string): string {
  const x = contaDoItem(textoDoItem);
  return x ? (x.codigo + ' ' + x.nome).trim() : textoDoItem.trim();
}

/** Quem marcou cada item por último, pelo histórico (as linhas do mudancasDoChecklist): o nomeNoHistorico → quem e quando. */
export function quemMarcou(historico: readonly { por: string; em: string; texto: string }[]): Map<string, { por: string; em: string }> {
  const r = new Map<string, { por: string; em: string }>();
  for (const h of historico) {
    // "Marcou Clara na tarefa em conjunto" e "Marcou como feita: …" são de outra coisa
    const m = /^(Marcou|Desmarcou) (?!como feita: )(.+)$/.exec(h.texto);
    if (!m || m[2].endsWith(' na tarefa em conjunto')) continue;
    if (m[1] === 'Marcou') r.set(m[2], { por: h.por, em: h.em }); else r.delete(m[2]);
  }
  return r;
}

/**
 * Quando o comentário sem a hora na marca foi escrito (Vitor, 11/12/2026: "deixa a hora e data do comentario tbm"), pelo histórico:
 * a linha "Observou em …" dele; sem ela (antes de o histórico dizer item por item), a última vez que quem escreveu mudou a descrição;
 * e, do criador que nunca mudou, a criação da tarefa. '' = não se sabe.
 */
export function quandoComentou(historico: readonly { por: string; em: string; texto: string }[], x: { item: string; texto: string; autor: string; criadaEm?: string }): string {
  const linha = 'Observou em ' + x.item + ': ' + x.texto;
  const ultima = (f: (h: { por: string; texto: string }) => boolean) => [...historico].reverse().find(h => h.por === x.autor && f(h))?.em;
  return ultima(h => h.texto === linha) ?? ultima(h => h.texto === 'Mudou a descrição') ?? x.criadaEm ?? '';
}

/**
 * Quem escreveu o comentário, pelo histórico (Vitor, 17/12/2026: "estao com a foto de clara... mas fui eu quem fiz"): a linha
 * "Observou em <item>: <texto>" diz quem salvou; os nomes de quem escreveu esse texto, o mais recente primeiro. O comentário de
 * antes das marcas de autor ficava com quem criou a tarefa, e na tarefa em conjunto isso pôs o de todos na foto do criador.
 */
export function quemObservou(historico: readonly { por: string; texto: string }[], item: string, texto: string): string[] {
  const linha = 'Observou em ' + item + ': ' + texto;
  const nomes: string[] = [];
  for (const h of [...historico].reverse()) if (h.texto === linha && !nomes.includes(h.por)) nomes.push(h.por);
  return nomes;
}

/** depois de quantas horas o item marcado some da lista */
export const HORAS_DO_FEITO = 24;

/**
 * Os itens na ordem da tela (Vitor, 11/12/2026: "quando a pessoa dar o check, sumir automaticamente depois de 24… quando da o check
 * e descer… deixar superior apenas as pendentes"): os pendentes em cima, os feitos embaixo e, à parte, os que já passaram das 24
 * horas (não saem da tarefa, só da vista). O i é o lugar do item no texto. marcadoEm vazio = não se sabe quando: fica à vista.
 */
export function emOrdem<T extends ItemDoChecklist>(itens: readonly T[], marcadoEm: (item: T) => string, agora: number): { pendentes: { item: T; i: number }[]; feitos: { item: T; i: number }[]; sumidos: { item: T; i: number }[] } {
  const todos = itens.map((item, i) => ({ item, i }));
  const passou = (x: T) => { const em = Date.parse(marcadoEm(x)); return Number.isFinite(em) && agora - em >= HORAS_DO_FEITO * 3600_000; };
  return {
    pendentes: todos.filter(x => !x.item.feito),
    feitos: todos.filter(x => x.item.feito && !passou(x.item)),
    sumidos: todos.filter(x => x.item.feito && passou(x.item)),
  };
}

// ---- a mesma descrição mudada por duas pessoas ao mesmo tempo (30/12/2026)

/** o que a pessoa mudou fica; o que ela não mexeu vem do banco */
const dosDois = <V>(partida: V, minha: V, banco: V): V => (minha === partida ? banco : minha);

/** Para cada item de a, o lugar dele em b (-1 = não está): pelo nome, e os de nome repetido pela ordem. */
function casarItens(a: readonly ItemDoChecklist[], b: readonly ItemDoChecklist[]): number[] {
  const livres = new Map<string, number[]>();
  b.forEach((x, k) => { const nome = nomeNoHistorico(x.texto); livres.set(nome, [...(livres.get(nome) || []), k]); });
  return a.map(x => livres.get(nomeNoHistorico(x.texto))?.shift() ?? -1);
}

/** O texto do item mudado dos dois lados: na conta, os comentários dos dois; no resto, o de quem salva. */
function juntarTextoDoItem(partida: string, minha: string, banco: string): string {
  if (minha.trim() === partida.trim()) return banco;
  if (banco.trim() === partida.trim()) return minha;
  const m = contaDoItem(minha), b = contaDoItem(banco), p = contaDoItem(partida);
  if (!m || !b) return minha;
  const doBanco = !!p && p.saldo === m.saldo && p.dc === m.dc ? b : m;
  const op = observacoesDaConta(p?.observacao || ''), om = observacoesDaConta(m.observacao), ob = observacoesDaConta(b.observacao);
  type Comentario = ObservacoesDaConta['porPessoa'][number];
  const tem = (o: ObservacoesDaConta, x: Comentario) => o.porPessoa.some(y => y.uid === x.uid && y.em === x.em && y.texto === x.texto);
  return itemComObservacao({ ...m, saldo: doBanco.saldo, dc: doBanco.dc }, juntarObservacoes({
    semAutor: dosDois(op.semAutor, om.semAutor, ob.semAutor),
    porPessoa: [...om.porPessoa.filter(x => !tem(op, x) || tem(ob, x)), ...ob.porPessoa.filter(x => !tem(op, x) && !tem(om, x))],
  }));
}

/**
 * A descrição mudada pela pessoa (minha) e, desde que ela abriu (partida), também no banco: item por item, só o que ela mudou vai
 * por cima (30/12/2026: o Salvar de quem criou desmarcava o que o responsável tinha marcado). O texto livre mudado dos dois lados
 * fica o de quem salva. Só um lado mudou: a descrição dele, igual.
 */
export function juntarDescricoes(partida: string, minha: string, banco: string): string {
  if (minha === partida) return banco;
  if (banco === partida || banco === minha) return minha;
  const p = separar(partida), m = separar(minha), b = separar(banco);
  // im e ib: o lugar do item na minha e no banco (-1 = não está)
  const todos: { item: ItemDoChecklist; im: number; ib: number }[] = [];
  const junto = (de: ItemDoChecklist, im: number, ib: number) => {
    const x = m.itens[im], y = b.itens[ib];
    const quem = dosDois(de.quem, x.quem, y.quem), grupo = dosDois(de.grupo, x.grupo, y.grupo);
    todos.push({ im, ib, item: { feito: dosDois(de.feito, x.feito, y.feito), texto: juntarTextoDoItem(de.texto, x.texto, y.texto), ...(quem ? { quem } : {}), ...(grupo ? { grupo } : {}) } });
  };
  const naMinha = casarItens(p.itens, m.itens), noBanco = casarItens(p.itens, b.itens);
  p.itens.forEach((de, i) => {
    const im = naMinha[i], ib = noBanco[i];
    if (im < 0) return;
    if (ib >= 0) junto(de, im, ib);
    // tirado no banco: só volta se a pessoa escreveu nele
    else if (m.itens[im].texto.trim() !== de.texto.trim()) todos.push({ item: m.itens[im], im, ib });
  });
  // os incluídos: o mesmo item incluído dos dois lados entra uma vez só
  const novosMeus = m.itens.map((_, k) => k).filter(k => !naMinha.includes(k)), novosDoBanco = b.itens.map((_, k) => k).filter(k => !noBanco.includes(k));
  const iguais = casarItens(novosMeus.map(k => m.itens[k]), novosDoBanco.map(k => b.itens[k]));
  novosMeus.forEach((im, n) => {
    if (iguais[n] >= 0) junto({ feito: false, texto: '' }, im, novosDoBanco[iguais[n]]);
    else todos.push({ item: m.itens[im], im, ib: -1 });
  });
  novosDoBanco.forEach((ib, n) => { if (!iguais.includes(n)) todos.push({ item: b.itens[ib], im: -1, ib }); });
  // a ordem é a do banco (a minha, se a pessoa mudou a ordem); o que só está do outro lado entra depois do que vinha antes dele lá
  const ficaram = naMinha.filter(k => k >= 0);
  const [ordem, outra] = ficaram.some((k, i) => i > 0 && k < ficaram[i - 1]) ? ['im', 'ib'] as const : ['ib', 'im'] as const;
  const lista = todos.filter(x => x[ordem] >= 0).sort((x, y) => x[ordem] - y[ordem]);
  for (const x of todos.filter(y => y[ordem] < 0).sort((y, z) => y[outra] - z[outra])) {
    const antes = lista.filter(y => y[outra] >= 0 && y[outra] < x[outra]).sort((y, z) => z[outra] - y[outra])[0];
    lista.splice(antes ? lista.indexOf(antes) + 1 : 0, 0, x);
  }
  return juntar(dosDois(p.texto, m.texto, b.texto), lista.map(x => x.item));
}
