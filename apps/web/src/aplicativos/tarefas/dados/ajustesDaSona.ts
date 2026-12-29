// Os ajustes da Sona (29/12/2026: "uma interface para que eu possa configurar e mudar os usuarios"): quem ela chama em cada caminho e
// os tempos de espera, em config/whatsappAjustes, que o robô da Sona ouve ao vivo. No site do banco, grava de verdade (também no modo
// desenvolvedor: a tela só existe nele, e o pedido é "salvar direto"); nos exemplos, fica só na memória.
import { robos } from '@nads/core';
import { ligadoAoBanco } from '../../../comum/modoDesenvolvedor';
import { ajustesDaSonaNoBanco } from './ajustesDaSona.firestore';

export interface AjustesGravados { ajustes: robos.AjustesDaSona; por: string; em: string }
export interface RepoAjustesDaSona {
  ouvir(aoMudar: (a: AjustesGravados) => void, aoFalhar: (mensagem: string) => void): () => void;
  gravar(a: robos.AjustesDaSona, quem: { nome: string; uid: string }): Promise<void>;
}

export function ajustesDaSonaNaMemoria(): RepoAjustesDaSona {
  let atual: AjustesGravados = { ajustes: robos.SEM_AJUSTES, por: '', em: '' };
  const ouvintes = new Set<(a: AjustesGravados) => void>();
  return {
    ouvir: aoMudar => { ouvintes.add(aoMudar); aoMudar(atual); return () => { ouvintes.delete(aoMudar); }; },
    gravar: async (a, quem) => { atual = { ajustes: robos.lerAjustes(a), por: quem.nome, em: new Date().toISOString() }; for (const f of ouvintes) f(atual); },
  };
}

let repo: RepoAjustesDaSona | null = null;
export const ajustesDaSona = (): RepoAjustesDaSona => (repo ??= ligadoAoBanco() ? ajustesDaSonaNoBanco() : ajustesDaSonaNaMemoria());
