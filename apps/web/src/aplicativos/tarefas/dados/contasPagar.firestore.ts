// As contas a pagar no banco do Entregas (28/10/2026: "o Contas a Pagar do Toriba, no nads"), nas regras de lá (o admin e
// o diretor):
//   - financeiroFornecedores/{id}: {razaoSocial, nomeFantasia, documento (só os dígitos), contaPadrao?, ativo, criadoEm?,
//     criadoPor?, atualizadoEm?, atualizadoPor?}; os que vieram do Toriba têm o id toriba-<n>; ao vivo;
//   - financeiroContasPagar/{id}: {numero, fornecedorId, conta?, documento, emissao, vencimento, valor, linhaDigitavel?,
//     observacoes?, recorrencia?: {grupo, parcela, de}, pagamento?: {data, valorPago, juros, desconto, lancamentoId?, por,
//     em}, funcionario?: {uid, nome, tipo} (a conta ligada à Carteira da pessoa: ela lê a conta e os anexos; 12/11/2026),
//     anexos: [{id, tipo 'boleto'|'comprovante', nome, tamanho, partes, enviadoEm, enviadoPor}], lancadoEm, lancadoPor,
//     atualizadoEm?, atualizadoPor?}; ao vivo;
//   - financeiroContasPagar/{id}/anexos/{anexo}: {tipo, nome, tamanho, partes, enviadoEm, enviadoPor} e
//     .../anexos/{anexo}/partes/{n}: {dados: Bytes} (os pedaços do arquivo, como o envio do Drive; lidos só ao abrir);
//   - financeiroContasPagar/_numeracao: {ultimo} — o último número dado (30/10/2026: o número saía da lista desta tela, e
//     duas pessoas lançando juntas pegavam o mesmo). Fica na mesma coleção (as mesmas regras) e não entra na lista.
// O número sai numa transação com o contador; a lista de anexos muda no banco (arrayUnion ao anexar; ao tirar, numa
// transação que tira pelo id), não a partir da lista desta tela, para um anexo não apagar o outro.
import { entregas as e, financeiro, formatos } from '@nads/core';
import {
  arrayUnion, Bytes, collection, deleteDoc as deleteDocBruto, deleteField, doc, getDocs, onSnapshot, runTransaction as runTransactionBruto, setDoc as setDocBruto,
  updateDoc as updateDocBruto, writeBatch as writeBatchBruto,
} from 'firebase/firestore';
import { guardar, guardarLote } from '../../../comum/modoDesenvolvedor';
import type { ListaAoVivo } from './agentes';
import type { RepoContasPagar } from './contasPagar';
import { bancoDoEntregas } from './entregas.firestore';

const setDoc = guardar(setDocBruto) as typeof setDocBruto;
const updateDoc = guardar(updateDocBruto) as typeof updateDocBruto;
const deleteDoc = guardar(deleteDocBruto) as typeof deleteDocBruto;
const writeBatch = ((...a: Parameters<typeof writeBatchBruto>) => guardarLote(writeBatchBruto(...a))) as typeof writeBatchBruto;
// a transação com a trava do modo desenvolvedor (no modo, não grava e devolve undefined)
const runTransaction = guardar(runTransactionBruto) as typeof runTransactionBruto;
/** o contador dos números das contas (na mesma coleção; fora da lista) */
const NUMERACAO = '_numeracao';
const texto = (v: unknown) => (v == null ? '' : String(v));
const numero = (v: unknown) => Number(v) || 0;
const centavos = (v: number) => Math.round(v * 100) / 100;
const objeto = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : null);

function fornecedorDoBanco(id: string, d: Record<string, unknown>): financeiro.Fornecedor {
  return {
    id, razaoSocial: texto(d.razaoSocial), nomeFantasia: texto(d.nomeFantasia), documento: formatos.limparDocumento(texto(d.documento)),
    contaPadrao: texto(d.contaPadrao) || undefined, ativo: d.ativo !== false,
    criadoEm: texto(d.criadoEm) || undefined, criadoPor: texto(d.criadoPor) || undefined, atualizadoEm: texto(d.atualizadoEm) || undefined, atualizadoPor: texto(d.atualizadoPor) || undefined,
  };
}

function anexoDoBanco(v: unknown): financeiro.AnexoDaConta | null {
  const a = objeto(v);
  if (!a || !a.id) return null;
  return {
    id: texto(a.id), tipo: a.tipo === 'comprovante' ? 'comprovante' : 'boleto', nome: texto(a.nome) || 'arquivo', tamanho: numero(a.tamanho), partes: numero(a.partes),
    enviadoEm: texto(a.enviadoEm), enviadoPor: texto(a.enviadoPor),
  };
}

/** a conta como veio do banco (a Carteira usa também, para as contas ligadas à pessoa) */
export function contaDoBanco(id: string, d: Record<string, unknown>): financeiro.ContaAPagar {
  const r = objeto(d.recorrencia), p = objeto(d.pagamento);
  return {
    id, numero: numero(d.numero), fornecedorId: texto(d.fornecedorId), conta: texto(d.conta) || undefined, documento: texto(d.documento),
    emissao: texto(d.emissao), vencimento: texto(d.vencimento), valor: numero(d.valor), linhaDigitavel: texto(d.linhaDigitavel) || undefined,
    observacoes: texto(d.observacoes) || undefined,
    recorrencia: r ? { grupo: texto(r.grupo), parcela: numero(r.parcela), de: numero(r.de) } : undefined,
    pagamento: p ? {
      data: texto(p.data), valorPago: numero(p.valorPago), juros: numero(p.juros), desconto: numero(p.desconto), lancamentoId: texto(p.lancamentoId) || undefined,
      por: texto(p.por), em: texto(p.em),
    } : undefined,
    funcionario: financeiro.vinculoDoBanco(d.funcionario) ?? undefined,
    anexos: Array.isArray(d.anexos) ? d.anexos.map(anexoDoBanco).filter((a): a is financeiro.AnexoDaConta => !!a) : [],
    lancadoEm: texto(d.lancadoEm), lancadoPor: texto(d.lancadoPor), atualizadoEm: texto(d.atualizadoEm) || undefined, atualizadoPor: texto(d.atualizadoPor) || undefined,
  };
}

/** o anexo como vai para o banco (sem campo vazio) */
const anexoParaOBanco = (a: financeiro.AnexoDaConta) => ({ id: a.id, tipo: a.tipo, nome: a.nome, tamanho: a.tamanho, partes: a.partes, enviadoEm: a.enviadoEm, enviadoPor: a.enviadoPor });

const erroDe = (err: Error) => (/permission|insufficient/i.test(err.message) ? 'Só o admin e o diretor veem o financeiro.' : err.message);

export function criarContasPagarFirestore(): RepoContasPagar {
  const db = bancoDoEntregas();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  let fornecedores: ListaAoVivo<financeiro.Fornecedor> | null = null;
  let contas: ListaAoVivo<financeiro.ContaAPagar> | null = null;
  const lista = () => contas?.lista ?? [];
  const partesDe = (id: string, anexoId: string) => collection(db, 'financeiroContasPagar', id, 'anexos', anexoId, 'partes');

  /** apaga os pedaços e o documento do anexo */
  async function apagarAnexo(id: string, anexoId: string) {
    const partes = await getDocs(partesDe(id, anexoId));
    const b = writeBatch(db);
    for (const x of partes.docs) b.delete(x.ref);
    b.delete(doc(db, 'financeiroContasPagar', id, 'anexos', anexoId));
    await b.commit();
  }

  return {
    exemplos: false,
    fornecedores() {
      if (!fornecedores) {
        fornecedores = { carregada: false, lista: [], erro: '' };
        onSnapshot(collection(db, 'financeiroFornecedores'), s => {
          const nome = (f: financeiro.Fornecedor) => financeiro.nomeDoFornecedor(f);
          fornecedores = { carregada: true, lista: s.docs.map(x => fornecedorDoBanco(x.id, x.data())).sort((a, b) => nome(a).localeCompare(nome(b), 'pt-BR')), erro: '' };
          mudou();
        }, err => { fornecedores = { carregada: true, lista: [], erro: erroDe(err) }; mudou(); });
      }
      return fornecedores;
    },
    contas() {
      if (!contas) {
        contas = { carregada: false, lista: [], erro: '' };
        onSnapshot(collection(db, 'financeiroContasPagar'), s => {
          contas = { carregada: true, lista: s.docs.filter(x => x.id !== NUMERACAO).map(x => contaDoBanco(x.id, x.data())).sort(financeiro.porVencimento), erro: '' };
          mudou();
        }, err => { contas = { carregada: true, lista: [], erro: erroDe(err) }; mudou(); });
      }
      return contas;
    },
    async salvarFornecedor(r, quem) {
      const agora = new Date().toISOString();
      const base = {
        razaoSocial: r.razaoSocial.trim(), nomeFantasia: r.nomeFantasia.trim(), documento: formatos.limparDocumento(r.documento), ativo: r.ativo,
        ...(r.contaPadrao ? { contaPadrao: r.contaPadrao } : {}),
      };
      if (r.id) {
        // a alteração não apaga o que veio do Toriba (criadoEm, se houver): só muda os campos da tela
        await updateDoc(doc(db, 'financeiroFornecedores', r.id), { ...base, ...(r.contaPadrao ? {} : { contaPadrao: deleteField() }), atualizadoEm: agora, atualizadoPor: quem });
        return r.id;
      }
      const ref = doc(collection(db, 'financeiroFornecedores'));
      await setDoc(ref, { ...base, criadoEm: agora, criadoPor: quem });
      return ref.id;
    },
    async criarContas(rs, quem) {
      const agora = new Date().toISOString();
      const refs = rs.map(() => doc(collection(db, 'financeiroContasPagar')));
      const contador = doc(db, 'financeiroContasPagar', NUMERACAO);
      // o número numa transação com o contador: quem lança junto pega o seguinte (o banco refaz a transação que
      // perdeu). Sem contador ainda, ou atrás da lista (as do Toriba), começa do maior número da lista
      await runTransaction(db, async t => {
        const c = await t.get(contador);
        const ultimo = Math.max(numero(c.data()?.ultimo), financeiro.proximoNumero(lista()) - 1);
        rs.forEach((r, k) => t.set(refs[k], {
          numero: ultimo + k + 1, fornecedorId: r.fornecedorId, documento: r.documento.trim(), emissao: r.emissao, vencimento: r.vencimento, valor: centavos(r.valor),
          ...(r.conta ? { conta: r.conta } : {}), ...(r.linhaDigitavel ? { linhaDigitavel: r.linhaDigitavel } : {}),
          ...(r.observacoes?.trim() ? { observacoes: r.observacoes.trim() } : {}), ...(r.recorrencia ? { recorrencia: { ...r.recorrencia } } : {}),
          ...(r.funcionario ? { funcionario: { ...r.funcionario } } : {}),
          anexos: [], lancadoEm: agora, lancadoPor: quem,
        }));
        t.set(contador, { ultimo: ultimo + rs.length });
      });
      return refs.map(r => r.id);
    },
    async alterarConta(r, quem) {
      await updateDoc(doc(db, 'financeiroContasPagar', r.id), {
        fornecedorId: r.fornecedorId, documento: r.documento.trim(), emissao: r.emissao, vencimento: r.vencimento, valor: centavos(r.valor),
        conta: r.conta || deleteField(), linhaDigitavel: r.linhaDigitavel || deleteField(), observacoes: r.observacoes?.trim() || deleteField(),
        funcionario: r.funcionario ? { ...r.funcionario } : deleteField(),
        atualizadoEm: new Date().toISOString(), atualizadoPor: quem,
      });
    },
    async definirPagamento(id, p) {
      await updateDoc(doc(db, 'financeiroContasPagar', id), {
        pagamento: p ? {
          data: p.data, valorPago: centavos(p.valorPago), juros: centavos(p.juros), desconto: centavos(p.desconto),
          ...(p.lancamentoId ? { lancamentoId: p.lancamentoId } : {}), por: p.por, em: p.em,
        } : deleteField(),
      });
    },
    async excluirContas(ids) {
      for (const id of ids) {
        for (const a of lista().find(x => x.id === id)?.anexos ?? []) await apagarAnexo(id, a.id);
        await deleteDoc(doc(db, 'financeiroContasPagar', id));
      }
    },
    async anexar(id, a, quem) {
      const conta = lista().find(x => x.id === id);
      if (!conta) throw new Error('A conta não está mais aqui.');
      const ref = doc(collection(db, 'financeiroContasPagar', id, 'anexos'));
      const partes = e.partesDoArquivo(a.bytes);
      const anexo: financeiro.AnexoDaConta = {
        id: ref.id, tipo: a.tipo, nome: e.nomeParaEnviar(a.nome), tamanho: a.bytes.length, partes: partes.length, enviadoEm: new Date().toISOString(), enviadoPor: quem,
      };
      try {
        // os pedaços primeiro; o documento do anexo e a lista da conta só depois que tudo subiu
        for (let i = 0; i < partes.length; i++) await setDoc(doc(ref, 'partes', String(i)), { dados: Bytes.fromUint8Array(partes[i]) });
        await setDoc(ref, { tipo: anexo.tipo, nome: anexo.nome, tamanho: anexo.tamanho, partes: anexo.partes, enviadoEm: anexo.enviadoEm, enviadoPor: anexo.enviadoPor });
        // acrescenta no banco (não a partir da lista desta tela: o anexo que outra pessoa pôs junto fica)
        await updateDoc(doc(db, 'financeiroContasPagar', id), { anexos: arrayUnion(anexoParaOBanco(anexo)) });
      } catch (err) {
        await apagarAnexo(id, ref.id).catch(() => undefined);
        throw err;
      }
      return anexo;
    },
    async tirarAnexo(id, anexoId) {
      // tira pelo id, do que está no banco (numa transação): o anexo gravado pode ter campos que esta tela não lê, e
      // o arrayRemove só tira o igual em tudo
      const ref = doc(db, 'financeiroContasPagar', id);
      await runTransaction(db, async t => {
        const s = await t.get(ref);
        if (!s.exists()) return;
        const anexos: unknown[] = Array.isArray(s.data().anexos) ? s.data().anexos : [];
        t.update(ref, { anexos: anexos.filter(a => texto(objeto(a)?.id) !== anexoId) });
      });
      await apagarAnexo(id, anexoId);
    },
    async bytesDoAnexo(id, anexoId) {
      const s = await getDocs(partesDe(id, anexoId));
      const pedacos = s.docs.sort((a, b) => Number(a.id) - Number(b.id)).map(x => (x.data().dados as Bytes).toUint8Array());
      if (!pedacos.length) throw new Error('O anexo não está mais no banco.');
      const tudo = new Uint8Array(pedacos.reduce((t, p) => t + p.length, 0));
      let k = 0;
      for (const p of pedacos) { tudo.set(p, k); k += p.length; }
      return tudo;
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
