// O estado da Escala da equipe (08/12/2026: "quero que integre essa planilha no simulador"). Fica só neste navegador
// (localStorage) ou no próprio link (#q=…, que não sai do navegador): nada vai para o banco. As contas estão em dados/equipe.
import { useEffect, useMemo, useState } from 'react';
import { deBase64Url, paraBase64Url } from '../dados/compartilhar';
import { diaDaPessoa, doSimulador, equipeVazia, limparEquipe, montarEscala, novaPessoa, novoId, type AjusteDoDia, type Equipe, type HorarioDaEquipe, type Pessoa } from '../dados/equipe';
import { hojeIso, somarDias, type Horarios } from '../dados/jornadaDeTrabalho';

const CHAVE = 'nads-simulador-equipe-v1';
interface Guardado { equipe: Equipe; mes: string }
const mesValido = (m: unknown): m is string => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

function ler(texto: string | null): Guardado | null {
  try {
    const o = JSON.parse(texto || 'null') as { equipe?: unknown; mes?: unknown } | null;
    const equipe = limparEquipe(o?.equipe);
    return equipe ? { equipe, mes: mesValido(o?.mes) ? o.mes : hojeIso().slice(0, 7) } : null;
  } catch { return null; }
}

/** a escala que veio no link (#q=…) */
export function equipeDoLink(): Guardado | null {
  const m = typeof location === 'undefined' ? null : /^#q=([A-Za-z0-9_-]+)/.exec(location.hash);
  try { return m ? ler(deBase64Url(m[1])) : null; } catch { return null; }
}

function inicial(): { g: Guardado; recebida: Guardado | null } {
  let g: Guardado | null = null;
  try { g = ler(localStorage.getItem(CHAVE)); } catch { /* sem armazenamento */ }
  const link = equipeDoLink();
  // quem já tem uma equipe escolhe se troca pela do link
  if (link && g?.equipe.pessoas.length) return { g, recebida: link };
  return { g: link || g || { equipe: equipeVazia(), mes: hojeIso().slice(0, 7) }, recebida: null };
}

export function useEscalaDaEquipe() {
  const [primeiro] = useState(inicial);
  const [g, setG] = useState(primeiro.g);
  const [recebida, setRecebida] = useState(primeiro.recebida);
  const [etapa, setEtapa] = useState(() => (primeiro.g.equipe.pessoas.length ? 2 : 0));
  const [pessoaAberta, setPessoaAberta] = useState<string | null>(null);
  const [celula, setCelula] = useState<{ pessoa: string; data: string } | null>(null);
  useEffect(() => {
    if (equipeDoLink()) { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* fica o # */ } }
  }, []);
  useEffect(() => { try { localStorage.setItem(CHAVE, JSON.stringify(g)); } catch { /* sem armazenamento: vale só nesta aba */ } }, [g]);

  const { equipe, mes } = g;
  const escala = useMemo(() => montarEscala(equipe, mes), [equipe, mes]);
  const mudar = (m: (e: Equipe) => Equipe) => setG(s => ({ ...s, equipe: m(s.equipe) }));
  const mudarPessoa = (id: string, m: (p: Pessoa, e: Equipe) => Pessoa) => mudar(e => ({ ...e, pessoas: e.pessoas.map(p => (p.id === id ? m(p, e) : p)) }));
  const irParaEtapa = (n: number) => { setEtapa(n); try { window.scrollTo({ top: 0 }); } catch { /* sem janela */ } };

  return {
    equipe, mes, escala, etapa, irParaEtapa, recebida, pessoaAberta, celula,
    abrirPessoa: setPessoaAberta,
    abrirCelula: setCelula,
    aceitarRecebida() { if (recebida) { setG(recebida); setRecebida(null); irParaEtapa(2); } },
    recusarRecebida() { setRecebida(null); },
    setMes(m: string) { if (mesValido(m)) setG(s => ({ ...s, mes: m })); },
    /** troca a equipe inteira (a planilha, o apagar tudo) */
    trocar(nova: Equipe, m?: string) { setG(s => ({ equipe: nova, mes: mesValido(m) ? m : s.mes })); },
    setDados(d: Partial<Pick<Equipe, 'empresa' | 'atividade' | 'ramo'>>) { mudar(e => ({ ...e, ...d })); },

    novoHorario() { mudar(e => ({ ...e, horarios: [...e.horarios, { id: novoId(), nome: 'Horário ' + (e.horarios.length + 1), h: ['', '', '', ''] }] })); },
    mudarHorario(id: string, d: Partial<Pick<HorarioDaEquipe, 'nome'>> & { campo?: number; valor?: string }) {
      mudar(e => ({ ...e, horarios: e.horarios.map(x => (x.id !== id ? x : { ...x, nome: (d.nome ?? x.nome).slice(0, 40), h: x.h.map((v, k) => (k === d.campo ? d.valor || '' : v)) as unknown as Horarios })) }));
    },
    horarioEmUso(id: string) { return equipe.pessoas.some(p => [p.semana, p.sabado, p.domingo].includes(id) || Object.values(p.ajustes).some(a => a.horario === id)); },
    tirarHorario(id: string) { mudar(e => ({ ...e, horarios: e.horarios.filter(x => x.id !== id) })); },
    porFeriado(data: string, nome: string) { mudar(e => ({ ...e, feriados: { ...e.feriados, [data]: nome.trim().slice(0, 60) || 'Feriado' } })); },
    tirarFeriado(data: string) { mudar(e => { const f = { ...e.feriados }; delete f[data]; return { ...e, feriados: f }; }); },

    novaPessoa() { const p = novaPessoa(equipe); mudar(e => ({ ...e, pessoas: [...e.pessoas, p] })); setPessoaAberta(p.id); },
    mudarPessoa(id: string, d: Partial<Pessoa>) { mudarPessoa(id, p => ({ ...p, ...d })); },
    excluirPessoa(id: string) { mudar(e => ({ ...e, pessoas: e.pessoas.filter(p => p.id !== id) })); setPessoaAberta(null); },
    trazerDoSimulador(f: Parameters<typeof doSimulador>[1]) { mudar(e => doSimulador(e, f)); },

    /** o ajuste de um dia ou de um período (null: volta à escala automática) */
    ajustar(id: string, de: string, ate: string, a: AjusteDoDia | null) {
      mudarPessoa(id, p => {
        const ajustes = { ...p.ajustes };
        for (let d = de, n = 0; d <= ate && n < 400; d = somarDias(d, 1), n++) { if (a) ajustes[d] = a; else delete ajustes[d]; }
        return { ...p, ajustes };
      });
    },
    /** a folga passa para o dia de trabalho, e o dia que era folga vira trabalho */
    trocarFolga(id: string, trabalho: string, folga: string) {
      mudarPessoa(id, (p, e) => (diaDaPessoa(p, folga, e).c !== 'F' ? p : { ...p, ajustes: { ...p.ajustes, [trabalho]: { c: 'F' }, [folga]: { c: 'T' } } }));
    },
    ajustesNoMes: equipe.pessoas.reduce((n, p) => n + Object.keys(p.ajustes).filter(d => d.startsWith(mes)).length, 0),
    desfazerMes() { mudar(e => ({ ...e, pessoas: e.pessoas.map(p => ({ ...p, ajustes: Object.fromEntries(Object.entries(p.ajustes).filter(([d]) => !d.startsWith(mes))) })) })); },
    /** o link com a equipe dentro; dos ajustes vão os do mês aberto e os dos vizinhos, para o link não crescer sem fim */
    link(): string {
      const de = somarDias(mes + '-01', -45), ate = somarDias(mes + '-01', 45);
      const pessoas = equipe.pessoas.map(p => ({ ...p, ajustes: Object.fromEntries(Object.entries(p.ajustes).filter(([d]) => d >= de && d <= ate)) }));
      return location.origin + location.pathname + '#q=' + paraBase64Url(JSON.stringify({ equipe: { ...equipe, pessoas }, mes }));
    },
  };
}
