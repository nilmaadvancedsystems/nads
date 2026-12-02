// O estado do Simulador de jornada, a página aberta para os clientes (02/12/2026: "sobe como link pro nads, quero que
// melhore e deixe o mais didatico possivel"; depois: "quero que seja um pagina separada do nads, e para mandar aos
// clientes" e "achei feio, muita informacao"). A regra é escolhida direto (44h, 42h ou 40h), sem calendário. Os horários
// ficam só neste navegador (localStorage): nada vai para o banco. As contas estão em dados/jornadaDeTrabalho.
import { useEffect, useMemo, useState } from 'react';
import { conferirSemana, DIA_EM_BRANCO, EXEMPLOS, faseDaData, hojeIso, type Aviso, type Fase, type Horarios, type Tom } from '../dados/jornadaDeTrabalho';

const CHAVE = 'nads-simulador-jornada-v2';
/** o tutorial já visto neste navegador (abre sozinho só na primeira visita) */
const CHAVE_DO_TUTORIAL = 'nads-simulador-jornada|tutorial-visto';
function tutorialVisto(): boolean {
  try { return localStorage.getItem(CHAVE_DO_TUTORIAL) === '1'; } catch { return true; }
}
const PESO: Record<Tom, number> = { bad: 3, warn: 2, info: 1, ok: 0 };

interface Guardado { fase: Fase; acordo: boolean; dias: Horarios[]; exemplo: string }

function inicial(): Guardado {
  const padrao: Guardado = { fase: faseDaData(hojeIso()), acordo: false, dias: EXEMPLOS[0].dias.slice(), exemplo: EXEMPLOS[0].id };
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE) || 'null') as Partial<Guardado> | null;
    if (!s || !Array.isArray(s.dias) || s.dias.length !== 7) return padrao;
    return {
      fase: s.fase === 44 || s.fase === 42 || s.fase === 40 ? s.fase : padrao.fase,
      acordo: !!s.acordo,
      dias: s.dias.map(d => (Array.isArray(d) && d.length === 4 ? (d.map(x => (typeof x === 'string' ? x : '')) as unknown as Horarios) : DIA_EM_BRANCO)),
      exemplo: typeof s.exemplo === 'string' ? s.exemplo : '',
    };
  } catch {
    return padrao;
  }
}

/** o aviso mais grave de uma lista (o selo do dia e o recado da semana) */
export function maisGrave<T extends Pick<Aviso, 'tom'>>(avisos: readonly T[]): T | null {
  return avisos.reduce<T | null>((m, a) => (!m || PESO[a.tom] > PESO[m.tom] ? a : m), null);
}

export function useSimuladorDeJornada() {
  const [g, setG] = useState<Guardado>(inicial);
  const [tutorialAberto, setTutorialAberto] = useState(() => !tutorialVisto());
  const [regraAberta, setRegraAberta] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify(g)); } catch { /* sem armazenamento: vale só nesta aba */ }
  }, [g]);

  const semana = useMemo(() => conferirSemana(g.dias, g.fase, g.acordo), [g.dias, g.fase, g.acordo]);
  // o que ajustar: os avisos dos dias que pedem mudança (o lembrete do domingo e o "depende do acordo" ficam só no selo)
  const ajustes = useMemo(() => semana.dias.flatMap((d, i) => d.avisos.filter(a => a.tom === 'bad' || a.tom === 'warn').map(a => ({ ...a, dia: i }))), [semana]);

  return {
    tutorialAberto,
    abrirTutorial() { setTutorialAberto(true); },
    fecharTutorial() {
      setTutorialAberto(false);
      try { localStorage.setItem(CHAVE_DO_TUTORIAL, '1'); } catch { /* sem armazenamento: abre de novo na próxima visita */ }
    },
    regraAberta,
    setRegraAberta,
    fase: g.fase,
    acordo: g.acordo,
    dias: g.dias,
    semana,
    ajustes,
    /** o recado da semana: o mais grave (ou o "dentro da regra") */
    recado: maisGrave(semana.avisos),
    exemplo: EXEMPLOS.find(e => e.id === g.exemplo) || null,
    exemplos: EXEMPLOS,
    setFase(f: Fase) { setG(s => ({ ...s, fase: f })); },
    alternarAcordo() { setG(s => ({ ...s, acordo: !s.acordo })); },
    mudarHorario(dia: number, campo: number, valor: string) {
      setG(s => ({ ...s, exemplo: '', dias: s.dias.map((d, i) => (i === dia ? (d.map((x, k) => (k === campo ? valor : x)) as unknown as Horarios) : d)) }));
    },
    /** os horários da segunda copiados de terça a sexta, como no simulador original (02/12/2026: "coloca o botao de
     *  repitir a segunda feira para os outros dias"; "assim como no original") */
    repetirSegunda() { setG(s => ({ ...s, exemplo: '', dias: s.dias.map((d, i) => (i >= 1 && i <= 4 ? s.dias[0] : d)) })); },
    limpar() { setG(s => ({ ...s, exemplo: '', acordo: false, dias: Array.from({ length: 7 }, () => DIA_EM_BRANCO) })); },
    carregarExemplo(id: string) {
      const e = EXEMPLOS.find(x => x.id === id);
      if (e) setG(s => ({ ...s, dias: e.dias.slice(), acordo: e.acordo, exemplo: e.id }));
    },
  };
}
