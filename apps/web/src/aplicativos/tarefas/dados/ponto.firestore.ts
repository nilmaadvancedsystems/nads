// O Ponto no banco do Entregas (07/12/2026). Só o Diretor e o Dono leem e gravam (tem atestado e falta de cada pessoa):
//   - ponto/cadastro: o CadastroDoPonto; ponto/banco: { itens: { [id]: LancamentoDoBanco } }
//   - pontoMeses/{AAAA-MM}: { batidas, ajustes } por funcionário e dia (um documento por mês: abrir a folha é uma leitura)
//   - pontoHistorico/{id}: { em, por, uid, texto }; vai no mesmo lote da gravação e ninguém muda nem apaga
//   - pontoNads/{uid}: { funcionario, nome } de quem bate o ponto pelo nads (17/12/2026, meio período); o Diretor liga e desliga
//   - pontoNads/{uid}/batidas/{id}: { funcionario, em } com a hora do servidor; a própria pessoa grava, ninguém muda nem apaga
import { ponto as p } from '@nads/core';
import { addDoc, collection, deleteField, doc, FieldPath, getDocFromServer, limit, onSnapshot, orderBy, query, serverTimestamp, Timestamp, where, writeBatch, type WriteBatch } from 'firebase/firestore';
import { guardarLote, guardarPedido } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas } from './entregas.firestore';
import type { LigacaoNoNads, Lido, MeuPonto, RegistroDoPonto, RepoPonto } from './ponto';

const erroDe = (err: Error) => (/permission|insufficient/i.test(err.message) ? 'Só o Diretor e o Dono abrem o Ponto (ou as regras do banco ainda não foram publicadas).' : err.message);
const mesDoBanco = (d: Record<string, unknown> | undefined): p.MesDoPonto => ({ ...p.mesVazio(), ...d });
/** o começo do mês no horário de Brasília (sem horário de verão desde 2019) */
const inicioDoMes = (m: string) => Timestamp.fromDate(new Date(m + '-01T03:00:00Z'));
const mesSeguinte = (m: string) => p.somarDias(p.ultimoDiaDoMes(m), 1).slice(0, 7);
const NINGUEM: Lido<p.BatidaDoNads[]> = { carregado: true, valor: [], erro: '' };
const emIso = (v: unknown) => (v instanceof Timestamp ? v.toDate().toISOString() : '');

export function criarPontoFirestore(quem: () => { uid: string; nome: string } | null): RepoPonto {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  // cada documento é ouvido uma vez, quando a tela pede; trocou de conta, recomeça
  let de = '';
  let paradas: (() => void)[] = [];
  const lidos = new Map<string, Lido<unknown>>();
  function ouvir<T>(chave: string, vazio: T, ligar: (ok: (v: T) => void, erro: (e: Error) => void) => () => void): Lido<T> {
    const uid = quem()?.uid || '';
    if (uid !== de) { for (const f of paradas) f(); paradas = []; lidos.clear(); de = uid; }
    const atual = lidos.get(chave);
    if (atual) return atual as Lido<T>;
    const inicio: Lido<T> = { carregado: false, valor: vazio, erro: '' };
    if (!uid) return inicio;
    lidos.set(chave, inicio);
    paradas.push(ligar(
      valor => { lidos.set(chave, { carregado: true, valor, erro: '' }); mudou(); },
      e => { lidos.set(chave, { carregado: true, valor: vazio, erro: erroDe(e) }); mudou(); },
    ));
    return inicio;
  }
  const refMes = (m: string) => doc(db, 'pontoMeses', m);
  const refCadastro = doc(db, 'ponto', 'cadastro'), refBanco = doc(db, 'ponto', 'banco');

  // as regras consultam a pessoa a cada documento, e um lote aceita no máximo 20 consultas: vários meses vão de 2 em 2, antes
  // do lote com o histórico (parou no meio, importar de novo grava os mesmos meses por cima)
  async function gravarMeses(meses: Record<string, p.MesDoPonto>, texto: string, montar: (lote: WriteBatch) => void) {
    if (!quem()) throw new Error('Entre com a conta do Entregas.');
    const lista = Object.entries(meses), antes = lista.length > 1 ? lista.splice(0) : [];
    while (antes.length) {
      const lote = guardarLote(writeBatch(db));
      for (const [m, v] of antes.splice(0, 2)) lote.set(refMes(m), v);
      try { await lote.commit(); } catch (e) { throw new Error(erroDe(e as Error), { cause: e }); }
    }
    await gravar(texto, lote => { for (const [m, v] of lista) lote.set(refMes(m), v); montar(lote); });
  }
  async function gravar(texto: string, montar: (lote: WriteBatch) => void) {
    const q = quem();
    if (!q) throw new Error('Entre com a conta do Entregas.');
    const lote = guardarLote(writeBatch(db));
    montar(lote);
    lote.set(doc(collection(db, 'pontoHistorico')), { em: new Date().toISOString(), por: q.nome.slice(0, 100), uid: q.uid, texto: texto.slice(0, 500) });
    try { await lote.commit(); } catch (e) { throw new Error(erroDe(e as Error), { cause: e }); }
  }
  const ligar = (lote: WriteBatch, l: LigacaoNoNads | undefined) => {
    if (!l) return;
    if (l.antes && l.antes !== l.usuario) lote.delete(doc(db, 'pontoNads', l.antes));
    if (l.usuario) lote.set(doc(db, 'pontoNads', l.usuario), { funcionario: l.funcionario, nome: l.nome.slice(0, 100) });
  };
  // as batidas do nads de cada pessoa ligada, juntas (são poucas: só quem não usa o relógio)
  function batidasDoNads(chave: string, uids: readonly string[], desde: string, ate: string): Lido<p.BatidaDoNads[]> {
    if (!uids.length) return NINGUEM;
    return ouvir<p.BatidaDoNads[]>(chave, [], (ok, erro) => {
      const porPessoa = new Map<string, p.BatidaDoNads[]>();
      const juntar = () => { if (porPessoa.size === uids.length) ok([...porPessoa.values()].flat()); };
      const paradas = uids.map(uid => onSnapshot(
        query(collection(db, 'pontoNads', uid, 'batidas'), where('em', '>=', Timestamp.fromDate(new Date(desde))), ...(ate ? [where('em', '<', Timestamp.fromDate(new Date(ate)))] : [])),
        s => { porPessoa.set(uid, s.docs.map(d => ({ funcionario: String(d.get('funcionario') ?? ''), em: emIso(d.get('em')) })).filter(b => b.em)); juntar(); }, erro));
      return () => { for (const f of paradas) f(); };
    });
  }
  const ajustar = (lote: WriteBatch, f: string, data: string, a: p.AjusteDoDia | null) => {
    const campo = { ajustes: { [f]: { [data]: a ?? deleteField() } } };
    lote.set(refMes(data.slice(0, 7)), campo, { mergeFields: [new FieldPath('ajustes', f, data)] });
  };
  const noBanco = (lote: WriteBatch, novos: readonly p.LancamentoDoBanco[], apagar: readonly string[]) => {
    const itens = { ...Object.fromEntries(apagar.map(id => [id, deleteField()])), ...Object.fromEntries(novos.map(l => [l.id, l])) };
    if (Object.keys(itens).length) lote.set(refBanco, { itens }, { merge: true });
  };

  return {
    exemplos: false,
    meuNome: () => quem()?.nome || '',
    cadastro: () => ouvir('cadastro', p.cadastroVazio(), (ok, erro) => onSnapshot(refCadastro, s => ok({ ...p.cadastroVazio(), ...s.data() }), erro)),
    banco: () => ouvir<p.LancamentoDoBanco[]>('banco', [], (ok, erro) => onSnapshot(refBanco, s => ok(Object.values((s.data()?.itens ?? {}) as Record<string, p.LancamentoDoBanco>)), erro)),
    mes: m => ouvir('mes-' + m, p.mesVazio(), (ok, erro) => onSnapshot(refMes(m), s => ok(mesDoBanco(s.data())), erro)),
    historico: () => ouvir<RegistroDoPonto[]>('historico', [], (ok, erro) => onSnapshot(query(collection(db, 'pontoHistorico'), orderBy('em', 'desc'), limit(200)),
      s => ok(s.docs.map(d => ({ ...(d.data() as Omit<RegistroDoPonto, 'id'>), id: d.id }))), erro)),
    // do servidor, nunca do que estava guardado no navegador: a importação grava o mês inteiro por cima
    lerMeses: async meses => Object.fromEntries(await Promise.all(meses.map(async m => [m, mesDoBanco((await getDocFromServer(refMes(m))).data())] as const))),
    salvarCadastro: (parte, texto, nads) => gravar(texto, lote => { lote.set(refCadastro, parte, { mergeFields: Object.keys(parte) }); ligar(lote, nads); }),
    salvarAjuste: (f, data, a, texto) => gravar(texto, lote => ajustar(lote, f, data, a)),
    salvarBanco: (novos, apagar, texto) => gravar(texto, lote => noBanco(lote, novos, apagar)),
    desfazerDia: (f, data, ids, texto) => gravar(texto, lote => { ajustar(lote, f, data, null); noBanco(lote, [], ids); }),
    salvarMeses: (meses, parte, texto) => gravarMeses(meses, texto, lote => {
      if (Object.keys(parte).length) lote.set(refCadastro, parte, { mergeFields: Object.keys(parte) });
    }),
    trazerDoExpert: (d, texto) => gravarMeses(d.meses, texto, lote => {
      lote.set(refCadastro, d.cadastro);
      lote.set(refBanco, { itens: Object.fromEntries(d.banco.map(l => [l.id, l])) });
    }),
    doNads(m, funcionarios) {
      const uids = [...new Set(funcionarios.map(f => f.usuario ?? '').filter(Boolean))].sort();
      return batidasDoNads('nads-' + m + '-' + uids.join(','), uids, inicioDoMes(m).toDate().toISOString(), inicioDoMes(mesSeguinte(m)).toDate().toISOString());
    },
    meuPonto: () => ouvir<MeuPonto | null>('meu-ponto', null, (ok, erro) => onSnapshot(doc(db, 'pontoNads', quem()?.uid || '-'), s => {
      const d = s.data();
      ok(d && typeof d.funcionario === 'string' && d.funcionario ? { funcionario: d.funcionario, nome: String(d.nome ?? '') } : null);
    }, erro)),
    minhasBatidas(desde) {
      const uid = quem()?.uid || '';
      const l = batidasDoNads('minhas-' + desde, uid ? [uid] : [], desde, '');
      return { ...l, valor: l.valor.map(b => b.em).sort() };
    },
    async baterPonto() {
      const q = quem(), meu = lidos.get('meu-ponto')?.valor as MeuPonto | null | undefined;
      if (!q) throw new Error('Entre com a conta do Entregas.');
      if (!meu) throw new Error('Você não está ligado a um funcionário do Ponto. Peça ao Diretor.');
      // a hora é a do servidor: a regra recusa qualquer outra
      try { await guardarPedido(addDoc)(collection(db, 'pontoNads', q.uid, 'batidas'), { funcionario: meu.funcionario, em: serverTimestamp() }); }
      catch (e) { throw new Error(/permission|insufficient/i.test((e as Error).message) ? 'O banco não aceitou a batida (a regra ainda não foi publicada?).' : (e as Error).message, { cause: e }); }
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
