/* global document, window, IntersectionObserver */
// Nilma Contabilidade, versão "Vinho sem cabeçalho". O HTML parado já é o estado final: aqui só se acrescenta movimento.
// Cada parte tem UM gesto com significado; o resto é discreto.
//   abertura         o texto, o aparelho, o leque abre, o N se desenha e a guia é paga; depois as peças flutuam
//   pílula           chega, chama de vez em quando (o ícone acena como telefone tocando) e vai embora descendo
//   botões           sobem um pouco sob o mouse, o ícone acena, e cedem ao apertar
//   números          o contador gira e fecha no número: cada algarismo dá uma volta e para onde estava; a forma dá um pulso
//   departamentos    cada miniatura faz o serviço do departamento, uma depois da outra: barras, visto, crachás, assinatura
//   Área do Cliente  a maquete passeia pelas partes, na ordem da lista; nas guias, o DAS é carimbado "Pago"
//   o escritório     o caminho da rodoviária se desenha no mapa, o pino cai e os pontos aparecem; a frase e o parágrafo acendem na rolagem
//   com quem         cada cartão conta a sua cena, uma por vez: a loja abre, a guia é conferida, o sol nasce, a pasta muda de mão
//   como começar     o caminho se desenha com a rolagem e cada círculo acende quando o traço chega nele; no fim, o botão chama
//   dúvidas          a resposta abre macio e leva junto o que está embaixo; nos balões, um pergunta e o outro digita e responde
//   contato          as mensagens chegam uma a uma; o pino pousa no endereço; a semana acende dia por dia
//   quer trabalhar   o currículo é anexado: a folha chega e o clipe se desenha no selo
//   rodapé           parado
// Em movimento só transform, opacity e o traço do SVG. Nada gira nem pulsa sem parar, e nada espera invisível pela rolagem.
import { animate, createDrawable, createTimeline, cubicBezier, onScroll, spring, stagger, utils } from './lib/anime.esm.min.js';

const raiz = document.documentElement;
const um = (seletor, base = document) => base.querySelector(seletor);
const todos = (seletor, base = document) => Array.from(base.querySelectorAll(seletor));

// ---- o jeito de a Nilma se mexer (um lugar só; nenhum valor destes se repete à mão no resto do arquivo)
const ASSENTAR = cubicBezier(0.36, 0, 0.16, 1); // chega e assenta: metade do caminho a 32% do tempo, 80% na metade
const SAIR = 'in(2)';                           // vai embora: sempre mais curto que a chegada
const TRACO = 'inOut(2)';                       // traço que se desenha, contador, pulso, vai e volta
// a mola guarda a animação dela: uma nova por animação (por isso são funções). Nunca em viagem longa.
const firme = () => spring({ bounce: 0.18, duration: 640 }); // encaixe curto: passa 1% e assenta
const viva = () => spring({ bounce: 0.32, duration: 520 });  // selo, visto e soltar do dedo: um quique só
const T = { toque: 120, sai: 260, curto: 450, assenta: 900, grande: 1200, traco: 1100, conta: 1200 }; // ms, por tipo de gesto
const PASSO = 140;   // entre peças irmãs (cartões)
const MIUDO = 80;    // entre miúdos da mesma peça (os anéis do pino, os dias da semana)
const ATO = 350;     // entre um ato e o seguinte (miniaturas, círculos, cenas vizinhas)
const D = { texto: 12, peca: 24, grande: 48 };  // px de deslocamento, sempre de baixo para cima
const APAGADO = 0.4; // a menor opacidade de um texto à espera
const MEIA_LUZ = 0.75; // o texto dos três passos à espera, sobre o carmim: mais baixo, mas sem cara de desligado
const MENOR = 0.92;  // a menor escala de uma entrada (apertar é 0.96)
const PULSO = [1, 1.04, 1];   // "aconteceu": 500 ms, TRACO
const ACENO = [               // o ícone do WhatsApp acena: 700 ms; transform-origin 50% 85%
  { to: -14, duration: 140, ease: 'out(2)' }, { to: 10, duration: 180, ease: 'inOut(2)' },
  { to: -5, duration: 160, ease: 'inOut(2)' }, { to: 0, duration: 220, ease: 'out(2)' }];
const VER = 'bottom-=28% top';          // dispara com o topo da peça a 72% da altura da janela
const VER_MIUDO = 'bottom-=20% center'; // desenho pequeno: o centro dele a 80% da altura
const PASSOU = 0.15; // ao disparar, se o pé da peça já está acima de 15% da janela, ela fica pronta sem tocar
const COLA = 0.6;    // sync de tudo o que acompanha a rolagem

const semMovimento = raiz.classList.contains('parado') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const largo = window.matchMedia('(min-width: 900px)').matches;

/** Tira o que a animação deixou no elemento: ele volta a valer só pelo CSS, que é o estado final. */
function soltar(elementos) {
  for (const el of elementos) {
    if (!el) continue;
    for (const p of ['opacity', 'transform']) el.style.removeProperty(p);
    if (!el.getAttribute('style')) el.removeAttribute('style');
  }
}

/** Põe tudo no ponto de partida, inclusive o que só entra mais tarde: a linha do tempo vai ao fim e volta, sem avisar ninguém. */
function preparar(tl) {
  tl.seek(tl.duration, true);
  tl.seek(0, true);
  return tl;
}

/** Toca a linha do tempo e garante o fim dela (aba em segundo plano, por exemplo); no fim, solta os elementos. */
function tocar(tl, elementos, aoFim) {
  let feito = false;
  const fim = () => {
    if (feito) return;
    feito = true;
    soltar(elementos);
    if (aoFim) aoFim();
  };
  tl.onComplete = fim;
  tl.play();
  window.setTimeout(() => {
    if (!tl.completed) tl.complete();
    fim();
  }, tl.duration + 900);
}

/** O que ainda não tocou. Imprimir, chegar pelo teclado ou parar em cima completa na hora. */
const pendentes = new Map();
const completarTudo = () => { for (const terminar of Array.from(pendentes.keys())) terminar(); };
/* Um ouvinte só, no documento: um SVG que escuta o foco passaria a receber o foco no Tab. */
document.addEventListener('focusin', evento => {
  for (const [terminar, alvo] of Array.from(pendentes)) if (alvo.contains(evento.target)) terminar();
});
/* O alvo de quem só o papel completa (o contador no meio da volta, o passeio da Área do Cliente): não contém ninguém, então o
   teclado nunca o termina. */
const SO_NO_PAPEL = document.createElement('i');

/** A linha do gatilho, para o observador da própria tela: 'bottom-=28% top' é o topo da peça a 72% da altura da janela; com
    'center', é metade da peça acima da linha. */
function linhaDoOlheiro(enter) {
  const lido = /^bottom-=(\d+)% (top|center)$/.exec(enter);
  return { rootMargin: `0px 0px -${lido ? lido[1] : 28}% 0px`, threshold: lido && lido[2] === 'center' ? 0.5 : 0 };
}

/** Chama "agir" uma única vez, quando o alvo entra na tela (mesmo que a pessoa pule para baixo dele). Quem passa depressa
    demais encontra a peça pronta. Se a rolagem não avisar, o observador da própria tela (que enxerga a mesma linha do
    gatilho) toca a cena logo depois. "pronta" leva direto ao estado final. */
function quandoEntrar(alvo, enter, agir, pronta) {
  let feito = false;
  let espera = 0;
  let rolagem = null;
  const uma = fazer => () => {
    if (feito) return;
    feito = true;
    window.clearTimeout(espera);
    if (rolagem) rolagem.revert();
    olheiro.disconnect();
    pendentes.delete(terminar);
    fazer();
  };
  const entrar = uma(() => {
    if (alvo.getBoundingClientRect().bottom < window.innerHeight * PASSOU) pronta();
    else agir();
  });
  const terminar = uma(pronta);
  const linha = linhaDoOlheiro(enter);
  const olheiro = new IntersectionObserver(vistos => {
    window.clearTimeout(espera);
    if (vistos.some(v => v.isIntersecting && v.intersectionRatio >= linha.threshold)) espera = window.setTimeout(entrar, 300);
  }, linha);
  pendentes.set(terminar, alvo);
  rolagem = onScroll({ target: alvo, enter, leave: -100000, onEnter: entrar });
  olheiro.observe(alvo);
}

/** Uma cena por vez numa mesma seção. `const fila = emFila();` devolve quem põe a cena na vez: ela começa quando a anterior
    deu a deixa (os ms que "montar" devolve em `deixa`). */
function emFila() {
  let livre = 0;
  return (tocarCena, deixa = 0) => {
    const agora = window.performance.now();
    const inicio = Math.max(agora, livre);
    livre = inicio + deixa;
    window.setTimeout(tocarCena, inicio - agora);
  };
}

/** Prepara uma cena e a toca quando o alvo entra. Arma só o que está inteiro abaixo da dobra quando o script chega: o que já
    aparece, nem que seja uma fatia, fica pronto e não anima (a pose de espera nunca "pula" na frente da pessoa).
    "montar" devolve { tl, elementos, aoFim, deixa }. Com "fila" (de emFila), a cena espera a vez dela na seção. */
function cena(seletor, montar, enter = VER, fila = null) {
  const alvo = um(seletor);
  if (!alvo || alvo.getBoundingClientRect().top < window.innerHeight) return;
  const { tl, elementos, aoFim, deixa = 0 } = montar(alvo);
  preparar(tl);
  const agir = () => tocar(tl, elementos, aoFim);
  const pronta = () => {
    tl.complete();
    soltar(elementos);
    if (aoFim) aoFim();
  };
  if (!fila) {
    quandoEntrar(alvo, enter, agir, pronta);
    return;
  }
  // na fila, a cena continua pendente enquanto espera a vez: imprimir ou chegar pelo teclado ainda a completa
  quandoEntrar(alvo, enter, () => {
    let feito = false;
    const uma = fazer => () => {
      if (feito) return;
      feito = true;
      pendentes.delete(terminar);
      fazer();
    };
    const terminar = uma(pronta);
    pendentes.set(terminar, alvo);
    fila(uma(agir), deixa);
  }, pronta);
}

const linhaDoTempo = () => createTimeline({ autoplay: false, defaults: { duration: T.assenta, ease: ASSENTAR } });

/** Acompanha a rolagem enquanto o alvo está na tela. */
const rolando = (target, sync = COLA, enter = 'bottom top', leave = 'top bottom') => onScroll({ target, enter, leave, sync });

/** As duas metades do N chegam pela diagonal e encaixam, a vermelha primeiro. A distância é em unidades do desenho do N
    (720 de largura): 120 dá uns 40 px no notebook. É só da abertura: no medalhão o N já está fechado. */
function encaixarN(tl, base, quando) {
  const distancia = 120;
  tl.add(todos('.n-verm', base), { opacity: { from: 0, to: 1, duration: 240, ease: 'linear' }, x: [-distancia, 0], y: [-distancia, 0], duration: 800 }, quando)
    .add(todos('.n-prat', base), { opacity: { from: 0, to: 1, duration: 240, ease: 'linear' }, x: [distancia, 0], y: [distancia, 0], duration: 800 }, quando + 180);
  return todos('.n-metade', base);
}

/** A guia é paga, na ordem em que a coisa acontece de verdade: o palco dá um pulso (chama o olho), o selo "A vencer" sai,
    "Pago" é carimbado (e o visto se desenha, onde houver), e só então o total e o aviso mudam. O texto novo só entra quando
    o velho acabou de sair: os dois nunca aparecem um por cima do outro. A caixa está em "antes". */
function pagar(caixa, palco = null) {
  const selosDe = todos('.m-troca > .m-selo.de', caixa);
  const selosPara = todos('.m-troca > .m-selo.para', caixa);
  const textosDe = todos('.m-troca > .de:not(.m-selo)', caixa);
  const textosPara = todos('.m-troca > .para:not(.m-selo)', caixa);
  const vistos = todos('.visto-traco', caixa);
  const de = [...selosDe, ...textosDe];
  caixa.classList.remove('antes');
  for (const el of de) el.style.visibility = 'visible';
  const tl = createTimeline({ autoplay: false });
  if (palco) tl.add(palco, { scale: PULSO, duration: 500, ease: TRACO }, 0);
  tl.add(selosDe, { opacity: [1, 0], y: ['0%', '-40%'], duration: 200, ease: SAIR }, 120)
    .add(selosPara, { opacity: { from: 0, to: 1, duration: 160, ease: 'linear' }, scale: [MENOR, 1], ease: viva() }, 260);
  if (vistos.length) tl.add(createDrawable(vistos), { draw: ['0 0', '0 1'], duration: 380, ease: TRACO }, 400);
  tl.add(textosDe, { opacity: [1, 0], y: ['0%', '-40%'], duration: 200, ease: SAIR }, 700)
    .add(textosPara, { opacity: { from: 0, to: 1, duration: 200, ease: 'linear' }, y: ['40%', '0%'], duration: 400, ease: ASSENTAR }, 900);
  preparar(tl);
  tocar(tl, [palco, ...de, ...selosPara, ...textosPara], () => {
    for (const el of de) {
      el.style.removeProperty('visibility');
      if (!el.getAttribute('style')) el.removeAttribute('style');
    }
  });
}

/** O ícone acena, como telefone tocando. Um aceno por vez em cada ícone. */
const acenos = new WeakMap();
function acenar(icone) {
  const anterior = acenos.get(icone);
  if (anterior && !anterior.completed) return;
  acenos.set(icone, animate(icone, { rotate: ACENO }));
}

// ------------------------------------------------------------------ abertura

/* Quem está entrando em cena não responde ao mouse nem ao dedo (um dono só para cada transform), e quem já mexeu num botão
   não precisa de aceno para achá-lo. */
const entrando = new WeakSet();
let mexeuEmBotao = false;

/* O leque (só desta parte; a régua da casa está no começo do arquivo). */
const VEZ = PASSO;   // ms entre uma peça do leque e a seguinte: são peças irmãs (o PASSO da régua)
const FECHA = 0.4;   // o leque espera fechado: cada cartão e cada lâmina parte com 40% a menos da inclinação que o CSS lhe dá
const SURGE = 240;   // ms para uma peça do leque aparecer: ela já é ela mesma antes de andar um quarto do caminho
const CHEGA = { opacity: { from: 0, to: 1, duration: SURGE, ease: 'linear' } };
const NA_HORA = 900; // ms desde que a página abriu: a hora em que o relógio do <head> mostraria o texto sozinho, sem o script
const ADIANTA = 500; // o máximo que uma entrada atrasada se adianta: o leque, que parte aos 800 ms, passa sempre inteiro

/** Uma folha do leque (cartão ou lâmina) espera mais em pé e D.peca abaixo, e abre girando em torno do pé comum até a
    inclinação dela. A inclinação é do CSS (o transform da folha) e muda com a janela: aqui ela é lida, nunca escrita, e por
    isso o caminho vai nas propriedades soltas "translate" e "rotate", que se somam ao transform sem tomar o lugar dele.
    Devolve quem repõe a pose de partida (a linha do tempo, ao ser preparada, não avisa ninguém). */
function abrirFolha(tl, folha, quando, duracao) {
  const m = new window.DOMMatrixReadOnly(window.getComputedStyle(folha).transform);
  const fechada = -FECHA * Math.atan2(m.b, m.a) * 180 / Math.PI;
  const falta = { v: 1 };
  const por = () => {
    folha.style.translate = `0 ${(falta.v * D.peca).toFixed(2)}px`;
    folha.style.rotate = `${(falta.v * fechada).toFixed(3)}deg`;
  };
  tl.add(folha, CHEGA, quando)
    .add(falta, { v: [1, 0], duration: duracao, onUpdate: por }, quando);
  return por;
}

/** A folha volta a valer só pelo CSS (o soltar comum não conhece "translate" nem "rotate"). */
function soltarFolhas(folhas) {
  for (const folha of folhas) {
    for (const p of ['translate', 'rotate']) folha.style.removeProperty(p);
    if (!folha.getAttribute('style')) folha.removeAttribute('style');
  }
}

/** Chama "fazer" quando a tela volta a ser desenhada (no segundo quadro depois de agora). O relógio de uma linha do tempo
    corre desde o play(): se a entrada partisse já, o resto deste arquivo (que monta as partes de baixo neste mesmo passo) e
    a primeira pintura da página, que num carregamento frio demora, comeriam o começo dela, e o título apareceria de estalo,
    já no meio do caminho. Assim o primeiro quadro pintado é a pose de partida e a entrada passa inteira.
    Numa aba escondida nada é desenhado: a reserva (a mesma paciência do relógio do <head> com o texto) parte assim mesmo. */
function aoDesenhar(fazer) {
  let feito = false;
  const uma = () => {
    if (feito) return;
    feito = true;
    window.clearTimeout(reserva);
    fazer();
  };
  const reserva = window.setTimeout(uma, NA_HORA);
  window.requestAnimationFrame(() => window.requestAnimationFrame(uma));
}

/** A primeira tela, na ordem em que o olho anda: o texto; o aparelho, no eixo; o leque, que abre de trás dele; a marca, que
    se desenha no cartão branco; a prova, que é a guia paga. Uma coisa de cada vez, e nada some depois de aparecer.
    Os tempos contam de quando a tela começa a ser desenhada (aoDesenhar), não de quando o módulo roda:
      0 a 1,1 s     o título, linha por linha; os dois botões (WhatsApp e "Já sou cliente")
      0,8 a 2 s     o aparelho da Área do Cliente sobe D.grande, no eixo
      0,94 a 2,14 s o leque abre de trás dele: o cartão do N, à esquerda
      1,08 a 2,28 s e a guia do mês, à direita (ainda "A vencer")
      1,18 a 2,22 s as duas lâminas saem de trás dos cartões, uma depois da outra, e assentam junto com eles
      1,4 a 3,42 s  no cartão branco, o N: o contorno se desenha, a metade vermelha chega, a prata, o contorno apaga, o tranco
      3,5 a 4,8 s   a guia é paga nos dois lugares de uma vez: o carimbo na guia e a linha do DAS dentro do aparelho
      4,5 s         as três peças começam a flutuar, uma de cada vez (aos 4,5, 5,1 e 5,7 s); aos 6,5 s o ícone do botão
                    principal acena uma vez
    Se o módulo chega depois de 0,9 s (o texto já apareceu sozinho), o leque parte logo; depois de 2,6 s, não há entrada.
    Se o módulo chega a tempo mas a tela demora a ser desenhada (carga a frio) e passa da hora em que o texto apareceria
    sozinho (NA_HORA), a entrada parte adiantada desse atraso, até ADIANTA: o texto não fica esperando para entrar do zero. */
function abertura() {
  for (const espera of window.nilmaAbre || []) window.clearTimeout(espera);
  const comTitulo = raiz.classList.contains('abre');
  const comPecas = raiz.classList.contains('monta');
  window.setTimeout(() => {
    if (!mexeuEmBotao && !document.hidden && window.scrollY < window.innerHeight * 0.5) acenar(um('.hero-acoes .bt-branco .i'));
  }, 6500);
  if (!comPecas) {
    // o módulo demorou demais e a imagem já apareceu pronta (com a guia paga): não some para entrar de novo, só ganha vida
    raiz.classList.remove('abre');
    boiar();
    return;
  }
  try {
    entrar(comTitulo);
  } catch (erro) {
    // a entrada não pôde ser montada (uma peça que falta no HTML, por exemplo). Os relógios do <head> já foram parados: a
    // tela aparece agora, inteira e parada, como se o script não tivesse chegado, e o erro vai para o console sem derrubar
    // as outras partes da página
    const heroi = um('.hero');
    soltar(todos('*', heroi));
    soltarFolhas(todos('.lq', heroi));
    um('.cena', heroi)?.classList.remove('antes');
    raiz.classList.remove('abre', 'monta');
    window.setTimeout(() => { throw erro; }, 0);
  }
}

/** Monta e toca a entrada (a linha do tempo está descrita em abertura). */
function entrar(comTitulo) {
  const cenaBox = um('.cena');
  const linhas = comTitulo ? todos('.titulo .l') : [];
  const acoes = comTitulo ? todos('.hero-acoes .bt') : [];
  const celular = um('.cel-hero', cenaBox);
  const cartoes = [um('.lq-n', cenaBox), um('.lq-guia', cenaBox)];
  const laminas = [um('.lq-tom-a', cenaBox), um('.lq-tom-b', cenaBox)];
  const folhas = [...cartoes, ...laminas];
  const n = um('.n-grande', cenaBox);
  const contorno = um('.n-contorno', n);
  const tracos = createDrawable(todos('path', contorno));
  cenaBox.classList.add('antes');
  for (const b of acoes) entrando.add(b);

  const tl = linhaDoTempo();
  if (comTitulo) {
    tl.add(linhas, { opacity: [0, 1], y: [14, 0], duration: 700, delay: stagger(120) }, 0)
      .add(acoes, { opacity: [0, 1], y: [D.texto, 0], duration: 600, delay: stagger(100) }, 400);
  }
  // o leque: o aparelho primeiro (em pé, metade de cada cartão fica atrás dele, e sem ele haveria um vão no meio)
  const leque = comTitulo ? 800 : 100;
  tl.add(celular, { ...CHEGA, y: [D.grande, 0], duration: T.grande }, leque);
  // cada lâmina só aparece com o cartão da frente já inteiro: através de um cartão ainda transparente ela se via como um fantasma
  const poses = [
    ...cartoes.map((cartao, k) => abrirFolha(tl, cartao, leque + VEZ * (k + 1), T.grande)),
    ...laminas.map((lamina, k) => abrirFolha(tl, lamina, leque + VEZ * (k + 1) + SURGE, T.assenta))];
  // a marca: começa a se desenhar com o cartão ainda assentando e fecha com tudo no lugar
  const marca = leque + 600;
  tl.add(contorno, { opacity: [0, 1], duration: 160, ease: 'linear' }, marca)
    .add(tracos, { draw: ['0 0', '0 1'], duration: 900, delay: stagger(150), ease: TRACO }, marca);
  const metades = encaixarN(tl, n, marca + 700);
  tl.add(contorno, { opacity: 0, duration: 350, ease: 'linear' }, marca + 1450)
    .add(n, { scale: [1, 1.02, 1], duration: 420, ease: TRACO }, marca + 1600);

  preparar(tl);
  for (const por of poses) por();
  raiz.classList.remove('abre', 'monta');
  aoDesenhar(() => {
    const atraso = comTitulo ? Math.min(ADIANTA, window.performance.now() - NA_HORA) : 0;
    if (atraso > 0) tl.seek(atraso, true);
    tocar(tl, [...linhas, ...acoes, celular, ...folhas, contorno, n, ...metades], () => {
      soltarFolhas(folhas);
      for (const b of acoes) entrando.delete(b);
      // a prova, logo depois do encaixe do N: o carimbo da guia dá o pulso e vira "Pago", e a linha do DAS de dentro do aparelho
      // vira junto. O flutuar começa pelo cartão do N, que não entra no pagamento, com o total ainda mudando dentro do aparelho
      window.setTimeout(() => pagar(cenaBox, um('.lq-g-selo', cenaBox)), Math.max(0, leque + 2700 - tl.duration));
      window.setTimeout(boiar, Math.max(0, leque + 3700 - tl.duration));
    });
  });
}

/** Depois de assentadas (e de a guia ser paga), as três peças do leque flutuam de leve, cada uma no seu tempo: o cartão do N,
    o celular e a guia sobem poucos pixels e voltam, com a curva de vai e volta da casa, e os dois cartões abrem um nada o
    leque (menos de meio grau, em torno do pé). Os tempos não são múltiplos um do outro e cada peça parte num instante: nunca
    sobem as três juntas. Partem do repouso, devagar: não há tranco na passagem da entrada para o flutuar.
    Quem se mexe é a .boia de cada peça (a peça de dentro guarda a inclinação e a entrada; a camada de fora, a rolagem).
    Só sobem a partir do lugar: o pé das peças fica sempre abaixo da dobra. Com a abertura fora da tela, descansam (e o
    anime.js para sozinho com a aba escondida). Com ?parado=1 ou menos movimento, nada flutua. As lâminas ficam paradas. */
function boiar() {
  if (semMovimento) return;
  const pecas = [
    // sobe (px), giro (graus), ms de uma ida (a ida e volta leva o dobro), ms até partir
    { seletor: '.cena .boia-n', sobe: 7, giro: -0.3, ida: 3200, parte: 0 },
    { seletor: '.cena .boia-cel', sobe: 9, giro: 0, ida: 2750, parte: 600 },
    { seletor: '.cena .boia-guia', sobe: 7, giro: 0.3, ida: 3500, parte: 1200 }];
  for (const { seletor, sobe, giro, ida, parte } of pecas) {
    const boia = um(seletor);
    if (!boia || boia.dataset.boia || !boia.firstElementChild?.getClientRects().length) continue;
    boia.dataset.boia = '1';
    animate(boia, {
      y: [0, -sobe], rotate: [0, giro], duration: ida, delay: parte, ease: TRACO, loop: true, alternate: true,
      autoplay: onScroll({ target: '.hero', enter: 'bottom top', leave: 'top bottom' }) });
  }
}

/** Na rolagem, o leque sobe um nada mais depressa que a página, numa peça só: as três camadas levam o mesmo passo, na mesma
    animação. As peças estão presas ao mesmo pé; se cada camada andasse no seu passo (como na composição antiga, de peças
    soltas), o aparelho subiria por cima dos cartões e o leque se desmanchava. */
function profundidade() {
  const heroi = um('.hero');
  animate(todos('.cena .camada', heroi), {
    y: [0, largo ? -D.peca : -D.texto], ease: 'linear',
    autoplay: onScroll({ target: heroi, enter: 'top top', leave: 'top bottom', sync: COLA }) });
}

// ------------------------------------------------------------------ as seções

/** O contador gira e fecha no número. Cada algarismo vira uma coluna de contador mecânico, que dá uma volta inteira e para
    no mesmo algarismo de onde saiu (um número depois do outro, da direita para a esquerda); quando o número fecha, a forma
    atrás dele dá um pulso. Nada é preparado antes: a espera é o próprio HTML, com o número verdadeiro, e as colunas só
    existem enquanto giram. */
function numeros() {
  const lista = um('.nums-lista');
  if (!lista || lista.getBoundingClientRect().top < window.innerHeight) return;
  quandoEntrar(lista, 'bottom-=20% top', () => {
    const tl = linhaDoTempo();
    const formas = [];
    const numerais = todos('[data-conta]', lista).filter(b => /^\d+$/.test(b.textContent));
    const textos = numerais.map(b => b.textContent);
    numerais.forEach((b, k) => {
      const texto = textos[k];
      const leitor = document.createElement('span');
      leitor.className = 'so-leitor';
      leitor.textContent = texto;
      const fitas = Array.from(texto, letra => {
        const fita = document.createElement('span');
        fita.className = 'rola-fita';
        // onze algarismos: começa no dele, passa pelos outros nove e termina no dele
        for (let volta = 0; volta <= 10; volta += 1) {
          const algarismo = document.createElement('i');
          algarismo.textContent = String((Number(letra) + volta) % 10);
          fita.append(algarismo);
        }
        return fita;
      });
      b.replaceChildren(leitor, ...fitas.map(fita => {
        const coluna = document.createElement('span');
        coluna.className = 'rola';
        coluna.setAttribute('aria-hidden', 'true');
        coluna.append(fita);
        return coluna;
      }));
      const forma = um('.num-f', b.parentElement);
      const ultima = fitas.length - 1;
      formas.push(forma);
      tl.add(fitas, { y: ['0%', '-90.9091%'], duration: T.conta, delay: (el, i) => (ultima - i) * 110 }, k * 300)
        .add(forma, { scale: [1, 1.06, 1], duration: T.curto, ease: TRACO }, k * 300 + ultima * 110 + T.conta);
    });
    let girando = true;
    const fechar = () => {
      if (!girando) return;
      girando = false;
      pendentes.delete(fechar);
      if (!tl.completed) tl.complete();
      numerais.forEach((b, k) => { b.textContent = textos[k]; });
    };
    pendentes.set(fechar, SO_NO_PAPEL);
    tocar(tl, formas, fechar);
  }, () => {});
}

/** Põe na linha do tempo os gestos de um desenho. Cada gesto: as peças, a propriedade, a pose de espera, a pose final, como
    vai de uma à outra e o atraso, contado de "m" (o instante em que o desenho começa); um sétimo item verdadeiro diz que a
    pose de espera se parece com a final e não precisa ser recolhida. Com "deVolta" (o mouse pediu de novo), antes cada peça
    se recolhe macio até a pose de espera, sem pulo. Devolve as peças que moveu (o traço que se desenha não deixa estilo). */
function encenar(tl, gestos, m = 0, deVolta = false) {
  const pecas = [];
  for (const [alvos, propriedade, espera, fim, gesto, atraso, igual = false] of gestos) {
    if (!alvos.length) continue;
    if (deVolta && !igual) tl.add(alvos, { [propriedade]: [fim, espera], duration: T.sai, ease: TRACO }, 0);
    tl.add(alvos, { [propriedade]: [espera, fim], ...gesto }, m + atraso);
    if (propriedade !== 'draw') pecas.push(...alvos);
  }
  return pecas;
}

/** A miniatura de um departamento faz o serviço dele: as barras do balancete sobem e o selo pousa; a guia chega e recebe o
    visto; os crachás chegam dos lados e um é conferido; o contrato chega e a caneta assina. "m" é o instante em que ela
    começa; "deVolta" é o mouse pedindo de novo. As distâncias são em unidades do desenho (200 de largura). Devolve as
    peças que moveu. */
function miniatura(tl, cartao, m, deVolta = false) {
  const pecas = seletor => todos(seletor, cartao);
  const barras = pecas('.mini-barra');
  const sobe = pecas('.mini-sobe');
  const lados = pecas('.mini-lado');
  const selo = pecas('.mini-salta');
  const caneta = pecas('.mini-caneta');
  // os traços nascem desenhados (0 a 1): quem os recolhe para a espera é a linha do tempo, ao ser preparada
  const visto = createDrawable(pecas('.mini-traco'), 0, 1);
  const assina = createDrawable(pecas('.mini-assina'), 0, 1);
  const seloEm = barras.length ? 600 : lados.length ? 500 : 400;
  return encenar(tl, [
    [barras, 'scaleY', 0.4, 1, { duration: 600, delay: stagger(110) }, 0],
    [sobe, 'y', 10, 0, { duration: 500 }, 0],
    [lados.slice(0, 1), 'x', -14, 0, { duration: 600 }, 0],
    [lados.slice(1), 'x', 14, 0, { duration: 600 }, PASSO],
    [selo, 'scale', MENOR, 1, { ease: viva() }, seloEm],
    [visto, 'draw', '0 0', '0 1', { duration: lados.length ? 400 : T.curto, ease: TRACO }, seloEm + 100],
    [assina, 'draw', '0 0', '0 1', { duration: T.traco, ease: TRACO }, 250],
    [caneta, 'x', -64, 0, { duration: T.traco, ease: TRACO }, 250],
  ], m, deVolta);
}

/** Os cartões assentam, o medalhão do N encaixa e as miniaturas tocam uma depois da outra, na ordem de leitura.
    De 1024 px para cima a grade assenta de uma vez e cada miniatura espera a vez dela na fila, a partir de quando o desenho
    dela está à vista; abaixo disso, cada cartão é uma cena, com a miniatura logo depois. */
function departamentos() {
  const medalhao = um('.medalhao');
  const seletores = ['.dep-a', '.dep-b', '.dep-c', '.dep-d'];
  const cartoes = seletores.map(seletor => um(seletor));
  const fila = emFila();
  // quando a miniatura de cada cartão terminou (enquanto ela espera ou toca, nunca)
  const descanso = new Map(cartoes.map(c => [c, 0]));
  const comeca = c => { descanso.set(c, Infinity); };
  const termina = c => { descanso.set(c, window.performance.now()); };

  if (window.matchMedia('(min-width: 1024px)').matches) {
    cena('.deps-grade', () => {
      const tl = linhaDoTempo()
        .add(cartoes, { y: [D.peca, 0], delay: stagger(PASSO) }, 0)
        .add(medalhao, { scale: [0.94, 1], ease: firme() }, 700);
      return { tl, elementos: [...cartoes, medalhao], deixa: 1300 };
    }, VER, fila);
    cartoes.forEach((c, k) => {
      cena(seletores[k] + ' .dep-cena', () => {
        const tl = linhaDoTempo();
        comeca(c);
        return { tl, elementos: miniatura(tl, c, 0), aoFim: () => termina(c), deixa: ATO };
      }, VER_MIUDO, fila);
    });
  } else {
    cena('.medalhao', el => ({ tl: linhaDoTempo().add(el, { scale: [0.94, 1], ease: firme() }, 0), elementos: [el] }), VER);
    cartoes.forEach((c, k) => {
      cena(seletores[k], () => {
        const tl = linhaDoTempo().add(c, { y: [14, 0] }, 0);
        comeca(c);
        return { tl, elementos: [c, ...miniatura(tl, c, 250)], aoFim: () => termina(c), deixa: ATO };
      }, VER, fila);
    });
  }

  // de novo com o mouse: a miniatura do cartão se recolhe e refaz o serviço, se já descansou três segundos
  if (!window.matchMedia('(hover: hover)').matches) return;
  for (const c of cartoes) {
    c.addEventListener('pointerenter', evento => {
      if (evento.pointerType !== 'mouse' || window.performance.now() - descanso.get(c) < 3000) return;
      const tl = linhaDoTempo();
      const pecas = miniatura(tl, c, 300, true);
      comeca(c);
      preparar(tl);
      tocar(tl, pecas, () => termina(c));
    });
  }
}

/** No celular os quatro departamentos ficam lado a lado e passam com o dedo (rolagem do próprio navegador). Aqui entram os
    outros jeitos de passar: a seta de cada lado, as bolinhas (que também dizem em qual cartão se está) e arrastar com o mouse.
    A barra é criada aqui: sem este arquivo a rolagem continua valendo. De 640 px para cima o CSS a esconde. */
function passarDepartamentos() {
  const trilho = um('.deps-grade');
  const cartoes = todos('.dep', trilho);
  const nomes = cartoes.map(c => um('h3', c).textContent.trim());
  const botao = (classe, rotulo, agir) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = classe;
    b.setAttribute('aria-label', rotulo);
    b.addEventListener('click', agir);
    return b;
  };
  const lugar = k => cartoes[k].offsetLeft - cartoes[0].offsetLeft;
  const perto = x => cartoes.reduce((m, c, k) => (Math.abs(lugar(k) - x) < Math.abs(lugar(m) - x) ? k : m), 0);
  const ir = k => {
    atual = Math.max(0, Math.min(cartoes.length - 1, k));
    indo = true;
    trilho.scrollTo({ left: lugar(atual), behavior: semMovimento ? 'auto' : 'smooth' });
    marcar();
  };
  const seta = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-baixo"/></svg>';
  let atual = 0;
  let indo = false; // a caminho do cartão pedido: até chegar, uma parada no meio (aparelho lento) não muda a marca
  const volta = botao('deps-seta deps-volta', 'Departamento anterior', () => ir(atual - 1));
  const segue = botao('deps-seta deps-segue', 'Próximo departamento', () => ir(atual + 1));
  volta.innerHTML = seta;
  segue.innerHTML = seta;
  const pontos = nomes.map((nome, k) => botao('deps-ponto', nome, () => ir(k)));
  const barra = document.createElement('div');
  barra.className = 'deps-passa';
  barra.append(volta, ...pontos, segue);
  trilho.after(barra);
  function marcar() {
    pontos.forEach((p, k) => (k === atual ? p.setAttribute('aria-current', 'true') : p.removeAttribute('aria-current')));
    // aria-disabled, e não disabled: o foco do teclado não se perde ao chegar à ponta
    volta.setAttribute('aria-disabled', String(atual === 0));
    segue.setAttribute('aria-disabled', String(atual === cartoes.length - 1));
  }
  marcar();
  // enquanto a rolagem suave de um clique corre, quem vale é o destino: a marca só acompanha a posição quando ela para
  let parou = 0;
  trilho.addEventListener('scroll', () => {
    window.clearTimeout(parou);
    parou = window.setTimeout(() => {
      if (mao) return;
      if (indo && perto(trilho.scrollLeft) !== atual) return;
      indo = false;
      atual = perto(trilho.scrollLeft);
      marcar();
    }, 90);
  }, { passive: true });

  for (const gesto of ['touchstart', 'wheel']) trilho.addEventListener(gesto, () => { indo = false; }, { passive: true });

  // o mouse segura e arrasta; o dedo fica com a rolagem do navegador
  let mao = null;
  trilho.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || trilho.scrollWidth <= trilho.clientWidth + 1) return;
    mao = { x: e.clientX, de: trilho.scrollLeft, k: perto(trilho.scrollLeft) };
    trilho.setPointerCapture(e.pointerId);
    trilho.classList.add('arrasta');
  });
  trilho.addEventListener('pointermove', e => { if (mao) trilho.scrollLeft = mao.de + mao.x - e.clientX; });
  const largar = e => {
    if (!mao) return;
    const andou = mao.x - e.clientX;
    const k = Math.abs(andou) > 40 ? Math.max(perto(trilho.scrollLeft) * Math.sign(andou), (mao.k + Math.sign(andou)) * Math.sign(andou)) * Math.sign(andou) : mao.k;
    mao = null;
    ir(k);
    window.setTimeout(() => { if (!mao) trilho.classList.remove('arrasta'); }, 600); // o encaixe do CSS só volta depois de assentar
  };
  trilho.addEventListener('pointerup', largar);
  trilho.addEventListener('pointercancel', largar);
}

/** A maquete assenta com a Visão geral e passeia uma vez pelas partes, na ordem da lista ao lado (27/12/2026, o dono: "ta
    pulando a central de documentos?"). Nas Guias, o DAS é carimbado "Pago". Depois descansa.
      troca    a tela que sai anda 24 px e apaga; a que entra vem do outro lado. Quase não se cruzam: entre uma e outra o que
               se vê é o fundo do aplicativo, nunca um texto por trás do outro
      passeio  Visão geral (2 s) → Central de documentos (7 s) → Guias (com o pagamento) → Departamento pessoal
               → Solicitações → Visão geral, e para. O tempo de cada parte enche o item dela na lista (no celular, um trilho sob o ícone).
               Espera com a área fora da tela, o teclado dentro ou a aba escondida e, do primeiro ato em diante, com o
               mouse em cima da lista (é onde a pessoa escolhe). O primeiro ato (a Visão geral)
               acontece sempre que a área está na tela. Acaba de vez quando a pessoa escolhe uma parte ou toca
               na maquete; o dedo que só está rolando a página não conta como toque */
function areaDoCliente() {
  const ac = um('.ac');
  if (!ac || semMovimento) return;
  const PARTE = 7000;
  const PASSEIO = ['geral', 'docs', 'guias', 'dp', 'pedidos', 'geral'];
  const SOLTO = { guias: '.solto-c', docs: '.solto-d', pedidos: '.solto-e' };   // o cartão solto que fala de cada parte
  const escolhas = todos('.ac-r', ac);
  const nome = escolha => escolha.id.slice(2);
  let atual = escolhas.find(e => e.checked);
  let fecharTroca = null;
  ac.classList.add('antes');

  const mostrar = (escolha, lado) => {
    if (escolha === atual) return;
    if (fecharTroca) fecharTroca();
    const parte = nome(escolha);
    const sai = um('.t-' + nome(atual), ac);
    const entra = um('.t-' + parte, ac);
    const fala = um('.af-' + parte, ac);
    const solto = SOLTO[parte] ? um(SOLTO[parte] + ' .solto-in', ac) : null;
    atual = escolha;
    sai.classList.add('sai');
    const tl = createTimeline({ autoplay: false })
      .add(sai, { opacity: [1, 0], x: [0, -24 * lado], duration: 240, ease: SAIR }, 0)
      .add(entra, { opacity: { from: 0, to: 1, duration: 260, ease: 'linear' }, x: [24 * lado, 0], duration: T.curto, ease: ASSENTAR }, 200);
    // abaixo de 1024 px o nome da parte fica escrito embaixo da lista: ele clareia junto com a tela
    if (fala.offsetParent) tl.add(fala, { opacity: [APAGADO, 1], duration: 300, ease: 'linear' }, 200);
    // o cartão solto que fala desta parte dá um pulso, meio segundo depois de a tela entrar
    if (solto && solto.offsetParent) tl.add(solto, { scale: [1, 1.05, 1], duration: 500, ease: TRACO }, 700);
    let aberta = true;
    const fechar = () => {
      if (!aberta) return;
      aberta = false;
      if (!tl.completed) tl.complete();
      sai.classList.remove('sai');
      soltar([sai, entra, fala, solto]);
    };
    fecharTroca = fechar;
    preparar(tl);
    tl.onComplete = fechar;
    tl.play();
    window.setTimeout(fechar, tl.duration + 700);
    // na primeira visita às guias, 800 ms depois de a tela assentar, uma delas é paga; daí em diante está paga em todas as telas
    if (parte === 'guias' && ac.classList.contains('antes')) {
      window.setTimeout(() => {
        if (atual === escolha && ac.classList.contains('antes')) pagar(ac, um('.t-guias .m-guia.vira', ac));
      }, 200 + T.curto + 800);
    }
  };

  let relogio = null;                       // o tempo da parte acesa: uma animação por parte, que ao acabar chama a seguinte
  let parada = nome(atual) !== 'geral';     // o navegador devolveu a página numa parte que a pessoa já tinha escolhido
  let naTela = false;
  let ocupada = false;
  let passo = 0;
  const conferir = () => {
    if (!relogio || parada) return;
    if (naTela && !(ocupada && passo > 0) && !document.hidden && !ac.contains(document.activeElement)) relogio.play();
    else relogio.pause();
  };
  /** A marca do tempo some: o trilho apaga e o miolo volta para o começo. */
  const apagar = miolo => {
    miolo.parentElement.classList.remove('corre');
    animate(miolo, { opacity: 0, duration: T.sai, ease: 'linear', onComplete: () => soltar([miolo]) });
  };
  const parar = () => {
    if (relogio) {
      relogio.cancel();
      apagar(um('.ac-tempo.corre i', ac));
    }
    relogio = null;
    parada = true;
  };
  const andar = () => {
    if (parada) return;
    const miolo = um('.ai-' + PASSEIO[passo] + ' .ac-tempo i', ac);
    miolo.parentElement.classList.add('corre');
    relogio = animate(miolo, {
      x: ['-101%', '0%'], duration: passo ? PARTE : 2000, ease: 'linear', autoplay: false,
      onComplete: () => {
        relogio = null;
        apagar(miolo);
        passo += 1;
        const proxima = um('#p-' + PASSEIO[passo], ac);
        proxima.checked = true;
        mostrar(proxima, 1);
        if (passo === PASSEIO.length - 1) parada = true;
        else andar();
      },
    });
    conferir();
  };
  for (const e of escolhas) {
    e.addEventListener('change', () => {
      parar();
      mostrar(e, escolhas.indexOf(e) < escolhas.indexOf(atual) ? -1 : 1);
    });
  }
  // quem diz se a área está à vista é o navegador: com o onScroll, um salto direto até aqui (link, voltar) às vezes não
  // disparava a entrada e o passeio ficava parado na Visão geral (27/12/2026)
  new IntersectionObserver(entradas => { naTela = entradas.at(-1).isIntersecting; conferir(); }, { rootMargin: '-25% 0px -35% 0px' }).observe(ac);
  // o mouse só segura o passeio em cima da lista: a maquete ocupa quase a tela inteira, e quem rola com o mouse parado no
  // meio da página ficaria sem ver a guia ser paga
  const lista = um('.ac-lista', ac);
  lista.addEventListener('pointerenter', evento => { if (evento.pointerType === 'mouse') { ocupada = true; conferir(); } });
  lista.addEventListener('pointerleave', () => { ocupada = false; conferir(); });
  // tocar na maquete acaba com o passeio. Com o mouse, já ao apertar; com o dedo, só no toque de verdade (click): o arrasto
  // de quem está rolando a página também começa com um pointerdown
  const palco = um('.ac-palco', ac);
  palco.addEventListener('pointerdown', evento => { if (evento.pointerType === 'mouse') parar(); });
  palco.addEventListener('click', parar);
  ac.addEventListener('focusin', conferir);
  ac.addEventListener('focusout', () => window.setTimeout(conferir, 0));
  document.addEventListener('visibilitychange', conferir);
  // no papel: o passeio para, a troca em curso acaba e a guia aparece paga
  pendentes.set(() => {
    parar();
    if (fecharTroca) fecharTroca();
    ac.classList.remove('antes');
  }, SO_NO_PAPEL);

  // o aparelho sobe e assenta; os cartões soltos assentam em volta; só então o passeio começa. Se a área já estava na tela
  // quando o script chegou, nada entra e o passeio começa na hora
  let armada = false;
  cena('.ac-palco', palco => {
    const aparelho = [um('.apar', palco), um('.apar-base', palco)];
    const soltos = todos('.solto', palco).filter(el => el.offsetParent);
    const tl = linhaDoTempo()
      .add(aparelho, { y: [D.grande, 0], duration: T.grande }, 0)
      .add(soltos, { y: [D.texto, 0], scale: [0.96, 1], duration: 600, delay: stagger(PASSO) }, 700);
    armada = true;
    return { tl, elementos: [...aparelho, ...soltos], aoFim: andar };
  }, VER);
  if (!armada) andar();
}

/** O caminho até o escritório. O mapa espera com as ruas prontas; quando ele está à vista, o traço sai da rodoviária e segue
    pelas ruas até a porta, o pino cai e assenta, a plaquinha com o nome sobe e os pontos de referência aparecem um a um. Uma
    vez só. */
function escritorio() {
  cena('.mapa-quadro', quadro => {
    const rota = um('.mapa-rota', quadro);
    const pino = um('.mapa-pino', quadro);
    const onda = um('.mapa-onda', quadro);
    const placa = um('.mapa-placa', quadro);
    const pontos = todos('.mapa-ponto', quadro);
    const some = { from: 0, to: 1, duration: 180, ease: 'linear' };
    const tl = linhaDoTempo();
    tl.add(createDrawable(rota), { draw: ['0 0', '0 1'], duration: 1300, ease: TRACO }, 0)
      .add(pontos, { opacity: some, scale: [0.4, 1], ease: viva(), delay: stagger(110) }, 250)
      .add(pino, { opacity: some, y: [-70, 0], duration: 620, ease: ASSENTAR }, 1050)
      .add(onda, { opacity: { from: 0, to: 0.16, duration: 200, ease: 'linear' }, scale: [0.2, 1], duration: 700 }, 1450)
      .add(placa, { opacity: some, y: [16, 0], scale: [0.9, 1], duration: 560 }, 1500);
    return { tl, elementos: [rota, pino, onda, placa, ...pontos] };
  }, 'bottom-=40% center');
}

/** A frase do escritório e o parágrafo dela acendem palavra por palavra, colados à rolagem, na altura em que se lê: cada
    linha acende, da esquerda para a direita, ao cruzar a linha dos 76% da janela (logo acima da pílula). Acima dessa linha
    tudo está aceso; só o que ainda vem subindo, no pé da janela, espera a 40%. Rolando para cima, voltam a apagar. É o
    único lugar do site com este efeito. Só se arma com o bloco inteiro abaixo da dobra: quem chega com ele já na tela
    encontra tudo aceso. */
function fraseQueAcende() {
  const bloco = um('.esc-texto');
  if (!bloco || bloco.getBoundingClientRect().top < window.innerHeight) return;
  const palavras = todos('.esc-frase .p, .acende', bloco).flatMap(trecho => {
    const spans = trecho.textContent.trim().split(/\s+/).map(palavra => {
      const el = document.createElement('span');
      el.textContent = palavra;
      return el;
    });
    trecho.replaceChildren(...spans.flatMap((el, k) => (k ? [' ', el] : [el])));
    return spans;
  });
  const LINHA = 24;   // % da janela, contados do pé: é onde a linha de texto fica acesa
  const FAIXA = 56;   // px de rolagem que uma linha leva para acender; cada palavra leva a metade
  // o relógio da animação é a rolagem: 1 ms para cada px que o bloco sobe. Cada palavra tem a hora dela pela altura da
  // linha em que está (o meio da linha) e pelo quanto está para a direita
  const caixa = bloco.getBoundingClientRect();
  const horas = palavras.map(el => {
    const r = el.getBoundingClientRect();
    return r.top + r.height / 2 - caixa.top - FAIXA + ((r.left - caixa.left) / caixa.width) * (FAIXA / 2);
  });
  const primeira = Math.min(...horas);
  const ultima = Math.max(...horas) + FAIXA / 2;
  // a altura do bloco onde a animação começa e onde acaba, em % dele (acompanha a janela, se ela mudar de tamanho)
  const noBloco = px => (px < 0 ? 'top-=' : 'top+=') + (Math.abs(px) / caixa.height * 100).toFixed(2) + '%';
  animate(palavras, {
    opacity: [APAGADO, 1], duration: FAIXA / 2, delay: (el, k) => horas[k] - primeira, ease: 'linear',
    autoplay: rolando(bloco, COLA, `bottom-=${LINHA}% ${noBloco(primeira)}`, `bottom-=${LINHA}% ${noBloco(ultima)}`),
  });
}

/** Cada cartão conta a sua cena, uma por vez (a segunda de uma fileira espera a deixa da primeira):
      a loja abre         o toldo desce, a placa endireita, a planta se firma
      a guia do Simples   as moedas pousam na pilha, de baixo para cima; o selo é batido e o visto se desenha
      o sol nasce         o sol sobe devagar de trás do morro e os brotos crescem
      a pasta muda de mão as setas dão meia volta e o papel sobe na pasta
    A espera é o desenho inteiro, só "antes": toldo recolhido, placa torta, moedas soltas, selo sem visto, sol baixo, brotos
    pequenos. Com o mouse, depois de três segundos de descanso, o cartão refaz a cena dele. */
function comQuem() {
  const fila = emFila();
  const comMouse = window.matchMedia('(hover: hover)').matches;
  // cada cena: o cartão, o desenho (é ele que dispara), a deixa para a cena seguinte e os gestos
  const cenas = [
    ['.qc-abrir', '.cena-svg', 1100, c => [
      // recolhido, o toldo ainda encosta na parede da loja (mais curto que isto, fica solto no ar)
      [todos('.toldo', c), 'scaleY', 0.75, 1, {}, 0],
      [todos('.placa', c), 'rotate', -6, 0, { ease: firme() }, 600],
      [todos('.planta', c), 'scale', MENOR, 1, { ease: firme() }, 950],
    ]],
    ['.qc-simples', '.cena-svg', 1000, c => [
      ...todos('.moeda', c).map((moeda, k) => [[moeda], 'y', -8 * (k + 1), 0, { ease: firme() }, k * PASSO]),
      [todos('.selo-ok', c), 'scale', MENOR, 1, { ease: viva() }, 600],
      [createDrawable(todos('.traca-v', c), 0, 1), 'draw', '0 0', '0 1', { duration: T.curto, ease: TRACO }, 700],
    ]],
    ['.qc-rural', '.campo', 1600, c => [
      [todos('.sol', c), 'y', 60, 0, { duration: 2000, ease: TRACO }, 0],
      [todos('.broto', c), 'scale', 0.4, 1, { delay: stagger(170), ease: firme() }, 1300],
    ]],
    ['.qc-trocar', '.cena-svg', 0, c => [
      // a meia volta, o desenho das setas é igual ao final: não há o que recolher
      [todos('.giro', c), 'rotate', -180, 0, { duration: 1600 }, 0, true],
      [todos('.pasta-papel', c), 'y', 14, 0, { duration: 500 }, 1200],
    ]],
  ];
  for (const [seletor, desenho, deixa, gestos] of cenas) {
    const cartao = um(seletor);
    let descanso = 0;   // quando a cena terminou (enquanto espera ou toca, nunca)
    cena(`${seletor} ${desenho}`, () => {
      const tl = linhaDoTempo();
      descanso = Infinity;
      return { tl, elementos: encenar(tl, gestos(cartao)), aoFim: () => { descanso = window.performance.now(); }, deixa };
    }, VER_MIUDO, fila);
    if (!comMouse) continue;
    cartao.addEventListener('pointerenter', evento => {
      if (evento.pointerType !== 'mouse' || window.performance.now() - descanso < 3000) return;
      const tl = linhaDoTempo();
      const pecas = encenar(tl, gestos(cartao), 300, true);
      descanso = Infinity;
      preparar(tl);
      tocar(tl, pecas, () => { descanso = window.performance.now(); });
    });
  }
}

/** O caminho se desenha com a rolagem e cada círculo acende quando o traço chega nele: o disco apagado enche de branco, um
    anel se abre e some, o número assenta e o texto clareia. Há sempre pelo menos 350 ms entre um círculo e o seguinte,
    mesmo na rolagem rápida. Meio segundo depois do terceiro, o botão "Preencher formulário" dá um pulso: é para lá que
    o caminho leva.
    A rolagem do traço: no celular (os passos em pé), do topo da trilha a 85% da janela até o meio dela no meio da janela,
    e cada círculo acende ao entrar, no quarto de baixo da tela. De 900 px para cima (os passos lado a lado) o traço anda
    1,1 vez a altura da trilha, e o terceiro círculo acende quando o pé dela cruza a linha dos 84% da janela: os três
    passos estão inteiros à vista, acima da pílula.
    A espera (só com a trilha inteira abaixo da dobra): os discos apagados, porém presentes, e o texto a 75%. Quem chega
    pelo teclado a qualquer ponto da seção encontra os três acesos. */
function comoComecar() {
  const trilha = um('.trilha');
  if (!trilha || trilha.getBoundingClientRect().top < window.innerHeight) return;
  const caminho = um((largo ? '.caminho-h' : '.caminho-v') + ' .cam-cor', trilha);
  const secao = trilha.closest('section') || trilha;
  const botao = um('.passos .acoes .bt-branco');
  const fila = emFila();
  const chamar = () => {
    // quem já está com o mouse no botão não precisa ser chamado (e o botão tem um dono só)
    if (!botao || entrando.has(botao) || botao.matches(':hover')) return;
    entrando.add(botao);
    animate(botao, { scale: PULSO, duration: 500, ease: TRACO, onComplete: () => { entrando.delete(botao); soltar([botao]); } });
  };
  const itens = todos('.passos-lista li', trilha);
  const passos = itens.map((li, k) => {
    const luz = um('.passo-luz', li);
    const anel = um('.passo-anel', li);
    const numero = um('.passo-ico b', li);
    const texto = um('.passo-t', li);
    const elementos = [luz, numero, texto];
    const tl = linhaDoTempo()
      .add(luz, { opacity: { from: 0.3, to: 1, duration: 240, ease: 'linear' }, scale: [MENOR, 1], ease: viva() }, 0)
      .add(numero, { scale: [MENOR, 1], ease: viva() }, PASSO)
      .add(texto, { opacity: [MEIA_LUZ, 1], duration: 400, ease: 'linear' }, 0);
    preparar(tl);
    let feito = false;
    const uma = fazer => () => {
      if (feito) return;
      feito = true;
      pendentes.delete(pronto);
      fazer();
    };
    const pronto = uma(() => {
      tl.complete();
      soltar(elementos);
    });
    const acender = uma(() => {
      tocar(tl, elementos);
      animate(anel, { scale: [1, 1.35], opacity: [0.7, 0], duration: 700, ease: 'out(2)', onComplete: () => soltar([anel]) });
      if (k === itens.length - 1) window.setTimeout(chamar, 500);
    });
    // o dono da espera é a seção inteira: o Tab que chega aos botões de baixo não encontra passo apagado
    pendentes.set(pronto, secao);
    // o traço chegou: o círculo entra na fila da seção (até a vez dele, imprimir ainda o completa)
    const passo = { ponto: (largo ? [0.31, 0.48, 0.65] : [0.15, 0.48, 0.8])[k], pedido: false };
    passo.pedir = () => {
      if (passo.pedido) return;
      passo.pedido = true;
      fila(acender, ATO);
    };
    return passo;
  });
  // lado a lado, o terceiro círculo (65% do traço) acende com o pé da trilha a 84% da janela: 0,65 x 1,1 = 71,5% da altura
  // dela antes disso (o ponto a 28,5% do topo) até 0,35 x 1,1 = 38,5% depois
  const [entra, sai] = largo ? ['bottom-=16% top+=28.5%', 'bottom-=16% bottom+=38.5%'] : ['bottom-=15% top', 'center center'];
  animate(createDrawable(caminho), {
    draw: ['0 0', '0 1'], ease: 'linear', autoplay: rolando(trilha, COLA, entra, sai),
    onUpdate: a => { for (const p of passos) if (a.progress >= p.ponto) p.pedir(); },
  });
}

/** Os balões fazem uma cena curta, uma vez: um pergunta (assenta), o outro digita (os três pontos, duas passadas) e
    responde (um pulso). Depois, com o mouse em cima do desenho, os pontos digitam de novo, uma passada. As perguntas ficam
    paradas: o movimento delas é abrir (em respostas()). */
function duvidas() {
  const svg = um('.baloes');
  const pontos = todos('.b-pontos circle', svg);
  const digitar = () => ({ y: [0, -9, 0], duration: 500, delay: stagger(130), ease: TRACO });
  let livre = true;
  cena('.baloes', () => {
    const pergunta = um('.b1', svg);
    const resposta = um('.b2', svg);
    const tl = linhaDoTempo()
      .add(pergunta, { scale: [0.94, 1], rotate: [-4, 0], ease: firme() }, 0)
      .add(pontos, digitar(), 400)
      .add(pontos, digitar(), 1160)
      .add(resposta, { scale: PULSO, duration: T.curto, ease: TRACO }, 1900);
    livre = false;
    return { tl, elementos: [pergunta, resposta, ...pontos], aoFim: () => { livre = true; } };
  }, VER_MIUDO);
  if (!window.matchMedia('(hover: hover)').matches) return;
  svg.addEventListener('pointerenter', evento => {
    if (evento.pointerType !== 'mouse' || !livre) return;
    livre = false;
    animate(pontos, { ...digitar(), onComplete: () => { soltar(pontos); livre = true; } });
  });
}

/** A resposta abre macio e leva junto o que está embaixo. A altura não é animada: a caixa muda de tamanho no mesmo instante
    e o que vem depois (as perguntas de baixo, o contato, o "Quer trabalhar conosco?" e o rodapé) é levado de onde estava até
    onde vai ficar. Como a pergunta de baixo começa por cima da área nova e desce, o que se vê é a caixa abrindo. Só
    transform e opacity. Com menos movimento, a pergunta abre e fecha do jeito do navegador. */
function respostas() {
  if (semMovimento) return;
  const perguntas = todos('.duvidas details');
  const embaixo = [um('.contato'), um('.trabalhe'), um('.rodape')];
  const levando = new Map();   // quem está sendo levado, e por qual animação
  for (const d of perguntas) {
    um('summary', d).addEventListener('click', evento => {
      evento.preventDefault();
      const levados = [...perguntas.slice(perguntas.indexOf(d) + 1), ...embaixo];
      const antes = levados.map(el => el.getBoundingClientRect().top);
      d.open = !d.open;
      for (const el of levados) if (levando.has(el)) levando.get(el).cancel();
      soltar(levados);
      const depois = levados.map(el => el.getBoundingClientRect().top);
      levados.forEach((el, k) => {
        const dy = antes[k] - depois[k];
        levando.delete(el);
        if (Math.abs(dy) <= 0.5) return;
        levando.set(el, animate(el, { y: [dy, 0], duration: d.open ? 400 : 300, ease: ASSENTAR, onComplete: () => { soltar([el]); levando.delete(el); } }));
      });
      if (!d.open) return;
      const resposta = um('.resp', d);
      // a resposta clareia depressa, enquanto a pergunta de baixo a descobre: a caixa nunca aparece aberta e vazia
      animate(resposta, { opacity: { from: 0, to: 1, duration: 220, ease: 'linear' }, y: [-8, 0], duration: 400, ease: ASSENTAR, onComplete: () => soltar([resposta]) });
    });
  }
}

/** As mensagens chegam: os três atalhos têm forma de balão de conversa e chegam um de cada vez, a partir da ponta (embaixo,
    à esquerda). O pino pousa no endereço e a sombra dele abre no pouso. A semana acende dia por dia, de segunda a sexta, a
    manhã e depois a tarde. Uma cena por vez. A espera: as falas inteiras, um pouco menores; o pino logo acima do ponto; as
    barras do horário inteiras e claras. O rodapé não tem entrada. A fila é a do fim da página: a faixa "Quer trabalhar
    conosco?" espera a vez dela depois da semana. */
function contato(fila) {
  cena('.falas', lista => {
    // quem entra é o item da lista: o link de dentro é de quem aperta (em botoes())
    const falas = todos('li', lista);
    const tl = linhaDoTempo();
    falas.forEach((li, k) => tl.add(li, { scale: [0.94, 1], ease: viva() }, k * 300));
    return { tl, elementos: falas, deixa: (falas.length - 1) * 300 + ATO };
  }, VER, fila);
  cena('.pino', svg => {
    const pino = um('.pino-c', svg);
    const aneis = todos('.pino-anel', svg);
    const tl = linhaDoTempo().add(pino, { y: [-D.peca, 0], ease: firme() }, 0);
    // o anel de dentro primeiro (no desenho ele vem por último)
    aneis.forEach((anel, k) => tl.add(anel, { scale: [MENOR, 1], ease: viva() }, 300 + (aneis.length - 1 - k) * MIUDO));
    return { tl, elementos: [pino, ...aneis], deixa: 300 + ATO };
  }, VER_MIUDO, fila);
  cena('.semana', semana => {
    const barras = todos('.barra', semana);
    const tl = linhaDoTempo().add(barras, { opacity: [0.3, 1], duration: T.curto, delay: (el, k) => Math.floor(k / 2) * MIUDO + (k % 2) * 120, ease: 'linear' }, 0);
    return { tl, elementos: barras, deixa: 4 * MIUDO + 120 + ATO };
  }, 'bottom-=20% top', fila);
}

/** O currículo é anexado: a folha chega e o clipe se desenha no selo. É uma miniatura da família das dos departamentos e
    usa a mesma mecânica (miniatura()), com os mesmos tempos da guia que recebe o visto. Uma vez, na vez dela na fila do fim
    da página; com o mouse na faixa, depois de três segundos de descanso, recolhe e refaz. A espera: a folha 10 unidades
    abaixo, o selo um pouco menor e sem o clipe. A faixa em si não se mexe. */
function trabalheConosco(fila) {
  const faixa = um('.trab-faixa');
  if (!faixa) return;
  let descanso = 0;   // quando a cena terminou (enquanto espera ou toca, nunca)
  cena('.trab-cena', () => {
    const tl = linhaDoTempo();
    descanso = Infinity;
    return { tl, elementos: miniatura(tl, faixa, 0), aoFim: () => { descanso = window.performance.now(); } };
  }, VER_MIUDO, fila);
  if (!window.matchMedia('(hover: hover)').matches) return;
  faixa.addEventListener('pointerenter', evento => {
    if (evento.pointerType !== 'mouse' || window.performance.now() - descanso < 3000) return;
    const tl = linhaDoTempo();
    const pecas = miniatura(tl, faixa, 300, true);
    descanso = Infinity;
    preparar(tl);
    tocar(tl, pecas, () => { descanso = window.performance.now(); });
  });
}

// ------------------------------------------------------------------ o que responde ao dedo e ao mouse

/** Só o que se clica responde. Apertar: o botão cede 4% e a peça larga 2%; soltar devolve com um quique só. Com mouse: o
    botão sobe 3 px e o ícone dele acena; o telefone e o e-mail do contato sobem 4 px. O botão da pílula só cede: quem sobe é
    a pílula inteira (em pilula()). Apertar pelo teclado não encolhe nada: o gesto é do dedo e do mouse. */
function botoes() {
  const mouse = evento => evento.pointerType === 'mouse';
  for (const b of todos('.bt, .liga, a.fala, a.dado, .conversa-num, .ac-item, .passos-fone a')) {
    const fundo = b.matches('.bt, .liga') ? 0.96 : 0.98;
    let apertado = false;
    b.addEventListener('pointerdown', () => {
      mexeuEmBotao = true;
      if (entrando.has(b)) return;
      apertado = true;
      animate(b, { scale: fundo, duration: T.toque, ease: 'out(2)' });
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
      b.addEventListener(ev, () => {
        if (!apertado) return;
        apertado = false;
        animate(b, { scale: 1, ease: viva() });
      });
    }
  }
  if (!window.matchMedia('(hover: hover)').matches) return;
  for (const b of todos('.bt, a.dado')) {
    if (b.closest('.flu-nilma')) continue;
    const icone = b.matches('.bt') ? um('.i', b) : null;
    const sobe = b.matches('.bt') ? -3 : -4;
    b.addEventListener('pointerenter', evento => {
      if (!mouse(evento)) return;
      mexeuEmBotao = true;
      if (entrando.has(b)) return;
      animate(b, { y: sobe, ease: firme() });
      if (icone) acenar(icone);
    });
    b.addEventListener('pointerleave', evento => {
      if (!mouse(evento) || entrando.has(b)) return;
      animate(b, { y: 0, duration: 300, ease: 'out(3)' });
    });
  }
}

/** A pílula do WhatsApp. Aparece depois da primeira tela e fica; some só no fim da página (o contato, o "Quer trabalhar
    conosco?" e o rodapé, que têm os seus próprios botões) e, abaixo de 900 px, enquanto a Área do Cliente está na tela. O
    suporte (.flu-pos) cuida do lugar; quem se move é a pílula de dentro.
      chegada   sobe 40 px e assenta em 650 ms, inteira (a frase e o botão já dentro); aos 500 ms o ícone acena
      chamada   6 s depois de assentar, depois 10 s, depois 14 s: o ícone acena, o botão branco dá um pulso e uma onda
                rosada sai do ícone e atravessa o botão inteiro, por trás do texto, até apagar. Três por visita, nunca com
                a página rolando, e cala de vez quando a pessoa passa o mouse, toca ou chega pelo teclado
      saída     desce 28 px e apaga em 260 ms; sai do teclado na hora ("inert") e some de vez ("hidden") no fim
      mouse     sobe 3 px e o ícone inclina; ao sair, volta
    Chegada e saída animam só o destino, de onde a peça estiver: voltar no meio de uma saída não dá pulo.
    Com menos movimento ela só aparece e some. */
function pilula() {
  const suporte = um('.flu-pos');
  const pil = um('.flu-nilma', suporte);
  const icone = um('.flu-ic .i', pil);
  const halo = um('.flu-halo', pil);
  const botao = um('.bt', pil);
  const heroi = um('.hero');
  const area = um('#area-do-cliente');
  const fim = [um('#contato'), um('#trabalhe-conosco'), um('.rodape')];
  const PAUSAS = [6000, 10000, 14000];
  let marcado = false;
  let visivel = false;     // o que a rolagem pede
  let assentada = false;   // chegou e está parada no lugar
  let anda = null;         // a chegada ou a saída em curso
  let relogio = 0;         // a espera da próxima chamada
  let chamadas = 0;
  let calada = false;
  let rolou = 0;

  const naTela = el => {
    const r = el.getBoundingClientRect();
    return r.top < window.innerHeight * 0.9 && r.bottom > 0;
  };
  const cabe = () => heroi.getBoundingClientRect().bottom < window.innerHeight * 0.35
    && !fim.some(naTela)
    && !(window.innerWidth < 900 && naTela(area));

  const chamar = () => {
    if (!assentada || calada) return;
    if (document.hidden || window.performance.now() - rolou < 400) {
      relogio = window.setTimeout(chamar, 1000);
      return;
    }
    chamadas += 1;
    // a onda cresce até o outro lado do botão (o halo tem 28 px; o botão, uns 240): quem recorta é o próprio botão.
    // O botão não é solto no fim: se a pessoa o apertar no meio da chamada, o gesto dela (em botoes()) fica com ele
    createTimeline({ onComplete: () => { soltar([halo]); agendar(); } })
      .add(icone, { rotate: ACENO }, 0)
      .add(botao, { scale: PULSO, duration: 500, ease: TRACO }, 0)
      .add(halo, { scale: [0.85, 15], opacity: { from: 0.62, to: 0, ease: 'linear' }, duration: 1200, ease: 'out(2)' }, 60);
  };
  const agendar = () => {
    window.clearTimeout(relogio);
    if (!assentada || calada || chamadas >= PAUSAS.length) return;
    relogio = window.setTimeout(chamar, PAUSAS[chamadas]);
  };
  const calar = () => {
    calada = true;
    window.clearTimeout(relogio);
  };

  const chegar = () => {
    if (anda) anda.pause();
    if (suporte.hidden) {
      utils.set(pil, { y: 40, scale: 0.96, opacity: 0 });
      utils.set(icone, { rotate: 0 });
    }
    suporte.hidden = false;
    suporte.inert = false;
    anda = createTimeline()
      .add(pil, { y: 0, scale: 1, opacity: { to: 1, duration: 200, ease: 'linear' }, duration: 650, ease: ASSENTAR, onComplete: () => { assentada = true; agendar(); } }, 0)
      .add(icone, { rotate: ACENO }, 500);
  };
  const sair = () => {
    if (anda) anda.pause();
    assentada = false;
    window.clearTimeout(relogio);
    suporte.inert = true;
    anda = animate(pil, { y: 28, opacity: 0, duration: T.sai, ease: SAIR, onComplete: () => { if (!visivel) suporte.hidden = true; } });
  };

  const conferir = () => {
    marcado = false;
    const aparece = cabe();
    if (aparece === visivel) return;
    // quem está com o teclado dentro dela não a perde
    if (!aparece && suporte.querySelector(':focus-visible')) return;
    visivel = aparece;
    if (semMovimento) suporte.hidden = !aparece;
    else if (aparece) chegar();
    else sair();
  };
  const marcar = () => {
    if (marcado) return;
    marcado = true;
    window.requestAnimationFrame(conferir);
  };
  window.addEventListener('scroll', () => { rolou = window.performance.now(); marcar(); }, { passive: true });
  window.addEventListener('resize', marcar);
  suporte.addEventListener('focusout', marcar);
  // abrir uma pergunta empurra o que está embaixo sem rolar a página: confere na hora e quando o que foi levado assentou
  for (const d of todos('.duvidas details')) d.addEventListener('toggle', () => { marcar(); window.setTimeout(marcar, T.curto); });
  if (!semMovimento) {
    pil.addEventListener('pointerdown', calar);
    pil.addEventListener('focusin', calar);
    if (window.matchMedia('(hover: hover)').matches) {
      pil.addEventListener('pointerenter', evento => {
        if (evento.pointerType !== 'mouse') return;
        calar();
        if (!assentada) return;
        animate(pil, { y: -3, ease: firme() });
        animate(icone, { rotate: -10, duration: 300, ease: ASSENTAR });
      });
      pil.addEventListener('pointerleave', evento => {
        if (evento.pointerType !== 'mouse' || !assentada) return;
        animate(pil, { y: 0, duration: 300, ease: 'out(3)' });
        animate(icone, { rotate: 0, duration: 300, ease: 'out(3)' });
      });
    }
  }
  conferir();
}

/** A maquete da Área do Cliente funciona de verdade, como demonstração (27/12/2026, o dono: "quero que tenha realmente as
    funcoes da area do cliente, mostrando as funcoes"). Os nomes e os passos são os da Área (apps/web/src/aplicativos/cliente):
    ver a guia, copiar o código, "Já paguei" com o comprovante; ver, baixar e enviar documento; a admissão em passos, as férias
    e a ficha; a solicitação por assunto, com a conversa; os avisos do sino e a troca de empresa. Nada é enviado nem baixado, os
    campos já vêm preenchidos (não há campo de verdade: a maquete é aria-hidden) e recarregar a página volta tudo. Só o
    WhatsApp abre de verdade. Trocar de parte é marcar o botão de escolha dela; a troca animada é da areaDoCliente(). */
function maqueteViva() {
  const ac = um('.ac');
  const palco = um('.ac-palco', ac);
  if (!palco) return;
  const apar = um('.apar', palco);
  const visor = um('.apar-tela', palco);
  const icone = nome => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-' + nome + '"/></svg>';
  const logo = nome => '<span class="m-sigla"><svg aria-hidden="true" focusable="false"><use href="#logo-' + nome + '"/></svg></span>';
  const botao = (acao, texto, { forte = false, valor = '', desenho = '' } = {}) => '<span class="m-bt' + (forte ? ' m-bt-c' : '') + '" data-f="' + acao + '" data-v="' + valor + '">' + (desenho ? icone(desenho) : '') + texto + '</span>';
  const campo = (rotulo, valor) => '<span class="m-campo"><small>' + rotulo + '</small><b>' + valor + '</b></span>';
  const opcoes = (acao, lista, escolhida) => '<span class="m-opcoes">' + lista.map(o => '<span class="m-opcao' + (o === escolhida ? ' on' : '') + '" data-f="' + acao + '" data-v="' + o + '">' + o + '</span>').join('') + '</span>';
  const linhas = pares => '<div class="m-dl">' + pares.map(([a, b]) => '<span>' + a + '<b>' + b + '</b></span>').join('') + '</div>';
  const ir = parte => { fechar(); apar.classList.remove('com-menu'); document.getElementById('p-' + parte).click(); };

  // ---- a janela e o recado curto, os dois dentro da tela do aparelho
  const janela = document.createElement('div');
  janela.className = 'm-janela';
  janela.hidden = true;
  const recado = document.createElement('div');
  recado.className = 'm-recado';
  recado.hidden = true;
  visor.append(janela, recado);
  function fechar() { janela.hidden = true; palco.classList.remove('com-janela'); }
  /** Abre a janela; se já há uma aberta, só troca o miolo (sem subir de novo). */
  function abrir(titulo, corpo, botoes = '') {
    janela.innerHTML = '<div class="m-jan"><div class="m-jan-alto"><b class="m-h">' + titulo + '</b><span class="m-x" data-f="fechar">' + icone('mais') + '</span></div>' + corpo + (botoes ? '<div class="m-jan-pe">' + botoes + '</div>' : '') + '</div>';
    if (janela.hidden) recado.hidden = true;
    janela.classList.toggle('ja', !janela.hidden);
    janela.hidden = false;
    palco.classList.add('com-janela');
  }
  let some = 0;
  const avisar = texto => {
    window.clearTimeout(some);
    recado.innerHTML = icone('visto') + texto;
    recado.hidden = false;
    some = window.setTimeout(() => { recado.hidden = true; }, 2400);
  };

  // ---- as guias
  const GUIAS = { das: { nome: 'DAS do Simples', logo: 'simples', valor: 100 }, fgts: { nome: 'FGTS', logo: 'fgts', valor: 200 } };
  const pagas = new Set();
  let novembro = false;
  const reais = n => 'R$&nbsp;' + n + ',00';
  const linhaDaGuia = (id, passada) => {
    const g = GUIAS[id];
    const paga = passada || pagas.has(id);
    return '<div class="m-guia" data-f="guia" data-v="' + id + '">' + logo(g.logo) + '<span class="m-t"><b>' + g.nome + '</b><small>' + (passada ? 'Venceu em 20/12' : 'Vence em 20/01') + '</small></span>'
      + '<span class="m-selo ' + (paga ? 'bom">Pago' : 'aviso">A vencer') + '</span><span class="m-valor">' + reais(g.valor) + '</span><span class="m-bt m-bt-p" data-f="baixar-guia" data-v="' + id + '">' + icone('baixar') + '</span></div>';
  };
  const porGuias = (cartao, ids, passada) => {
    for (const g of todos('.m-guia, .m-nada', cartao)) g.remove();
    cartao.insertAdjacentHTML('beforeend', ids.map(id => linhaDaGuia(id, passada)).join('') || '<p class="m-nada">Nenhuma guia a pagar agora.</p>');
  };
  function pintarGuias() {
    const falta = Object.keys(GUIAS).filter(id => !pagas.has(id));
    const soma = falta.reduce((s, id) => s + GUIAS[id].valor, 0);
    const geral = um('.t-geral', palco);
    um('.m-veredito .m-h', geral).textContent = falta.length ? 'Você tem ' + falta.length + (falta.length > 1 ? ' guias' : ' guia') + ' a pagar' : 'Tudo em dia';
    todos('.m-veredito small', geral).at(-1).textContent = falta.length ? 'A próxima vence em 20/01' : 'Nenhuma guia a pagar';
    const resumo = todos('.m-resumo b', geral);
    resumo[0].innerHTML = reais(soma);
    resumo[1].textContent = falta.length ? '20/01' : 'Nenhum';
    porGuias(um('.m-duas > .m-card', geral), falta, false);
    const tela = um('.t-guias', palco);
    um('.m-titulo .m-bt', tela).textContent = novembro ? 'Novembro' : 'Dezembro';
    um('.m-duas > .m-card .m-h3', tela).textContent = novembro ? 'Pagas' : 'Guias do mês';
    porGuias(um('.m-duas > .m-card', tela), Object.keys(GUIAS), novembro);
    um('.m-dl', tela).innerHTML = [['Total a pagar', reais(novembro ? 0 : soma)], ['Total pago', reais(novembro ? 300 : 300 - soma)], ['Situação', novembro || !falta.length ? 'Em dia' : 'A vencer']].map(([a, b]) => '<span>' + a + '<b>' + b + '</b></span>').join('');
  }
  let guiaAberta = 'das';
  const verGuia = id => {
    guiaAberta = id;
    const g = GUIAS[id];
    const doMesPassado = novembro && um('#p-guias').checked;
    const paga = doMesPassado || pagas.has(id);
    abrir(g.nome, '<div class="m-papel"><div class="m-papel-alto">' + logo(g.logo) + '<span class="m-t"><small>Competência</small><b>' + (doMesPassado ? '11/2026' : '12/2026') + '</b></span><span class="m-selo ' + (paga ? 'bom">Pago' : 'aviso">A vencer') + '</span></div>'
      + linhas([['Vencimento', doMesPassado ? '20/12/2026' : '20/01/2027'], ['Valor', reais(g.valor)]]) + '<span class="m-barras"></span></div>',
    (paga ? '' : botao('ja-paguei', 'Já paguei')) + botao('copiar', 'Copiar código') + botao('baixar-guia', 'Baixar', { forte: true, valor: id, desenho: 'baixar' }));
  };

  // ---- enviar arquivo (documento ou comprovante)
  const TIPOS = { 'Extrato do banco': ['grafico', 'extrato-dezembro.pdf'], 'Nota fiscal': ['guia', 'nota-fiscal.xml'], 'Comprovante': ['visto', 'comprovante.pdf'], 'Outro documento': ['papel', 'documento.pdf'] };
  let tipo = 'Extrato do banco';
  const zona = texto => '<div class="m-soltar" data-f="escolher">' + icone('enviar') + '<b>' + texto + '</b><small>PDF, JPG, PNG, XML ou ZIP</small></div>';
  const janelaDeEnvio = () => abrir('Enviar documento', '<div class="m-tipos">' + Object.keys(TIPOS).map(t => '<span class="m-opcao' + (t === tipo ? ' on' : '') + '" data-f="tipo" data-v="' + t + '">' + icone(TIPOS[t][0]) + t + '</span>').join('') + '</div>' + zona('Toque para escolher o arquivo'));
  let pagando = '';
  const janelaDoComprovante = () => abrir('Já pagou esta guia?', '<p>' + GUIAS[pagando].nome + ' de ' + reais(GUIAS[pagando].valor) + ' sai da lista a pagar. Se quiser, mande o comprovante.</p>' + zona('Anexar o comprovante'), botao('guia', 'Voltar', { valor: pagando }) + botao('pagou', 'Só avisar que paguei', { forte: true }));
  const quitar = (id, texto) => { pagas.add(id); pintarGuias(); fechar(); avisar(texto); };
  const escolher = el => {
    const guia = pagando;
    const nome = guia ? 'comprovante-' + guia + '.pdf' : TIPOS[tipo][1];
    const doTipo = tipo;
    const enchendo = document.createElement('div');
    enchendo.className = 'm-subindo';
    enchendo.innerHTML = '<span class="m-arq">' + icone('papel') + '</span><span class="m-t"><b>' + nome + '</b><span class="m-barra"><i></i></span></span>';
    el.replaceWith(enchendo);
    window.setTimeout(() => {
      if (guia) { quitar(guia, 'Comprovante enviado ao escritório'); return; }
      const lista = um('.t-docs .m-tabela', palco);
      (um('.m-novo', lista) || um('.so-nota', lista))?.remove();
      lista.insertAdjacentHTML('afterbegin', '<div class="m-doc m-novo" data-f="doc"><span class="m-arq">' + icone(TIPOS[doTipo][0]) + '</span><span class="m-t"><b>' + doTipo + '</b><small>Enviado por você agora</small></span><span class="m-selo bom">Enviado</span></div>');
      if (enchendo.isConnected) ir('docs');
      avisar('Documento enviado ao escritório');
    }, 1300);
  };

  // ---- ver um documento
  let docAberto = null;
  const verDoc = doc => {
    docAberto = doc;
    const enviado = doc.classList.contains('m-novo');
    abrir(um('.m-t b', doc).textContent, '<div class="m-papel m-folha"><div class="m-papel-alto"><span class="m-arq">' + um('.m-arq', doc).innerHTML + '</span><span class="m-t"><b>Empresa Exemplo Ltda</b><small>' + um('.m-t small', doc).textContent + '</small></span></div>'
      + '<i style="width:46%"></i><i></i><i style="width:88%"></i><i style="width:94%"></i><i style="width:62%"></i></div>', enviado ? '' : botao('pedir-sobre', 'Tirar uma dúvida') + botao('baixar-doc', 'Baixar', { forte: true, desenho: 'baixar' }));
  };

  const filtrar = (nome, el) => {
    FAZER.prioridade('', el);
    const area = nome === 'DP' ? 'Departamento Pessoal' : nome;
    for (const d of todos('.t-docs .m-doc', palco)) d.hidden = nome !== 'Tudo' && um('.m-t small', d).textContent !== area;
  };

  // ---- departamento pessoal
  const PASSOS = [
    ['A pessoa', [['Nome completo', 'Colaborador 4'], ['CPF', '000.000.000-00'], ['Nascimento', '10/05/1998'], ['Estado civil', 'Solteiro(a)']]],
    ['Documento', [['RG', '00.000.000'], ['Órgão', 'SSP'], ['UF', 'MG'], ['Emissão', '02/03/2015']]],
    ['Contato e endereço', [['Celular', '(38) 90000-0000'], ['CEP', '39550-000'], ['Cidade', 'Taiobeiras'], ['UF', 'MG']]],
    ['O trabalho', [['Cargo', 'Atendente'], ['Salário', 'R$&nbsp;2.000,00'], ['Início', '18/01/2027'], ['Contrato', 'Experiência']]],
  ];
  const admissao = passo => abrir('Solicitar admissão', '<div class="m-passos">' + PASSOS.map(([nome], k) => '<span class="' + (k < passo ? 'feito' : k === passo ? 'on' : '') + '" data-f="admissao" data-v="' + k + '"><i>' + (k < passo ? icone('visto') : k + 1) + '</i></span>').join('') + '</div><b class="m-h3">' + PASSOS[passo][0] + '</b><div class="m-campos">' + PASSOS[passo][1].map(c => campo(...c)).join('') + '</div>',
    (passo ? botao('admissao', 'Voltar', { valor: passo - 1 }) : '') + (passo < 3 ? botao('admissao', 'Continuar', { forte: true, valor: passo + 1 }) : botao('admitir', 'Enviar ao escritório', { forte: true })));
  const PESSOAS = { 'Colaborador 1': ['Atendente', '03/02/2025', 'Pode tirar'], 'Colaborador 2': ['Vendas', '12/08/2024', 'Volta em 12/01'], 'Colaborador 3': ['Caixa', '01/10/2025', 'Pode tirar'] };
  const ferias = { quem: 'Colaborador 1', dias: '30', inicio: '01/02' };
  const fimDasFerias = () => {
    const [d, m] = ferias.inicio.split('/').map(Number);
    const fim = new Date(2027, m - 1, d + Number(ferias.dias) - 1);
    return String(fim.getDate()).padStart(2, '0') + '/' + String(fim.getMonth() + 1).padStart(2, '0');
  };
  const programarFerias = () => abrir('Programar férias', '<small>Quem vai tirar</small>' + opcoes('f-quem', ['Colaborador 1', 'Colaborador 3'], ferias.quem) + '<small>Quantos dias</small>' + opcoes('f-dias', ['30', '20', '15'], ferias.dias) + '<small>Começa em</small>' + opcoes('f-inicio', ['01/02', '15/02', '01/03'], ferias.inicio)
    + '<div class="m-mais">' + ferias.dias + ' dias, de ' + ferias.inicio + ' a ' + fimDasFerias() + '</div>', botao('fechar', 'Cancelar') + botao('marcar', 'Enviar ao escritório', { forte: true }));
  const ficha = nome => {
    const [cargo, entrada, situacao] = PESSOAS[nome];
    abrir(nome, linhas([['Cargo', cargo], ['Admissão', entrada], ['Contrato', 'CLT'], ['Férias', situacao]]), nome === 'Colaborador 2' ? '' : botao('ferias', 'Programar férias', { forte: true, valor: nome, desenho: 'calendario' }));
  };

  // ---- as solicitações: a lista, a conversa da aberta e a nova
  const ASSUNTOS = [
    ['Contratar um funcionário', 'gente'], ['Férias', 'calendario'], ['Demitir um funcionário', 'papel'],
    ['Tirar uma dúvida', 'balao'], ['Pedir um documento', 'pasta'], ['Outro assunto', 'caneta'],
  ];
  const FORMAS = {
    'Demitir um funcionário': ['Preciso desligar um colaborador. Como fazemos?', 'Vamos calcular a rescisão e já falamos com você.'],
    'Tirar uma dúvida': ['Como funciona o pró-labore?', 'É a retirada mensal do sócio. Podemos definir o valor juntos.'],
    'Pedir um documento': ['Preciso da declaração de faturamento.', 'A declaração já está nos seus documentos.'],
    'Outro assunto': ['A empresa vai mudar de endereço.', 'Certo. Mande o endereço novo e cuidamos da alteração.'],
  };
  let chamados = [
    { nome: 'Certidão negativa', desenho: 'papel', situacao: 'Respondido', falas: [['voce', 'Preciso da certidão para um cadastro.'], ['casa', 'A certidão já está nos seus documentos.']] },
    { nome: 'Programar férias', desenho: 'calendario', situacao: 'Em andamento', falas: [['voce', 'Quero marcar as férias de um colaborador.']] },
  ];
  let aberto = chamados[0];
  function pintarChamados() {
    um('.t-pedidos .m-tabela', palco).innerHTML = chamados.map((c, k) => '<div class="m-doc" data-f="chamado" data-v="' + k + '"><span class="m-tom">' + icone(c.desenho) + '</span><span class="m-t"><b>' + c.nome + '</b><small>Aberto por você</small></span><span class="m-selo ' + (c.situacao === 'Respondido' ? 'bom' : 'aviso') + '">' + c.situacao + '</span></div>'
      + (c === aberto ? '<div class="m-conversa">' + c.falas.slice(-3).map(([quem, texto]) => '<span class="m-fala ' + quem + '">' + (quem === 'casa' ? '<small>Escritório</small>' : '') + texto + '</span>').join('')
        + (c.situacao === 'Respondido' && c.falas.at(-1)[0] === 'casa' ? '<span class="m-escreve" data-f="responder"><span>Obrigado!</span>' + '<span class="m-bt m-bt-c">Enviar</span></span>' : '') + '</div>' : '')).join('');
  }
  /** A solicitação nova abre no alto da lista e o escritório responde logo depois, para a pessoa ver o caminho inteiro. */
  const pedir = (nome, desenho, fala, resposta) => {
    const c = { nome, desenho, situacao: 'Aberto', falas: [['voce', fala]] };
    chamados = [c, ...chamados].slice(0, 3);
    aberto = c;
    pintarChamados();
    ir('pedidos');
    avisar('Solicitação enviada');
    window.setTimeout(() => { c.situacao = 'Em andamento'; pintarChamados(); }, 2200);
    window.setTimeout(() => { c.situacao = 'Respondido'; c.falas.push(['casa', resposta]); pintarChamados(); avisar('O escritório respondeu'); }, 4600);
  };
  let assunto = '';
  const nova = () => abrir('Nova solicitação', '<p>Sobre o que é?</p><div class="m-assuntos">' + ASSUNTOS.map(([nome, desenho]) => '<span class="m-opcao" data-f="assunto" data-v="' + nome + '">' + icone(desenho) + nome + '</span>').join('') + '</div>');
  const escrever = nome => {
    assunto = nome;
    abrir(nome, campo('Mensagem', FORMAS[nome][0]) + '<small>Prioridade</small>' + opcoes('prioridade', ['Baixa', 'Normal', 'Alta'], 'Normal'), botao('nova', 'Voltar') + botao('enviar-pedido', 'Enviar', { forte: true }));
  };

  // ---- os avisos e a empresa
  const avisos = () => abrir('Notificações', [['guias', 'guia', 'Guia nova na área', 'DAS do Simples, vence em 20/01'], ['docs', 'papel', 'Documento novo', 'Balancete do mês'], ['pedidos', 'balao', 'Solicitação respondida', 'Certidão negativa']]
    .map(([parte, desenho, nome, texto]) => '<div class="m-doc" data-f="ir" data-v="' + parte + '"><span class="m-tom">' + icone(desenho) + '</span><span class="m-t"><b>' + nome + '</b><small>' + texto + '</small></span></div>').join(''));
  const EMPRESAS = { 'Empresa Exemplo Ltda': 'CNPJ 00.000.000/0000-00', 'Filial Exemplo Ltda': 'CNPJ 00.000.000/0001-00' };
  const nomeNoTopo = () => um('.m-topo .m-t b', palco);
  const empresas = () => abrir('Trocar de empresa', Object.entries(EMPRESAS).map(([nome, cnpj]) => '<div class="m-doc" data-f="empresa" data-v="' + nome + '"><span class="m-tom">' + icone('predio') + '</span><span class="m-t"><b>' + nome + '</b><small>' + cnpj + '</small></span>' + (nome === nomeNoTopo().textContent ? '<span class="m-selo bom">Aberta</span>' : '') + '</div>').join(''));

  const buscar = () => abrir('Buscar', '<span class="m-campo m-procura">' + icone('lupa') + '<b>Guia, documento, solicitação ou funcionário</b></span>'
    + [['guias', 'guia', 'DAS do Simples', 'Guias'], ['docs', 'grafico', 'Balancete do mês', 'Documentos'], ['dp', 'gente', 'Colaborador 1', 'Departamento pessoal']]
      .map(([parte, desenho, nome, texto]) => '<div class="m-doc" data-f="ir" data-v="' + parte + '"><span class="m-tom">' + icone(desenho) + '</span><span class="m-t"><b>' + nome + '</b><small>' + texto + '</small></span></div>').join(''));

  const FAZER = {
    fechar, ir, nova, admissao: v => admissao(Number(v)), guia: verGuia,
    zap: () => window.open(um('.hero-acoes a').href, '_blank', 'noopener'),
    menu: () => apar.classList.toggle('com-menu'),
    sino: () => { um('.m-sino > i', palco)?.remove(); avisos(); }, empresas, buscar, filtrar,
    recente: () => verDoc(um('.t-docs .m-doc:not(.m-novo)', palco)),
    empresa: v => { nomeNoTopo().textContent = v; um('.m-topo .m-t small', palco).textContent = EMPRESAS[v]; fechar(); avisar(v); },
    'baixar-guia': v => { fechar(); avisar(GUIAS[v].nome + ' baixado'); },
    copiar: () => avisar('Código de barras copiado'),
    'ja-paguei': () => { pagando = guiaAberta; janelaDoComprovante(); },
    pagou: () => quitar(pagando, 'Guia marcada como paga'),
    mes: () => { novembro = !novembro; pintarGuias(); },
    enviar: () => { pagando = ''; janelaDeEnvio(); },
    tipo: v => { tipo = v; janelaDeEnvio(); },
    escolher: (v, el) => escolher(el),
    doc: (v, el) => verDoc(el),
    'baixar-doc': () => {
      const selo = um('.m-selo', docAberto);
      selo.classList.remove('aviso');
      selo.textContent = 'Baixado';
      um('.m-ic', docAberto).innerHTML = icone('visto');
      fechar();
      avisar(um('.m-t b', docAberto).textContent + ' baixado');
    },
    'pedir-sobre': () => pedir('Dúvida: ' + um('.m-t b', docAberto).textContent, 'balao', 'Podem me explicar este documento?', 'Claro! Vamos te chamar para olhar juntos.'),
    admitir: () => pedir('Admissão: Colaborador 4', 'gente', 'Atendente, início em 18/01/2027.', 'Recebemos os dados. A admissão está sendo preparada.'),
    pessoa: (v, el) => ficha(um('.m-t b', el).textContent),
    ferias: v => { if (v) ferias.quem = v; programarFerias(); },
    'f-quem': v => { ferias.quem = v; programarFerias(); },
    'f-dias': v => { ferias.dias = v; programarFerias(); },
    'f-inicio': v => { ferias.inicio = v; programarFerias(); },
    marcar: () => pedir('Férias: ' + ferias.quem, 'calendario', ferias.dias + ' dias, de ' + ferias.inicio + ' a ' + fimDasFerias() + '.', 'Férias programadas. O recibo vai para os documentos.'),
    chamado: v => { aberto = aberto === chamados[v] ? null : chamados[v]; pintarChamados(); },
    responder: () => { aberto.falas.push(['voce', 'Obrigado!']); pintarChamados(); },
    assunto: v => { if (v === 'Contratar um funcionário') admissao(0); else if (v === 'Férias') programarFerias(); else escrever(v); },
    prioridade: (v, el) => { for (const o of el.parentElement.children) o.classList.toggle('on', o === el); },
    'enviar-pedido': () => pedir(assunto, ASSUNTOS.find(a => a[0] === assunto)[1], ...FORMAS[assunto]),
  };
  // as peças que já estão no HTML ganham a sua ação aqui; as que nascem depois já trazem a delas
  const LIGAR = [
    ...['geral', 'docs', 'guias', 'dp', 'pedidos'].map(p => ['.mi-' + p, 'ir', p]),
    ['.solto-c', 'ir', 'guias'], ['.solto-d', 'ir', 'docs'], ['.solto-e', 'ir', 'pedidos'],
    ['.t-geral .m-veredito .m-bt-c', 'ir', 'guias'], ['.ma-geral', 'ir', 'geral'], ['.ma-docs', 'ir', 'docs'], ['.ma-guias', 'ir', 'guias'], ['.ma-pedidos', 'ir', 'pedidos'], ['.ma-mais', 'menu'],
    ['.m-topo .so-cel, .m-topo .so-largo, .m-topo .m-t', 'empresas'], ['.m-lupa', 'buscar'], ['.m-sino', 'sino'], ['.m-bt-zap', 'zap'],
    ['.t-geral .m-soltar, .m-enviar, .t-docs .m-titulo .m-bt', 'enviar'], ['.t-docs .m-doc', 'doc'],
    ['.t-geral .m-cabeca .m-todas', 'ir', 'guias'], ['.m-recentes .m-todas', 'ir', 'docs'], ['.m-recentes .m-doc', 'recente'], ['.m-bt-ferias', 'ferias'], ['.t-guias .m-titulo .m-bt', 'mes'],
    ['.t-dp .m-titulo .m-bt-c', 'admissao', '0'], ['.t-dp .m-doc', 'pessoa'], ['.t-pedidos .m-titulo .m-bt', 'nova'],
  ];
  for (const [seletor, acao, valor = ''] of LIGAR) {
    for (const el of todos(seletor, palco)) { el.dataset.f = acao; el.dataset.v = valor; }
  }
  for (const el of todos('.t-docs .m-filtros .m-opcao', palco)) { el.dataset.f = 'filtrar'; el.dataset.v = el.textContent; }
  todos('.t-geral .m-guia, .t-guias .m-guia', palco).forEach((el, k) => { el.dataset.f = 'guia'; el.dataset.v = k % 2 ? 'fgts' : 'das'; });
  palco.classList.add('viva');

  let mexeu = false;
  palco.addEventListener('click', evento => {
    const el = evento.target.closest('[data-f]');
    if (!mexeu && (el || visor.contains(evento.target))) {
      // no primeiro toque a guia deixa de ser paga sozinha pelo passeio: daqui em diante quem paga é a pessoa
      mexeu = true;
      if (!ac.classList.contains('antes')) pagas.add('das');
      ac.classList.remove('antes');
      palco.classList.add('mexida');
      const acao = el && [el.dataset.f, el.dataset.v, el];
      pintarGuias();
      pintarChamados();
      if (acao) FAZER[acao[0]](acao[1], acao[2]);
      return;
    }
    if (el) FAZER[el.dataset.f](el.dataset.v, el);
    else if (evento.target === janela) fechar();
    else if (!janela.contains(evento.target)) apar.classList.remove('com-menu');
  });
}

/** O formulário de "Como começar": o botão abre a janela, e enviar abre o WhatsApp do escritório com as respostas já escritas.
    Nada é guardado nem mandado a mais ninguém. Fecha no X, no Esc e clicando fora. Num navegador sem <dialog>, o botão continua
    sendo o link do WhatsApp. */
function formulario() {
  const janela = um('#formulario');
  if (!janela || !janela.showModal) return;
  const form = um('form', janela);
  const erro = um('.ficha-erro', janela);
  const nome = form.elements.namedItem('nome');
  const acusar = falta => {
    erro.hidden = !falta;
    nome.setAttribute('aria-invalid', String(falta));
  };
  for (const b of todos('[data-formulario]')) {
    b.setAttribute('role', 'button');
    b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', evento => { evento.preventDefault(); acusar(false); janela.showModal(); });
    b.addEventListener('keydown', evento => { if (evento.key === ' ') { evento.preventDefault(); b.click(); } });
  }
  um('.ficha-fechar', janela).addEventListener('click', () => janela.close());
  // fora: só quando o dedo ou o mouse também desceu fora (selecionar um texto e soltar na borda não fecha)
  let desceuFora = false;
  janela.addEventListener('pointerdown', evento => { desceuFora = evento.target === janela; });
  janela.addEventListener('click', evento => { if (desceuFora && evento.target === janela) janela.close(); });
  nome.addEventListener('input', () => { if (nome.value.trim()) acusar(false); });
  form.addEventListener('submit', evento => {
    evento.preventDefault();
    const campo = qual => form.elements.namedItem(qual).value.trim();
    if (!campo('nome')) { acusar(true); nome.focus(); return; }
    const linhas = ['Olá! Vim pelo site da Nilma Contabilidade.', '', 'Assunto: ' + campo('assunto'), 'Nome: ' + campo('nome')];
    if (campo('cidade')) linhas.push('Cidade: ' + campo('cidade'));
    if (campo('mensagem')) linhas.push('', campo('mensagem'));
    window.open('https://wa.me/5538984221364?text=' + encodeURIComponent(linhas.join('\n')), '_blank', 'noopener');
    janela.close();
  });
}

// ------------------------------------------------------------------ começo

pilula();
areaDoCliente();
maqueteViva();
respostas();
passarDepartamentos();
formulario();
if (semMovimento) {
  raiz.classList.remove('abre', 'monta');
} else {
  window.addEventListener('beforeprint', completarTudo);
  window.matchMedia('print').addEventListener('change', papel => { if (papel.matches) completarTudo(); });
  numeros();
  abertura();
  profundidade();
  departamentos();
  escritorio();
  fraseQueAcende();
  comQuem();
  comoComecar();
  duvidas();
  // no notebook o contato e a faixa "Quer trabalhar conosco?" aparecem juntos na tela: uma cena por vez
  const fimDaPagina = emFila();
  contato(fimDaPagina);
  trabalheConosco(fimDaPagina);
  botoes();
}
