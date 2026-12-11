// A corujinha do nads nos avisos prontos (Vitor, 10/12/2026: "Quero avisos pre prontos com animacoes na popup… para aparecer uma
// popup com algum personagem, pode ser uma corujinha… faz uma animacao para cada um deles… coruja cor do nads… pode ser uma coruja
// cartonizada… faz essa coruja animada nao somente a imagem animada, mas tipo um mini storytelling").
// Cartum (o contorno escuro, os olhões, as bochechas), do vermelho e da prata do N. Cada aviso conta uma historinha em três cenas,
// sem texto ("Nao precisa escrever em texto, tem que ser uma animacao que da pra entender"); a última fica parada com o ✓ (sem o
// "Ver de novo", que saiu).
import type { tarefas } from '@nads/core';
import { useEffect, useState, type ReactNode } from 'react';

const VERMELHO = '#B0262D';
const VERMELHO_ESCURO = '#7E1B20';
const PRATA = '#E3E5E8';
const PRATA_ESCURA = '#A9AEB5';
const TINTA = '#2B2B2F';

type Olhar = 'frente' | 'lado' | 'cima' | 'fechados' | 'feliz';

/** a coruja: o olhar conta a cena (de frente, olhando o celular ao lado, para cima, dormindo, feliz) */
export function Coruja({ olhar = 'frente' }: { olhar?: Olhar }) {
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

export const Asa = ({ d, className }: { d: string; className?: string }) => <path className={className} d={d} fill={VERMELHO_ESCURO} />;
export const ASA_E = 'M52 96 q-16 26 4 50 q10 -22 8 -46 Z';
export const ASA_D = 'M148 96 q16 26 -4 50 q-10 -22 -8 -46 Z';

/** o notebook na frente da coruja, com as teclas piscando (digitando) */
export function Notebook({ digitando = true }: { digitando?: boolean }) {
  return (
    <g>
      <path d="M58 128 h84 l10 22 h-104 Z" fill="#5B6068" stroke={TINTA} strokeWidth="3" strokeLinejoin="round" />
      {/* de frente, vê-se a tampa (a tela fica virada para a coruja; Vitor, 10/12/2026: "a coruja ta com a tela virada para traz") */}
      <rect x="64" y="96" width="72" height="34" rx="4" fill="#8C939C" stroke={TINTA} strokeWidth="3" />
      <circle cx="100" cy="113" r="7" fill={VERMELHO} />
      <path d="M97 116.5 v-7 l6 7 v-7" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {digitando && <g className="cj-digita-luz"><rect x="66" y="128" width="68" height="3" rx="1.5" fill="#CFE6D6" opacity=".8" /></g>}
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

export function Selo({ x, y, ok = true }: { x: number; y: number; ok?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}><g className="cj-selo">
      <circle r="15" fill={ok ? '#2E8B57' : '#D93A41'} stroke={TINTA} strokeWidth="3" />
      {ok ? <path d="M-7 0 l5 5 l9 -10" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        : <path d="M-6 -6 l12 12 M6 -6 l-12 12" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />}
    </g></g>
  );
}

function Relogio({ x, y, rapido = false, minutos = 15 }: { x: number; y: number; rapido?: boolean; minutos?: number }) {
  const a = (minutos / 60) * 2 * Math.PI;
  const fatia = `M0 0 L0 -20 A20 20 0 ${minutos > 30 ? 1 : 0} 1 ${(20 * Math.sin(a)).toFixed(2)} ${(-20 * Math.cos(a)).toFixed(2)} Z`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="20" fill="#fff" stroke={TINTA} strokeWidth="3" />
      <path d={fatia} fill={VERMELHO} opacity=".3" />
      <line x1="0" y1="0" x2="0" y2="-10" stroke={TINTA} strokeWidth="2.5" strokeLinecap="round" />
      <line className={rapido ? 'cj-gira-rapido' : 'cj-gira'} x1="0" y1="0" x2="0" y2="-15" stroke={VERMELHO} strokeWidth="2.5" strokeLinecap="round" />
      <circle r="2.5" fill={TINTA} />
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
      {coracao ? <>
        <circle r="13" fill="#F06A8A" stroke={TINTA} strokeWidth="2.5" />
        <path d="M0 6 C-10 -2 -6 -9 0 -4 C6 -9 10 -2 0 6 Z" fill="#fff" />
      </> : <Zap />}
    </g></g>
  );
  return <>{b(28, 0, false)}{b(172, .5, true)}{b(40, 1, true)}{b(160, 1.5, false)}</>;
}

/** a bolha de mensagem verde, no jeito do WhatsApp (Vitor, 10/12/2026: "Rede social pode usar o icone do whatsapp como exemplo") */
const Zap = ({ riscado = false }: { riscado?: boolean }) => (
  <g>
    <path d="M0 -14 a14 14 0 1 1 -12.1 21 L-15 14 l1.8 -7.5 A14 14 0 0 1 0 -14 Z" fill="#25D366" stroke={TINTA} strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M-5 -6 q-1 4 3 8.5 q4.5 4 8 3 l1.5 -2.5 l-3.5 -2 l-1.5 1.5 q-3 -1.5 -4.5 -4.5 l1.5 -1.5 l-2 -3.5 Z" fill="#fff" />
    {riscado && <g><circle r="19" fill="none" stroke="#D93A41" strokeWidth="4" /><path d="M-13 -13 L13 13" stroke="#D93A41" strokeWidth="4" strokeLinecap="round" /></g>}
  </g>
);

const Zzz = () => (
  <g className="cj-zzz" fill={TINTA} fontWeight="800">
    <text x="140" y="44" fontSize="14">z</text><text x="152" y="32" fontSize="18">z</text><text x="166" y="18" fontSize="22">Z</text>
  </g>
);

/** o balão da mensagem "vou atrasar", sem texto: o reloginho e a setinha de enviada */
function Balao({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}><g className="cj-balao">
      <path d="M-26 -18 h52 a8 8 0 0 1 8 8 v16 a8 8 0 0 1 -8 8 h-30 l-10 10 v-10 h-12 a8 8 0 0 1 -8 -8 v-16 a8 8 0 0 1 8 -8 Z" fill="#DCF8C6" stroke={TINTA} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="-8" cy="-2" r="9" fill="#fff" stroke={TINTA} strokeWidth="2" />
      <path d="M-8 -7 v5 h4" stroke={TINTA} strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M8 0 l4 4 l7 -8 M13 0 l4 4 l7 -8" stroke="#34B7F1" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g></g>
  );
}

/** uma mensagem que chega na telinha (uma depois da outra) */
const Msg = ({ y, larg, atraso, minha = false, children }: { y: number; larg: number; atraso: number; minha?: boolean; children?: ReactNode }) => (
  <g className="cj-msg" style={{ animationDelay: (atraso + 1.6) + 's' }}>
    <rect x={minha ? 150 - larg : 52} y={y} width={larg} height="16" rx="6" fill={minha ? '#DCF8C6' : '#fff'} stroke="#C9CED4" strokeWidth="1" />
    {children}
  </g>
);

/** a telinha do celular de perto: o cabeçalho verde do zap e as mensagens pipocando */
function TelaDoCelular({ enviando = false }: { enviando?: boolean }) {
  return (
    <g>
      <rect x="40" y="4" width="120" height="168" rx="18" fill={TINTA} />
      <rect x="47" y="14" width="106" height="150" rx="8" fill="#ECE5DD" />
      <rect x="47" y="14" width="106" height="22" rx="8" fill="#075E54" />
      <circle cx="60" cy="25" r="6" fill="#B0262D" />
      <rect x="70" y="21" width="40" height="4" rx="2" fill="#fff" opacity=".9" /><rect x="70" y="28" width="24" height="3" rx="1.5" fill="#fff" opacity=".6" />
      {enviando ? <>
        <Msg y={46} larg={70} atraso={.2} />
        <g className="cj-msg" style={{ animationDelay: '2.6s' }}>
          <rect x="82" y="72" width="68" height="22" rx="6" fill="#DCF8C6" stroke="#C9CED4" strokeWidth="1" />
          <circle cx="94" cy="83" r="6" fill="#fff" stroke={TINTA} strokeWidth="1.5" /><path d="M94 79.5 v3.5 h3" stroke={TINTA} strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <rect x="104" y="80" width="26" height="3" rx="1.5" fill="#7C8A80" />
          <path className="cj-lido" d="M133 86 l2.5 2.5 l4.5 -5 M137 86 l2.5 2.5 l4.5 -5" stroke="#34B7F1" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
        <g className="cj-msg" style={{ animationDelay: '3.6s' }}><rect x="52" y="102" width="44" height="16" rx="6" fill="#fff" stroke="#C9CED4" strokeWidth="1" /><text x="74" y="114" textAnchor="middle" fontSize="11">👍</text></g>
      </> : <>
        <Msg y={44} larg={70} atraso={.1} /><Msg y={64} larg={50} atraso={.45} minha /><Msg y={84} larg={78} atraso={.8} />
        <Msg y={104} larg={40} atraso={1.15} minha /><Msg y={124} larg={66} atraso={1.5} /><Msg y={144} larg={56} atraso={1.85} minha />
        <g className="cj-msg" style={{ animationDelay: '3.8s' }}><circle cx="146" cy="40" r="8" fill="#D93A41" /><text x="146" y="44" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">9+</text></g>
      </>}
    </g>
  );
}

/** a telinha do notebook de perto: o zap aberto, as mensagens e as curtidas, e o relógio disparando no canto */
function TelaDoNotebook() {
  return (
    <g>
      <rect x="14" y="14" width="172" height="118" rx="8" fill="#3A3F46" stroke={TINTA} strokeWidth="3" />
      <rect x="22" y="22" width="156" height="102" rx="3" fill="#ECE5DD" />
      <rect x="22" y="22" width="44" height="102" fill="#fff" />
      {[34, 54, 74, 94].map((y, i) => <g key={y}><circle cx="32" cy={y} r="6" fill={i === 0 ? '#25D366' : '#C9CED4'} /><rect x="41" y={y - 3} width="20" height="3" rx="1.5" fill="#C9CED4" /></g>)}
      <rect x="66" y="22" width="112" height="14" fill="#075E54" />
      <g transform="translate(-0 0)">
        <g className="cj-msg" style={{ animationDelay: '1.8s' }}><rect x="72" y="42" width="60" height="12" rx="5" fill="#fff" /></g>
        <g className="cj-msg" style={{ animationDelay: '2.2s' }}><rect x="112" y="58" width="60" height="12" rx="5" fill="#DCF8C6" /></g>
        <g className="cj-msg" style={{ animationDelay: '2.6s' }}><rect x="72" y="74" width="74" height="12" rx="5" fill="#fff" /></g>
        <g className="cj-msg" style={{ animationDelay: '3.0s' }}><rect x="126" y="90" width="46" height="12" rx="5" fill="#DCF8C6" /></g>
        <g className="cj-msg" style={{ animationDelay: '3.4s' }}><rect x="72" y="106" width="52" height="12" rx="5" fill="#fff" /></g>
      </g>
      <path d="M8 132 h184 l8 18 h-200 Z" fill="#5B6068" stroke={TINTA} strokeWidth="3" strokeLinejoin="round" />
      <g transform="translate(160 148)"><Relogio x={0} y={0} rapido /></g>
      <g transform="translate(36 150)"><g className="cj-sobe" style={{ animationDelay: '.3s' }}><circle r="11" fill="#F06A8A" stroke={TINTA} strokeWidth="2" /><path d="M0 5 C-8 -2 -5 -8 0 -3 C5 -8 8 -2 0 5 Z" fill="#fff" /></g></g>
      <g transform="translate(64 150)"><g className="cj-sobe" style={{ animationDelay: '1.1s' }}><Zap /></g></g>
    </g>
  );
}

/**
 * a coruja de costas (a câmera atrás dela; Vitor, 10/12/2026: "troca a camera para as costas dela, para fazer a animacao aparecer a
 * tela dela mais naturalmente"): a tela do notebook à frente dela, virada para nós; ou o celular erguido ao lado da cabeça
 */
export function CorujaDeCostas({ com }: { com?: 'notebook' | 'celular' }) {
  return (
    <g className="cj-costas">
      {com === 'notebook' && (
        <g>
          <rect x="40" y="14" width="120" height="78" rx="6" fill="#3A3F46" stroke={TINTA} strokeWidth="3" />
          <rect x="47" y="21" width="106" height="64" rx="2" fill="#ECE5DD" />
          <rect x="47" y="21" width="106" height="11" fill="#075E54" />
          <rect x="47" y="32" width="28" height="53" fill="#fff" />
          <g className="cj-msg-costas"><rect x="80" y="38" width="40" height="8" rx="3" fill="#fff" /><rect x="106" y="50" width="40" height="8" rx="3" fill="#DCF8C6" /><rect x="80" y="62" width="50" height="8" rx="3" fill="#fff" /></g>
          <path d="M30 92 h140 l8 14 h-156 Z" fill="#5B6068" stroke={TINTA} strokeWidth="3" strokeLinejoin="round" />
        </g>
      )}
      {/* as costas: as orelhas, a cabeça e o corpo, as penas em V e as asas */}
      <path d="M68 84 L74 62 L86 78 Z" fill={VERMELHO_ESCURO} />
      <path d="M132 84 L126 62 L114 78 Z" fill={VERMELHO_ESCURO} />
      <ellipse cx="100" cy="132" rx="46" ry="48" fill={VERMELHO} />
      <path d="M84 116 l8 6 l8 -6 l8 6 l8 -6 M80 134 l10 7 l10 -7 l10 7 l10 -7 M86 152 l7 5 l7 -5 l7 5 l7 -5" stroke={VERMELHO_ESCURO} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Asa d="M56 120 q-12 24 6 46 q8 -20 6 -42 Z" />
      {com === 'celular' ? <>
        <Asa d="M144 118 q20 -8 18 -40 q-16 8 -24 28 Z" />
        <g transform="translate(160 62)">
          <rect x="-16" y="-28" width="32" height="56" rx="6" fill={TINTA} />
          <rect x="-12" y="-22" width="24" height="42" rx="2" fill="#ECE5DD" />
          <rect x="-12" y="-22" width="24" height="7" fill="#075E54" />
          <rect x="-9" y="-11" width="14" height="5" rx="2" fill="#fff" /><rect x="-4" y="-3" width="14" height="5" rx="2" fill="#DCF8C6" /><rect x="-9" y="5" width="12" height="5" rx="2" fill="#fff" />
        </g>
      </> : <Asa d="M144 120 q12 24 -6 46 q-8 -20 -6 -42 Z" />}
    </g>
  );
}

/** o megafone do comunicado, com as ondas saindo */
const Megafone = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <g className="cj-megafone">
      <path d="M-14 -8 L18 -24 L18 24 L-14 8 Z" fill="#fff" stroke={TINTA} strokeWidth="3" strokeLinejoin="round" />
      <ellipse cx="18" cy="0" rx="7" ry="24" fill={VERMELHO} stroke={TINTA} strokeWidth="3" />
      <rect x="-22" y="-9" width="10" height="18" rx="3" fill={VERMELHO} stroke={TINTA} strokeWidth="3" />
      <path d="M-6 8 l-4 16 h8 l3 -13" fill="#5B6068" stroke={TINTA} strokeWidth="2.5" strokeLinejoin="round" />
    </g>
    <g stroke={VERMELHO} strokeWidth="4" fill="none" strokeLinecap="round">
      <path className="cj-onda" d="M34 -14 q8 14 0 28" />
      <path className="cj-onda" style={{ animationDelay: '.25s' }} d="M44 -22 q12 22 0 44" />
    </g>
  </g>
);

/** a folhinha do calendário que vira até o dia 16 de dezembro */
const Folhinha = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-30" y="-30" width="60" height="62" rx="8" fill="#fff" stroke={TINTA} strokeWidth="3" />
    <path d="M-30 -14 v-8 a8 8 0 0 1 8 -8 h44 a8 8 0 0 1 8 8 v8 Z" fill={VERMELHO} stroke={TINTA} strokeWidth="3" strokeLinejoin="round" />
    <path d="M-14 -36 v12 M0 -36 v12 M14 -36 v12" stroke="#5B6068" strokeWidth="4" strokeLinecap="round" />
    <text y="-17" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff">DEZ</text>
    <g className="cj-folha">
      <text y="20" textAnchor="middle" fontSize="28" fontWeight="800" fill={TINTA}>16</text>
    </g>
    <g className="cj-folha-velha"><rect x="-27" y="-11" width="54" height="40" fill="#fff" /><text y="20" textAnchor="middle" fontSize="28" fontWeight="800" fill={PRATA_ESCURA}>15</text></g>
  </g>
);

/** o relógio que anda até a hora de sair: os pontinhos embaixo são os dias (quatro: segunda a quinta; um: a sexta) */
const RelogioDaSaida = ({ x, y, hora, minuto, dias }: { x: number; y: number; hora: number; minuto: number; dias: number }) => {
  const angH = ((hora % 12) + minuto / 60) * 30;
  const angM = minuto * 6;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="24" fill="#fff" stroke={VERMELHO} strokeWidth="4" />
      {[0, 90, 180, 270].map(a => <line key={a} x1="0" y1="-19" x2="0" y2="-16" stroke={TINTA} strokeWidth="2" transform={`rotate(${a})`} />)}
      <line className="cj-ponteiro-ate" style={{ ['--ang' as string]: angH + 'deg' }} x1="0" y1="0" x2="0" y2="-11" stroke={TINTA} strokeWidth="3.5" strokeLinecap="round" />
      <line className="cj-ponteiro-ate" style={{ ['--ang' as string]: (angM + 720) + 'deg' }} x1="0" y1="0" x2="0" y2="-17" stroke={TINTA} strokeWidth="2.5" strokeLinecap="round" />
      <circle r="3" fill={VERMELHO} />
      <g transform={`translate(${-(dias - 1) * 5} 34)`}>{Array.from({ length: dias }, (_, i) => <circle key={i} cx={i * 10} cy="0" r="3.5" fill={VERMELHO} />)}</g>
    </g>
  );
};

/** uma coruja pequena (a mesma, em escala), para as cenas com a equipe */
const Mini = ({ x, y, olhar, comCafe = false, className }: { x: number; y: number; olhar?: Olhar; comCafe?: boolean; className?: string }) => (
  <g transform={`translate(${x} ${y}) scale(.5)`}><g className={className}>
    <Coruja olhar={olhar} /><Asa d={ASA_E} /><Asa d={ASA_D} />
    {comCafe && <Xicara x={150} y={128} />}
  </g></g>
);

/** a máquina de café do escritório */
const Maquina = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-18" y="-40" width="36" height="58" rx="5" fill="#5B6068" stroke={TINTA} strokeWidth="3" />
    <rect x="-12" y="-32" width="24" height="10" rx="2" fill="#CFE6D6" />
    <rect x="-10" y="-14" width="20" height="18" rx="2" fill="#3A3F46" />
    <circle cx="8" cy="-27" r="2" fill="#25D366" />
  </g>
);

/**
 * zoom: a câmera chega perto da coruja (no ponto x, y) até a telinha tomar o quadro (Vitor, 10/12/2026: "faz algo que da zoom no
 * personagem, que mostre a telinha dela")
 */
/** a dúvida: o balãozinho com a interrogação */
export const Duvida = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}><g className="cj-balao">
    <circle r="17" fill="#fff" stroke={TINTA} strokeWidth="3" />
    <circle cx="-15" cy="19" r="4" fill="#fff" stroke={TINTA} strokeWidth="2.5" />
    <path d="M-5 -4 a5.5 5.5 0 1 1 8 5 q-3 1.6 -3 4.5" stroke={VERMELHO} strokeWidth="3.5" fill="none" strokeLinecap="round" /><circle cx="0" cy="10" r="2.2" fill={VERMELHO} />
  </g></g>
);

/** a coruja no notebook, menor, para caber a colega ao lado */
export const NaMesa = ({ x, olhar, digitando = false, className }: { x: number; olhar?: Olhar; digitando?: boolean; className?: string }) => (
  <g transform={`translate(${x} 52) scale(.62)`}><g className={className}><Coruja olhar={olhar} /><Notebook digitando={digitando} /></g></g>
);

/** o retrato do perfil ainda vazio: a silhueta cinza e a borda tracejada girando */
const RetratoVazio = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}><g className="cj-balao">
    <circle r="33" fill="#fff" />
    <circle className="cj-gira" r="37" fill="none" stroke={PRATA_ESCURA} strokeWidth="3" strokeDasharray="9 7" strokeLinecap="round" />
    <circle cy="-8" r="10" fill={PRATA_ESCURA} />
    <path d="M-19 19 q3 -16 19 -16 q16 0 19 16 q-8 8 -19 8 q-11 0 -19 -8 Z" fill={PRATA_ESCURA} />
  </g></g>
);

/** o celular da selfie, de costas para nós (a tela virada para a coruja): a câmera e o flash que dispara */
const CelularDaSelfie = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <g transform="rotate(8)">
      <rect x="-16" y="-28" width="32" height="56" rx="7" fill="#5B6068" stroke={TINTA} strokeWidth="3" />
      <rect x="-11" y="-23" width="15" height="15" rx="4" fill={TINTA} />
      <circle cx="-3.5" cy="-15.5" r="4" fill="#7FB4F0" />
      <circle cx="9" cy="-17" r="2.5" fill="#FFE9A8" />
      <path d="M-3 9 v-8 l6 8 v-8" stroke={PRATA} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <path className="cj-flash-raio" d="M0 -38 v-9 M-20 -32 l-6 -7 M20 -32 l6 -7 M-26 -14 l-9 -2 M26 -14 l9 -2" stroke="#E8A33B" strokeWidth="3.5" strokeLinecap="round" />
  </g>
);

/** o brilhinho de quatro pontas em volta da foto pronta */
const Brilho = ({ x, y, r = 8, atraso = 0 }: { x: number; y: number; r?: number; atraso?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${r / 8})`}><path className="cj-brilho" style={{ ['--espera' as string]: (.6 + atraso) + 's' }} d="M0 -8 Q1 -1 8 0 Q1 1 0 8 Q-1 1 -8 0 Q-1 -1 0 -8 Z" fill="#E8A33B" /></g>
);

/** a foto pronta no círculo do perfil: a própria coruja, sorrindo, recortada na roda */
const FotoDaCoruja = () => (
  <g transform="translate(100 88)"><g className="cj-balao">
    <clipPath id="cj-foto-recorte"><circle r="62" /></clipPath>
    <circle r="62" fill="#CFE3F5" />
    <g clipPath="url(#cj-foto-recorte)">
      <path d="M-70 40 q30 -22 70 -10 q40 -14 70 6 v40 h-140 Z" fill="#A9D3B5" />
      <g transform="translate(-100 -76) scale(1)"><Coruja olhar="feliz" /></g>
    </g>
    <circle r="62" fill="none" stroke={TINTA} strokeWidth="8" /><circle r="62" fill="none" stroke="#fff" strokeWidth="4" />
  </g></g>
);

/** o lacinho da corujinha (o banheiro feminino) */
const Laco = () => (
  <g transform="translate(100 38)" fill="#F06A8A" stroke={TINTA} strokeWidth="3" strokeLinejoin="round">
    <path d="M0 0 L-20 -12 Q-25 0 -20 12 Z" /><path d="M0 0 L20 -12 Q25 0 20 12 Z" /><circle r="6" />
  </g>
);

/** a corujinha de lacinho, menor, ao lado da porta */
const NaPorta = ({ olhar, className, children }: { olhar?: Olhar; className?: string; children?: ReactNode }) => (
  <g transform="translate(-34 46) scale(.72)"><g className={className}>
    <Coruja olhar={olhar} /><Laco />{children ?? <><Asa d={ASA_E} /><Asa d={ASA_D} /></>}
  </g></g>
);

/** a faixa amarela e preta, que estica de um lado ao outro da porta */
const Faixa = ({ y, ang, espera }: { y: number; ang: number; espera: number }) => (
  <g transform={`translate(0 ${y}) rotate(${ang})`}><g className="cj-faixa" style={{ ['--espera' as string]: espera + 's' }}>
    <rect x="-56" y="-8" width="112" height="16" fill="#F5C518" stroke={TINTA} strokeWidth="2.5" />
    <path d="M-52 8 l10 -16 h9 l-10 16 Z M-32 8 l10 -16 h9 l-10 16 Z M-12 8 l10 -16 h9 l-10 16 Z M8 8 l10 -16 h9 l-10 16 Z M28 8 l10 -16 h9 l-10 16 Z" fill={TINTA} />
  </g></g>
);

/** a porta do banheiro feminino; interditada, com as faixas e a plaquinha (já = tudo no lugar, sem esperar) */
const PortaDoBanheiro = ({ interditada = false, ja = false }: { interditada?: boolean; ja?: boolean }) => (
  <g transform="translate(150 14)">
    <rect x="-46" y="-6" width="92" height="154" rx="5" fill="#5B6068" stroke={TINTA} strokeWidth="3" />
    <rect x="-38" y="2" width="76" height="146" fill="#F3DCC0" stroke={TINTA} strokeWidth="2.5" />
    <circle cx="-28" cy="92" r="4.5" fill="#E8A33B" stroke={TINTA} strokeWidth="2" />
    <circle cy="32" r="23" fill="#D6527B" stroke={TINTA} strokeWidth="3" />
    <g fill="#fff">
      <circle cy="19" r="4.5" /><path d="M-3 25 h6 l7 17 h-20 Z" strokeLinejoin="round" />
      <path d="M-3.5 41 v8 M3.5 41 v8" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    </g>
    {interditada && <>
      <Faixa y={100} ang={-22} espera={ja ? 0 : .3} /><Faixa y={100} ang={22} espera={ja ? 0 : .6} />
      <g transform="translate(0 100)"><g className={ja ? undefined : 'cj-placa'}>
        <rect x="-48" y="-14" width="96" height="28" rx="5" fill="#D93A41" stroke={TINTA} strokeWidth="3" />
        <text y="5" textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff" textLength="84" lengthAdjust="spacingAndGlyphs">INTERDITADO</text>
      </g></g>
    </>}
  </g>
);

/** o bebedouro em limpeza: o galão, a espuma subindo */
const Bebedouro = () => (
  <g transform="translate(152 20)" stroke={TINTA} strokeWidth="3" strokeLinejoin="round">
    <path d="M-20 50 v-34 q0 -10 10 -12 v-8 h20 v8 q10 2 10 12 v34 Z" fill="#9FD0F2" /><path d="M-19 26 h38" stroke="#fff" strokeWidth="2.5" />
    <rect x="-30" y="50" width="60" height="90" rx="6" fill="#fff" /><rect x="-20" y="64" width="40" height="28" rx="3" fill="#5B6068" />
    <path d="M-10 64 v8 M10 64 v8" stroke="#7FB4F0" strokeWidth="6" />
    {[[-30, 70, 0], [-14, 100, .5], [20, 86, 1], [30, 116, 1.4]].map(([x, y, t]) => (
      <g key={t} transform={`translate(${x} ${y})`}><circle className="cj-sobe" style={{ animationDelay: t + 's' }} r="7" fill="#E8F4FD" strokeWidth="2" /></g>
    ))}
  </g>
);

/** a torneira: o registro gira, fecha e a água para */
const Torneira = () => (
  <g transform="translate(148 62)" stroke={TINTA} strokeWidth="3" strokeLinejoin="round">
    <path className="cj-agua" d="M-31 28 h14 v68 q-7 6 -14 0 Z" fill="#7FB4F0" />
    <path d="M44 -8 h-52 q-26 0 -26 26 v10 h20 v-8 q0 -6 6 -6 h52 Z" fill={PRATA} />
    <rect x="44" y="-16" width="10" height="38" rx="3" fill={PRATA_ESCURA} />
    <rect x="-6" y="-28" width="12" height="20" fill={PRATA_ESCURA} /><g transform="translate(0 -28)"><path className="cj-registro" d="M-24 -5 h48 v10 h-48 Z" fill="#D93A41" /></g>
  </g>
);

/** a folhinha da segunda-feira */
const Segunda = () => (
  <g transform="translate(150 88) scale(1.25)"><g className="cj-balao">
    <rect x="-30" y="-30" width="60" height="62" rx="8" fill="#fff" stroke={TINTA} strokeWidth="3" />
    <path d="M-30 -10 v-12 a8 8 0 0 1 8 -8 h44 a8 8 0 0 1 8 8 v12 Z" fill={VERMELHO} stroke={TINTA} strokeWidth="3" strokeLinejoin="round" />
    <text y="-15" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">SEG</text>
    <text y="20" textAnchor="middle" fontSize="28" fontWeight="800" fill={TINTA}>14</text>
  </g></g>
);

/** o cone com a luzinha de aviso piscando */
const Cone = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} stroke={TINTA} strokeWidth="2.5" strokeLinejoin="round">
    <path d="M-6 -34 h12 l9 34 h-30 Z" fill="#F08A24" /><path d="M-9 -20 h18 l3 10 h-24 Z" fill="#fff" />
    <rect x="-20" y="-2" width="40" height="7" rx="2" fill="#F08A24" />
    <circle className="cj-luz" cy="-39" r="5" fill="#FFD84D" />
  </g>
);

/** o susto: o balãozinho com a exclamação */
const Susto = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}><g className="cj-susto">
    <circle r="17" fill="#fff" stroke={TINTA} strokeWidth="3" />
    <path d="M0 -9 v10" stroke="#D93A41" strokeWidth="4.5" strokeLinecap="round" /><circle cy="9" r="2.6" fill="#D93A41" />
  </g></g>
);

/** os avisos que contam uma historinha (as atualizações têm o passo a passo, ApresentacaoDoChama.tsx) */
export type HistoriaDaCoruja = Exclude<tarefas.ModeloDeAviso, tarefas.AtualizacaoDoNads> | 'foto';

interface Cena { desenho: ReactNode; zoom?: { x: number; y: number; tela: ReactNode }; tempo?: number }

/** as historinhas: três cenas cada (começo, meio e fim), sem texto: o desenho conta; o fim é a regra com o ✓ */
const HISTORIAS: Record<HistoriaDaCoruja, Cena[]> = {
  // a coruja trabalhando; o celular vibra e ela larga o trabalho; o celular no silencioso, longe, e o ✓
  celular: [
    { desenho: <><Coruja /><Notebook /></> },
    { desenho: <><Coruja olhar="lado" /><Notebook digitando={false} /><Celular x={176} y={112} vibra /></> },
    { desenho: <CorujaDeCostas com="celular" />, zoom: { x: 160, y: 62, tela: <TelaDoCelular /> }, tempo: 3800 },
    { desenho: <><Coruja olhar="feliz" /><Notebook /><Celular x={180} y={60} mudo /><Selo x={38} y={50} /></> },
  ],
  // trabalhando; as mensagens do zap e as curtidas sobem, o relógio dispara; o zap riscado e o ✓
  redes: [
    { desenho: <><Coruja /><Notebook /></> },
    { desenho: <><Coruja olhar="cima" /><Notebook digitando={false} /><Bolhas /></> },
    { desenho: <CorujaDeCostas com="notebook" />, zoom: { x: 100, y: 53, tela: <TelaDoNotebook /> }, tempo: 3800 },
    { desenho: <><Coruja olhar="feliz" /><Notebook /><g transform="translate(172 44)"><Zap riscado /></g><Selo x={34} y={50} /></> },
  ],
  // o café; o relógio dos 10 minutos girando; xícara vazia, de volta ao notebook, ✓
  cafe: [
    { desenho: <><Coruja olhar="feliz" /><Asa d={ASA_D} /><Asa d="M52 100 q-12 10 -6 28 q14 -6 18 -20 Z" /><g className="cj-gole"><Xicara x={36} y={122} /></g></> },
    { desenho: <><Coruja olhar="lado" /><Asa d={ASA_E} /><Asa d={ASA_D} /><Xicara x={36} y={122} /><Relogio x={170} y={50} rapido minutos={10} /></> },
    { desenho: <><Coruja /><Notebook /><Xicara x={180} y={140} vazia /><Selo x={38} y={50} /></> },
  ],
  // a dupla no café; chegam mais duas e o ✗ aparece; a dupla no café e as outras trabalhando, ✓
  cafe2: [
    { desenho: <><Maquina x={174} y={120} /><Mini x={20} y={70} olhar="feliz" comCafe /><Mini x={78} y={70} olhar="feliz" comCafe /></> },
    { desenho: <><Maquina x={174} y={120} /><Mini x={20} y={70} olhar="lado" comCafe /><Mini x={78} y={70} olhar="lado" comCafe />
      <Mini x={-40} y={92} className="cj-chega" /><Mini x={-10} y={100} className="cj-chega cj-chega-2" /><Selo x={100} y={40} ok={false} /></> },
    { desenho: <><Maquina x={174} y={120} /><Mini x={70} y={70} olhar="feliz" comCafe /><Mini x={118} y={70} olhar="feliz" comCafe />
      <g transform="translate(-6 78) scale(.42)"><Coruja /><Notebook /></g><Selo x={36} y={40} /></> },
  ],
  // o comunicado do horário: a coruja anuncia no megafone; a folhinha vira para o dia 16; os dois relógios andam até a saída
  // (18:00 de segunda a quinta, 17:30 na sexta) e o ✓
  horario: [
    // mais clean (Vitor, 10/12/2026: "nao precisa aglobar esse tanto de coisa"): uma ideia por cena
    { desenho: <><Coruja olhar="feliz" /><Asa d={ASA_E} /><Asa d="M148 100 q18 -6 20 -26 q-16 2 -26 14 Z" /><Megafone x={150} y={72} /></> },
    { desenho: <g transform="translate(100 92) scale(1.5)"><Folhinha x={0} y={0} /></g> },
    { desenho: <><RelogioDaSaida x={62} y={78} hora={18} minuto={0} dias={4} /><RelogioDaSaida x={138} y={78} hora={17} minuto={30} dias={1} /></>, tempo: 3000 },
  ],
  // o banheiro feminino interditado (Vitor, 11/12/2026: "faz uma animacao de banheiro interditado da corujinha, um aviso, banheiro
  // feminino"): ela chega apertada na porta; as faixas e a placa fecham a porta e ela leva um susto; o cone piscando e o ✗
  // (Vitor, 11/12/2026: "o bebedouro esta na limpeza, desligando a agua, deixando o banheiro sem funcionar… segunda feira ta tudo certo")
  banheiro: [
    { desenho: <><Bebedouro /><NaPorta olhar="lado"><Asa d={ASA_E} /><g className="cj-megafone"><Asa d="M146 104 q26 -2 34 -30 q-22 2 -36 18 Z" /><path d="M166 66 h24 v16 h-24 Z" fill="#F5C518" stroke={TINTA} strokeWidth="3" /></g></NaPorta></>, tempo: 2800 },
    { desenho: <><Torneira /><NaPorta olhar="lado" /></>, tempo: 2800 },
    { desenho: <><PortaDoBanheiro /><NaPorta olhar="lado" className="cj-apertada"><Asa d="M54 112 q-8 24 34 32 q4 -12 -20 -32 Z" /><Asa d="M146 112 q8 24 -34 32 q-4 -12 20 -32 Z" />
      <path className="cj-pisca-rapido" d="M34 60 l-10 -6 M30 78 h-12 M166 60 l10 -6 M170 78 h12" stroke={TINTA} strokeWidth="4" strokeLinecap="round" /></NaPorta></>, tempo: 2600 },
    { desenho: <><PortaDoBanheiro interditada /><NaPorta olhar="cima" className="cj-pulo"><Asa d="M54 104 q-26 -10 -26 -40 q22 8 32 26 Z" /><Asa d="M146 104 q26 -10 26 -40 q-22 8 -32 26 Z" /></NaPorta><Susto x={38} y={24} /></>, tempo: 3000 },
    { desenho: <><PortaDoBanheiro interditada ja /><NaPorta /><Cone x={94} y={156} /><Selo x={38} y={34} ok={false} /></>, tempo: 3200 },
    { desenho: <><NaPorta olhar="feliz" /><Segunda /><Selo x={186} y={40} /></> },
  ],
  // o lembrete da foto de perfil (Vitor, 11/12/2026: "faz animacao da coruja para foto de perfil"): ela vê o retrato vazio; faz a
  // selfie e o flash dispara; a foto aparece na roda do perfil, com o ✓
  foto: [
    { desenho: <><g transform="translate(-28 0)"><Coruja olhar="lado" /><Asa d={ASA_E} /><Asa d={ASA_D} /></g><RetratoVazio x={164} y={102} /><Duvida x={150} y={34} /></> },
    { desenho: <><Coruja olhar="feliz" /><Asa d={ASA_E} /><Asa d="M146 104 q22 -4 24 -32 q-20 4 -30 20 Z" /><CelularDaSelfie x={174} y={56} /><rect className="cj-flash" x="-60" y="-12" width="320" height="196" rx="14" fill="#fff" /></>, tempo: 2700 },
    { desenho: <><FotoDaCoruja /><Brilho x={22} y={44} r={10} /><Brilho x={182} y={34} r={12} atraso={.3} /><Brilho x={16} y={120} r={7} atraso={.6} /><Brilho x={188} y={96} r={7} atraso={.9} /><Selo x={150} y={138} /></> },
  ],
  // dormindo com o despertador tocando; avisa pelo celular que vai atrasar; no horário, ✓
  atraso: [
    { desenho: <><Coruja olhar="fechados" /><Asa d={ASA_E} /><Asa d={ASA_D} /><Zzz /><Despertador x={36} y={130} /></> },
    { desenho: <CorujaDeCostas com="celular" />, zoom: { x: 160, y: 62, tela: <TelaDoCelular enviando /> }, tempo: 3800 },
    { desenho: <><Coruja olhar="feliz" /><Asa d={ASA_E} /><Asa d={ASA_D} /><Relogio x={170} y={50} minutos={0} /><Selo x={38} y={50} /></> },
  ],
};

// 0,7 s mais rápido de uma cena para outra (Vitor, 10/12/2026)
const TEMPO_DA_CENA = 2100;

/** a historinha da corujinha do aviso pronto, por cima do popup */
export function CorujaDoAviso({ modelo }: { modelo: HistoriaDaCoruja }) {
  const cenas = HISTORIAS[modelo];
  const parado = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [cena, setCena] = useState(parado ? cenas.length - 1 : 0);
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (cena >= cenas.length - 1) return;
    const t = window.setTimeout(() => setCena(c => c + 1), cenas[cena].tempo || TEMPO_DA_CENA);
    return () => window.clearTimeout(t);
  }, [cena, cenas, rodada]);
  const atual = cenas[cena];
  return (
    <div className={'coruja-aviso cena-' + modelo}>
      <svg key={rodada + '-' + cena} className="cj-quadro" aria-hidden="true" viewBox="0 0 200 176" width="200" height="176">{atual.zoom ? <>
        <g className="cj-zoom" style={{ transformOrigin: atual.zoom.x + 'px ' + atual.zoom.y + 'px' }}>{atual.desenho}</g>
        <g className="cj-tela">{atual.zoom.tela}</g>
      </> : atual.desenho}</svg>
      <div className="cj-pontos">
        {cenas.map((_, i) => <span key={i} className={i === cena ? 'on' : i < cena ? 'foi' : ''} />)}
      </div>
    </div>
  );
}
