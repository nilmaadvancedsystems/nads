// A Projeção do Fator R no banco do Entregas (26/11/2026): fatorR/{ano}_{código}, um documento por empresa e ano, e o
// pgdas/{código} da empresa (o robô do e-CAC grava; desde 27/11/2026 o PDF do extrato subido aqui também junta nele). Abrir uma empresa lê os três anos e o PGDAS-D dela, uma vez
// (getDoc, sem ouvir); gravar atualiza a cópia da tela. Lê e grava o Fiscal e o admin (regras do banco).
import { tarefas as t } from '@nads/core';
import { doc, getDoc, writeBatch as writeBatchBruto } from 'firebase/firestore';
import { bancoDoEntregas } from './entregas.firestore';
import type { EmpresaDoFatorR, RepoFatorR } from './fatorR';
import { guardarLote } from '../../../comum/modoDesenvolvedor';

const writeBatch = ((...a: Parameters<typeof writeBatchBruto>) => guardarLote(writeBatchBruto(...a))) as typeof writeBatchBruto;
const f = t.fatorR;
const COLECAO = 'fatorR';

export function criarFatorRFirestore(quem: () => string): RepoFatorR {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const o of ouvintes) o(); };
  const empresas = new Map<string, EmpresaDoFatorR>();
  // o último documento que o banco confirmou (lido ou gravado): para onde a tela volta se a gravação falhar
  const confirmados = new Map<string, t.fatorR.FatorRDoAno>();
  const trocarNaTela = (codigo: number, ano: number, troca: (atual: t.fatorR.FatorRDoAno) => t.fatorR.FatorRDoAno) => {
    for (const [k, v] of empresas) {
      const atual = v.carregada && !v.falhou && k.startsWith(codigo + ':') ? v.anos.get(ano) : undefined;
      const novo = atual && troca(atual);
      if (novo && novo !== atual) empresas.set(k, { ...v, anos: new Map(v.anos).set(ano, novo) });
    }
  };
  const chave = (codigo: number, anos: readonly number[]) => codigo + ':' + anos.join(',');
  const documento = (d: t.fatorR.FatorRDoAno) => ({
    ano: d.ano, codigo: d.codigo, receita: d.receita, folha: d.folha, doPdf: d.doPdf,
    // a marca do digitado por cima do PGDAS-D (sem ela, ao reabrir volta o valor do robô); vazia, não vai
    ...(d.acimaDoPgdas?.length ? { acimaDoPgdas: d.acimaDoPgdas } : {}),
    atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100),
  });
  return {
    exemplos: false,
    daEmpresa(codigo, anos) {
      const k = chave(codigo, anos);
      const ja = empresas.get(k);
      if (ja) return ja;
      empresas.set(k, { carregada: false, falhou: false, anos: new Map(), pgdas: null, pgdasConsultadoEm: '' });
      // o PGDAS-D à parte: sem ele (ou sem a permissão de lê-lo), a projeção segue com o digitado
      const doPgdas = getDoc(doc(db, 'pgdas', String(codigo))).then(s => t.pgdas.lerPgdasDaEmpresa(s.data())).catch(() => null);
      void Promise.all([Promise.all(anos.map(a => getDoc(doc(db, COLECAO, f.idDoFatorR(a, codigo))))), doPgdas]).then(([snaps, pg]) => {
        const lidos = new Map(anos.map((a, i) => [a, f.lerFatorRDoAno(snaps[i].data()) ?? f.fatorRVazio(a, codigo)]));
        // o que ainda está a caminho do banco não conta como confirmado
        anos.forEach((a, i) => { if (!snaps[i].metadata.hasPendingWrites) confirmados.set(f.idDoFatorR(a, codigo), lidos.get(a) as t.fatorR.FatorRDoAno); });
        empresas.set(k, { carregada: true, falhou: false, pgdas: pg, pgdasConsultadoEm: pg?.consultadoEm || '', anos: lidos });
        mudou();
      }, () => { empresas.set(k, { carregada: true, falhou: true, anos: new Map(anos.map(a => [a, f.fatorRVazio(a, codigo)])), pgdas: null, pgdasConsultadoEm: '' }); mudou(); });
      return empresas.get(k) as EmpresaDoFatorR;
    },
    async extratoNoFaturamento(empresa, extrato) {
      // o resumo de agora (o robô pode ter gravado depois que a tela abriu) com o extrato junto; o mês que o robô já tem
      // vale o mais novo (juntarExtrato)
      const ref = doc(db, 'pgdas', String(empresa.codigo));
      const atual = t.pgdas.lerPgdasDaEmpresa((await getDoc(ref)).data());
      const novo = t.pgdas.juntarExtrato(atual, extrato, empresa, new Date());
      const b = writeBatch(db);
      b.set(ref, JSON.parse(JSON.stringify(novo)) as Record<string, unknown>);
      await b.commit();
      for (const [k, v] of empresas) if (k.startsWith(empresa.codigo + ':') && v.carregada) empresas.set(k, { ...v, pgdas: novo, pgdasConsultadoEm: novo.consultadoEm || '' });
      mudou();
      return true;
    },
    async salvar(docs) {
      if (!docs.length) return;
      const b = writeBatch(db);
      const gravados = docs.map(d => ({ ...d, ...documento(d) }));
      for (const d of gravados) b.set(doc(db, COLECAO, f.idDoFatorR(d.ano, d.codigo)), documento(d));
      // a cópia da tela já muda antes de o banco confirmar (30/12/2026): cada gravação regrava o ano inteiro, e a célula
      // seguinte, digitada enquanto esta ainda vai, tem de partir deste documento
      for (const d of gravados) trocarNaTela(d.codigo, d.ano, () => d);
      mudou();
      try { await b.commit(); } catch (e) {
        // só desfaz o que ainda é desta gravação: a célula digitada depois fica
        for (const d of gravados) trocarNaTela(d.codigo, d.ano, atual => (atual === d ? confirmados.get(f.idDoFatorR(d.ano, d.codigo)) ?? f.fatorRVazio(d.ano, d.codigo) : atual));
        mudou();
        throw e;
      }
      for (const d of gravados) confirmados.set(f.idDoFatorR(d.ano, d.codigo), d);
    },
    assinar(o) { ouvintes.add(o); return () => { ouvintes.delete(o); }; },
    versao: () => ver,
  };
}
