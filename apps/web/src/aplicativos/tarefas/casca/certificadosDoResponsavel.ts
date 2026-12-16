// Os certificados digitais de quem é responsável pela empresa (Vitor, 10/12/2026: "certificados, deixa em notificacoes tambem,
// alem desse aviso, fica pipocando em notificacoes. Um mes para vencer, notificacao, 15 dias para vencer, notificacoes; 7 dias
// para baixo, vc avisa todo dia, em contagem regressiva; venceu, e obrigatorio anexar um novo no sistema em ate 4 dias, se nao
// toda hora vai aparecer uma popup pedindo"): a lista (só os das empresas que a pessoa cuida; o admin vê todas), os marcos das
// Notificações e a simulação do ⚡ Dados de teste (um certificado de exemplo com os dias escolhidos; nada vai ao banco).
import { cofre, tarefas } from '@nads/core';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useEmpresasPorResponsavel } from '../telas/cadastro/responsaveis/useEmpresasPorResponsavel';
import { certificadosParaOAviso } from '../dados/fonte';
import { useOperador } from './operador';

/** depois de vencido, quantos dias para anexar o novo antes de a janela voltar toda hora */
export const DIAS_PARA_ANEXAR = 4;

export interface CertificadoDoResponsavel { empresa: string; codigo: number | null; validade: string; dias: number; minha: boolean }

// ---- a simulação do ⚡ Dados de teste: os dias até vencer (negativo: vencido há tantos dias)
let teste: number | null = null;
const ouvintes = new Set<() => void>();
export function simularCertificado(dias: number | null): void { teste = dias; ouvintes.forEach(f => f()); }
export function useCertificadoDeTeste(): number | null {
  return useSyncExternalStore(f => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => teste);
}

const diaIso = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

export function useCertificadosDoResponsavel(ligado: boolean): { carregando: boolean; itens: CertificadoDoResponsavel[]; deTeste: boolean } {
  const op = useOperador().operador;
  const resp = useEmpresasPorResponsavel();
  const simulado = useCertificadoDeTeste();
  const [lista, setLista] = useState<{ empresa: string; codigo: number | null; validade: string }[]>([]);
  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    void certificadosParaOAviso().then(l => { if (vivo) setLista(l); }, () => undefined);
    return () => { vivo = false; };
  }, [ligado]);
  if (simulado != null) {
    return { carregando: false, deTeste: true, itens: [{ empresa: 'EMPRESA EXEMPLO LTDA', codigo: 900, validade: diaIso(simulado), dias: simulado, minha: true }] };
  }
  const minhas = new Set(op ? resp.empresasDe(op.nome).map(x => x.linha.codigo) : []);
  const agora = new Date();
  const itens = lista.filter(c => op?.admin || (c.codigo != null && minhas.has(c.codigo)))
    .map(c => ({ ...c, dias: cofre.situacaoDoCertificado(c.validade, agora).dias ?? 0, minha: c.codigo != null && minhas.has(c.codigo) }))
    .sort((a, b) => Number(b.minha) - Number(a.minha) || a.dias - b.dias);
  return { carregando: !ligado || resp.carregando, itens, deTeste: false };
}

const plural = (n: number, um: string, varios: string) => n + (n === 1 ? um : varios);
const nomeDe = (c: { codigo: number | null; empresa: string }) => (c.codigo != null ? c.codigo + ' · ' : '') + c.empresa;

const dataBr = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
/** a empresa como na lista das tarefas: "40 – MADEIREIRA MIRANDA" */
export const empresaDoCertificado = (c: { codigo: number | null; empresa: string }) => (c.codigo != null ? c.codigo + ' – ' : '') + c.empresa;

/**
 * A notificação do certificado dita com clareza (a novidade 'notificacoes-claras', 14/12/2026): a empresa já no título, que diz
 * se venceu ou quando vence, e embaixo o que fazer ("Venceu há 2 dias: anexe o novo em até 2 dias").
 */
export function fraseDoCertificado(c: CertificadoDoResponsavel): { titulo: string; linha2: string } {
  const empresa = empresaDoCertificado(c);
  const quando = tarefas.notificacao.quandoOCertificadoVence(c.dias);
  if (c.dias >= 0) return { titulo: 'Certificado ' + quando + ' · ' + empresa, linha2: 'Vence em ' + dataBr(c.validade) + (c.dias <= 15 ? '. Já peça o novo ao cliente.' : '.') };
  const resta = DIAS_PARA_ANEXAR + c.dias;
  const fazer = resta === 0 ? 'hoje é o último dia para anexar o novo' : resta > 0 ? 'anexe o novo em até ' + tarefas.notificacao.dias(resta) : 'anexe o novo agora';
  return { titulo: 'Certificado vencido · ' + empresa, linha2: quando.charAt(0).toUpperCase() + quando.slice(1) + ': ' + fazer + '.' };
}

/**
 * O marco do certificado nas Notificações: um mês (30 a 16 dias), 15 dias (15 a 8), a contagem de 7 dias para baixo (uma por
 * dia) e o vencido (uma por dia, pedindo o novo; depois de 4 dias, atrasado). A chave muda em cada marco e, na contagem e no
 * vencido, a cada dia: a notificação volta a aparecer como nova.
 */
export function marcoDoCertificado(c: CertificadoDoResponsavel, hojeIso: string): { chave: string; titulo: string; texto: string; em: string; atrasado: boolean } | null {
  const nome = nomeDe(c);
  const base = (c.codigo ?? c.empresa) + '|' + c.validade + '|';
  if (c.dias > 30) return null;
  if (c.dias > 15) return { chave: base + '30', titulo: 'Certificado vence em ' + plural(c.dias, ' dia', ' dias'), texto: 'O certificado da ' + nome + ' vence em um mês (' + plural(c.dias, ' dia', ' dias') + ').', em: diaIso(c.dias - 30), atrasado: false };
  if (c.dias > 7) return { chave: base + '15', titulo: 'Certificado vence em ' + plural(c.dias, ' dia', ' dias'), texto: 'O certificado da ' + nome + ' vence em ' + plural(c.dias, ' dia', ' dias') + '. Já peça o novo ao cliente.', em: diaIso(c.dias - 15), atrasado: false };
  if (c.dias >= 0) return { chave: base + 'd' + hojeIso, titulo: c.dias === 0 ? 'Certificado vence hoje' : 'Faltam ' + plural(c.dias, ' dia', ' dias') + ' para o certificado vencer', texto: 'O certificado da ' + nome + (c.dias === 0 ? ' vence hoje.' : ' vence em ' + plural(c.dias, ' dia', ' dias') + '.'), em: hojeIso, atrasado: false };
  const resta = DIAS_PARA_ANEXAR + c.dias;
  return {
    chave: base + 'v' + hojeIso, atrasado: resta < 0,
    titulo: 'Certificado vencido: anexe o novo',
    texto: 'O certificado da ' + nome + ' venceu há ' + plural(-c.dias, ' dia', ' dias') + '. ' + (resta === 0 ? 'Hoje é o último dia para anexar o novo.' : resta > 0 ? 'Anexe o novo no sistema em até ' + plural(resta, ' dia', ' dias') + '.' : 'O sistema não aceita certificado vencido há mais de ' + DIAS_PARA_ANEXAR + ' dias: anexe o novo agora.'),
    em: hojeIso,
  };
}

/** os itens do ⚡ Dados de teste (no Início e na central): um certificado de exemplo em cada marco; o marcado é o simulado */
export function itensDoCertificadoDeTeste(simulado: number | null) {
  const opcao = (rotulo: string, dias: number) => ({ rotulo: 'Certificado: ' + rotulo, icone: 'escudo' as const, marcado: simulado === dias, onClick: () => simularCertificado(simulado === dias ? null : dias) });
  return [
    opcao('vence em 1 mês (30 dias)', 30),
    opcao('vence em 15 dias', 15),
    opcao('faltam 7 dias (todo dia)', 7),
    opcao('faltam 3 dias', 3),
    opcao('vence hoje', 0),
    opcao('venceu há 2 dias (anexar em 2)', -2),
    opcao('venceu há 4 dias (último dia, vermelho)', -4),
    opcao('venceu há 6 dias (popup toda hora)', -6),
    ...(simulado != null ? [{ rotulo: 'Certificado: parar a simulação', icone: 'x' as const, onClick: () => simularCertificado(null) }] : []),
  ];
}
