// A ponte dos dados de exemplo da Área do Cliente (29/12/2026: "toda integracao da area do cliente que fizemso hj com o nads").
// Só existe nos exemplos (os dois repositórios em memória; nada daqui encosta no banco) e só com o modo desenvolvedor ligado
// (é parte da novidade chegada-da-area-do-cliente: com ele desligado os dois exemplos seguem como antes, cada um no seu canto,
// e recarregar volta ao começo). O exemplo do cliente (/cliente/exemplo, a Personaly Company, código 9999) e o exemplo da
// equipe (Tarefas › Área do Cliente) não se falavam: o que o cliente mandava não aparecia para a equipe, e a resposta não
// voltava. Aqui fica o que os dois lados veem, fazendo o papel dos robôs: o pedido e o arquivo do cliente chegam à equipe; a
// resposta, o passo, a aprovação e a recusa voltam para o cliente; e a relação de documentos do cadastro (o que a empresa manda
// e o que já foi conferido) vai para a tela do cliente. Guardado no navegador (vale entre abas: o cliente numa, a equipe na
// outra) por um dia.
import type { areaCliente as ac } from '@nads/core';
import { modoDevLigado } from './travaDoModoDev';

export interface PedidoDeExemplo {
  id: string; tipo: ac.TipoDeChamado; situacao: ac.SituacaoDoChamado; passos: Record<string, string>;
  mensagens: { de: 'cliente' | 'escritorio'; autor: string; texto: string; em: string }[];
  criadoEm: string; atualizadoEm: string;
}
/** o que o robô gravaria em resumo/relacao: a relação do cadastro da empresa de teste, pelas mesmas funções do core */
export type RelacaoDeExemplo = ac.RelacaoNoEspelho;
export interface PonteDeExemplo {
  pedidos: PedidoDeExemplo[]; arquivos: ac.ReciboDeEnvio[]; relacao: RelacaoDeExemplo | null;
  /** o cadastro de exemplo do nads já disse como está a relação: com isto e sem a relação (checklist desligado na empresa), o
   *  cliente de exemplo volta para a janela de sempre, como no banco de verdade */
  relacaoDoNads?: boolean;
}

/** o link de exemplo que está ligado ao exemplo da equipe (o TOKEN_DE_EXEMPLO da Área do Cliente) e a empresa dele no nads (a de teste) */
export const TOKEN_DO_EXEMPLO_LIGADO = 'exemplo';

const CHAVE = 'nads-exemplo-area-do-cliente';
/** o que cabe guardar sem pesar (os mais novos ficam) */
const MAXIMO = 400;
/** o que foi feito no exemplo some sozinho depois de um dia */
const VALE_POR = 24 * 60 * 60 * 1000;
const VAZIA: PonteDeExemplo = { pedidos: [], arquivos: [], relacao: null };
let estado: PonteDeExemplo | null = null;
/** os testes ligam e desligam na mão; fora deles vale o modo desenvolvedor */
let forcada: boolean | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => { for (const o of [...ouvintes]) o(); };

const ligada = (): boolean => forcada ?? modoDevLigado();

function ler(): PonteDeExemplo {
  if (!ligada()) return VAZIA;
  if (estado) return estado;
  try {
    const lido = JSON.parse(localStorage.getItem(CHAVE) || 'null') as Partial<PonteDeExemplo> | null;
    const novo = (iso: string) => Date.now() - Date.parse(iso) < VALE_POR;
    estado = {
      pedidos: Array.isArray(lido?.pedidos) ? lido.pedidos.filter(c => novo(c.criadoEm)) : [],
      arquivos: Array.isArray(lido?.arquivos) ? lido.arquivos.filter(a => novo(a.recebidoEm)) : [],
      relacao: lido?.relacao ?? null,
      relacaoDoNads: lido?.relacaoDoNads === true,
    };
  } catch { estado = { ...VAZIA }; }
  return estado;
}

// a outra aba mexeu (o cliente numa, a equipe na outra): lê de novo e avisa
try {
  if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === CHAVE) { estado = null; avisar(); } });
} catch { /* sem janela (os testes): nada a ouvir */ }

export const ponteDaAreaDeExemplo = {
  ligada,
  ler,
  mudar(f: (e: PonteDeExemplo) => PonteDeExemplo) {
    if (!ligada()) return;
    const novo = f(ler());
    estado = { ...novo, pedidos: novo.pedidos.slice(0, MAXIMO), arquivos: novo.arquivos.slice(0, MAXIMO) };
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch { /* sem armazenamento: vale só enquanto a página está aberta */ }
    avisar();
  },
  /** o papel do robô nos exemplos: a relação que sai do cadastro da empresa de teste (null = o checklist está desligado nela) */
  levarRelacao(relacao: RelacaoDeExemplo | null) {
    const p = ler();
    if (!ligada() || (p.relacaoDoNads && JSON.stringify(p.relacao) === JSON.stringify(relacao))) return;
    this.mudar(e => ({ ...e, relacao, relacaoDoNads: true }));
  },
  assinar(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
  /** os testes: liga ou desliga na mão (null volta a seguir o modo desenvolvedor) e começa do zero */
  paraTeste(ligar: boolean | null) {
    forcada = ligar; estado = { ...VAZIA };
    try { localStorage.removeItem(CHAVE); } catch { /* nada a limpar */ }
    if (ligar === null) estado = null;
    avisar();
  },
};
