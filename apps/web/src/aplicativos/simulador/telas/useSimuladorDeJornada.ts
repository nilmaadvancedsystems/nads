// O estado do Simulador de jornada, a página aberta para os clientes (02/12/2026: "sobe como link pro nads, quero que
// melhore e deixe o mais didatico possivel"; depois: "quero que seja um pagina separada do nads, e para mandar aos
// clientes" e "achei feio, muita informacao"). A regra é escolhida direto (44h, 42h ou 40h), sem calendário.
// 04/12/2026 ("vamos melhorar o simulador"): vários funcionários (cada um com nome, salário, acordo, horários e o tipo de
// cada dia: férias, feriado, atestado), o custo das horas extras, a mesma escala nas três fases e o link para compartilhar.
// 04/12/2026 ("o cliente queria poder fazer mensal"): o modo Mês, com o calendário do mês; cada dia começa com a semana
// padrão e pode ser mudado só ele (os mudados ficam em funcionario.mudados).
// Tudo fica só neste navegador (localStorage) ou no próprio link: nada vai para o banco. As contas estão em dados/.
import { useEffect, useMemo, useState } from 'react';
import { codificar, decodificar, lerSalario, type EscalaCompartilhada } from '../dados/compartilhar';
import {
  conferirSemana, custoDasExtras, DIA_EM_BRANCO, EXEMPLOS, faseDaData, FASES, hojeIso, oQueMudar, SEMANA_NORMAL, semHorario,
  type Aviso, type Fase, type Horarios, type TipoDoDia, type Tom,
} from '../dados/jornadaDeTrabalho';
import { conferirMes, montarDia, padraoDoMes } from '../dados/mes';

const CHAVE = 'nads-simulador-jornada-v3';
/** a chave de antes (uma escala só), lida uma vez para não perder o que a pessoa já tinha lançado */
const CHAVE_V2 = 'nads-simulador-jornada-v2';
/** o tutorial já visto neste navegador (abre sozinho só na primeira visita) */
const CHAVE_DO_TUTORIAL = 'nads-simulador-jornada|tutorial-visto';
function tutorialVisto(): boolean {
  try { return localStorage.getItem(CHAVE_DO_TUTORIAL) === '1'; } catch { return true; }
}
const PESO: Record<Tom, number> = { bad: 3, warn: 2, info: 1, ok: 0 };

export interface Funcionario extends EscalaCompartilhada {
  id: string;
  /** o exemplo carregado (some quando a pessoa mexe nos horários) */
  exemplo: string;
}

export type Modo = 'semana' | 'mes';
interface Guardado { fase: Fase; funcionarios: Funcionario[]; atual: string; modo: Modo; /** 'aaaa-mm' */ mes: string }

const novoId = () => Math.random().toString(36).slice(2, 10);
const semanaVazia = (): Horarios[] => Array.from({ length: 7 }, () => DIA_EM_BRANCO);

function funcionario(nome: string, base?: Partial<Funcionario>): Funcionario {
  return { id: novoId(), nome, salario: '', acordo: false, dias: semanaVazia(), tipos: SEMANA_NORMAL.slice(), exemplo: '', ...base };
}

function limparDias(d: unknown): Horarios[] {
  return Array.isArray(d) && d.length === 7
    ? d.map(x => (Array.isArray(x) && x.length === 4 ? (x.map(h => (typeof h === 'string' ? h : '')) as unknown as Horarios) : DIA_EM_BRANCO))
    : semanaVazia();
}

function inicial(): Guardado {
  const fase = faseDaData(hojeIso());
  const primeiro = funcionario('Funcionário 1', { dias: EXEMPLOS[0].dias.slice(), exemplo: EXEMPLOS[0].id });
  const mes = hojeIso().slice(0, 7);
  const padrao: Guardado = { fase, funcionarios: [primeiro], atual: primeiro.id, modo: 'semana', mes };
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE) || 'null') as Partial<Guardado> | null;
    if (s && Array.isArray(s.funcionarios) && s.funcionarios.length) {
      const funcionarios = s.funcionarios.map((f, i) => funcionario(typeof f.nome === 'string' && f.nome ? f.nome : 'Funcionário ' + (i + 1), {
        id: typeof f.id === 'string' ? f.id : novoId(),
        salario: typeof f.salario === 'string' ? f.salario : '',
        acordo: !!f.acordo,
        dias: limparDias(f.dias),
        tipos: Array.from({ length: 7 }, (_, k): TipoDoDia => (Array.isArray(f.tipos) && ['folga', 'ferias', 'feriado', 'atestado'].includes(f.tipos[k]) ? f.tipos[k] : 'normal')),
        exemplo: typeof f.exemplo === 'string' ? f.exemplo : '',
        mudados: f.mudados && typeof f.mudados === 'object' ? f.mudados : {},
      }));
      const atual = funcionarios.some(f => f.id === s.atual) ? (s.atual as string) : funcionarios[0].id;
      return {
        fase: s.fase === 44 || s.fase === 42 || s.fase === 40 ? s.fase : fase, funcionarios, atual,
        modo: s.modo === 'mes' ? 'mes' : 'semana', mes: typeof s.mes === 'string' && /^\d{4}-\d{2}$/.test(s.mes) ? s.mes : mes,
      };
    }
    // a escala da versão de antes vira o primeiro funcionário
    const v2 = JSON.parse(localStorage.getItem(CHAVE_V2) || 'null') as { fase?: Fase; acordo?: boolean; dias?: unknown; exemplo?: string } | null;
    if (v2 && Array.isArray(v2.dias)) {
      const f = funcionario('Funcionário 1', { acordo: !!v2.acordo, dias: limparDias(v2.dias), exemplo: typeof v2.exemplo === 'string' ? v2.exemplo : '' });
      return { fase: v2.fase === 44 || v2.fase === 42 || v2.fase === 40 ? v2.fase : fase, funcionarios: [f], atual: f.id, modo: 'semana', mes };
    }
  } catch { /* guardado estragado: começa do exemplo */ }
  return padrao;
}

/** as escalas que vieram no link (#e=…) entram como funcionários novos (o # sai do endereço depois, no efeito do hook) */
function comOLink(g: Guardado): Guardado {
  if (typeof location === 'undefined') return g;
  const c = decodificar(location.hash);
  if (!c) return g;
  const novos = c.escalas.map(e => funcionario(e.nome, { ...e, exemplo: '' }));
  // a lista do exemplo que ninguém mexeu sai: quem abriu o link vê só as escalas que recebeu
  const intocado = g.funcionarios.length === 1 && g.funcionarios[0].exemplo === EXEMPLOS[0].id && g.funcionarios[0].nome === 'Funcionário 1';
  return { ...g, fase: c.fase, funcionarios: [...(intocado ? [] : g.funcionarios), ...novos], atual: novos[0].id, ...(c.mes ? { modo: 'mes' as const, mes: c.mes } : {}) };
}

/** o aviso mais grave de uma lista (o selo do dia e o recado da semana) */
export function maisGrave<T extends Pick<Aviso, 'tom'>>(avisos: readonly T[]): T | null {
  return avisos.reduce<T | null>((m, a) => (!m || PESO[a.tom] > PESO[m.tom] ? a : m), null);
}

export function useSimuladorDeJornada() {
  const [g, setG] = useState<Guardado>(() => comOLink(inicial()));
  const [tutorialAberto, setTutorialAberto] = useState(() => !tutorialVisto());
  /** a etapa aberta (04/12/2026: "tem como fazer em etapas"): 0 funcionário, 1 regra, 2 horários, 3 resultado */
  const [etapa, setEtapa] = useState(0);
  /** o dia do mês aberto na janela (aaaa-mm-dd) */
  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  // o # do link sai do endereço depois de lido (fora do useState: no modo de desenvolvimento ele roda duas vezes)
  useEffect(() => {
    if (decodificar(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch { /* fica o # */ }
    }
  }, []);
  useEffect(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify(g)); } catch { /* sem armazenamento: vale só nesta aba */ }
  }, [g]);

  const f = g.funcionarios.find(x => x.id === g.atual) || g.funcionarios[0];
  const salario = lerSalario(f.salario);
  const semana = useMemo(() => conferirSemana(f.dias, g.fase, f.acordo, f.tipos), [f.dias, f.tipos, g.fase, f.acordo]);
  const custo = useMemo(() => custoDasExtras(semana, salario, f.acordo), [semana, salario, f.acordo]);
  // o que ajustar: os avisos dos dias que pedem mudança (o lembrete do domingo e o "depende do acordo" ficam só no selo)
  const ajustes = useMemo(() => semana.dias.flatMap((d, i) => d.avisos.filter(a => a.tom === 'bad' || a.tom === 'warn').map(a => ({ ...a, dia: i }))), [semana]);
  // a mesma escala nas três fases (antes e depois)
  const comparacao = useMemo(() => FASES.map(fase => {
    const s = conferirSemana(f.dias, fase.horas, f.acordo, f.tipos);
    return { fase, semana: s, custo: custoDasExtras(s, salario, f.acordo), mudar: oQueMudar(s), recado: maisGrave(s.avisos) };
  }), [f.dias, f.tipos, f.acordo, salario]);
  // o mês: cada dia segue a semana padrão ou o mudado à mão
  const mudados = useMemo(() => f.mudados || {}, [f.mudados]);
  const mes = useMemo(() => conferirMes(g.mes, padraoDoMes(f.dias, f.tipos), mudados, g.fase, f.acordo, salario), [g.mes, f.dias, f.tipos, mudados, g.fase, f.acordo, salario]);
  const mudadosNoMes = Object.keys(mudados).filter(d => d.startsWith(g.mes)).length;
  // todos os funcionários na fase escolhida
  const resumo = useMemo(() => g.funcionarios.map(x => {
    const s = conferirSemana(x.dias, g.fase, x.acordo, x.tipos);
    return { id: x.id, nome: x.nome, semana: s, recado: maisGrave(s.avisos), custo: custoDasExtras(s, lerSalario(x.salario), x.acordo), temSalario: lerSalario(x.salario) > 0 };
  }), [g.funcionarios, g.fase]);

  const mudarAtual = (m: (x: Funcionario) => Funcionario) => setG(s => ({ ...s, funcionarios: s.funcionarios.map(x => (x.id === s.atual ? m(x) : x)) }));
  /** muda um dia do mês (o primeiro toque copia o dia da semana padrão e já muda) */
  const mudarDia = (data: string, m: (d: { h: Horarios; t: TipoDoDia }, padrao: Horarios) => { h: Horarios; t: TipoDoDia }) => mudarAtual(x => {
    const padrao = padraoDoMes(x.dias, x.tipos);
    const atual = montarDia(data, data.slice(0, 7), padrao, x.mudados || {});
    const dow = (new Date(data + 'T12:00:00').getDay() + 6) % 7;
    return { ...x, mudados: { ...(x.mudados || {}), [data]: m({ h: atual.h, t: atual.t }, padrao[dow]) } };
  });

  return {
    tutorialAberto,
    abrirTutorial() { setTutorialAberto(true); },
    fecharTutorial() {
      setTutorialAberto(false);
      try { localStorage.setItem(CHAVE_DO_TUTORIAL, '1'); } catch { /* sem armazenamento: abre de novo na próxima visita */ }
    },
    etapa,
    irParaEtapa(i: number) { setEtapa(Math.max(0, Math.min(3, i))); if (typeof window !== 'undefined') window.scrollTo({ top: 0 }); },
    fase: g.fase,
    funcionario: f,
    funcionarios: g.funcionarios,
    resumo,
    acordo: f.acordo,
    dias: f.dias,
    tipos: f.tipos,
    salario,
    semana,
    custo,
    comparacao,
    ajustes,
    /** o recado da semana: o mais grave (ou o "dentro da regra") */
    recado: maisGrave(semana.avisos),
    exemplo: EXEMPLOS.find(e => e.id === f.exemplo) || null,
    exemplos: EXEMPLOS,
    setFase(fase: Fase) { setG(s => ({ ...s, fase })); },

    // o mês (04/12/2026: "o cliente queria poder fazer mensal")
    modo: g.modo,
    setModo(modo: Modo) { setG(s => ({ ...s, modo })); },
    mesEscolhido: g.mes,
    setMes(m: string) { if (/^\d{4}-\d{2}$/.test(m)) setG(s => ({ ...s, mes: m })); },
    mesConferido: mes,
    mudadosNoMes,
    diaAberto,
    abrirDia: setDiaAberto,
    mudarHorarioDoDia(data: string, campo: number, valor: string) { mudarDia(data, d => ({ ...d, h: d.h.map((x, k) => (k === campo ? valor : x)) as unknown as Horarios })); },
    setTipoDoDia(data: string, t: TipoDoDia) {
      // da folga (férias, atestado…) de volta ao dia normal, os horários da semana padrão voltam
      mudarDia(data, (d, padrao) => ({ h: semHorario(t) ? DIA_EM_BRANCO : t === 'normal' && d.t !== 'normal' && d.h.every(x => !x) ? padrao : d.h, t }));
    },
    /** o dia volta a seguir a semana padrão */
    voltarDia(data: string) { mudarAtual(x => { const m = { ...(x.mudados || {}) }; delete m[data]; return { ...x, mudados: m }; }); },
    /** todos os dias do mês aberto voltam à semana padrão */
    voltarMes() { mudarAtual(x => ({ ...x, mudados: Object.fromEntries(Object.entries(x.mudados || {}).filter(([d]) => !d.startsWith(g.mes))) })); },
    alternarAcordo() { mudarAtual(x => ({ ...x, acordo: !x.acordo })); },
    mudarHorario(dia: number, campo: number, valor: string) {
      mudarAtual(x => ({ ...x, exemplo: '', dias: x.dias.map((d, i) => (i === dia ? (d.map((h, k) => (k === campo ? valor : h)) as unknown as Horarios) : d)) }));
    },
    setTipo(dia: number, tipo: TipoDoDia) { mudarAtual(x => ({ ...x, tipos: x.tipos.map((t, i) => (i === dia ? tipo : t)) })); },
    /** os horários da segunda copiados de terça a sexta, como no simulador original (02/12/2026: "coloca o botao de
     *  repitir a segunda feira para os outros dias"; "assim como no original") */
    repetirSegunda() { mudarAtual(x => ({ ...x, exemplo: '', dias: x.dias.map((d, i) => (i >= 1 && i <= 4 ? x.dias[0] : d)) })); },
    limpar() { mudarAtual(x => ({ ...x, exemplo: '', acordo: false, dias: semanaVazia(), tipos: SEMANA_NORMAL.slice() })); },
    carregarExemplo(id: string) {
      const e = EXEMPLOS.find(x => x.id === id);
      // as folgas vêm do exemplo: a marcada à mão sai (férias, feriado e atestado ficam)
      if (e) mudarAtual(x => ({ ...x, tipos: x.tipos.map(t => (t === 'folga' ? 'normal' : t)), dias: e.dias.slice(), acordo: e.acordo, exemplo: e.id }));
    },

    // os funcionários
    setNome(nome: string) { mudarAtual(x => ({ ...x, nome: nome.slice(0, 60) })); },
    setSalario(texto: string) { mudarAtual(x => ({ ...x, salario: texto.replace(/[^\d,.R$ ]/g, '').slice(0, 20) })); },
    escolher(id: string) { setG(s => ({ ...s, atual: id })); },
    novo() {
      setG(s => {
        const n = funcionario('Funcionário ' + (s.funcionarios.length + 1));
        return { ...s, funcionarios: [...s.funcionarios, n], atual: n.id };
      });
    },
    /** a escala do funcionário aberto copiada para um novo (o mesmo horário para outra pessoa) */
    duplicar() {
      setG(s => {
        const de = s.funcionarios.find(x => x.id === s.atual) || s.funcionarios[0];
        const n = funcionario(de.nome + ' (cópia)', { salario: de.salario, acordo: de.acordo, dias: de.dias.slice(), tipos: de.tipos.slice(), mudados: { ...(de.mudados || {}) } });
        return { ...s, funcionarios: [...s.funcionarios, n], atual: n.id };
      });
    },
    excluir(id: string) {
      setG(s => {
        if (s.funcionarios.length <= 1) return s;
        const funcionarios = s.funcionarios.filter(x => x.id !== id);
        return { ...s, funcionarios, atual: s.atual === id ? funcionarios[0].id : s.atual };
      });
    },

    /** o link com todas as escalas (sem banco: vão no próprio endereço) */
    link(): string {
      return location.origin + location.pathname + '#' + codificar({
        fase: g.fase,
        ...(g.modo === 'mes' ? { mes: g.mes } : {}),
        escalas: g.funcionarios.map(({ nome, salario: s, acordo, dias, tipos, mudados: md }) => ({ nome, salario: s, acordo, dias, tipos, mudados: md })),
      });
    },
  };
}
