// ViewModel da conversinha (28/12/2026: "podia abrir um chatzin"): do botão direito num documento, numa guia ou num funcionário, a
// pergunta ao escritório sem sair da página. É a mesma solicitação de sempre: a primeira mensagem abre, as outras vão na mesma,
// e a resposta aparece aqui e em Solicitações. O rascunho de cada assunto fica guardado enquanto a Área está aberta.
import { areaCliente as ac } from '@nads/core';
import { useState } from 'react';
import { repoAreaCliente } from '../dados/repo';
import type { DaCasca } from './useAreaCliente';

const hora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** a solicitação deste assunto: a primeira linha do pedido, inteira (o título é cortado e confunde dois nomes longos) */
const ehDoAssunto = (c: ac.ChamadoDoCliente, nome: string) => c.mensagens[0]?.texto.trim().split(/\r?\n/)[0] === nome;

export function useConversinha({ token, area, irPara, marcarLida }: DaCasca) {
  const [aberta, setAberta] = useState<{ token: string; sobre: string } | null>(null);
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({});
  /** a solicitação aberta por aqui, por assunto */
  const [abertos, setAbertos] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  // trocou de empresa: a conversa da outra não fica na tela
  const sobre = aberta && aberta.token === token ? aberta.sobre : '';
  const chave = token + '|' + sobre;
  const chamado = sobre
    ? area.chamados.find(c => c.id === abertos[chave]) ?? area.chamados.find(c => ehDoAssunto(c, sobre) && ac.chamadoAceitaResposta(c)) ?? null
    : null;
  const texto = rascunhos[chave] ?? '';

  async function enviar() {
    const t = texto.trim();
    if (!t || enviando || !sobre) return;
    setEnviando(true); setErro('');
    try {
      if (chamado && ac.chamadoAceitaResposta(chamado)) await repoAreaCliente.responderChamado(token, chamado.id, t);
      else {
        const corpo = sobre + '\n\n' + t;
        const problema = ac.erroDoNovoChamado('duvida', corpo);
        if (problema) { setErro(problema); return; }
        const id = await repoAreaCliente.abrirChamado(token, { tipo: 'duvida', texto: corpo });
        if (!id) { setErro('Não deu para enviar. Tente de novo.'); return; }
        setAbertos(a => ({ ...a, [chave]: id }));
      }
      setRascunhos(r => ({ ...r, [chave]: '' }));
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para enviar. Tente de novo.'); }
    finally { setEnviando(false); }
  }

  return {
    sobre, titulo: sobre,
    abrir: (nome: string) => {
      setAberta({ token, sobre: nome }); setErro('');
      const c = area.chamados.find(x => ehDoAssunto(x, nome) && x.situacao === 'respondido');
      if (c) marcarLida?.('c-' + c.id + '-' + c.mensagens.length);
    },
    fechar: () => setAberta(null),
    mensagens: (chamado?.mensagens ?? []).map((m, i) => {
      const a = m.de === 'cliente' ? { texto: m.texto, nome: null } : ac.anexoDaMensagem(m.texto);
      // a primeira leva o nome do item no alto do texto: aqui ele já está no título da janela
      const limpo = i === 0 && a.texto.startsWith(sobre) ? a.texto.slice(sobre.length).trim() : a.texto;
      return { chave: i + '-' + m.em, minha: m.de === 'cliente', texto: limpo || a.texto, anexo: a.nome ?? '', autor: m.de === 'cliente' ? '' : m.autor || 'Escritório', quando: hora(m.em) };
    }),
    esperando: !!chamado && chamado.mensagens.at(-1)?.de === 'cliente',
    verTudo: chamado ? () => { setAberta(null); irPara('chamados', { chamado: chamado.id }); } : null,
    texto, mudarTexto: (t: string) => { setRascunhos(r => ({ ...r, [chave]: t })); setErro(''); },
    enviar: () => { void enviar(); }, enviando, erro,
  };
}
export type VmDaConversinha = ReturnType<typeof useConversinha>;
