// O que todas as páginas do Ponto usam: o cadastro, o banco de horas e o gravar com aviso.
import { ponto as p } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useState } from 'react';
import type { LigacaoNoNads } from '../../dados/ponto';
import { useAcesso, usePontoRepo } from '../../dados/repo';

const doisDigitos = (n: number) => String(n).padStart(2, '0');
export const hojeIso = (): string => { const d = new Date(); return d.getFullYear() + '-' + doisDigitos(d.getMonth() + 1) + '-' + doisDigitos(d.getDate()); };
/** dd/mm/aaaa → AAAA-MM-DD ('' se não for uma data) */
export function isoDe(br: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br);
  if (!m) return '';
  const iso = m[3] + '-' + m[2] + '-' + m[1];
  return Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[1]) >= 1 && iso <= p.ultimoDiaDoMes(iso.slice(0, 7)) ? iso : '';
}
/** o próximo número livre de uma lista com id */
export const proximoId = (lista: readonly { id: string }[]): string => String(Math.max(0, ...lista.map(x => Number(x.id) || 0)) + 1);
export const novoId = (): string => 'b-' + crypto.randomUUID();

export function usePonto() {
  const repo = usePontoRepo();
  const { toast, modal, aviso } = useRetorno();
  const [ocupado, setOcupado] = useState(false);
  const cadastro = repo.cadastro(), banco = repo.banco();
  const falhou = (e: unknown) => aviso({ tom: 'erro', titulo: 'Não deu certo', texto: e instanceof Error ? e.message : String(e) });
  /** grava e avisa; devolve se deu certo */
  async function fazer(acao: () => Promise<void>, ok: string): Promise<boolean> {
    setOcupado(true);
    try {
      await acao();
      toast(ok);
      return true;
    } catch (e) {
      falhou(e);
      return false;
    } finally { setOcupado(false); }
  }
  const confirmar = (titulo: string, texto: string, botao: string) =>
    modal<boolean>({ icone: 'alert', titulo, texto, botoes: [{ rotulo: botao, valor: true, variante: 'btn-danger' }, { rotulo: 'Cancelar', valor: false }] });
  return {
    repo, ocupado, fazer, falhou, confirmar, avisar: (titulo: string, texto: string) => aviso({ tom: 'ok', titulo, texto }), cadastro: cadastro.valor, banco: banco.valor,
    exemplos: repo.exemplos, carregado: cadastro.carregado && banco.carregado, erro: cadastro.erro || banco.erro,
    nomeDe: (id: string) => cadastro.valor.funcionarios.find(f => f.id === id)?.nome || 'Nº ' + id,
    setorDe: (f: p.FuncionarioDoPonto) => cadastro.valor.setores.find(s => s.id === f.setor)?.nome || '',
    salvarCadastro: (parte: Partial<p.CadastroDoPonto>, registro: string, nads?: LigacaoNoNads) => fazer(() => repo.salvarCadastro(parte, registro, nads), 'Gravado.'),
  };
}
export type VmDoPonto = ReturnType<typeof usePonto>;

/** Os usuários do nads que podem bater o ponto pelo nads (os ativos da lista, Felipe e Gustavo.S, e quem já está ligado). */
export function useEquipeDoPonto(ligado: string) {
  // pelo login ou pelo nome com o sobrenome (o Felipe aparece como "Felipe Souza")
  const lista = useAcesso().equipe().lista.filter(u => (u.ativo && (p.podeBaterPeloNads(u.nome) || p.podeBaterPeloNads([u.nome, u.sobrenome].filter(Boolean).join(' ')))) || u.uid === ligado);
  return {
    opcoes: lista.map(u => ({ valor: u.uid, rotulo: [u.nome, u.sobrenome].filter(Boolean).join(' ') || u.email })),
    nomeDe: (uid: string) => lista.find(u => u.uid === uid)?.nome || uid,
  };
}
