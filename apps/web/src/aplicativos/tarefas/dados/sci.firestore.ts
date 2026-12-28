// O balancete e o razão do SCI no banco do Entregas (02/12/2026), nas regras de lá (o admin e o Contábil):
//   - pedidosSci: o pedido {status:'pendente', tipo:'mensal', codigo, empresa, cnpj, competencia, criadoEm, criadoPor,
//     criadoPorUid} (só essas chaves). O robô do servidor resolve a empresa no SCI pelo CNPJ, lê o Firebird (só SELECT),
//     escreve o andamento (passos), os arquivos ({balancete|razao: {status, partes, ...}}) e bdcodemp/empresaSci/plano;
//   - os pedaços em pedidosSci/{id}/partes/{relatorio}-{nnn} ({n, dados}: JSON em texto);
//   - robo/sciBanco (só leitura): o leitor do SCI em cada máquina do robô (o Firebird e o banco presentes).
// A página SÓ existe no modo desenvolvedor (navegacao.ts), mas o pedido grava de verdade mesmo no modo (o robô só LÊ o SCI,
// não muda dado de ninguém) — por isso o addDoc passa só pela trava do disjuntor, como a página do Alterdata.
import { addDoc as addDocBruto, collection, doc, getDocs, onSnapshot, query, updateDoc as updateDocBruto, where } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { travarPedido } from '../../../comum/disjuntorDeGravacao';
import { bancoDoEntregas } from './entregas.firestore';
import { pedidoDoSciAndando, type ArquivoDoSci, type ContaDoBalancete, type LancamentoDoRazao, type PedidoDoSci, type RelatorioDoSci, type RepoSci, type RoboDoSci } from './sci';
import { formatos } from '@nads/core';

const addDoc = travarPedido(addDocBruto) as typeof addDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;

type Quem = { nome: string; uid: string } | null;
const texto = (v: unknown) => (v == null ? '' : String(v));

function arquivoDoBanco(v: unknown): ArquivoDoSci | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const a = v as Record<string, unknown>;
  return {
    status: a.status === 'pronto' ? 'pronto' : 'erro', partes: Number(a.partes) || 0, erro: texto(a.erro),
    ...(a.contas != null ? { contas: Number(a.contas) || 0 } : {}),
    ...(a.lancamentos != null ? { lancamentos: Number(a.lancamentos) || 0 } : {}),
  };
}

function andamentoDoBanco(v: unknown): PedidoDoSci['andamento'] {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  return { pct: Math.max(0, Math.min(100, Number(a.pct) || 0)), etapa: texto(a.etapa), em: texto(a.em) };
}

function pedidoDoBanco(id: string, d: Record<string, unknown>): PedidoDoSci {
  const arq = (d.arquivos || {}) as Record<string, unknown>;
  const arquivos: PedidoDoSci['arquivos'] = {};
  for (const r of ['balancete', 'razao'] as const) { const a = arquivoDoBanco(arq[r]); if (a) arquivos[r] = a; }
  return {
    id, codigo: Number(d.codigo) || 0, empresa: texto(d.empresa), cnpj: texto(d.cnpj), competencia: texto(d.competencia), status: texto(d.status), erro: texto(d.erro),
    passos: Array.isArray(d.passos) ? (d.passos as Record<string, unknown>[]).map(p => ({ n: Number(p.n) || 0, nome: texto(p.nome), quando: texto(p.quando) })) : [],
    arquivos, andamento: andamentoDoBanco(d.andamento), bdcodemp: Number(d.bdcodemp) || 0, empresaSci: texto(d.empresaSci), plano: Number(d.plano) || 0,
    criadoEm: texto(d.criadoEm), criadoPor: texto(d.criadoPor), fimEm: texto(d.fimEm),
  };
}

export function criarSciFirestore(quem: () => Quem): RepoSci {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  const daEmpresa = new Map<number, { carregados: boolean; lista: readonly PedidoDoSci[] }>();
  let robo: RoboDoSci = { carregado: false, maquinas: [] };
  let ouvindoRobo = false;

  async function montar<T>(p: PedidoDoSci, rel: RelatorioDoSci, chave: 'contas' | 'lancamentos'): Promise<readonly T[] | null> {
    const a = p.arquivos[rel];
    if (!a || a.status !== 'pronto' || !a.partes) return null;
    const s = await getDocs(collection(db, 'pedidosSci', p.id, 'partes'));
    const pedacos = s.docs.filter(x => x.id.startsWith(rel + '-')).sort((x, y) => x.id.localeCompare(y.id)).map(x => texto(x.data().dados));
    if (pedacos.length !== a.partes) throw new Error('faltam pedaços (' + pedacos.length + ' de ' + a.partes + ')');
    const obj = JSON.parse(pedacos.join('')) as Record<string, unknown>;
    const lista = obj[chave];
    return Array.isArray(lista) ? (lista as T[]) : [];
  }

  return {
    exemplos: false,
    pedidos(codigo) {
      if (!daEmpresa.has(codigo)) {
        daEmpresa.set(codigo, { carregados: false, lista: [] });
        onSnapshot(query(collection(db, 'pedidosSci'), where('codigo', '==', codigo), where('tipo', '==', 'mensal')), s => {
          const lista = s.docs.map(x => pedidoDoBanco(x.id, x.data())).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
          daEmpresa.set(codigo, { carregados: true, lista });
          mudou();
        }, () => { daEmpresa.set(codigo, { carregados: true, lista: [] }); mudou(); });
      }
      return daEmpresa.get(codigo)!;
    },
    robo() {
      if (!ouvindoRobo) {
        ouvindoRobo = true;
        onSnapshot(doc(db, 'robo', 'sciBanco'), s => {
          const m = ((s.data() || {}).maquinas || {}) as Record<string, Record<string, unknown>>;
          robo = { carregado: true, maquinas: Object.entries(m).map(([onde, x]) => ({ onde, firebird: texto(x.firebird), banco: texto(x.banco), em: texto(x.em) })) };
          mudou();
        }, () => { robo = { carregado: true, maquinas: [] }; mudou(); });
      }
      return robo;
    },
    async pedir({ codigo, empresa, cnpj, competencia }) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      const ja = daEmpresa.get(codigo);
      if (ja?.carregados && pedidoDoSciAndando(ja.lista, competencia)) return;
      await addDoc(collection(db, 'pedidosSci'), { status: 'pendente', tipo: 'mensal', codigo, empresa: empresa.slice(0, 200), cnpj: formatos.limparDocumento(cnpj), competencia, criadoEm: new Date().toISOString(), criadoPor: q.nome, criadoPorUid: q.uid });
    },
    async cancelar(id) {
      const q = quem();
      if (!q) throw new Error('Sem login.');
      await updateDoc(doc(db, 'pedidosSci', id), { status: 'cancelado', canceladoEm: new Date().toISOString(), canceladoPor: q.nome });
    },
    balancete(p) { return montar<ContaDoBalancete>(p, 'balancete', 'contas'); },
    razao(p) { return montar<LancamentoDoRazao>(p, 'razao', 'lancamentos'); },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
