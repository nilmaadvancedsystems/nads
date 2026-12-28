// Repositório do Extrator no banco do Entregas, com o login da equipe (bancoDoContabil.firestore.ts), coleção `extrator`.
//   extrator/{slug(nome)}                → { nome, auditoria, atualizadoEm }
//   extrator/{slug(nome)}/arquivos/{id}  → um arquivo importado com os lançamentos lidos (o PDF ou a
//                                           planilha em si nunca vão para o banco)
// Cuidados, os mesmos da Conferência:
// - carrega só a empresa aberta (não a coleção inteira), para gastar poucas leituras;
// - nada é gravado antes de a empresa chegar do banco;
// - grava só o que mudou (o arquivo novo, o apagado, a auditoria), num lote só;
// - se falhar, avisa 'Não deu para salvar "…" na nuvem: …'.
import { escutasDoBanco, extrator as x, formatos, type empresas } from '@nads/core';
import { collection, doc, getDocs, writeBatch as writeBatchBruto } from 'firebase/firestore';
import { guardarLote } from '../../../comum/modoDesenvolvedor';
import { bancoDoContabil, COLECAO_EXTRATOR as COLECAO, gravarInsistindo } from './bancoDoContabil.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const writeBatch = ((...a: Parameters<typeof writeBatchBruto>) => guardarLote(writeBatchBruto(...a))) as typeof writeBatchBruto;

type Aviso = (mensagem: string) => void;

export interface RepoExtratorFirestore extends x.RepoExtrator {
  /** Quem mostra os avisos de erro (o toast da tela). */
  definirAviso(fn: Aviso): void;
}

/**
 * Os nomes das empresas que têm extrato guardado (a releitura de todas, 10/11/2026): uma leitura por empresa da coleção, só o
 * documento de cima (os arquivos ficam para quando cada uma for aberta).
 */
export async function nomesNoExtrator(): Promise<string[]> {
  const s = await getDocs(collection(bancoDoContabil(), COLECAO));
  return s.docs.map(d => (d.data() as { nome?: unknown }).nome).filter((n): n is string => typeof n === 'string' && !!n.trim());
}

interface Carga {
  doc: x.DocEmpresaExtrator | null;
  docChegou: boolean;
  arquivos: x.ArquivoImportado[];
  arquivosChegaram: boolean;
  /** a empresa remontada (null = nada no banco ainda) */
  empresa: x.EmpresaExtrator | null;
}

export function criarRepoExtratorFirestore(lista: readonly empresas.EmpresaDoEscritorio[]): RepoExtratorFirestore {
  const db = bancoDoContabil();
  const cargas = new Map<string, Carga>();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  let avisar: Aviso = m => console.warn(m);
  const avisarTodos = () => { ver++; for (const f of ouvintes) f(); };
  const escutas = escutasDoBanco.criarEscutas(avisarTodos);

  function remontar(nome: string, c: Carga) {
    if (!c.docChegou || !c.arquivosChegaram) return;
    c.empresa = c.doc || c.arquivos.length ? x.empresaDoBanco(nome, c.doc, c.arquivos) : null;
    avisarTodos();
  }

  /** Começa a ouvir a empresa no banco (uma vez só por empresa). */
  function carregar(nome: string): Carga {
    const pronta = cargas.get(nome);
    if (pronta) { escutas.usar(nome); return pronta; }
    const c: Carga = { doc: null, docChegou: false, arquivos: [], arquivosChegaram: false, empresa: null };
    cargas.set(nome, c);
    const id = formatos.slug(nome);
    const falhou = (err: unknown) => avisar('Não consegui ler "' + nome + '" na nuvem: ' + ((err as Error)?.message || err));
    // (Vitor, 19/10/2026: "o nads está lerdo em outras máquinas") o eco do que esta aba gravou não remonta a empresa (o
    // salvar() já pôs a nova na tela), e o arquivo que não mudou continua o mesmo objeto: a próxima gravação compara
    // pela referência, sem transformar todos os lançamentos em texto
    const pararDoc = ouvirInsistindo(doc(db, COLECAO, id), s => {
      c.doc = s.exists() ? (s.data() as x.DocEmpresaExtrator) : null;
      const eco = s.metadata.hasPendingWrites && c.docChegou;
      c.docChegou = true;
      if (!eco) remontar(nome, c);
    }, falhou);
    const pararArquivos = ouvirInsistindo(collection(db, COLECAO, id, 'arquivos'), s => {
      const porId = new Map(c.arquivos.map(a => [a.id, a]));
      // a primeira foto traz todos os arquivos, não só as mudanças: o que já estava guardado neste navegador não conta como
      // mudança (ouvirSemDadoVelho.firestore.ts), e o extrato sumiria da tela
      const mudancas = c.arquivosChegaram ? s.docChanges() : s.docs.map(d => ({ type: 'added', doc: d }));
      for (const ch of mudancas) {
        if (ch.type === 'removed') porId.delete(ch.doc.id);
        else porId.set(ch.doc.id, ch.doc.data() as x.ArquivoImportado);
      }
      c.arquivos = [...porId.values()];
      const eco = c.arquivosChegaram && mudancas.length > 0 && mudancas.every(ch => ch.doc.metadata.hasPendingWrites);
      c.arquivosChegaram = true;
      if (!eco) remontar(nome, c);
    }, falhou);
    escutas.guardar(nome, () => { pararDoc(); pararArquivos(); cargas.delete(nome); });
    return c;
  }

  const carregada = (c: Carga) => c.docChegou && c.arquivosChegaram;

  return {
    exemplos: false,
    listarEmpresas: () => lista,
    obter: nome => carregar(nome).empresa,
    carregada: nome => carregada(carregar(nome)),
    salvar(e) {
      const c = carregar(e.nome);
      if (!carregada(c)) return; // antes de a empresa chegar do banco, nunca grava
      const g = x.gravacao(c.empresa, e, c.arquivos);
      if (x.semMudanca(g)) return;
      const id = formatos.slug(e.nome);
      // em lotes que o banco aceita (30/10/2026: o lote único falhava inteiro com um arquivo grande demais); o arquivo
      // maior que um documento não vai, e o aviso diz qual
      const { lotes, naoCabem } = x.lotesDaGravacao(g);
      // e não aparece na tela: contava para o Ok do banco e sumia ao recarregar (28/12/2026); o de antes, se tinha, fica
      const semLugar = new Set(naoCabem.map(a => a.id));
      const guardados = new Map(c.arquivos.map(a => [a.id, a]));
      if (naoCabem.length) e = { ...e, arquivos: e.arquivos.flatMap(a => (semLugar.has(a.id) ? guardados.get(a.id) || [] : a)) };
      c.empresa = e; // a tela já vê a mudança; o banco confirma pelo onSnapshot
      avisarTodos();
      if (naoCabem.length) {
        avisar('Não coube no banco ' + (naoCabem.length === 1 ? 'o arquivo ' : 'os arquivos ') + naoCabem.map(a => '"' + a.nome + '" (' + (x.bytesNoBanco(a) / 1_048_576).toFixed(1).replace('.', ',') + ' MB)').join(', ')
          + ' de "' + e.nome + '": mais de 1 MB num documento. Não foi importado: divida o arquivo (um mês por vez) e importe de novo.');
      }
      void (async () => {
        for (const l of lotes) {
          let tentativa = 0;
          const mandar = async () => {
            // de novo (foi negada): só o que ainda vale, sem passar por cima do que a pessoa mudou enquanto esperava
            const deNovo = tentativa++ > 0, agora = new Set((c.empresa?.arquivos || []).map(a => a.id));
            const lote = writeBatch(db);
            if (l.empresa && !(deNovo && c.empresa !== e)) lote.set(doc(db, COLECAO, id), { ...l.empresa, atualizadoEm: new Date().toISOString() });
            for (const a of l.arquivos) if (!deNovo || agora.has(a.id)) lote.set(doc(db, COLECAO, id, 'arquivos', a.id), a);
            for (const a of l.apagar) if (!deNovo || !agora.has(a)) lote.delete(doc(db, COLECAO, id, 'arquivos', a));
            await lote.commit();
          };
          // um lote que falha para os seguintes (a empresa e os apagados vão no último)
          try { await gravarInsistindo(mandar); } catch (err) { avisar('Não deu para salvar "' + e.nome + '" na nuvem: ' + (err instanceof Error ? err.message : String(err))); return; }
        }
      })();
    },
    assinar(f) {
      ouvintes.add(f);
      return () => { ouvintes.delete(f); };
    },
    versao: () => ver,
    restaurarExemplos() { /* só no modo exemplos */ },
    definirAviso(fn) { avisar = fn; },
  };
}
