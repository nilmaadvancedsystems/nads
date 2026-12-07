// O Ponto do escritório (07/12/2026): o cadastro, os meses (as batidas e os ajustes), o banco de horas e o histórico.
// Interface + a versão de exemplo (memória); a do banco é ponto.firestore.ts.
import { ponto as p } from '@nads/core';

export interface Lido<T> { carregado: boolean; valor: T; erro: string }
export interface RegistroDoPonto { id: string; em: string; por: string; texto: string }

export interface RepoPonto {
  readonly exemplos: boolean;
  meuNome(): string;
  cadastro(): Lido<p.CadastroDoPonto>;
  banco(): Lido<p.LancamentoDoBanco[]>;
  mes(mes: string): Lido<p.MesDoPonto>;
  historico(): Lido<RegistroDoPonto[]>;
  /** os meses como estão gravados agora (a importação junta com eles) */
  lerMeses(meses: readonly string[]): Promise<Record<string, p.MesDoPonto>>;
  // toda gravação leva o texto que fica no histórico
  salvarCadastro(parte: Partial<p.CadastroDoPonto>, registro: string): Promise<void>;
  salvarAjuste(funcionario: string, data: string, ajuste: p.AjusteDoDia | null, registro: string): Promise<void>;
  salvarBanco(gravar: readonly p.LancamentoDoBanco[], apagar: readonly string[], registro: string): Promise<void>;
  /** desfaz tudo o que foi feito no dia: o ajuste e o que ele mandou para o banco de horas */
  desfazerDia(funcionario: string, data: string, lancamentos: readonly string[], registro: string): Promise<void>;
  salvarMeses(meses: Record<string, p.MesDoPonto>, cadastro: Partial<p.CadastroDoPonto>, registro: string): Promise<void>;
  /** troca tudo pelo que veio do Expert Ponto */
  trazerDoExpert(dados: p.DadosDoPonto, registro: string): Promise<void>;
  assinar(aoMudar: () => void): () => void;
  versao(): number;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

export function criarPontoMemoria(quem: () => { nome: string } | null): RepoPonto {
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const hoje = new Date(), ontem = new Date(hoje.getTime() - 86_400_000);
  const ate = ontem.getFullYear() + '-' + doisDigitos(ontem.getMonth() + 1) + '-' + doisDigitos(ontem.getDate());
  let cadastro = p.cadastroDeExemplo(ate);
  let banco = p.bancoDeExemplo(ate.slice(0, 7));
  let historico: RegistroDoPonto[] = [];
  const meses: Record<string, p.MesDoPonto> = {};
  const mes = (m: string) => (meses[m] ??= m >= '2026-01' ? p.mesDeExemplo(m, ate) : p.mesVazio());
  const lido = <T>(valor: T): Lido<T> => ({ carregado: true, valor, erro: '' });
  const nome = () => quem()?.nome || 'Você';
  const registrar = (texto: string) => {
    ver++;
    historico = [{ id: 'h' + ver, em: new Date().toISOString(), por: nome(), texto }, ...historico];
    for (const f of ouvintes) f();
  };
  const ajustar = (f: string, data: string, a: p.AjusteDoDia | null) => {
    const m = structuredClone(mes(data.slice(0, 7)));
    if (a) (m.ajustes[f] ??= {})[data] = a; else delete m.ajustes[f]?.[data];
    meses[data.slice(0, 7)] = m;
  };
  return {
    exemplos: true,
    meuNome: nome,
    cadastro: () => lido(cadastro),
    banco: () => lido(banco),
    mes: m => lido(mes(m)),
    historico: () => lido(historico),
    lerMeses: lista => Promise.resolve(Object.fromEntries(lista.map(m => [m, mes(m)]))),
    async salvarCadastro(parte, texto) { cadastro = { ...cadastro, ...parte }; registrar(texto); },
    async salvarAjuste(f, data, a, texto) { ajustar(f, data, a); registrar(texto); },
    async salvarBanco(gravar, apagar, texto) {
      const fora = new Set([...apagar, ...gravar.map(l => l.id)]);
      banco = [...banco.filter(l => !fora.has(l.id)), ...gravar];
      registrar(texto);
    },
    async desfazerDia(f, data, ids, texto) { ajustar(f, data, null); banco = banco.filter(l => !ids.includes(l.id)); registrar(texto); },
    async salvarMeses(novos, parte, texto) { Object.assign(meses, novos); cadastro = { ...cadastro, ...parte }; registrar(texto); },
    async trazerDoExpert(d, texto) { cadastro = d.cadastro; banco = d.banco; Object.assign(meses, d.meses); registrar(texto); },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
