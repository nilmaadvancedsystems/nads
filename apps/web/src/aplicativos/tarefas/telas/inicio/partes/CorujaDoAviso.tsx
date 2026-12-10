// A corujinha do nads nos avisos prontos (Vitor, 10/12/2026: "Quero avisos pre prontos com animacoes na popup… para aparecer uma
// popup com algum personagem, pode ser uma corujinha… faz uma animacao para cada um deles… coruja cor do nads… pode ser uma coruja
// cartonizada… faz essa coruja animada nao somente a imagem animada, mas tipo um mini storytelling").
// Cartum (o contorno escuro, os olhões, as bochechas), do vermelho e da prata do N. Cada aviso conta uma historinha em três cenas,
// com a legenda embaixo; a última fica parada com a regra, e o "Ver de novo" recomeça.
import type { tarefas } from '@nads/core';
import { useEffect, useState, type ReactNode } from 'react';

const VERMELHO = '#B0262D';
const VERMELHO_ESCURO = '#7E1B20';
const PRATA = '#E3E5E8';
const PRATA_ESCURA = '#A9AEB5';
const TINTA = '#2B2B2F';

type Olhar = 'frente' | 'lado' | 'cima' | 'fechados' | 'feliz';

/** a coruja: o olhar conta a cena (de frente, olhando o celular ao lado, para cima, dormindo, feliz) */
function Coruja({ olhar = 'frente' }: { olhar?: Olhar }) {
  const dx = olhar === 'lado' ? 5 : 0;
  const dy = olhar === 'cima' ? -5 : 0;
  return (
    <g className="cj-coruja">
      <path d="M58 46 L66 22 L78 40 Z" fill={VERMELHO_ESCURO} />
      <path d="M142 46 L134 22 L122 40 Z" fill={VERMELHO_ESCURO} />
      <ellipse cx="100" cy="102" rx="50" ry="58" fill={VERMELHO} />
      <ellipse cx="100" cy="118" rx="32" ry="38" fill={PRATA} />
      <path d="M86 108 q4 5 8 0 M98 108 q4 5 8 0 M110 108 q4 5 8 0 M92 122 q4 5 8 0 M104 122 q4 5 8 0 M98 136 q4 5 8 0" stroke={PRATA_ESCURA} strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="80" cy="74" r="19" fill={PRATA} />
      <circle cx="120" cy="74" r="19" fill={PRATA} />
      {olhar === 'fechados' || olhar === 'feliz' ? (
        <g stroke={TINTA} strokeWidth="3.5" strokeLinecap="round" fill="none">
          {olhar === 'fechados'
            ? <><path d="M70 76 q10 6 20 0" /><path d="M110 76 q10 6 20 0" /></>
            : <><path d="M70 78 q10 -10 20 0" /><path d="M110 78 q10 -10 20 0" /></>}
        </g>
      ) : (
        <g className="cj-olhos">
          <circle cx={80 + dx} cy={75 + dy} r="12" fill={TINTA} /><circle cx={120 + dx} cy={75 + dy} r="12" fill={TINTA} />
          <circle cx={84.5 + dx} cy={70 + dy} r="4.4" fill="#fff" /><circle cx={124.5 + dx} cy={70 + dy} r="4.4" fill="#fff" />
          <circle cx={76 + dx} cy={80 + dy} r="2" fill="#fff" /><circle cx={116 + dx} cy={80 + dy} r="2" fill="#fff" />
        </g>
      )}
      <ellipse cx="68" cy="94" rx="6" ry="3.5" fill="#F28B95" opacity=".7" />
      <ellipse cx="132" cy="94" rx="6" ry="3.5" fill="#F28B95" opacity=".7" />
      <path d="M94 88 L100 100 L106 88 Z" fill="#E8A33B" />
      <path d="M82 158 q4 6 8 0 q4 6 8 0 M102 158 q4 6 8 0 q4 6 8 0" stroke="#E8A33B" strokeWidth="4" fill="none" strokeLinecap="round" />
    </g>
  );
}

const Asa = ({ d, className }: { d: string; className?: string }) => <path className={className} d={d} fill={VERMELHO_ESCURO} />;
const ASA_E = 'M52 96 q-16 26 4 50 q10 -22 8 -46 Z';
const ASA_D = 'M148 96 q16 26 -4 50 q-10 -22 -8 -46 Z';

/** o notebook na frente da coruja, com as teclas piscando (digitando) */
function Notebook({ digitando = true }: { digitando?: boolean }) {
  return (
    <g>
      <path d="M58 128 h84 l10 22 h-104 Z" fill="#5B6068" stroke={TINTA} strokeWidth="3" strokeLinejoin="round" />
      <rect x="64" y="96" width="72" height="34" rx="4" fill="#3A3F46" stroke={TINTA} strokeWidth="3" />
      <rect x="69" y="101" width="62" height="24" rx="2" fill="#CFE6D6" />
      <g className={digitando ? 'cj-digita' : undefined} stroke="#5E9C72" strokeWidth="2.5" strokeLinecap="round">
        <path d="M74 107 h30" /><path d="M74 113 h44" /><path d="M74 119 h22" />
      </g>
      <Asa d="M58 120 q-6 14 8 22 q8 -8 6 -18 Z" className={digitando ? 'cj-tecla-e' : undefined} />
      <Asa d="M142 120 q6 14 -8 22 q-8 -8 -6 -18 Z" className={digitando ? 'cj-tecla-d' : undefined} />
    </g>
  );
}

function Celular({ x, y, vibra = false, mudo = false }: { x: number; y: number; vibra?: boolean; mudo?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={vibra ? 'cj-vibrar' : undefined}>
        <rect x="-14" y="-24" width="28" height="48" rx="6" fill={TINTA} />
        <rect x="-10" y="-18" width="20" height="34" rx="2" fill={mudo ? '#9AA0A8' : '#7FB4F0'} />
        {mudo && <path d="M-5 -6 h3 l5 -5 v18 l-5 -5 h-3 Z M5 -4 l6 6 M11 -4 l-6 6" stroke="#fff" strokeWidth="2" fill="#fff" strokeLinecap="round" />}
      </g>
      {vibra && <path className="cj-pisca-rapido" d="M-22 -10 l-6 -3 M-22 2 l-7 0 M22 -10 l6 -3 M22 2 l7 0" stroke={TINTA} strokeWidth="2.5" strokeLinecap="round" />}
    </g>
  );
}

function Selo({ x, y, ok = true }: { x: number; y: number; ok?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}><g className="cj-selo">
      <circle r="15" fill={ok ? '#2E8B57' : '#D93A41'} stroke={TINTA} strokeWidth="3" />
      {ok ? <path d="M-7 0 l5 5 l9 -10" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        : <path d="M-6 -6 l12 12 M6 -6 l-12 12" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />}
    </g></g>
  );
}

function Relogio({ x, y, rapido = false, rotulo }: { x: number; y: number; rapido?: boolean; rotulo?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="20" fill="#fff" stroke={TINTA} strokeWidth="3" />
      <path d="M0 0 L0 -20 A20 20 0 0 1 20 0 Z" fill={VERMELHO} opacity=".25" />
      <line x1="0" y1="0" x2="0" y2="-10" stroke={TINTA} strokeWidth="2.5" strokeLinecap="round" />
      <line className={rapido ? 'cj-gira-rapido' : 'cj-gira'} x1="0" y1="0" x2="0" y2="-15" stroke={VERMELHO} strokeWidth="2.5" strokeLinecap="round" />
      <circle r="2.5" fill={TINTA} />
      {rotulo && <text y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill={VERMELHO}>{rotulo}</text>}
    </g>
  );
}

function Despertador({ x, y, tocando = true }: { x: number; y: number; tocando?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}><g className={tocando ? 'cj-toca' : undefined}>
      <path d="M-18 -20 a8 8 0 0 1 12 -6 M18 -20 a8 8 0 0 0 -12 -6" stroke={VERMELHO_ESCURO} strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle r="20" fill={VERMELHO} stroke={TINTA} strokeWidth="3" />
      <circle r="14" fill="#fff" />
      <line x1="0" y1="0" x2="0" y2="-9" stroke={TINTA} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="0" y1="0" x2="7" y2="0" stroke={TINTA} strokeWidth="2" strokeLinecap="round" />
      <path d="M-14 18 l-4 6 M14 18 l4 6" stroke={VERMELHO_ESCURO} strokeWidth="4" strokeLinecap="round" />
      {tocando && <path className="cj-pisca-rapido" d="M-28 -6 l-6 -2 M-28 4 l-7 1 M28 -6 l6 -2 M28 4 l7 1" stroke={TINTA} strokeWidth="2" strokeLinecap="round" />}
    </g></g>
  );
}

function Xicara({ x, y, vazia = false }: { x: number; y: number; vazia?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-15 -8 h30 v14 q0 12 -15 12 q-15 0 -15 -12 Z" fill="#fff" stroke={TINTA} strokeWidth="3" strokeLinejoin="round" />
      <path d="M15 -4 q10 0 10 7 q0 7 -10 7" fill="none" stroke={TINTA} strokeWidth="3" />
      {!vazia && <ellipse cx="0" cy="-7" rx="13" ry="3" fill="#6B3E26" />}
      {!vazia && (
        <g stroke={PRATA_ESCURA} strokeWidth="2.5" fill="none" strokeLinecap="round">
          <path className="cj-vapor" d="M-7 -14 q-4 -6 0 -12 q4 -6 0 -12" />
          <path className="cj-vapor" style={{ animationDelay: '.5s' }} d="M1 -14 q-4 -6 0 -12 q4 -6 0 -12" />
          <path className="cj-vapor" style={{ animationDelay: '1s' }} d="M9 -14 q-4 -6 0 -12 q4 -6 0 -12" />
        </g>
      )}
    </g>
  );
}

function Bolhas() {
  const b = (x: number, atraso: number, coracao: boolean) => (
    <g transform={`translate(${x} 70)`}><g className="cj-sobe" style={{ animationDelay: atraso + 's' }}>
      <circle r="13" fill={coracao ? '#F06A8A' : '#4A8BEA'} stroke={TINTA} strokeWidth="2.5" />
      {coracao ? <path d="M0 6 C-10 -2 -6 -9 0 -4 C6 -9 10 -2 0 6 Z" fill="#fff" />
        : <path d="M-6 6 v-8 h3 l3 -7 q3 0 2 4 l-1 3 h6 q2 0 1.5 2.5 l-1.5 5.5 z" fill="#fff" />}
    </g></g>
  );
  return <>{b(28, 0, false)}{b(172, .5, true)}{b(40, 1, true)}{b(160, 1.5, false)}</>;
}

const Zzz = () => (
  <g className="cj-zzz" fill={TINTA} fontWeight="800">
    <text x="140" y="44" fontSize="14">z</text><text x="152" y="32" fontSize="18">z</text><text x="166" y="18" fontSize="22">Z</text>
  </g>
);

function Balao({ x, y, texto }: { x: number; y: number; texto: string }) {
  return (
    <g transform={`translate(${x} ${y})`}><g className="cj-balao">
      <path d="M-46 -18 h92 a8 8 0 0 1 8 8 v16 a8 8 0 0 1 -8 8 h-70 l-10 10 v-10 h-12 a8 8 0 0 1 -8 -8 v-16 a8 8 0 0 1 8 -8 Z" fill="#fff" stroke={TINTA} strokeWidth="2.5" strokeLinejoin="round" />
      <text y="3" textAnchor="middle" fontSize="11" fontWeight="700" fill={TINTA}>{texto}</text>
    </g></g>
  );
}

interface Cena { legenda: string; desenho: ReactNode }

/** as historinhas: três cenas cada; a última diz a regra */
const HISTORIAS: Record<tarefas.ModeloDeAviso, Cena[]> = {
  celular: [
    { legenda: 'A Coruja está concentrada no trabalho…', desenho: <><Coruja /><Notebook /></> },
    { legenda: 'Bzzz! O celular vibra e rouba a atenção.', desenho: <><Coruja olhar="lado" /><Notebook digitando={false} /><Celular x={176} y={112} vibra /></> },
    { legenda: 'No silencioso e longe da mesa: foco de volta!', desenho: <><Coruja olhar="feliz" /><Notebook /><Celular x={180} y={60} mudo /><Selo x={38} y={50} /></> },
  ],
  redes: [
    { legenda: 'Planilhas abertas, tudo andando bem.', desenho: <><Coruja /><Notebook /></> },
    { legenda: 'Uma curtida aqui, outra ali… e lá se vai meia hora.', desenho: <><Coruja olhar="cima" /><Notebook digitando={false} /><Bolhas /><Relogio x={172} y={150} rapido /></> },
    { legenda: 'Redes sociais só no intervalo. No expediente, foco!', desenho: <><Coruja olhar="feliz" /><Notebook /><Selo x={38} y={50} /></> },
  ],
  cafe: [
    { legenda: 'Pausa merecida: hora do café!', desenho: <><Coruja olhar="feliz" /><Asa d={ASA_D} /><Asa d="M52 100 q-12 10 -6 28 q14 -6 18 -20 Z" /><g className="cj-gole"><Xicara x={36} y={122} /></g></> },
    { legenda: 'O relógio corre: são até 15 minutos.', desenho: <><Coruja olhar="lado" /><Asa d={ASA_E} /><Asa d={ASA_D} /><Xicara x={36} y={122} /><Relogio x={170} y={50} rapido rotulo="15 min" /></> },
    { legenda: 'Café tomado, de volta no horário!', desenho: <><Coruja /><Notebook /><Xicara x={180} y={140} vazia /><Selo x={38} y={50} /></> },
  ],
  atraso: [
    { legenda: 'O despertador toca… "só mais cinco minutinhos".', desenho: <><Coruja olhar="fechados" /><Asa d={ASA_E} /><Asa d={ASA_D} /><Zzz /><Despertador x={36} y={130} /></> },
    { legenda: 'Vai atrasar? Avise antes pelo grupo.', desenho: <><Coruja olhar="lado" /><Asa d={ASA_E} /><Asa d="M148 100 q18 8 14 30 q-14 -4 -22 -18 Z" /><Celular x={170} y={122} /><Balao x={146} y={46} texto="Chego 10 min atrasada" /></> },
    { legenda: 'Chegar no horário é respeito com a equipe.', desenho: <><Coruja olhar="feliz" /><Asa d={ASA_E} /><Asa d={ASA_D} /><Relogio x={170} y={50} rotulo="08:00" /><Selo x={38} y={50} /></> },
  ],
};

const TEMPO_DA_CENA = 2800;

/** a historinha da corujinha do aviso pronto, por cima do popup */
export function CorujaDoAviso({ modelo }: { modelo: tarefas.ModeloDeAviso }) {
  const cenas = HISTORIAS[modelo];
  const parado = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [cena, setCena] = useState(parado ? cenas.length - 1 : 0);
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (cena >= cenas.length - 1) return;
    const t = window.setTimeout(() => setCena(c => c + 1), TEMPO_DA_CENA);
    return () => window.clearTimeout(t);
  }, [cena, cenas.length, rodada]);
  const fim = cena === cenas.length - 1;
  return (
    <div className={'coruja-aviso cena-' + modelo}>
      <svg key={rodada + '-' + cena} className="cj-quadro" aria-hidden="true" viewBox="0 0 200 176" width="200" height="176">{cenas[cena].desenho}</svg>
      <p key={'l' + rodada + '-' + cena} className="cj-legenda">{cenas[cena].legenda}</p>
      <div className="cj-pontos">
        {cenas.map((_, i) => <span key={i} className={i === cena ? 'on' : i < cena ? 'foi' : ''} />)}
        {fim && !parado && <button type="button" className="cj-de-novo" onClick={() => { setCena(0); setRodada(r => r + 1); }}>Ver de novo</button>}
      </div>
    </div>
  );
}
