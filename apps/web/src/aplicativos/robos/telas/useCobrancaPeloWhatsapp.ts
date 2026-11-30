// ViewModel da cobrança de documentos pelo WhatsApp, na aba Conversas dos Ajustes (30/11/2026, o dono escolheu o "3", "nao
// automatico"): a pessoa escolhe o cliente e o mês, confirma, e o robô da nuvem vê o que falta (a mesma conta da cobrança por
// e-mail) e manda a lista pelo WhatsApp do cadastro. Nada sai sozinho. A regra é do core (pedidoDeCobranca).
import { robos as r } from '@nads/core';
import { useState } from 'react';
import { useClientesDaCentral, useWhatsappDoRobo } from '../dados/repo';

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesPorExtenso = (c: string) => { const [a, m] = c.split('-'); return (MESES[Number(m) - 1] || c) + ' de ' + a; };

export function useCobrancaPeloWhatsapp(por: string, agora: number) {
  const { repo } = useWhatsappDoRobo();
  const clientes = useClientesDaCentral(true);
  const [campo, setCampo] = useState('');
  const [competencia, setCompetencia] = useState(() => r.competenciaAnterior(agora));
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const codigo = r.codigoDoCampo(campo);
  const cliente = clientes.find(c => c.codigo === codigo) || null;
  const nome = cliente ? cliente.nome : codigo ? 'o cliente ' + codigo : '';

  async function cobrar() {
    setEnviando(true);
    setAviso(null);
    try {
      const res = await repo.cobrar({ codigo, nome: cliente ? cliente.nome : '', competencia }, por);
      setAviso(res === 'na-fila'
        ? { ok: true, texto: 'Na fila do robô: ele ainda não pegou (o robô da nuvem está ligado?).' }
        : { ok: true, texto: 'Pronto: ' + res + '.' });
      setConfirmando(false);
      setCampo('');
    } catch (e) {
      setAviso({ ok: false, texto: mensagemDe(e) });
      setConfirmando(false);
    } finally {
      setEnviando(false);
    }
  }

  return {
    exemplos: repo.exemplos,
    clientes, campo, escolher: (v: string) => { setCampo(v.slice(0, 160)); setAviso(null); },
    competencia, mudarMes: (v: string) => setCompetencia(v),
    pode: !!codigo && /^\d{4}-\d{2}$/.test(competencia) && !enviando,
    pedir: () => setConfirmando(true),
    confirmando, enviando, aviso,
    pergunta: 'Mandar pelo WhatsApp a cobrança de ' + mesPorExtenso(competencia) + ' para ' + nome + '? O robô vê o que falta e manda a lista; o cliente pode responder com os arquivos ali mesmo.',
    confirmar: () => { void cobrar(); },
    cancelar: () => setConfirmando(false),
  };
}
