// Repositório do Creditor no banco do Entregas, com o login da equipe (bancoDoContabil.firestore.ts).
//   conferencia/{slug(nome)}                → SÓ LEITURA: o documento da Conferência, de onde saem o
//                                              balancete (`contas`) ou, se ele foi apagado ao sair, o
//                                              plano (`balanceteAssinatura`). O Creditor nunca grava aqui.
//   extrator/{slug(nome)}/creditor/contas   → as contas e históricos que a pessoa confirmou ou trocou
//                                              { contas, nomes, atualizadoEm }
//   extrator/{slug(nome)}/creditor/clientes → a conta de cada cliente já conciliado
//                                              { clientes: { <sacado normalizado>: { conta, nome, em } }, atualizadoEm }
// Os três ficam ouvidos (onSnapshot): balancete importado de novo na Conferência chega na hora.
// Cuidados, os mesmos da Conferência: carrega só a empresa aberta; nada é gravado antes de as duas
// leituras chegarem; grava só o que mudou; se falhar, avisa 'Não deu para salvar "…" na nuvem: …'.
import { creditor as cr, escutasDoBanco, formatos } from '@nads/core';
import { doc, setDoc as setDocBruto } from 'firebase/firestore';
import { bancoDoContabil, COLECAO_CONFERENCIA, COLECAO_EXTRATOR, gravarInsistindo } from './bancoDoContabil.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';

// a trava do modo desenvolvedor (comum/modoDesenvolvedor.ts): com o modo ligado, só ver — nada é gravado
const setDoc = guardar(setDocBruto) as typeof setDocBruto;

type Aviso = (mensagem: string) => void;

export interface RepoCreditorFirestore extends cr.RepoCreditor {
  /** Quem mostra os avisos de erro (o toast da tela). */
  definirAviso(fn: Aviso): void;
}

interface Carga {
  balancete: cr.BalanceteDaEmpresa;
  balanceteChegou: boolean;
  config: cr.ConfigCreditor;
  configChegou: boolean;
  clientes: cr.ClientesAprendidos;
  clientesChegaram: boolean;
}

export function criarRepoCreditorFirestore(): RepoCreditorFirestore {
  const db = bancoDoContabil();
  const cargas = new Map<string, Carga>();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  let avisar: Aviso = m => console.warn(m);
  const avisarTodos = () => { ver++; for (const f of ouvintes) f(); };
  const escutas = escutasDoBanco.criarEscutas(avisarTodos);

  /** Começa a ouvir a empresa no banco (uma vez só por empresa). */
  function carregar(nome: string): Carga {
    const pronta = cargas.get(nome);
    if (pronta) { escutas.usar(nome); return pronta; }
    const c: Carga = { balancete: cr.SEM_BALANCETE, balanceteChegou: false, config: cr.CONFIG_VAZIA, configChegou: false, clientes: {}, clientesChegaram: false };
    cargas.set(nome, c);
    const id = formatos.slug(nome);
    const falhou = (err: unknown) => avisar('Não consegui ler "' + nome + '" na nuvem: ' + ((err as Error)?.message || err));
    const pararBalancete = ouvirInsistindo(doc(db, COLECAO_CONFERENCIA, id), s => {
      c.balancete = cr.balanceteDoDocumento(s.exists() ? s.data() : null);
      c.balanceteChegou = true;
      avisarTodos();
    }, falhou);
    const pararContas = ouvirInsistindo(doc(db, COLECAO_EXTRATOR, id, 'creditor', 'contas'), s => {
      c.config = cr.configDoDocumento(s.exists() ? s.data() : null);
      c.configChegou = true;
      avisarTodos();
    }, falhou);
    const pararClientes = ouvirInsistindo(doc(db, COLECAO_EXTRATOR, id, 'creditor', 'clientes'), s => {
      c.clientes = cr.clientesDoDocumento(s.exists() ? s.data() : null);
      c.clientesChegaram = true;
      avisarTodos();
    }, falhou);
    escutas.guardar(nome, () => { pararBalancete(); pararContas(); pararClientes(); cargas.delete(nome); });
    return c;
  }

  const carregada = (c: Carga) => c.balanceteChegou && c.configChegou && c.clientesChegaram;

  // os históricos do escritório: um documento só (extrator/escritorio/creditor/historicos), ouvido quando alguém pede
  let historicos = cr.historicosDoDocumento(null);
  let historicosChegaram = false;
  let ouvindoHistoricos = false;
  const DOC_HISTORICOS = [COLECAO_EXTRATOR, 'escritorio', 'creditor', 'historicos'] as const;
  function ouvirHistoricos() {
    if (ouvindoHistoricos) return;
    ouvindoHistoricos = true;
    ouvirInsistindo(doc(db, ...DOC_HISTORICOS), s => {
      historicos = cr.historicosDoDocumento(s.exists() ? s.data() : null);
      historicosChegaram = true;
      avisarTodos();
    }, err => avisar('Não consegui ler os históricos na nuvem: ' + ((err as Error)?.message || err)));
  }

  return {
    exemplos: false,
    balancete: nome => carregar(nome).balancete,
    config: nome => carregar(nome).config,
    clientes: nome => carregar(nome).clientes,
    carregada: nome => carregada(carregar(nome)),
    salvarConfig(nome, nova) {
      const c = carregar(nome);
      if (!carregada(c) || cr.mesmaConfig(c.config, nova)) return; // antes de chegar do banco, nunca grava
      const gravar = { contas: nova.contas, nomes: nova.nomes, atualizadoEm: new Date().toISOString() };
      c.config = gravar; // a tela já vê a mudança; o banco confirma pelo onSnapshot
      avisarTodos();
      gravarInsistindo(() => setDoc(doc(db, COLECAO_EXTRATOR, formatos.slug(nome), 'creditor', 'contas'), gravar), 'contas|' + nome)
        .catch((err: Error) => avisar('Não deu para salvar "' + nome + '" na nuvem: ' + err.message));
    },
    salvarClientes(nome, novos) {
      const c = carregar(nome);
      if (!carregada(c) || cr.mesmosClientes(c.clientes, novos)) return;
      c.clientes = novos;
      avisarTodos();
      gravarInsistindo(() => setDoc(doc(db, COLECAO_EXTRATOR, formatos.slug(nome), 'creditor', 'clientes'), { clientes: novos, atualizadoEm: new Date().toISOString() }), 'clientes|' + nome)
        .catch((err: Error) => avisar('Não deu para salvar os clientes de "' + nome + '" na nuvem: ' + err.message));
    },
    historicos: () => { ouvirHistoricos(); return historicos; },
    historicosCarregados: () => { ouvirHistoricos(); return historicosChegaram; },
    salvarHistoricos(h) {
      ouvirHistoricos();
      if (!historicosChegaram || cr.mesmosHistoricos(historicos, h)) return; // antes de chegar do banco, nunca grava
      historicos = h;
      avisarTodos();
      gravarInsistindo(() => setDoc(doc(db, ...DOC_HISTORICOS), { ...h, atualizadoEm: new Date().toISOString() }), 'historicos-creditor')
        .catch((err: Error) => avisar('Não deu para salvar os históricos na nuvem: ' + err.message));
    },
    assinar(f) {
      ouvintes.add(f);
      return () => { ouvintes.delete(f); };
    },
    versao: () => ver,
    definirAviso(fn) { avisar = fn; },
  };
}
