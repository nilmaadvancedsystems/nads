// As corujinhas do nads conversando pelo Nadszap, na tela vazia da janela (21/12/2026, o dono: "monta a corujinha fazendo uma
// animação em loop mexendo no nadszap", depois "deixa a corujinha sem fundo e deixa uma animação mais engraçada com duas corujas
// se interagindo pelo nadszap"; tentou-se um jegue, uma capivara e uma arara no lugar de uma delas, e o dono voltou às duas, com
// "coloca uma coruja azul… várias corujinhas de cores diferentes representando os clientes": a do cliente troca de cor a cada
// rodada, azul, verde, roxa e laranja; a da equipe fica no vermelho do nads).
// Em loop, sem texto: a da esquerda (o cliente) digita e manda um "?"; o balão voa até a da direita (a equipe), que leva um susto
// com o "1", digita e devolve um ✓; a do cliente pula feliz e solta coraçõezinhos.
import { Coruja } from '../inicio/partes/CorujaDoAviso';

const VERMELHO = '#B0262D';
const VERMELHO_ESCURO = '#7E1B20';

/** o celular com o Nadszap aberto (a faixa vermelha com o N), na mão direita da coruja */
const Celular = () => (
  <g className="cjz-cel" transform="rotate(-10 152 112)">
    <rect x="136" y="86" width="32" height="50" rx="6" fill="#2B2B2F" />
    <rect x="139" y="91" width="26" height="40" rx="3" fill="#F4F1EC" />
    <rect x="139" y="91" width="26" height="9" rx="3" fill={VERMELHO} />
    <path d="M143 93 v5 l1.4 1.4 v-3.6 l3.6 3.6 v-5 l-1.4 -1.4 v3.6 Z" fill="#fff" />
    <rect x="143" y="104" width="14" height="4" rx="2" fill="#D9D4CC" />
    <rect x="148" y="111" width="13" height="4" rx="2" fill="#F7D6D8" />
    <rect x="143" y="118" width="11" height="4" rx="2" fill="#D9D4CC" />
  </g>
);

/** uma coruja com o celular: os olhos de sempre (olhando a outra) e os felizes por cima, que o CSS alterna. 21/12/2026 ("a asa
 * tampava a tela"): a asa fica atrás do celular e só a pontinha encosta embaixo da tela para digitar */
function CorujaComCelular({ lado }: { lado: 'e' | 'd' }) {
  return (
    <g className={'cjz-corpo cjz-pula-' + lado}>
      <g className={'cjz-olhar cjz-olhar-' + lado}><Coruja olhar="lado" /></g>
      <g className={'cjz-feliz cjz-feliz-' + lado}><Coruja olhar="feliz" /></g>
      <path d="M52 96 q-16 26 4 50 q10 -22 8 -46 Z" fill={VERMELHO_ESCURO} />
      <path d="M140 104 q24 4 26 30 q-16 -2 -26 -16 Z" fill={VERMELHO_ESCURO} />
      <Celular />
      <ellipse className={'cjz-dedo cjz-dedo-' + lado} cx="150" cy="138" rx="7" ry="5" fill={VERMELHO_ESCURO} />
    </g>
  );
}

export function CorujaNoNadszap() {
  return (
    <div className="coruja-aviso cjz" aria-hidden="true">
      <svg viewBox="0 0 300 150" width="300" height="150">
        {/* a do cliente, à esquerda, e a da equipe, à direita (a mesma, espelhada, olhando uma para a outra) */}
        <g className="cjz-cliente" transform="translate(-2 14) scale(.72)"><CorujaComCelular lado="e" /></g>
        <g transform="translate(302 14) scale(-.72 .72)"><CorujaComCelular lado="d" /></g>

        {/* o "?" do cliente voa por cima até o celular da equipe */}
        <g className="cjz-voo cjz-voo-ida">
          <rect x="104" y="56" width="24" height="18" rx="7" fill="#fff" stroke="#D9D4CC" strokeWidth="1.5" />
          <path d="M108 72 l-4 6 l9 -4 Z" fill="#fff" />
          <text x="116" y="70" textAnchor="middle" fontSize="14" fontWeight="800" fill={VERMELHO}>?</text>
        </g>
        {/* o "1" de mensagem nova no celular da equipe */}
        <g className="cjz-novo">
          <circle cx="204" cy="78" r="7" fill="#E84852" stroke="#fff" strokeWidth="2" />
          <text x="204" y="81.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">1</text>
        </g>
        {/* o susto */}
        <g className="cjz-susto" stroke={VERMELHO} strokeWidth="2.5" strokeLinecap="round">
          <path d="M226 6 v9" /><path d="M244 12 l-5 7" /><path d="M208 12 l5 7" />
        </g>
        {/* a equipe digitando… */}
        <g className="cjz-digitando">
          <rect x="166" y="44" width="28" height="14" rx="7" fill="#F7D6D8" />
          <circle cx="173" cy="51" r="2" fill={VERMELHO} /><circle cx="180" cy="51" r="2" fill={VERMELHO} /><circle cx="187" cy="51" r="2" fill={VERMELHO} />
        </g>
        {/* o ✓ da equipe volta para o cliente */}
        <g className="cjz-voo cjz-voo-volta">
          <rect x="172" y="56" width="24" height="18" rx="7" fill={VERMELHO} />
          <path d="M192 72 l4 6 l-9 -4 Z" fill={VERMELHO} />
          <path d="M178 65 l4 4 l8 -8" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {/* os coraçõezinhos do cliente feliz */}
        <g className="cjz-coracoes" fill="#E84852" transform="translate(4 -28)">
          <path className="cjz-cor cjz-cor-1" d="M60 30 c-3 -5 -10 -2 -8 3 c1 3 8 8 8 8 c0 0 7 -5 8 -8 c2 -5 -5 -8 -8 -3 Z" />
          <path className="cjz-cor cjz-cor-2" d="M88 22 c-2 -4 -8 -1.5 -6.5 2.5 c1 2.5 6.5 6.5 6.5 6.5 c0 0 5.5 -4 6.5 -6.5 c1.5 -4 -4.5 -6.5 -6.5 -2.5 Z" />
          <path className="cjz-cor cjz-cor-3" d="M36 20 c-2 -3.5 -7 -1.5 -5.5 2 c.8 2 5.5 5.5 5.5 5.5 c0 0 4.7 -3.5 5.5 -5.5 c1.5 -3.5 -3.5 -5.5 -5.5 -2 Z" />
        </g>
      </svg>
    </div>
  );
}
