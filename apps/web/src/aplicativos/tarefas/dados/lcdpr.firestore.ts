// O Importador LCDPR no banco do Entregas: o documento lcdpr/config {config, categorias, planoContas, ncmRules, imoveis,
// ieDest, tipoDoc, tipoLanc} — o mesmo que o lcdpr.html lê e grava (inteiro, com set), com os mesmos campos e nada a
// mais (um campo a mais sumiria na próxima gravação de lá). Na regra do Entregas, lê e grava quem é admin ou do Fiscal.
// O mês (11/11/2026): lcdprEmpresas/{empresa}/meses/{AAAA-MM}, um documento por competência com os lançamentos; e a conta
// de pagamento lembrada de cada fornecedor em lcdprEmpresas/{empresa} ({ contas }). As mudanças seguidas no mês (classificar
// linha a linha) vão juntas, de segundo em segundo: o disjuntor de gravação para o documento com mais de 400 em 15 min.
import { lcdpr } from '@nads/core';
import { addDoc as addDocBruto, collection, deleteDoc, doc, onSnapshot, type DocumentSnapshot, runTransaction as runTransactionBruto, setDoc as setDocBruto } from 'firebase/firestore';
import { guardar, guardarPedido } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas } from './entregas.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';
import { CONTAS_NAO_CHEGARAM, FOLHA_JA_LANCADA, MES_NAO_CHEGOU, NOTA_SUMIU, REGRAS_NAO_CHEGARAM, SEM_CONEXAO, SEM_O_PC, type FolhaNoBanco, type RascunhoSalvo, type RascunhosNoBanco, type AlterdataNoBanco, type CadastrosNoBanco, type ConfigDoLcdpr, type ContasNoBanco, type MesNoBanco, type RepoLcdpr } from './lcdpr';

const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const runTransaction = guardar(runTransactionBruto) as typeof runTransactionBruto;
// o pedido ao robô (a leitura à mão): no modo desenvolvedor é recusado, como todo pedido que dispara ação
const addDoc = guardarPedido(addDocBruto) as typeof addDocBruto;

const negada = (err: Error) => /permission|insufficient|unauthenticated/i.test(err.message);
const erroDe = (err: Error) => (negada(err) ? 'A regra do banco só deixa o admin e o Fiscal lerem e gravarem o LCDPR.' : err.message);
/** quanto a página espera o Claude do PC pegar (a tela manda 3 por vez e o PC lê 2 por vez, ~5 s cada) e ler */
const ESPERA_DO_PC_MS = 60_000;
const ESPERA_DA_LEITURA_MS = 90_000;

/** de quanto em quanto tempo ouve de novo: a escuta que deu erro (ela morre) e a que ficou sem resposta do servidor */
const RELIGAR_DEPOIS_DE_ERRO_MS = 60_000;
const RELIGAR_SEM_CONEXAO_MS = 15_000;

/**
 * Ouve um documento que a tela depois grava inteiro (30/12/2026: o mês que não abriu aparecia vazio, e o Novo lançamento
 * apagava o mês no banco). chegou: só com a resposta de verdade (o documento, ou o servidor dizendo que ele não existe).
 * naoDeu: o erro, ou o "não existe" que veio só do guardado neste computador. Nos dois, ouve de novo sozinho.
 */
function ouvirDocumento(caminho: string[], chegou: (s: DocumentSnapshot) => void, naoDeu: (msg: string) => void) {
  const [colecao, ...resto] = caminho;
  let parar = () => {};
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const ouvir = () => {
    parar = ouvirInsistindo(doc(bancoDoEntregas(), colecao, ...resto), s => {
      clearTimeout(relogio);
      if (!s.exists() && s.metadata.fromCache) { naoDeu(SEM_CONEXAO); religar(RELIGAR_SEM_CONEXAO_MS); return; }
      chegou(s);
    }, e => {
      const err = e instanceof Error ? e : new Error(String(e));
      naoDeu(erroDe(err));
      // a negada o ouvirInsistindo já tenta de novo a cada minuto
      if (!negada(err)) religar(RELIGAR_DEPOIS_DE_ERRO_MS);
    });
  };
  const religar = (ms: number) => { clearTimeout(relogio); relogio = setTimeout(() => { parar(); ouvir(); }, ms); };
  ouvir();
}

/** A imagem em base64 (sem o "data:...;base64,"). */
function base64DoBlob(b: Blob): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => falha(r.error || new Error('não li a imagem da página'));
    r.readAsDataURL(b);
  });
}

/** Um rascunho do banco (lcdprEmpresas/{empresa}/rascunhos/{id}); sem o campo `rascunho`, não é um rascunho (fica de fora). */
function lerRascunho(id: string, d: Record<string, unknown>): RascunhoSalvo[] {
  const r = d.rascunho as lcdpr.RascunhoDoLancamento | undefined;
  return r && typeof r === 'object' ? [{ id, rascunho: r, atualizadoEm: String(d.atualizadoEm || ''), atualizadoPor: String(d.atualizadoPor || '') }] : [];
}

/** de quanto em quanto tempo a última versão do mês vai para o banco */
const JUNTAR_MS = 1200;

export function criarLcdprFirestore(quem: () => string): RepoLcdpr {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let estado: ConfigDoLcdpr = { carregada: false, config: lcdpr.configPadrao(), semDocumento: false, erro: '' };
  let ouvindo = false;
  /** as regras chegaram do banco (a tela sai da espera também no erro, com tudo desligado) */
  let configChegou = false;
  const meses = new Map<string, { estado: MesNoBanco; pendente: lcdpr.MesDoLcdpr | null; relogio: ReturnType<typeof setTimeout> | null }>();
  const contas = new Map<number, ContasNoBanco>();
  const cadastros = new Map<number, CadastrosNoBanco>();
  const alterdata = new Map<number, AlterdataNoBanco>();
  const folhas = new Map<number, FolhaNoBanco>();
  const rascunhosDe = new Map<number, RascunhosNoBanco>();
  const refDoMes = (empresa: number, c: string) => doc(db, 'lcdprEmpresas', String(empresa), 'meses', c);
  /** o que ainda esperava para ser gravado no mês vai agora (antes de uma transação nele) */
  async function gravarPendente(empresa: number, c: string) {
    const m = meses.get(empresa + '_' + c);
    const vai = m?.pendente;
    if (!m || !vai) return;
    if (m.relogio) { clearTimeout(m.relogio); m.relogio = null; }
    await setDoc(refDoMes(empresa, c), lcdpr.documentoDoMes(vai));
    if (m.pendente === vai) { m.pendente = null; m.estado = { ...m.estado, mes: vai }; }
  }
  const erroAoMarcar = (e: unknown) => {
    const err = e as Error;
    return new Error(/offline|unavailable|network/i.test(err.message) ? 'Sem internet: não foi salvo. Tente de novo.' : erroDe(err), { cause: e });
  };
  return {
    exemplos: false,
    folha(empresa) {
      const ja = folhas.get(empresa);
      if (ja) return ja;
      const f: FolhaNoBanco = { carregada: false, itens: [] };
      folhas.set(empresa, f);
      onSnapshot(collection(db, 'lcdprEmpresas', String(empresa), 'folha'),
        s => { folhas.set(empresa, { carregada: true, itens: s.docs.flatMap(d => lcdpr.itensDaFolha(d.data())) }); mudou(); },
        () => { folhas.set(empresa, { carregada: true, itens: [] }); mudou(); });
      return f;
    },
    async lancarFolha(empresa, l) {
      const c = l.data.slice(0, 7), ref = refDoMes(empresa, c);
      try {
        await gravarPendente(empresa, c);
        const feito = await runTransaction(db, async t => {
          const r = lcdpr.juntarFolha(lcdpr.mesDoDocumento((await t.get(ref)).data(), empresa, c), l);
          if (!r) throw new Error(FOLHA_JA_LANCADA);
          t.set(ref, lcdpr.documentoDoMes({ ...r.mes, atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) }));
          return r.lancamento;
        }) as lcdpr.Lancamento | undefined;
        if (feito) return feito;
        // no modo desenvolvedor, só na tela
        const r = lcdpr.juntarFolha(this.mes(empresa, c).mes, l);
        if (!r) throw new Error(FOLHA_JA_LANCADA);
        const m = meses.get(empresa + '_' + c);
        if (m) m.estado = { ...m.estado, mes: r.mes };
        mudou();
        return r.lancamento;
      } catch (e) { throw erroAoMarcar(e); }
    },
    // o LCDPR transmitido (03/12/2026): o robô, rodado à mão no servidor, grava um documento por ano em
    // lcdprEmpresas/{empresa}/alterdata/{AAAA}; um ouvinte só na coleção (uma leitura por ano, e de novo só quando o robô regrava)
    alterdata(empresa) {
      const ja = alterdata.get(empresa);
      if (ja) return ja;
      const a: AlterdataNoBanco = { carregado: false, anos: [], erro: '' };
      alterdata.set(empresa, a);
      onSnapshot(collection(db, 'lcdprEmpresas', String(empresa), 'alterdata'),
        s => { alterdata.set(empresa, { carregado: true, anos: s.docs.map(d => lcdpr.anoDoAlterdata(d.data(), d.id)).sort((x, y) => x.ano.localeCompare(y.ano)), erro: '' }); mudou(); },
        err => { alterdata.set(empresa, { carregado: true, anos: [], erro: erroDe(err) }); mudou(); });
      return a;
    },
    config() {
      if (!ouvindo) {
        ouvindo = true;
        ouvirDocumento(['lcdpr', 'config'], s => {
          configChegou = true;
          estado = { carregada: true, config: lcdpr.configDoDocumento(s.data()), semDocumento: !s.exists(), erro: '' };
          mudou();
        }, erro => { if (configChegou && erro === SEM_CONEXAO) return; estado = { ...estado, carregada: true, erro }; mudou(); });
      }
      return estado;
    },
    async salvar(c) {
      if (!configChegou) throw new Error(REGRAS_NAO_CHEGARAM);
      try {
        await setDoc(doc(db, 'lcdpr', 'config'), lcdpr.documentoDaConfig(c));
      } catch (e) {
        throw new Error(erroDe(e as Error), { cause: e });
      }
    },
    mes(empresa, competencia) {
      const k = empresa + '_' + competencia;
      const ja = meses.get(k);
      if (ja) return ja.pendente ? { ...ja.estado, mes: ja.pendente, salvando: true } : ja.estado;
      const m: { estado: MesNoBanco; pendente: lcdpr.MesDoLcdpr | null; relogio: ReturnType<typeof setTimeout> | null } = {
        estado: { carregado: false, mes: lcdpr.mesVazio(empresa, competencia), salvando: false, erro: '' }, pendente: null, relogio: null,
      };
      meses.set(k, m);
      ouvirDocumento(['lcdprEmpresas', String(empresa), 'meses', competencia], s => {
        m.estado = { carregado: true, mes: lcdpr.mesDoDocumento(s.data(), empresa, competencia), salvando: false, erro: '' };
        mudou();
      }, erro => {
        // o erro não marca como carregado; o mês que já tinha chegado continua como estava (e sem rede ele segue valendo)
        if (m.estado.erro === erro || (m.estado.carregado && erro === SEM_CONEXAO)) return;
        m.estado = { ...m.estado, erro };
        mudou();
      });
      return m.estado;
    },
    salvarMes(novo, aoFalhar) {
      const k = novo.empresa + '_' + novo.competencia;
      const m = meses.get(k);
      // o mês é gravado inteiro: sem ele ter chegado, iria só o lançamento novo e o resto sumiria do banco
      if (!m?.estado.carregado) { aoFalhar(MES_NAO_CHEGOU); return; }
      m.pendente = { ...novo, atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) };
      mudou();
      if (m.relogio) return;
      m.relogio = setTimeout(() => {
        m.relogio = null;
        const vai = m.pendente;
        if (!vai) return;
        setDoc(doc(db, 'lcdprEmpresas', String(vai.empresa), 'meses', vai.competencia), lcdpr.documentoDoMes(vai))
          .then(() => { if (m.pendente === vai) { m.pendente = null; m.estado = { ...m.estado, mes: vai }; mudou(); } })
          .catch((e: Error) => { if (m.pendente === vai) m.pendente = null; mudou(); aoFalhar(erroDe(e)); });
      }, JUNTAR_MS);
    },
    // a nota paga em outro mês sai de um documento e entra no outro: numa transação, que lê os dois do banco (não os da
    // tela) e grava os dois ou nenhum. Antes, o que ainda esperava para ser gravado nesses meses vai para o banco
    async pagar(empresa, id, p) {
      const refDe = (c: string) => refDoMes(empresa, c);
      const de = lcdpr.mesDoId(id), para = p.data.slice(0, 7);
      try {
        for (const c of new Set([de, para])) {
          await gravarPendente(empresa, c);
        }
        const por = { atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) };
        const feito = await runTransaction(db, async t => {
          const origem = lcdpr.mesDoDocumento((await t.get(refDe(de))).data(), empresa, de);
          const destino = para === de ? origem : lcdpr.mesDoDocumento((await t.get(refDe(para))).data(), empresa, para);
          const r = lcdpr.marcarPagamento(origem, destino, id, p);
          if (!r) throw new Error(NOTA_SUMIU);
          if (para !== de) t.set(refDe(de), lcdpr.documentoDoMes({ ...r.origem, ...por }));
          t.set(refDe(para), lcdpr.documentoDoMes({ ...r.destino, ...por }));
          return r;
        }) as ReturnType<typeof lcdpr.marcarPagamento> | undefined;
        if (feito) return feito.lancamento; // os ouvintes dos meses trazem a mudança
        // no modo desenvolvedor nada foi para o banco: faz só na tela
        const r = lcdpr.marcarPagamento(this.mes(empresa, de).mes, this.mes(empresa, para).mes, id, p);
        if (!r) throw new Error(NOTA_SUMIU);
        for (const x of [r.origem, r.destino]) {
          const m = meses.get(empresa + '_' + x.competencia);
          if (m) m.estado = { ...m.estado, mes: x };
        }
        mudou();
        return r.lancamento;
      } catch (e) {
        throw erroAoMarcar(e);
      }
    },
    contas(empresa) {
      const ja = contas.get(empresa);
      if (ja) return ja;
      const c: ContasNoBanco = { carregadas: false, contas: {} };
      contas.set(empresa, c);
      ouvirDocumento(['lcdprEmpresas', String(empresa)], s => { contas.set(empresa, { carregadas: true, contas: lcdpr.contasDoDocumento(s.data()) }); mudou(); },
        // sem elas, as notas só não vêm com a conta do fornecedor; e salvarContas não grava por cima
        () => undefined);
      return c;
    },
    async salvarContas(empresa, novas) {
      if (!contas.get(empresa)?.carregadas) throw new Error(CONTAS_NAO_CHEGARAM);
      contas.set(empresa, { carregadas: true, contas: novas });
      mudou();
      try {
        await setDoc(doc(db, 'lcdprEmpresas', String(empresa)), { contas: { ...novas }, atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) });
      } catch (e) {
        throw new Error(erroDe(e as Error), { cause: e });
      }
    },
    cadastros(empresa) {
      const ja = cadastros.get(empresa);
      if (ja) return ja;
      const c: CadastrosNoBanco = { carregados: false, cadastros: lcdpr.cadastrosVazios() };
      cadastros.set(empresa, c);
      onSnapshot(doc(db, 'lcdprEmpresas', String(empresa), 'cadastros', 'alterdata'),
        s => { cadastros.set(empresa, { carregados: true, cadastros: lcdpr.cadastrosDoDocumento(s.data()) }); mudou(); },
        () => { cadastros.set(empresa, { carregados: true, cadastros: lcdpr.cadastrosVazios() }); mudou(); });
      return c;
    },
    async salvarCadastros(empresa, c) {
      try {
        await setDoc(doc(db, 'lcdprEmpresas', String(empresa), 'cadastros', 'alterdata'), { ...JSON.parse(JSON.stringify(c)), por: quem().slice(0, 100) });
      } catch (e) {
        throw new Error(erroDe(e as Error), { cause: e });
      }
    },
    rascunhos(empresa) {
      const ja = rascunhosDe.get(empresa);
      if (ja) return ja;
      const r: RascunhosNoBanco = { carregados: false, itens: [] };
      rascunhosDe.set(empresa, r);
      onSnapshot(collection(db, 'lcdprEmpresas', String(empresa), 'rascunhos'),
        s => { rascunhosDe.set(empresa, { carregados: true, itens: s.docs.flatMap(d => lerRascunho(d.id, d.data())) }); mudou(); },
        () => { rascunhosDe.set(empresa, { carregados: true, itens: [] }); mudou(); });
      return r;
    },
    async salvarRascunho(empresa, id, rascunho) {
      try {
        await setDoc(doc(db, 'lcdprEmpresas', String(empresa), 'rascunhos', id), {
          rascunho: JSON.parse(JSON.stringify(rascunho)), atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100),
        });
      } catch (e) {
        throw erroAoMarcar(e);
      }
    },
    async excluirRascunho(empresa, id) {
      try {
        await deleteDoc(doc(db, 'lcdprEmpresas', String(empresa), 'rascunhos', id));
      } catch (e) {
        throw erroAoMarcar(e);
      }
    },
    async lerAMao(empresa, p) {
      const imagem = await base64DoBlob(p.imagem);
      let ref;
      try {
        // o robô apaga o pedido depois (a tela não apaga: cada página já é uma gravação, e o disjuntor conta por coleção)
        ref = await addDoc(collection(db, 'lcdprEmpresas', String(empresa), 'leiturasAMao'), {
          status: 'pendente', imagem, tipo: p.imagem.type || 'image/jpeg', arquivo: p.arquivo.slice(0, 200), pagina: p.pagina,
          criadoEm: new Date().toISOString(), criadoPor: quem().slice(0, 100),
        });
      } catch (e) {
        throw new Error(erroDe(e as Error), { cause: e });
      }
      return new Promise<string>((ok, falha) => {
        let parar: (() => void) | null = null;
        let acabou = false;
        const fim = (e: Error | null, r = '') => {
          if (acabou) return;
          acabou = true;
          clearTimeout(relogio);
          parar?.();
          if (e) falha(e); else ok(r);
        };
        let relogio = setTimeout(() => fim(new Error(SEM_O_PC)), ESPERA_DO_PC_MS);
        parar = onSnapshot(ref, s => {
          const status = s.get('status');
          if (status === 'lendo') { clearTimeout(relogio); relogio = setTimeout(() => fim(new Error('O Claude do PC demorou demais nesta página.')), ESPERA_DA_LEITURA_MS); }
          else if (status === 'feito') fim(null, String(s.get('saida') || ''));
          else if (status === 'erro') fim(new Error('O Claude do PC não leu a página: ' + String(s.get('erro') || '')));
          else if (!s.exists()) fim(new Error(SEM_O_PC));
        }, e => fim(new Error(erroDe(e))));
        if (acabou) parar();
      });
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
