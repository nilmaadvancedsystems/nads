// A Projeção do Fator R no banco do Entregas (26/11/2026): fatorR/{ano}_{código}, um documento por empresa e ano, e o
// pgdas/{código} da empresa (o robô do e-CAC grava; desde 27/11/2026 o PDF do extrato subido aqui também junta nele). Abrir uma empresa lê os três anos e o PGDAS-D dela, uma vez
// (getDoc, sem ouvir); gravar atualiza a cópia da tela. Cada gravação leva só os meses que mudaram, por cima do que está no banco
// na hora (30/12/2026: gravar o ano inteiro da cópia da tela apagava o mês que um colega digitou depois que ela abriu).
// Lê e grava o Fiscal e o admin (regras do banco).
import { tarefas as t } from '@nads/core';
import { doc, getDoc, runTransaction as runTransactionBruto, writeBatch as writeBatchBruto } from 'firebase/firestore';
import { bancoDoEntregas } from './entregas.firestore';
import type { EmpresaDoFatorR, RepoFatorR } from './fatorR';
import { guardar, guardarLote } from '../../../comum/modoDesenvolvedor';

const writeBatch = ((...a: Parameters<typeof writeBatchBruto>) => guardarLote(writeBatchBruto(...a))) as typeof writeBatchBruto;
const runTransaction = guardar(runTransactionBruto) as typeof runTransactionBruto;
const f = t.fatorR;
const COLECAO = 'fatorR';

/** O que mudou num mês: o valor (null = apagou) e de onde veio. */
interface MudancaDoMes { competencia: string; campo: t.fatorR.CampoDoFatorR; valor: number | null; fonte: 'digitado' | 'pdf' | 'acima-do-pgdas' }

/** Os meses em que os dois documentos do mesmo ano diferem, no valor ou nas marcas. */
function mesesQueMudaram(antes: t.fatorR.FatorRDoAno, depois: t.fatorR.FatorRDoAno): MudancaDoMes[] {
  const out: MudancaDoMes[] = [];
  const fonteDe = (d: t.fatorR.FatorRDoAno, marca: string) => (d.acimaDoPgdas?.includes(marca) ? 'acima-do-pgdas' : d.doPdf.includes(marca) ? 'pdf' : 'digitado');
  for (const campo of ['receita', 'folha'] as const) for (const mm of new Set([...Object.keys(antes[campo]), ...Object.keys(depois[campo])])) {
    const marca = campo[0] + mm;
    const valor = depois[campo][mm] ?? null, fonte = fonteDe(depois, marca);
    if (valor !== (antes[campo][mm] ?? null) || fonte !== fonteDe(antes, marca)) out.push({ competencia: depois.ano + '-' + mm, campo, valor, fonte });
  }
  return out;
}
const comAsMudancas = (d: t.fatorR.FatorRDoAno, mudancas: readonly MudancaDoMes[]) =>
  mudancas.reduce((x, m) => f.comValorDoMes(x, m.competencia, m.campo, m.valor, m.fonte), d);

export function criarFatorRFirestore(quem: () => string): RepoFatorR {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const o of ouvintes) o(); };
  const empresas = new Map<string, EmpresaDoFatorR>();
  // o último documento que o banco confirmou (lido ou gravado) e as mudanças que ainda estão a caminho dele: a tela mostra a soma.
  // A gravação que falha sai das que estão a caminho, e a célula digitada depois dela fica
  const confirmados = new Map<string, t.fatorR.FatorRDoAno>();
  const aCaminho = new Map<string, MudancaDoMes[][]>();
  const naTela = (codigo: number, ano: number) => {
    const id = f.idDoFatorR(ano, codigo);
    return comAsMudancas(confirmados.get(id) ?? f.fatorRVazio(ano, codigo), (aCaminho.get(id) || []).flat());
  };
  const mostrar = (codigo: number, ano: number) => {
    const novo = naTela(codigo, ano);
    for (const [k, v] of empresas) if (v.carregada && !v.falhou && k.startsWith(codigo + ':') && v.anos.has(ano)) empresas.set(k, { ...v, anos: new Map(v.anos).set(ano, novo) });
  };
  // uma gravação por vez: cada transação relê o documento, e a segunda célula tem de achar a primeira nele
  let fila: Promise<unknown> = Promise.resolve();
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
      const antesDeLer = anos.map(a => confirmados.get(f.idDoFatorR(a, codigo)));
      // o PGDAS-D à parte: sem ele (ou sem a permissão de lê-lo), a projeção segue com o digitado
      const doPgdas = getDoc(doc(db, 'pgdas', String(codigo))).then(s => t.pgdas.lerPgdasDaEmpresa(s.data())).catch(() => null);
      void Promise.all([Promise.all(anos.map(a => getDoc(doc(db, COLECAO, f.idDoFatorR(a, codigo))))), doPgdas]).then(([snaps, pg]) => {
        // o ano que esta tela gravou enquanto a leitura vinha vale mais que o lido
        anos.forEach((a, i) => {
          const id = f.idDoFatorR(a, codigo);
          if (confirmados.get(id) === antesDeLer[i]) confirmados.set(id, f.lerFatorRDoAno(snaps[i].data()) ?? f.fatorRVazio(a, codigo));
        });
        empresas.set(k, { carregada: true, falhou: false, pgdas: pg, pgdasConsultadoEm: pg?.consultadoEm || '', anos: new Map(anos.map(a => [a, naTela(codigo, a)])) });
        for (const a of anos) mostrar(codigo, a);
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
      // a diferença é contra o que a tela mostrava logo antes desta mudança, com as células que ainda estão indo
      const mudados = docs.map(d => ({ id: f.idDoFatorR(d.ano, d.codigo), ano: d.ano, codigo: d.codigo, mudancas: mesesQueMudaram(naTela(d.codigo, d.ano), d) })).filter(x => x.mudancas.length);
      if (!mudados.length) return;
      // a tela já muda, antes de o banco confirmar
      for (const x of mudados) { aCaminho.set(x.id, [...(aCaminho.get(x.id) || []), x.mudancas]); mostrar(x.codigo, x.ano); }
      mudou();
      const chegou = (feitos?: ReadonlyMap<string, t.fatorR.FatorRDoAno>) => {
        for (const x of mudados) {
          aCaminho.set(x.id, (aCaminho.get(x.id) || []).filter(m => m !== x.mudancas));
          const feito = feitos?.get(x.id);
          if (feito) confirmados.set(x.id, feito);
          mostrar(x.codigo, x.ano);
        }
        mudou();
      };
      const vez = fila.then(() => runTransaction(db, async tx => {
        const lidos = new Map<string, t.fatorR.FatorRDoAno | null>();
        for (const x of mudados) lidos.set(x.id, f.lerFatorRDoAno((await tx.get(doc(db, COLECAO, x.id))).data()));
        const novos = new Map(mudados.map(x => [x.id, comAsMudancas(lidos.get(x.id) ?? f.fatorRVazio(x.ano, x.codigo), x.mudancas)]));
        for (const [id, d] of novos) tx.set(doc(db, COLECAO, id), documento(d));
        return novos;
      }) as Promise<Map<string, t.fatorR.FatorRDoAno> | undefined>);
      fila = vez.catch(() => undefined);
      try {
        const feitos = await vez;
        // no modo desenvolvedor a transação não roda: a mudança segue como a caminho, só na tela (nem reler o banco, ao trocar de
        // ano, a tira)
        if (feitos) chegou(feitos);
      } catch (e) { chegou(); throw e; }
    },
    assinar(o) { ouvintes.add(o); return () => { ouvintes.delete(o); }; },
    versao: () => ver,
  };
}
