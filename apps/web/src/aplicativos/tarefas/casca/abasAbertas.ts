// O que as telas e o menu usam das abas do nads (a regra é a de abas.ts; quem monta as telas é a TelasAbertas.tsx).
import { createContext, useCallback, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { telaDoEndereco, type Aba } from './abas';

/** vai no state da navegação: pelo menu ☰ ou pela faixa das abas; pronta: a tela já está montada (sem a barrinha do topo) */
export interface EstadoDaNavegacao { pelasAbas?: boolean; pronta?: boolean }

export const AbasCtx = createContext<{ abas: readonly Aba[]; ativa: number }>({ abas: [], ativa: 0 });
export const NomearCtx = createContext<((nome: string, dica: string) => void) | null>(null);

/** abrir: o app do menu (o que já tem aba volta como a pessoa deixou); ir: aquele endereço, na aba do app dele. */
export function useMenuComAbas() {
  const navegar = useNavigate();
  const { abas, ativa } = useContext(AbasCtx);
  const ir = useCallback((url: string, pronta = false) => { void navegar(url, { state: { pelasAbas: true, pronta } satisfies EstadoDaNavegacao }); }, [navegar]);
  const abrir = (url: string) => {
    const tela = telaDoEndereco(url);
    const aba = abas.find(a => a.tela === tela && a.id !== ativa);
    // já no app: a primeira página dele, como sempre
    if (aba && !abas.some(a => a.tela === tela && a.id === ativa)) ir(aba.url, aba.montada); else ir(url);
  };
  return { abrir, ir };
}

/** O nome da aba desta tela ("49 · Importação"); '' = o do aplicativo. */
export function useNomeDaAba(nome: string, dica = nome): void {
  const nomear = useContext(NomearCtx);
  useEffect(() => { if (nome) nomear?.(nome, dica); }, [nomear, nome, dica]);
}
