// ViewModel da aba Simulador dos Ajustes da Central (30/11/2026, o dono: "tem como eu testar o robo sem precisar de outro
// numero de whatsapp?" → "Faz o simulador"): a pessoa escreve como se fosse um cliente da empresa escolhida, o pedido vai
// pela fila ao robô da nuvem, que passa o texto pelo autoatendimento de verdade (o menu, o Claude do escritório, os
// documentos) sem mandar nada pelo WhatsApp, e o que ele mandaria aparece como conversa. A regra é do core
// (robos/whatsappAtendimento.ts: pedidoDeSimulacao, lerResultadoDaSimulacao); a conversa fica no robô pela `sessao`.
import { robos as r } from '@nads/core';
import { useState } from 'react';
import { useClientesDaCentral, useWhatsappDoRobo } from '../dados/repo';

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
const novaSessao = () => (Math.random().toString(36).slice(2, 10) + Date.now().toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 24);

type DeQuem = 'cliente' | 'robo' | 'nota';
interface MensagemSimulada { chave: string; de: DeQuem; tipo: r.TipoDaSaida | 'cliente'; texto: string }
const QUEM: Record<DeQuem, string> = { cliente: 'Cliente', robo: 'Robô', nota: 'O que aconteceria' };

/** Um pedaço do texto com o jeito do WhatsApp: negrito (*assim*), itálico (_assim_) ou os dois, um dentro do outro. */
export interface PedacoDoWhatsapp { texto: string; negrito: boolean; italico: boolean }

/** O texto em pedaços como o cliente vê no WhatsApp (o itálico de fora e o negrito de dentro, ou o contrário). */
export function pedacosDoWhatsapp(texto: string, jeito: { negrito: boolean; italico: boolean } = { negrito: false, italico: false }): PedacoDoWhatsapp[] {
  const marca = /(\*[^*\n]+\*|_[^_\n]+_)/;
  return texto.split(marca).filter(Boolean).flatMap(p => {
    if (/^\*[^*\n]+\*$/.test(p) && !jeito.negrito) return pedacosDoWhatsapp(p.slice(1, -1), { ...jeito, negrito: true });
    if (/^_[^_\n]+_$/.test(p) && !jeito.italico) return pedacosDoWhatsapp(p.slice(1, -1), { ...jeito, italico: true });
    return [{ texto: p, ...jeito }];
  });
}

export function useSimulador(por: string) {
  const { repo } = useWhatsappDoRobo();
  const clientes = useClientesDaCentral(true);
  const [campo, setCampo] = useState('');
  const [sessao, setSessao] = useState(novaSessao);
  const [mensagens, setMensagens] = useState<MensagemSimulada[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');

  const codigo = r.codigoDoCampo(campo);
  const cliente = clientes.find(c => c.codigo === codigo) || null;
  const empresa = codigo ? { codigo, nome: cliente ? cliente.nome : '' } : null;
  const pode = !!empresa && !!texto.trim() && !enviando;

  async function mandar() {
    if (!pode || !empresa) return;
    const t = texto.trim();
    setErro('');
    setEnviando(true);
    setTexto('');
    setMensagens(m => m.concat({ chave: 'c' + m.length, de: 'cliente', tipo: 'cliente', texto: t }));
    try {
      const res = await repo.simular({ sessao, empresa, texto: t }, por);
      if (res === 'na-fila') {
        setErro('O robô ainda não pegou a simulação (o robô da nuvem está ligado? a fila pode ter outro pedido na frente).');
        return;
      }
      setMensagens(m => m.concat(res.saidas.map((x, i) => ({ chave: 'r' + m.length + '-' + i, de: x.tipo === 'nota' ? 'nota' as const : 'robo' as const, tipo: x.tipo, texto: x.texto }))));
      setAvisos(res.avisos);
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setEnviando(false);
    }
  }

  return {
    exemplos: repo.exemplos,
    clientes,
    campo,
    escolher: (v: string) => { setCampo(v.slice(0, 160)); setErro(''); },
    empresaTexto: cliente ? 'O robô responde como se fosse um cliente de ' + cliente.codigo + ' ' + cliente.nome + '.'
      : codigo ? 'Código ' + codigo + (clientes.length ? ': não está na lista dos clientes ativos.' : '.') : 'Escolha o cliente para começar.',
    comecou: mensagens.length > 0,
    mensagens: mensagens.map(m => ({ chave: m.chave, classe: m.de === 'nota' ? 'robo cr-sim-nota' : m.de, quem: QUEM[m.de], tipo: m.tipo, pedacos: m.de === 'cliente' ? [{ texto: m.texto, negrito: false, italico: false }] : pedacosDoWhatsapp(m.texto) })),
    avisos,
    texto,
    escrever: (v: string) => setTexto(v.slice(0, r.MAX_TEXTO_DA_SIMULACAO)),
    pode,
    enviando,
    erro,
    mandar: () => { void mandar(); },
    recomecar: () => { setSessao(novaSessao()); setMensagens([]); setAvisos([]); setErro(''); setTexto(''); },
  };
}
