// O SIEG no banco do Entregas (06/10/2026), nas regras de lá (admin, fiscal e contábil leem; pede o fiscal ou o admin):
//   - siegContagens/{codigo}_{AAAA-MM} e siegSaidas/{codigo}_{AAAA-MM} (só leitura): o robô do PC grava;
//   - pedidosSieg: o pedido {status: 'pendente', codigo, competencia, criadoEm, criadoPor, criadoPorUid} (só essas
//     chaves); o robô escreve o andamento, o concluído ou o erro no próprio pedido;
//   - robo/sieg (só leitura): o robô ligado (com as credenciais) e o ponto;
//   - pgdas/{código} (só leitura, 25/11/2026): o resumo do PGDAS-D da empresa, que o robô do e-CAC grava.
//   - certidoes/{código} (só leitura; admin, fiscal e contábil): o resumo das certidões, com as pendências (01/12/2026).
import { escutasDoBanco, sci, tarefas as t } from '@nads/core';
import { addDoc as addDocBruto, collection, doc, getDoc, getDocs, onSnapshot, query, setDoc as setDocBruto, where } from 'firebase/firestore';
import { bancoDoEntregas } from './entregas.firestore';
import type { PedidoSieg, PedidoSituacao, RepoSieg, SituacaoNaSefaz } from './sieg';
import { travar, travarPedido } from '../../../comum/disjuntorDeGravacao';

// o disjuntor de gravação (comum/disjuntorDeGravacao.ts): o mesmo alvo gravado sem parar para por uns minutos
const addDoc = travarPedido(addDocBruto) as typeof addDocBruto;
const setDoc = travar(setDocBruto) as typeof setDocBruto;

type Quem = { nome: string; uid: string } | null;
const texto = (v: unknown) => (v == null ? '' : String(v));
const soDigitos = (v: unknown) => texto(v).replace(/\D/g, '');

export function criarSiegFirestore(quem: () => Quem): RepoSieg {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const escutas = escutasDoBanco.criarEscutas(mudou);
  let robo = { carregado: false, ligado: false, motivo: '', em: '', situacao: '', naFila: 0 };
  let ouvindoRobo = false;
  const contagens = new Map<string, { carregada: boolean; dados: t.sieg.ContagemSieg | null }>();
  const saidas = new Map<string, { carregadas: boolean; dados: t.sieg.SaidasSieg | null }>();
  const notas = new Map<string, { carregadas: boolean; dados: t.sieg.NotasSieg | null }>();
  const pedidos = new Map<string, PedidoSieg | null>();
  const situacoes = new Map<string, PedidoSituacao | null>();
  let pgdasPedido = false;
  let pgdasLido: { carregado: boolean; empresas: Map<number, t.pgdas.PgdasDaEmpresa> } = { carregado: false, empresas: new Map() };
  let pendenciasPedidas = false;
  let pendencias: { carregado: boolean; lista: t.certidoes.PendenciaDaCertidao[] } = { carregado: false, lista: [] };
  const doMes = new Map<string, { carregado: boolean; contagens: Map<string, t.sieg.ContagemSieg>; saidas: Map<string, t.sieg.SaidasSieg>; vieram: number }>();

  const tipos = (r: unknown) => {
    const x = (r || {}) as Record<string, unknown>;
    return { NFe: Number(x.NFe) || 0, NFCe: Number(x.NFCe) || 0, NFSe: Number(x.NFSe) || 0, CTe: Number(x.CTe) || 0, CFe: Number(x.CFe) || 0 };
  };

  return {
    exemplos: false,
    robo() {
      if (!ouvindoRobo) {
        ouvindoRobo = true;
        onSnapshot(doc(db, 'robo', 'sieg'), s => { const d = s.data() || {}; robo = { carregado: true, ligado: !!d.ligado, motivo: texto(d.motivo), em: texto(d.em), situacao: texto(d.situacao), naFila: Number(d.naFila) || 0 }; mudou(); },
          () => { robo = { carregado: true, ligado: false, motivo: 'sem acesso', em: '', situacao: '', naFila: 0 }; mudou(); });
      }
      return robo;
    },
    contagem(codigo, competencia) {
      const k = soDigitos(codigo) + '_' + competencia;
      escutas.usar('contagem|' + k);
      if (!contagens.has(k)) {
        contagens.set(k, { carregada: false, dados: null });
        const parar = onSnapshot(doc(db, 'siegContagens', k), s => {
          const d = s.data();
          contagens.set(k, { carregada: true, dados: d ? { codigo: texto(d.codigo), competencia: texto(d.competencia), em: texto(d.em), emitidas: tipos(d.emitidas), recebidas: tipos(d.recebidas) } : null });
          mudou();
        }, () => { contagens.set(k, { carregada: true, dados: null }); mudou(); });
        escutas.guardar('contagem|' + k, () => { parar(); contagens.delete(k); });
      }
      return contagens.get(k)!;
    },
    // todos os clientes do mês numa consulta só (siegContagens e siegSaidas têm o campo competencia; 09/10/2026)
    pgdas() {
      // uma vez por sessão, sem ouvir (as leituras do banco passam da cota): um documento por empresa
      if (!pgdasPedido) {
        pgdasPedido = true;
        getDocs(collection(db, 'pgdas')).then(s => {
          const empresas = new Map<number, t.pgdas.PgdasDaEmpresa>();
          for (const x of s.docs) { const e = t.pgdas.lerPgdasDaEmpresa(x.data()); if (e) empresas.set(e.codigo, e); }
          pgdasLido = { carregado: true, empresas };
          mudou();
        }, () => { pgdasLido = { carregado: true, empresas: new Map() }; mudou(); });
      }
      return pgdasLido;
    },
    pendenciasDasCertidoes() {
      // só as empresas com pendência: "<órgão>Impedimento.em" existe quando há pendência (vazio quando a certidão sai)
      if (!pendenciasPedidas) {
        pendenciasPedidas = true;
        Promise.all(t.certidoes.ORGAOS_COM_PENDENCIA.map(o => getDocs(query(collection(db, 'certidoes'), where(o + 'Impedimento.em', '>', ''))))).then(snaps => {
          const vistas = new Map<string, t.certidoes.PendenciaDaCertidao>();
          for (const s of snaps) for (const x of s.docs) for (const p of t.certidoes.pendenciasDoResumo(x.data(), x.id)) vistas.set(p.codigo + '|' + p.orgao, p);
          pendencias = { carregado: true, lista: t.certidoes.ordenarPendencias([...vistas.values()]) };
          mudou();
        }, () => { pendencias = { carregado: true, lista: [] }; mudou(); });
      }
      return pendencias;
    },
    doMes(competencia) {
      escutas.usar('mes|' + competencia);
      if (!doMes.has(competencia)) {
        const m = { carregado: false, contagens: new Map<string, t.sieg.ContagemSieg>(), saidas: new Map<string, t.sieg.SaidasSieg>(), vieram: 0 };
        doMes.set(competencia, m);
        const chegou = () => { m.vieram++; if (m.vieram >= 2) m.carregado = true; };
        let c1 = false, c2 = false;
        const pararContagens = onSnapshot(query(collection(db, 'siegContagens'), where('competencia', '==', competencia)), s => {
          m.contagens = new Map(s.docs.map(x => { const d = x.data(); const cod = x.id.split('_')[0]; return [cod, { codigo: cod, competencia, em: texto(d.em), emitidas: tipos(d.emitidas), recebidas: tipos(d.recebidas) }]; }));
          if (!c1) { c1 = true; chegou(); }
          mudou();
        }, () => { if (!c1) { c1 = true; chegou(); } mudou(); });
        const pararSaidas = onSnapshot(query(collection(db, 'siegSaidas'), where('competencia', '==', competencia)), s => {
          m.saidas = new Map(s.docs.map(x => {
            const d = x.data();
            const cod = x.id.split('_')[0];
            return [cod, {
              codigo: cod, competencia, em: texto(d.em),
              series: Array.isArray(d.series) ? (d.series as Record<string, unknown>[]).map(z => ({
                modelo: texto(z.modelo), serie: texto(z.serie), valor: Number(z.valor) || 0,
                numeros: Array.isArray(z.numeros) ? (z.numeros as unknown[]).map(Number) : [],
                canceladas: Array.isArray(z.canceladas) ? (z.canceladas as unknown[]).map(Number) : [],
              })) : [],
            }];
          }));
          if (!c2) { c2 = true; chegou(); }
          mudou();
        }, () => { if (!c2) { c2 = true; chegou(); } mudou(); });
        escutas.guardar('mes|' + competencia, () => { pararContagens(); pararSaidas(); doMes.delete(competencia); });
      }
      return doMes.get(competencia)!;
    },
    saidas(codigo, competencia) {
      const k = soDigitos(codigo) + '_' + competencia;
      escutas.usar('saidas|' + k);
      if (!saidas.has(k)) {
        saidas.set(k, { carregadas: false, dados: null });
        const parar = onSnapshot(doc(db, 'siegSaidas', k), s => {
          const d = s.data();
          saidas.set(k, {
            carregadas: true,
            dados: d ? {
              codigo: texto(d.codigo), competencia: texto(d.competencia), em: texto(d.em),
              series: Array.isArray(d.series) ? (d.series as Record<string, unknown>[]).map(x => ({
                modelo: texto(x.modelo), serie: texto(x.serie), valor: Number(x.valor) || 0,
                numeros: Array.isArray(x.numeros) ? (x.numeros as unknown[]).map(Number) : [],
                canceladas: Array.isArray(x.canceladas) ? (x.canceladas as unknown[]).map(Number) : [],
              })) : [],
            } : null,
          });
          mudou();
        }, () => { saidas.set(k, { carregadas: true, dados: null }); mudou(); });
        escutas.guardar('saidas|' + k, () => { parar(); saidas.delete(k); });
      }
      return saidas.get(k)!;
    },
    pedido(codigo, competencia, tipo = 'saidas') {
      const k = soDigitos(codigo) + '_' + competencia;
      escutas.usar('pedido|' + k);
      if (!pedidos.has('saidas|' + k)) {
        pedidos.set('saidas|' + k, null);
        pedidos.set('contagem|' + k, null);
        pedidos.set('xmls|' + k, null);
        pedidos.set('xmlsCliente|' + k, null);
        pedidos.set('zipFaltam|' + k, null);
        // os últimos pedidos da empresa e mês: o mais novo de cada tipo (sem tipo = as saídas, os pedidos de antes)
        // só igualdades (sem orderBy: pedia um índice que não existe e o erro sumia calado; 07/10/2026): o mais novo aqui
        const parar = onSnapshot(query(collection(db, 'pedidosSieg'), where('codigo', '==', soDigitos(codigo)), where('competencia', '==', competencia)), s => {
          const todos = s.docs.map(x => ({ ...x.data(), id: x.id }) as Record<string, unknown>).sort((a, b) => texto(b.criadoEm).localeCompare(texto(a.criadoEm)));
          for (const t of ['saidas', 'contagem', 'xmls', 'xmlsCliente', 'zipFaltam'] as const) {
            const d = todos.find(x => (x.tipo || 'saidas') === t);
            const r = d?.resultado as Record<string, unknown> | undefined;
            const z = d?.zip as Record<string, unknown> | undefined;
            const nn = d?.numeros as Record<string, unknown> | undefined;
            pedidos.set(t + '|' + k, d ? {
              id: texto(d.id), status: texto(d.status), andamento: texto(d.andamento), erro: texto(d.erro), em: texto(d.criadoEm),
              ...(d.conferido ? { conferido: { notas: Number((d.conferido as Record<string, unknown>).notas) || 0, canceladas: Number((d.conferido as Record<string, unknown>).canceladas) || 0 } } : {}),
              ...(d.notas === 'tomados' ? { notas: 'tomados' as const } : {}),
              ...(typeof d.pct === 'number' ? { pct: d.pct } : {}),
              ...(d.fase ? { fase: texto(d.fase) as PedidoSieg['fase'] } : {}),
              ...(d.drive ? { drive: { total: Number((d.drive as Record<string, unknown>).total) || 0, feitos: Number((d.drive as Record<string, unknown>).feitos) || 0, pronto: !!(d.drive as Record<string, unknown>).pronto, ...((d.drive as Record<string, unknown>).conferindo ? { conferindo: true } : {}), ...((d.drive as Record<string, unknown>).erro ? { erro: texto((d.drive as Record<string, unknown>).erro) } : {}) } } : {}),
              ...(nn ? { numeros: { xmls: Number(nn.xmls) || 0, novos: Number(nn.novos) || 0, jaSalvos: Number(nn.jaSalvos) || 0, doDrive: Number(nn.doDrive) || 0, doCliente: Number(nn.doCliente) || 0, deOutros: Number(nn.deOutros) || 0 } } : {}),
              ...(z && Array.isArray(z.partes) && z.partes.length ? { zip: { nome: texto(z.nome), partes: (z.partes as unknown[]).map(texto), bytes: Number(z.bytes) || 0, ...(z.doc ? { doc: texto(z.doc) } : {}) } } : {}),
              ...(r ? { resultado: { arquivos: Number(r.arquivos) || 0, novos: Number(r.novos) || 0, jaSalvos: Number(r.jaSalvos) || 0, pasta: texto(r.pasta), zip: texto(r.zip), emitidas: Number(r.emitidas) || 0, recebidas: Number(r.recebidas) || 0 } } : {}),
            } : null);
          }
          mudou();
        }, () => undefined);
        escutas.guardar('pedido|' + k, () => { parar(); for (const de of ['saidas', 'contagem', 'xmls', 'xmlsCliente', 'zipFaltam']) pedidos.delete(de + '|' + k); });
      }
      return pedidos.get(tipo + '|' + k) || null;
    },
    // a situação das notas na SEFAZ (15/10/2026): pedidosSituacao, o robô da VM grava o andamento e o resultado no pedido
    situacao(codigo, competencia) {
      const k = soDigitos(codigo) + '_' + competencia;
      escutas.usar('situacao|' + k);
      if (!situacoes.has(k)) {
        situacoes.set(k, null);
        const parar = onSnapshot(query(collection(db, 'pedidosSituacao'), where('codigo', '==', soDigitos(codigo)), where('competencia', '==', competencia)), s => {
          const d = s.docs.map(x => x.data()).sort((a, b) => texto(b.criadoEm).localeCompare(texto(a.criadoEm)))[0];
          const r = d?.resultado as Record<string, unknown> | undefined;
          const c = (r?.contagem || {}) as Record<string, unknown>;
          situacoes.set(k, d ? {
            status: texto(d.status), erro: texto(d.erro), em: texto(d.fimEm || d.criadoEm), feitas: Number(d.feitas) || 0, total: Number(d.total) || 0,
            resultado: r ? {
              contagem: Object.fromEntries((['autorizada', 'cancelada', 'denegada', 'nao-encontrada', 'erro', 'outro-estado'] as SituacaoNaSefaz[]).map(x => [x, Number(c[x]) || 0])) as Record<SituacaoNaSefaz, number>,
              divergentes: (Array.isArray(r.divergentes) ? r.divergentes : []).map((x: Record<string, unknown>) => ({
                chave: texto(x.chave), tipo: texto(x.tipo), numero: texto(x.numero), serie: texto(x.serie), valor: Number(x.valor) || 0,
                sieg: texto(x.sieg), sefaz: texto(x.sefaz) as SituacaoNaSefaz, cStat: texto(x.cStat), motivo: texto(x.motivo),
              })),
              maisDivergentes: Number(r.maisDivergentes) || 0,
            } : null,
          } : null);
          mudou();
        }, () => undefined);
        escutas.guardar('situacao|' + k, () => { parar(); situacoes.delete(k); });
      }
      return situacoes.get(k) || null;
    },
    async pedirSituacao(codigo, competencia) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await addDoc(collection(db, 'pedidosSituacao'), { status: 'pendente', codigo: soDigitos(codigo), competencia, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid });
    },
    async pedirSaidas(codigo, competencia) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await addDoc(collection(db, 'pedidosSieg'), { status: 'pendente', codigo: soDigitos(codigo), competencia, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid });
    },
    notas(codigo, competencia) {
      const k = soDigitos(codigo) + '_' + competencia;
      escutas.usar('notas|' + k);
      if (!notas.has(k)) {
        notas.set(k, { carregadas: false, dados: null });
        const parar = onSnapshot(doc(db, 'siegNotas', k), s => {
          const d = s.data();
          notas.set(k, {
            carregadas: true,
            dados: d ? {
              codigo: texto(d.codigo), competencia: texto(d.competencia), em: texto(d.em), pasta: texto(d.pasta),
              arquivos: Number(d.arquivos) || 0, novos: Number(d.novos) || 0, itensCortados: !!d.itensCortados, resumo: Number(d.resumo) || 1,
              emitidas: Array.isArray(d.emitidas) ? (d.emitidas as t.sieg.NotaDoSieg[]) : [],
              recebidas: Array.isArray(d.recebidas) ? (d.recebidas as t.sieg.NotaDoSieg[]) : [],
              // a conferência do IBS/CBS pela calculadora da Receita (21/11/2026): o robô grava no mesmo documento
              ibsCbs: t.sieg.lerConferenciaIbsCbs(d.ibsCbs),
              // o Integra NET da SCI (24/11/2026): o robô do PC grava no mesmo documento
              sci: sci.integracao.lerResumoDoIntegra(d.sci),
            } : null,
          });
          mudou();
        }, () => { notas.set(k, { carregadas: true, dados: null }); mudou(); });
        escutas.guardar('notas|' + k, () => { parar(); notas.delete(k); });
      }
      return notas.get(k)!;
    },
    // o .zip vem em pedaços de Base64 (siegNotas/{codigo}_{AAAA-MM}~zip~01…), que o fiscal já lê
    async baixarZip(zip) {
      const pedacos = await Promise.all(zip.partes.map(async nome => texto((await getDoc(doc(db, 'siegNotas', nome))).data()?.dados)));
      const bin = atob(pedacos.join(''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    },
    // os XMLs do cliente: os pedaços primeiro (o texto em JSON, 350 mil caracteres cada: com acento passa de 1 byte por
    // letra e o documento vai até 1 MB) e depois o pedido, que o robô só vê quando os pedaços já estão lá
    async enviarXmlsDoCliente(codigo, competencia, xmls) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      const ref = doc(collection(db, 'pedidosSieg'));
      // sem XMLs: o robô puxa da pasta do cliente no Drive (partes 0; 09/10/2026)
      const texto = xmls.length ? JSON.stringify(xmls) : '';
      const PEDACO = 350000;
      let n = 0;
      for (let i = 0; i < texto.length; i += PEDACO) {
        n++;
        await setDoc(doc(db, 'pedidosSieg', ref.id, 'xmls', String(n).padStart(3, '0')), { n, dados: texto.slice(i, i + PEDACO) });
      }
      await setDoc(ref, { status: 'pendente', tipo: 'xmlsCliente', codigo: soDigitos(codigo), competencia, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid, partes: n });
    },
    async pedirZipFaltam(codigo, competencia, chaves) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await addDoc(collection(db, 'pedidosSieg'), { status: 'pendente', tipo: 'zipFaltam', codigo: soDigitos(codigo), competencia, chaves: chaves.slice(0, 2000), criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid });
    },
    async pedirXmls(codigo, competencia, notas) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      return (await addDoc(collection(db, 'pedidosSieg'), { status: 'pendente', tipo: 'xmls', codigo: soDigitos(codigo), competencia, ...(notas === 'tomados' ? { notas } : {}), criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid })).id;
    },
    async pedirContagem(codigo, competencia) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await addDoc(collection(db, 'pedidosSieg'), { status: 'pendente', tipo: 'contagem', codigo: soDigitos(codigo), competencia, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid });
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
