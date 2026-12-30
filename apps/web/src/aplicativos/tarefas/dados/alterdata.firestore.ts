// O balancete e o razão do Alterdata no banco do Entregas (04/11/2026), nas regras de lá (o admin e o Contábil):
//   - pedidosAlterdata: o pedido {status: 'pendente', tipo: 'mensal', codigo, empresa, competencia, criadoEm, criadoPor,
//     criadoPorUid} (só essas chaves; o tipo 'balancete' é o da Conferência). O robô escreve o andamento (passos), os
//     arquivos ({balancete|razao: {status, nome, tamanho, partes, erro}}) e, se o mesmo mês já saiu, mesmoQue;
//   - os pedaços dos arquivos em pedidosAlterdata/{id}/partes/{relatorio}-{nnn} ({dados: base64});
//   - balancetesAlterdata/{codigo}_{AAAA-MM} e .../partes: o balancete e o razão lidos do backup, gravados pelo robô
//     noturno (aqui só leitura; o formato está em alterdataBalancete.ts);
//   - nadsCorrecaoGeral/{codigo}_{AAAA-MM}: as decisões da Correção geral (grava só admin e contábil);
//   - defisDigitado/{codigo}_{ano}: o aluguel e o parcelamento digitados na DEFIS (grava quem vê a planilha);
//   - robo/alterdata (só leitura): o Contábil de cada máquina do robô (maquinas.{servidor|pc}.contabil).
import { defis } from '@nads/core';
import { addDoc as addDocBruto, collection, doc, getDoc, getDocsFromServer, getDocs, onSnapshot, query, setDoc as setDocBruto, updateDoc as updateDocBruto, where } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { bancoDoEntregas } from './entregas.firestore';
import { balanceteDosPedacos, COLECAO_DOS_BALANCETES, idDoBalancete, idsDasPartes, type BalanceteGuardado, type CabecaDoBalancete } from './alterdataBalancete';
import { pedidoAndando, type ArquivoDoAlterdata, type ContabilDoRobo, type DigitadoGuardado, type PedidoMensalDoAlterdata, type RelatorioDoAlterdata, type RepoAlterdata, type TotaisGuardados } from './alterdata';
import { SEM_CORRECAO, type CorrecaoGuardada } from './correcaoGeral';
import { empresaConferida } from './errosDoBalancete';
import { travarPedido } from '../../../comum/disjuntorDeGravacao';
// o "Imitar…" do modo teste (30/11/2026): esta gravação passava por fora da trava; enquanto imita, nada grava (travaDoModoDev.ts)
const addDoc = travarPedido(addDocBruto) as typeof addDocBruto;

const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;

type Quem = { nome: string; uid: string } | null;
const texto = (v: unknown) => (v == null ? '' : String(v));

function arquivoDoBanco(v: unknown): ArquivoDoAlterdata | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const a = v as Record<string, unknown>;
  const imp = a.importado && typeof a.importado === 'object' ? a.importado as Record<string, unknown> : null;
  return {
    status: a.status === 'pronto' ? 'pronto' : 'erro', nome: texto(a.nome), tamanho: Number(a.tamanho) || 0, partes: Number(a.partes) || 0, erro: texto(a.erro),
    ...(imp ? { importado: { contas: Number(imp.contas) || 0, ...(imp.lancamentos != null ? { lancamentos: Number(imp.lancamentos) || 0 } : {}), ...(imp.erro ? { erro: texto(imp.erro) } : {}) } } : {}),
  };
}

function andamentoDoBanco(v: unknown): PedidoMensalDoAlterdata['andamento'] {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  return { pct: Math.max(0, Math.min(100, Number(a.pct) || 0)), etapa: texto(a.etapa), clique: texto(a.clique), em: texto(a.em) };
}

function pedidoDoBanco(id: string, d: Record<string, unknown>): PedidoMensalDoAlterdata {
  const arq = (d.arquivos || {}) as Record<string, unknown>;
  const arquivos: PedidoMensalDoAlterdata['arquivos'] = {};
  for (const r of ['balancete', 'razao'] as const) { const a = arquivoDoBanco(arq[r]); if (a) arquivos[r] = a; }
  return {
    id, codigo: Number(d.codigo) || 0, empresa: texto(d.empresa), competencia: texto(d.competencia), status: texto(d.status), erro: texto(d.erro),
    passos: Array.isArray(d.passos) ? (d.passos as Record<string, unknown>[]).map(p => ({ n: Number(p.n) || 0, nome: texto(p.nome), quando: texto(p.quando) })) : [],
    arquivos, andamento: andamentoDoBanco(d.andamento), mesmoQue: texto(d.mesmoQue), criadoEm: texto(d.criadoEm), criadoPor: texto(d.criadoPor), inicioEm: texto(d.inicioEm), fimEm: texto(d.fimEm),
  };
}

function base64ParaBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** O dia dos totais vira às 7h: de noite o robô ainda está gravando, e o lido antes disso ficaria velho o dia todo. */
const diaDosTotais = () => new Date(Date.now() - 7 * 3_600_000).toDateString();

export function criarAlterdataFirestore(quem: () => Quem): RepoAlterdata {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const daEmpresa = new Map<number, { carregados: boolean; lista: readonly PedidoMensalDoAlterdata[] }>();
  let fila: { carregada: boolean; ids: readonly string[] } = { carregada: false, ids: [] };
  let ouvindoFila = false;
  let robo: ContabilDoRobo = { carregado: false, maquinas: [] };
  let ouvindoRobo = false;

  // um documento de balancete, ao vivo: quando o robô grava de novo, os pedaços são lidos de novo
  const guardados = new Map<string, BalanceteGuardado>();
  const guardado = (codigo: number, competencia: string): BalanceteGuardado => {
    const id = idDoBalancete(codigo, competencia);
    const ja = guardados.get(id);
    if (ja) return ja;
    const por = (b: BalanceteGuardado) => { guardados.set(id, b); mudou(); };
    const falhou = (e: unknown) => por({
      carregado: true, dados: null,
      erro: (e as { code?: string })?.code === 'permission-denied' ? 'sem acesso a esses dados no banco (a regra ainda não foi publicada?)' : e instanceof Error ? e.message : String(e),
    });
    const vazio: BalanceteGuardado = { carregado: false, dados: null, erro: '' };
    guardados.set(id, vazio);
    let vez = 0;
    onSnapshot(doc(db, COLECAO_DOS_BALANCETES, id), s => {
      const minha = ++vez;
      const d = s.data();
      if (!d) { por({ carregado: true, dados: null, erro: '' }); return; }
      const partes = (d.partes || {}) as Record<string, unknown>;
      const cabeca: CabecaDoBalancete = {
        formato: texto(d.formato), codigo, empresa: texto(d.empresa), competencia, geradoEm: texto(d.geradoEm), origem: texto(d.origem),
        alertaDados: texto(d.alertaDados), versao: texto(d.versao), partes: { contas: Number(partes.contas) || 0, lancamentos: Number(partes.lancamentos) || 0 },
      };
      const ler = async () => {
        const pedacos = await Promise.all(idsDasPartes(cabeca).map(async parte => [parte, texto((await getDoc(doc(db, COLECAO_DOS_BALANCETES, id, 'partes', parte))).data()?.json)] as const));
        return balanceteDosPedacos(cabeca, new Map(pedacos));
      };
      ler().then(dados => { if (minha === vez) por({ carregado: true, dados, erro: '' }); }, e => { if (minha === vez) falhou(e); });
    }, falhou);
    return vazio;
  };

  // os totais do Fiscal e do DP (DEFIS): lidos uma vez por dia, empresa e ano (o robô grava de noite). Sem documento, sem a
  // regra publicada ou fora do formato, a planilha sai só pelo contábil
  const todosDoAno = new Map<string, Promise<ReadonlyMap<number, defis.TotaisDoFiscal>>>();
  const lerTodosDoAno = async (ano: number): Promise<ReadonlyMap<number, defis.TotaisDoFiscal>> => {
    const saida = new Map<number, defis.TotaisDoFiscal>();
    try {
      // do servidor: sem internet, a consulta comum devolve vazio sem avisar e a relação sairia só com o SIEG
      const s = await getDocsFromServer(query(collection(db, defis.COLECAO_DOS_TOTAIS), where('ano', '==', ano)));
      for (const x of s.docs) {
        const d = x.data();
        // o documento torto fica de fora sozinho
        try { if (d.formato === defis.FORMATO_DOS_TOTAIS) saida.set(Number(d.codigo), defis.lerTotaisDoFiscal(texto(d.json))); } catch { /* a empresa fica com o SIEG */ }
      }
    } catch (e) { if ((e as { code?: string }).code !== 'permission-denied') throw e; }
    return saida;
  };
  const leitorDeTotais = <T>(colecao: string, formato: string, ler: (json: string) => T) => {
    const lidos = new Map<string, TotaisGuardados<T>>();
    const falhas = new Map<string, number>();
    const dias = new Map<string, string>();
    return (codigo: number, ano: number): TotaisGuardados<T> => {
      const id = codigo + '_' + ano;
      const ja = lidos.get(id);
      // o que falhou se lê de novo ao abrir a empresa outra vez, sem insistir a cada desenho da tela
      const dia = diaDosTotais();
      const desdeAFalha = Date.now() - (falhas.get(id) ?? 0);
      const antigo = ja?.carregado && !ja.erro && dias.get(id) !== dia && desdeAFalha > 60_000 ? ja : null;
      if (ja && !antigo && !(ja.erro && desdeAFalha > 5000)) return ja;
      const vazio: TotaisGuardados<T> = { carregado: false, versao: '', dados: null };
      // o dia fica marcado antes de ler: a tela chama isto a cada desenho
      dias.set(id, dia);
      if (!antigo) lidos.set(id, vazio);
      // sem resposta do servidor (falhou ou veio do que o navegador guardou), o dia não vale: relê num desenho depois de 1 minuto
      const deNovo = () => { dias.delete(id); falhas.set(id, Date.now()); };
      getDoc(doc(db, colecao, id)).then((s): TotaisGuardados<T> => {
        if (s.metadata.fromCache) { deNovo(); if (antigo) return antigo; }
        const d = s.data();
        return d && d.formato === formato ? { carregado: true, versao: texto(d.versao), dados: ler(texto(d.json)) } : { ...vazio, carregado: true };
      }).catch((e: unknown): TotaisGuardados<T> => {
        const motivo = (e as { code?: string }).code;
        const semAcesso = !motivo || motivo === 'permission-denied';
        if (!semAcesso) deNovo();
        // a releitura que falhou fica com os números que já estavam na tela
        if (antigo) return antigo;
        if (semAcesso) return { ...vazio, carregado: true };
        return { ...vazio, carregado: true, erro: 'Não deu para ler os dados do Fiscal e do DP desta empresa. Confira a internet e abra a empresa de novo.' };
      }).then(x => { if (x !== antigo) { lidos.set(id, x); mudou(); } });
      return antigo ?? vazio;
    };
  };

  const digitados = new Map<string, DigitadoGuardado>();

  return {
    exemplos: false,
    balancete: guardado,
    async errosDoMes(competencia) {
      return (await getDocs(query(collection(db, COLECAO_DOS_BALANCETES), where('competencia', '==', competencia)))).docs.map(x => empresaConferida(x.data()));
    },
    async historicoDosErros(codigo) {
      return (await getDocs(query(collection(db, COLECAO_DOS_BALANCETES), where('codigo', '==', codigo)))).docs.map(x => empresaConferida(x.data()));
    },
    async correcao(codigo, competencia) {
      const d = (await getDoc(doc(db, 'nadsCorrecaoGeral', idDoBalancete(codigo, competencia)))).data();
      return d ? { aceites: (d.aceites || {}) as CorrecaoGuardada['aceites'], concluida: (d.concluida || null) as CorrecaoGuardada['concluida'] } : SEM_CORRECAO;
    },
    async guardarCorrecao(codigo, competencia, c) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await setDoc(doc(db, 'nadsCorrecaoGeral', idDoBalancete(codigo, competencia)), { codigo, competencia, aceites: c.aceites, concluida: c.concluida, atualizadoEm: new Date().toISOString(), atualizadoPorUid: q.uid });
    },
    quem: () => quem()?.nome || '',
    totaisDoFiscal: leitorDeTotais(defis.COLECAO_DOS_TOTAIS, defis.FORMATO_DOS_TOTAIS, defis.lerTotaisDoFiscal),
    todosOsTotaisDoFiscal(ano) {
      const chave = ano + '|' + diaDosTotais();
      const ja = todosDoAno.get(chave);
      if (ja) return ja;
      const p = lerTodosDoAno(ano);
      todosDoAno.set(chave, p);
      p.catch(() => todosDoAno.delete(chave));
      return p;
    },
    totaisDoDp: leitorDeTotais(defis.COLECAO_DO_DP, defis.FORMATO_DO_DP, defis.lerTotaisDoDp),
    digitadoDaDefis(codigo, ano) {
      const id = codigo + '_' + ano;
      const ja = digitados.get(id);
      if (ja) return ja;
      const vazio: DigitadoGuardado = { carregado: false, versao: '', dados: defis.lerDigitado(null), por: '', erro: '' };
      digitados.set(id, vazio);
      onSnapshot(doc(db, defis.COLECAO_DO_DIGITADO, id), s => {
        const d = s.data();
        digitados.set(id, { carregado: true, versao: texto(d?.atualizadoEm), dados: defis.lerDigitado(d), por: texto(d?.atualizadoPor), erro: '' });
        mudou();
      }, () => { digitados.set(id, { ...vazio, carregado: true, erro: 'Não deu para ler o que já foi digitado. Recarregue a página.' }); mudou(); });
      return vazio;
    },
    async guardarDigitado(codigo, ano, d) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await setDoc(doc(db, defis.COLECAO_DO_DIGITADO, codigo + '_' + ano), { codigo, ano, aluguel: d.aluguel, parcelamento: d.parcelamento, celulas: d.celulas, atualizadoEm: new Date().toISOString(), atualizadoPor: q.nome.slice(0, 200), atualizadoPorUid: q.uid });
    },
    pedidos(codigo) {
      if (!daEmpresa.has(codigo)) {
        daEmpresa.set(codigo, { carregados: false, lista: [] });
        // só igualdades (sem orderBy, que pediria um índice): a ordem aqui
        onSnapshot(query(collection(db, 'pedidosAlterdata'), where('codigo', '==', codigo), where('tipo', '==', 'mensal')), s => {
          const lista = s.docs.map(x => pedidoDoBanco(x.id, x.data())).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
          daEmpresa.set(codigo, { carregados: true, lista });
          mudou();
        }, () => { daEmpresa.set(codigo, { carregados: true, lista: [] }); mudou(); });
      }
      return daEmpresa.get(codigo)!;
    },
    fila() {
      if (!ouvindoFila) {
        ouvindoFila = true;
        onSnapshot(query(collection(db, 'pedidosAlterdata'), where('status', 'in', ['pendente', 'trabalhando'])), s => {
          // a ordem do robô: quem está com ele primeiro, depois a ordem de chegada
          const ids = s.docs.map(x => ({ id: x.id, st: texto(x.data().status), em: texto(x.data().criadoEm) }))
            .sort((a, b) => (a.st === b.st ? a.em.localeCompare(b.em) : a.st === 'trabalhando' ? -1 : 1)).map(x => x.id);
          fila = { carregada: true, ids };
          mudou();
        }, () => { fila = { carregada: true, ids: [] }; mudou(); });
      }
      return fila;
    },
    robo() {
      if (!ouvindoRobo) {
        ouvindoRobo = true;
        onSnapshot(doc(db, 'robo', 'alterdata'), s => {
          const m = ((s.data() || {}).maquinas || {}) as Record<string, Record<string, unknown>>;
          robo = { carregado: true, maquinas: Object.entries(m).map(([onde, x]) => ({ onde, contabil: texto(x.contabil), em: texto(x.em) })) };
          mudou();
        }, () => { robo = { carregado: true, maquinas: [] }; mudou(); });
      }
      return robo;
    },
    async pedir({ codigo, empresa, competencia }) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      // o mesmo mês já na fila não entra de novo (duas pessoas ao mesmo tempo: o robô gera uma vez só)
      const ja = daEmpresa.get(codigo);
      if (ja?.carregados && pedidoAndando(ja.lista, competencia)) return;
      await addDoc(collection(db, 'pedidosAlterdata'), { status: 'pendente', tipo: 'mensal', codigo, empresa: empresa.slice(0, 200), competencia, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid });
    },
    async cancelar(id) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await updateDoc(doc(db, 'pedidosAlterdata', id), { status: 'cancelado', canceladoEm: new Date().toISOString(), canceladoPor: q.nome });
    },
    async arquivo(p, relatorio: RelatorioDoAlterdata) {
      const a = p.arquivos[relatorio];
      if (!a || a.status !== 'pronto' || !a.partes) return null;
      const id = p.mesmoQue || p.id;
      const s = await getDocs(collection(db, 'pedidosAlterdata', id, 'partes'));
      const pedacos = s.docs.filter(x => x.id.startsWith(relatorio + '-')).sort((x, y) => x.id.localeCompare(y.id)).map(x => texto(x.data().dados));
      // a faxina do robô tira os arquivos do banco 30 dias depois de o pedido terminar (21/12/2026)
      if (!pedacos.length) throw new Error('este arquivo saiu do banco (pedidos com mais de 30 dias): peça o mês de novo');
      if (pedacos.length !== a.partes) throw new Error('faltam pedaços do arquivo (' + pedacos.length + ' de ' + a.partes + ')');
      return { bytes: base64ParaBytes(pedacos.join('')), nome: a.nome };
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
