// Peças pequenas da Conferência, com as mesmas classes do CSS original.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type DragEvent, type KeyboardEvent as TeclaDoReact, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { animate, cleanInlineStyles, spring, stagger } from 'animejs';
import { emAbaEscondida } from './abasDaCasca';
import { animacoesPedidas, useIndicador, useNumeroAnimado } from './animacao';
import { Icone, type NomeIcone } from './icones';
import { entrarNoMenu, entrarPeloTab, teclaNoMenu, type Digitado } from './menuTeclado';

/** Quanto o alerta fica no topo (Vitor, 08/10/2026: "suma depois de 3 segundos"); com o mouse em cima, para. */
export const TEMPO_DO_ALERTA = 3000;

/**
 * O lugar dos alertas: a faixa acima do cabeçalho da Casca de fora (a da página toda: dentro da etapa, a ferramenta tem a
 * dela, no meio da página; Vitor, 13/10/2026: "ponta a ponta da página, no topo"); sem Casca, uma faixa fixa no alto.
 */
function faixaDosAlertas(): HTMLElement {
  const profundidade = (el: Element) => { let n = 0; for (let p = el.parentElement; p; p = p.parentElement) n++; return n; };
  const daCasca = Array.from(document.querySelectorAll<HTMLElement>('.alertas-topo')).filter(el => !el.classList.contains('alertas-soltos') && !emAbaEscondida(el))
    .sort((a, b) => profundidade(a) - profundidade(b))[0];
  if (daCasca) return daCasca;
  let solta = document.getElementById('alertas-soltos');
  if (!solta) {
    solta = document.createElement('div');
    solta.id = 'alertas-soltos';
    solta.className = 'acima-do-cabecalho alertas-soltos';
    solta.setAttribute('aria-live', 'polite');
    document.body.appendChild(solta);
  }
  return solta;
}

/**
 * Aviso numa caixa (.alert); tom "ok" = verde. Desde 08/10/2026 (Vitor: "mude esses avisos tudo para o topo da página,
 * acima do cabeçalho, e suma depois de 3 segundos ou um x no final para o usuário fechar, faça uma animação de entrada";
 * "uma barra que ocupe toda a parte superior do cabeçalho, que use apenas uma linha"): vira a faixa de ponta a ponta acima
 * do cabeçalho, numa linha e sem o ícone, entra descendo, some em 3 s (o mouse em cima segura) ou no ×; quando some, chama
 * o onFechar.
 * Aparece de novo quando o título ou o texto mudam, ou quando a tela abre outra vez. naLinha: na própria tela (o catálogo).
 * A pergunta (pergunta, ou o título que acaba em "?") não some nem tem ×: fica até a pessoa responder (Vitor, 08/10/2026).
 */
export function Alerta(p: { titulo: string; texto?: ReactNode; tom?: 'ok'; /** no lugar do ícone do tom (na linha) */ icone?: NomeIcone; children?: ReactNode; onFechar?: () => void; naLinha?: boolean; pergunta?: boolean; className?: string }) {
  // o X do aviso na linha (30/11/2026: "não tem um botão de limpar"): a caixa recebe o fechar com o nome dela
  if (p.naLinha) return <CaixaDoAlerta {...p} fechar={p.onFechar} />;
  return <AlertaNoTopo key={p.titulo + '|' + (typeof p.texto === 'string' || typeof p.texto === 'number' ? p.texto : '')} {...p} />;
}

function CaixaDoAlerta({ titulo, texto, tom, icone, children, fechar, className }: { titulo: string; texto?: ReactNode; tom?: 'ok'; icone?: NomeIcone; children?: ReactNode; fechar?: () => void; className?: string }) {
  return (
    <div className={'alert' + (tom === 'ok' ? ' alert-ok' : '') + (className ? ' ' + className : '')} role="status">
      <Icone nome={icone || (tom === 'ok' ? 'checkCircle' : 'alert')} />
      <div>
        {titulo && <p className="alert-title">{titulo}</p>}
        {texto != null && texto !== '' && <p className="alert-text">{texto}</p>}
        {children}
      </div>
      {fechar && <button type="button" className="alert-x" title="Fechar" aria-label="Fechar" onClick={fechar}>×</button>}
    </div>
  );
}

function AlertaNoTopo({ titulo, texto, tom, children, onFechar, pergunta }: { titulo: string; texto?: ReactNode; tom?: 'ok'; children?: ReactNode; onFechar?: () => void; pergunta?: boolean }) {
  const fica = pergunta ?? /\?\s*$/.test(titulo);
  const [fase, setFase] = useState<'aberto' | 'saindo' | 'fechado'>('aberto');
  // o lugar depois de montar (no primeiro desenho a Casca ainda não está na página)
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setAlvo(faixaDosAlertas()); }, []);
  const [segura, setSegura] = useState(false);
  const aoFechar = useRef(onFechar);
  useEffect(() => { aoFechar.current = onFechar; });
  // 3 s e sai (o mouse em cima segura; ao tirar, conta de novo)
  useEffect(() => {
    if (fase !== 'aberto' || segura || fica) return;
    const t = setTimeout(() => setFase('saindo'), TEMPO_DO_ALERTA);
    return () => clearTimeout(t);
  }, [fase, segura, fica]);
  // a saída (sobe e apaga, 200 ms) e só então some da tela
  useEffect(() => {
    if (fase !== 'saindo') return;
    const t = setTimeout(() => { setFase('fechado'); aoFechar.current?.(); }, 200);
    return () => clearTimeout(t);
  }, [fase]);
  if (fase === 'fechado' || !alvo) return null;
  return createPortal(
    <div className={'alerta-linha alerta-no-topo' + (fase === 'saindo' ? ' saindo' : '')} onMouseEnter={() => setSegura(true)} onMouseLeave={() => setSegura(false)}>
      <CaixaDoAlerta titulo={titulo} texto={texto} tom={tom} fechar={fica ? undefined : () => setFase('saindo')}>{children}</CaixaDoAlerta>
    </div>,
    alvo,
  );
}

/**
 * Mensagem flutuante de importação: some sozinha em 3,7 s, tem ×, e fecha ao trocar de tela
 * (o componente sai da tela junto). id = o do CSS original (#planoMsg, #msgEnt, #msgSai, #msgPrest, #msgTom).
 */
export function MensagemFlutuante({ id, children, onFechar, chave, duracao = 3700, className }: {
  id: string; children: ReactNode | null; onFechar: () => void; chave: number;
  /** em ms; null = só fecha no × */
  duracao?: number | null;
  className?: string;
}) {
  useEffect(() => {
    if (!children || duracao === null) return;
    const t = setTimeout(onFechar, duracao);
    return () => clearTimeout(t);
  }, [children, chave, onFechar, duracao]);
  return <div id={id} className={className} style={className ? undefined : { marginBottom: 16 }}>{children}</div>;
}

/**
 * Campo "Escolher arquivo" (.file-picker) com × para tirar.
 * semCaixa: só o campo escondido, para a tela que desenha o próprio gatilho (um label com htmlFor={id}, um botão que chama
 * ref.current.click() ou a área de soltar); ele limpa a cada escolha, para dar para escolher o mesmo arquivo de novo
 * (revisão da UI, 16/10/2026: eram 25 <input type="file"> feitos à mão, cada um do seu jeito).
 */
export function CampoArquivo({ id, arquivo = null, onEscolher, onEscolherVarios, aceitar, oculto, abrirAgora, semCaixa, multiplo, semFoco, desabilitado, ref }: {
  id?: string;
  arquivo?: File | null;
  onEscolher?: (f: File | null) => void;
  /** com multiplo: todos os escolhidos (lista vazia se a pessoa cancelar) */
  onEscolherVarios?: (fs: File[]) => void;
  aceitar: string;
  oculto?: boolean;
  /** muda de valor → abre a janela de escolher arquivo (Reimportar) */
  abrirAgora?: number;
  semCaixa?: boolean;
  multiplo?: boolean;
  /** fora do Tab (o gatilho da tela é que recebe o foco) */
  semFoco?: boolean;
  desabilitado?: boolean;
  ref?: Ref<HTMLInputElement>;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  // sem id, o rótulo "Escolher arquivo" não acha o campo (htmlFor) e o clique não abre a janela (23/10/2026: o
  // Importar extrato do Financeiro): o id vem daqui quando a tela não passa um
  const idProprio = useId();
  const idDoCampo = id || idProprio;
  useEffect(() => { if (abrirAgora) input.current?.click(); }, [abrirAgora]);
  useEffect(() => { if (!arquivo && input.current && !semCaixa) input.current.value = ''; }, [arquivo, semCaixa]);
  const ligar = (el: HTMLInputElement | null) => {
    input.current = el;
    if (typeof ref === 'function') ref(el); else if (ref) (ref as { current: HTMLInputElement | null }).current = el;
  };
  const campo = (
    <input ref={ligar} type="file" id={idDoCampo} accept={aceitar} multiple={multiplo} className="sr-only" disabled={desabilitado}
      tabIndex={semFoco ? -1 : undefined} aria-hidden={semFoco ? 'true' : undefined}
      onChange={ev => {
        const fs = Array.from(ev.target.files || []);
        if (semCaixa) ev.target.value = '';
        if (multiplo) onEscolherVarios?.(fs); else onEscolher?.(fs[0] || null);
      }} />
  );
  if (semCaixa) return campo;
  return (
    <>
      <label className={'file-picker' + (arquivo ? ' has-file' : '')} htmlFor={idDoCampo} hidden={oculto}>
        <span><Icone nome="upload" /></span>
        <span className="file-picker-name">{arquivo ? arquivo.name : 'Escolher arquivo'}</span>
        {arquivo && (
          <button type="button" className="file-clear" title="Remover arquivo" aria-label={'Remover o arquivo ' + arquivo.name} onClick={ev => { ev.preventDefault(); ev.stopPropagation(); onEscolher?.(null); }}>×</button>
        )}
      </label>
      {campo}
    </>
  );
}

/** Seletor interno (.steps / .step-pill). Opção travada = apagada, clicar chama onTravada. */
export function Segmentado<T extends string>({ valor, opcoes, onMudar, id }: {
  valor: T;
  /**
   * ponto: o pontinho vermelho de "falta configurar" (o texto vai na dica; Vitor, 08/10/2026); icone: a logo antes do nome
   * (12/11/2026, o WhatsApp no Envio das guias do Fiscal); soIcone: só a logo, o nome na dica e no leitor de tela (30/11/2026,
   * o Envio das guias: "coloca so a logo ao invez do nome")
   */
  opcoes: { valor: T; rotulo: string; oculta?: boolean; travada?: string | false; ponto?: string; icone?: ReactNode; soIcone?: boolean }[];
  onMudar: (v: T) => void;
  id?: string;
}) {
  // o fundo da opção escolhida desliza até ela (animejs, do jeito do app)
  const trilho = useIndicador<HTMLDivElement>('.step-pill[aria-current="true"]', [valor, opcoes.length], 'fundo');
  return (
    <div ref={trilho} className="steps com-indicador" id={id}>
      {opcoes.filter(o => !o.oculta).map(o => (
        <button key={o.valor} type="button" className={'step-pill' + (o.travada ? ' is-locked' : '') + (o.soIcone && o.icone ? ' so-icone' : '')} aria-current={o.valor === valor ? 'true' : 'false'} aria-pressed={o.valor === valor}
          aria-disabled={o.travada ? 'true' : undefined} title={o.travada || o.ponto || (o.soIcone && o.icone ? o.rotulo : undefined)} aria-label={o.soIcone && o.icone ? o.rotulo : undefined} onClick={() => onMudar(o.valor)}>
          {o.icone}{o.soIcone && o.icone ? null : o.rotulo}{o.ponto && <span className="ponto-vermelho" aria-label={o.ponto} />}
        </button>
      ))}
    </div>
  );
}

/**
 * A escolha em blocos com ícone, em grupos com título (12/11/2026, as Ferramentas de documentos: "deixa essa seleção
 * mais bonita" — eram nove abas numa barra só): cada opção é um bloco com o ícone num quadradinho e o nome embaixo; o
 * escolhido tem a borda e o fundo suave da cor de destaque, que deslizam até o clicado (o indicador do Segmentado).
 */
export function BlocosDeEscolha<T extends string>({ valor, grupos, onMudar, rotulo }: {
  valor: T;
  grupos: { titulo: string; opcoes: { valor: T; rotulo: string; icone: NomeIcone; dica?: string }[] }[];
  onMudar: (v: T) => void;
  /** o nome do conjunto, para o leitor de tela */
  rotulo?: string;
}) {
  const trilho = useIndicador<HTMLDivElement>('.bloco-escolha[aria-current="true"]', [valor, grupos.length], 'fundo');
  return (
    <div ref={trilho} className="blocos-escolha com-indicador" role="group" aria-label={rotulo}>
      {grupos.map(g => (
        <div key={g.titulo} className="blocos-escolha-grupo">
          <span className="blocos-escolha-titulo">{g.titulo}</span>
          <div className="blocos-escolha-opcoes">
            {g.opcoes.map(o => (
              <button key={o.valor} type="button" className="bloco-escolha" aria-current={o.valor === valor ? 'true' : 'false'} aria-pressed={o.valor === valor}
                title={o.dica} onClick={() => onMudar(o.valor)}>
                <span className="bloco-escolha-icone"><Icone nome={o.icone} /></span>
                <span className="bloco-escolha-nome">{o.rotulo}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Um número da faixa (.stat). */
/** sub: a linha de baixo, pequena (a comparação com o período anterior, a Variação; 23/10/2026) */
export function Stat({ rotulo, valor, cor, grande = true, sub }: { rotulo: string; valor: ReactNode; cor?: 'entrada' | 'saida'; grande?: boolean; sub?: ReactNode }) {
  return (
    <div className="stat">
      <p className="stat-label">{rotulo}</p>
      <p className={'stat-value' + (cor ? ' cor-' + cor : '')} style={grande ? undefined : { fontSize: 16 }}>
        {typeof valor === 'string' || typeof valor === 'number' ? <NumeroQueConta texto={String(valor)} /> : valor}
      </p>
      {sub != null && <div className="stat-comparacao">{sub}</div>}
    </div>
  );
}

/**
 * Esqueleto de carregamento: o desenho do que vai chegar (linhas, ou os cartões dos números), em cinza, com um brilho
 * que passa — no lugar de "Lendo…" ou da tela vazia. Menos movimento: fica parado.
 */
export function Esqueleto({ linhas = 3, numeros = 0, className }: { linhas?: number; numeros?: number; className?: string }) {
  const larguras = [92, 74, 84, 58, 68];
  return (
    <div className={'esqueleto' + (className ? ' ' + className : '')} role="status" aria-label="Carregando">
      {numeros > 0 && (
        <div className="esqueleto-numeros">
          {Array.from({ length: numeros }, (_, i) => <span key={i} className="esqueleto-cartao"><span className="esqueleto-linha" style={{ width: '50%' }} /><span className="esqueleto-linha grande" style={{ width: '35%' }} /></span>)}
        </div>
      )}
      {Array.from({ length: linhas }, (_, i) => <span key={i} className="esqueleto-linha" style={{ width: larguras[i % larguras.length] + '%' }} />)}
    </div>
  );
}

/** Um número que conta até o valor quando aparece e quando muda (texto que não é número fica como está). */
export function NumeroQueConta({ texto }: { texto: string }) {
  const ref = useNumeroAnimado(texto);
  return <span ref={ref} className="numero-que-conta" />;
}

/**
 * Chave Sim/Não (.toggle-switch). O texto em pt-BR ((revisão da UI, 18/10/2026): era "On/Off"); as duas palavras ficam uma em cima da
 * outra e só a da vez aparece, então a largura é sempre a da maior e a chave não pula ao trocar.
 */
/** semTexto: só a chave, sem o "Sim"/"Não" ao lado (o múltiplo do minimum, 25/11/2026: "Tira esse sim e nao daqui") */
export function Interruptor({ ligado, onMudar, rotulo, semTexto }: { ligado: boolean; onMudar: () => void; rotulo: string; semTexto?: boolean }) {
  return (
    <button type="button" className="toggle-switch" role="switch" aria-checked={ligado} aria-label={rotulo} onClick={onMudar}>
      {!semTexto && <span className="toggle-txt" aria-hidden="true"><span className={ligado ? undefined : 'toggle-txt-fora'}>Sim</span><span className={ligado ? 'toggle-txt-fora' : undefined}>Não</span></span>}
      <span className="toggle-track"><span className="toggle-knob" /></span>
    </button>
  );
}

/**
 * Botão de ação que mostra spinner + texto no gerúndio enquanto trabalha. O `disabled` de quem chama vai por último junto
 * com o carregando (revisão da UI, 16/10/2026: o {...resto} vinha depois e um disabled={false} destravava o botão no meio
 * do trabalho, deixando o clique duplo mandar duas vezes).
 */
export function BotaoAcao({ carregando, textoCarregando, className = 'btn btn-primary', children, disabled, ...resto }: {
  carregando?: boolean; textoCarregando?: string; className?: string; children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={className} {...resto} disabled={carregando || disabled} aria-busy={carregando || undefined}>
      {carregando ? <><span className="btn-spinner" />{textoCarregando}</> : children}
    </button>
  );
}

/**
 * A dica (Vitor, 13/10/2026: "as explicações são desnecessárias ficarem aparecendo; um ícone de interrogação que, quando
 * passa o mouse, mostra"): o "?" ao lado do rótulo e o balão com o texto ao passar o mouse ou ao focar pelo teclado.
 * Perto da borda direita o balão abre para a esquerda (revisão da UI, 16/10/2026: no Cadastro › Sistema ele saía cortado
 * e a página ganhava rolagem de lado).
 */
export function Dica({ texto }: { texto: ReactNode }) {
  const [aEsquerda, setAEsquerda] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const medir = (el: HTMLElement | null) => { if (el) setAEsquerda(el.getBoundingClientRect().left + 336 > document.documentElement.clientWidth); };
  // já ao aparecer: o balão escondido também conta na largura da página
  useLayoutEffect(() => { medir(ref.current); }, []);
  return (
    <span ref={ref} className={'dica' + (aEsquerda ? ' a-esquerda' : '')} tabIndex={0} role="note" aria-label={typeof texto === 'string' ? texto : undefined}
      onMouseEnter={e => medir(e.currentTarget)} onFocus={e => medir(e.currentTarget)}>
      <Icone nome="ajuda" />
      <span className="dica-balao" role="tooltip">{texto}</span>
    </span>
  );
}

/**
 * As configurações no estilo do Notion (Vitor, 14/10/2026: "melhorando a parametrização no estilo do Notion"): a seção é
 * um título com uma linha fina embaixo; cada opção é uma linha solta (sem caixa) com o nome, a descrição curta em cinza e
 * o controle encostado à direita.
 */
export function ConfigSecao({ titulo, acao, children }: { titulo: ReactNode; acao?: ReactNode; children: ReactNode }) {
  return (
    <section className="cfg-secao">
      <div className="cfg-secao-topo"><h3>{titulo}</h3>{acao && <span className="cfg-secao-acao">{acao}</span>}</div>
      <div className="cfg-linhas">{children}</div>
    </section>
  );
}

export function ConfigLinha({ titulo, descricao, children, aviso }: { titulo: ReactNode; descricao?: ReactNode; children?: ReactNode; aviso?: ReactNode }) {
  return (
    <div className="cfg-linha">
      <div className="cfg-linha-texto">
        <span className="cfg-linha-titulo">{titulo}</span>
        {descricao && <span className="cfg-linha-desc">{descricao}</span>}
        {aviso && <span className="cfg-linha-aviso">{aviso}</span>}
      </div>
      {children != null && <div className="cfg-linha-controle">{children}</div>}
    </div>
  );
}

/**
 * O × de fechar janela, gaveta ou painel: uma peça só (revisão da UI, 16/10/2026: eram cinco desenhos, drawer-x, modal-x,
 * icon-btn-sm, btn-ghost cad-janela-x e gm-fechar). 32 px sem borda, o fundo aparece ao passar o mouse; sempre com nome.
 * canto: preso no canto de cima da janela (o .modal-x das janelas do meio).
 */
export function BotaoFechar({ onClick, rotulo = 'Fechar', canto, className, disabled, autoFocus, ref }: {
  onClick: () => void; rotulo?: string; canto?: boolean; className?: string; disabled?: boolean; autoFocus?: boolean; ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button ref={ref} type="button" className={'janela-x' + (canto ? ' modal-x' : '') + (className ? ' ' + className : '')} aria-label={rotulo} title={rotulo + ' (Esc)'}
      disabled={disabled} autoFocus={autoFocus} onClick={onClick}>
      <Icone nome="x" />
    </button>
  );
}

/**
 * O vazio do catálogo (.gh-blank): o ícone, o título e a explicação, no meio. compacto: dentro de cartões estreitos,
 * células e janelas pequenas (menos espaço, letra menor). Revisão da UI, 16/10/2026: eram ~40 <p class="empty"> soltos.
 */
export function Vazio({ titulo, texto, icone = 'search', compacto, children, onTentarDeNovo }: { titulo?: ReactNode; texto?: ReactNode; icone?: NomeIcone; compacto?: boolean; children?: ReactNode;
  /** o erro (revisão da UI, 18/10/2026: "erro com uma mensagem clara e um botão de tentar de novo") */
  onTentarDeNovo?: () => void }) {
  return (
    <div className={'gh-blank' + (compacto ? ' compacto' : '') + (onTentarDeNovo ? ' erro' : '')} role={onTentarDeNovo ? 'alert' : 'status'}>
      <Icone nome={icone} />
      {titulo != null && titulo !== '' && <h4>{titulo}</h4>}
      {texto != null && texto !== '' && <p>{texto}</p>}
      {(children || onTentarDeNovo) && <div className="gh-blank-acoes">{children}{onTentarDeNovo && <button type="button" className="btn btn-outline" onClick={onTentarDeNovo}><Icone nome="repeat" />Tentar de novo</button>}</div>}
    </div>
  );
}

/** Ícone clicável (.icon-btn). */
export function BotaoIcone({ icone, titulo, pequeno, className, ...resto }: { icone: NomeIcone; titulo: string; pequeno?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={'icon-btn' + (pequeno ? ' icon-btn-sm' : '') + (className ? ' ' + className : '')} title={titulo} aria-label={titulo} {...resto}>
      <Icone nome={icone} />
    </button>
  );
}

/** Campo de data dd/mm/aaaa com máscara. */
/**
 * O valor em reais (Vitor, 13/11/2026: "deixa algo interativo no valor, ao inves de digitar, ou deixa um cifrao ja pronto"): o R$
 * fixo à esquerda e a máscara que enche da direita, sem precisar da vírgula (digitar 15000 dá 150,00). Devolve o texto já
 * formatado ("1.500,00"), que os leitores de valor do app entendem.
 */
export function CampoReais({ valor, onMudar, rotulo, id, desabilitado, placeholder = '0,00', autoFocus }: {
  valor: string; onMudar: (v: string) => void; rotulo: string; id?: string; desabilitado?: boolean; placeholder?: string; autoFocus?: boolean;
}) {
  const formatar = (texto: string) => {
    const centavos = Number(texto.replace(/\D/g, '').slice(0, 13) || '0');
    return centavos ? (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
  };
  return (
    <label className={'campo-reais' + (desabilitado ? ' desabilitado' : '')}>
      <span className="campo-reais-cifrao" aria-hidden="true">R$</span>
      <input type="text" id={id} inputMode="numeric" value={valor} placeholder={placeholder} disabled={desabilitado} aria-label={rotulo} autoFocus={autoFocus}
        onChange={ev => onMudar(formatar(ev.target.value))} />
    </label>
  );
}

export function CampoData({ valor, onMudar, rotulo, id, onEnter }: { valor: string; onMudar: (v: string) => void; rotulo: string; id?: string; onEnter?: () => void }) {
  return (
    <input type="text" className="data-mask" id={id} value={valor} placeholder="dd/mm/aaaa" inputMode="numeric" maxLength={10} aria-label={rotulo}
      onChange={ev => {
        let v = ev.target.value.replace(/\D/g, '').slice(0, 8);
        if (v.length > 4) v = v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4);
        else if (v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2);
        onMudar(v);
      }}
      onKeyDown={ev => { if (ev.key === 'Enter' && onEnter) onEnter(); }} />
  );
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/**
 * Escolha de mês ("AAAA-MM"), no lugar do <input type="month"> do navegador (que no tema escuro fica
 * cinza e sem jeito): ‹ e › andam um mês; o meio mostra "Agosto de 2026" e abre a grade dos 12 meses,
 * com o ano ao lado. Mês depois de `max` fica travado.
 */
export function SeletorMes({ valor, onMudar, id, rotulo, max, semValor }: { valor: string; onMudar: (v: string) => void; id?: string; rotulo: string; max?: string; /** o texto do botão com o valor vazio */ semValor?: string }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const m = /^(\d{4})-(\d{2})$/.exec(valor);
  const ano = m ? Number(m[1]) : new Date().getFullYear();
  const mes = m ? Number(m[2]) : new Date().getMonth() + 1;
  const [anoGrade, setAnoGrade] = useState(ano);
  // perto da borda direita da tela, a grade abre alinhada à direita do botão (12/11/2026: saía cortada, sem Mar, Jun, Set e Dez)
  const [aDireita, setADireita] = useState(false);
  useLayoutEffect(() => {
    if (!aberto) return;
    const b = ref.current?.getBoundingClientRect();
    setADireita(!!b && b.left + 36 + 260 > window.innerWidth - 8);
  }, [aberto]);
  const chave = (a: number, n: number) => a + '-' + String(n).padStart(2, '0');
  const passou = (v: string) => !!max && v > max;
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false); };
    // clicou na ferramenta da etapa (outra página, num iframe): o clique não chega aqui, mas esta janela perde o foco
    // (Vitor, 02/10/2026: "quando clicar na aplicação, ele sai, sem precisar clicar no botão de novo")
    const saiu = () => setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    window.addEventListener('blur', saiu);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); window.removeEventListener('blur', saiu); };
  }, [aberto]);
  return (
    <div className="seletor-mes popover-wrap" ref={ref}>
      {/* sem as setas dos lados (Vitor, 02/10/2026): o mês se escolhe abrindo o seletor; em vermelho como todo botão de competência (Vitor, 09/11/2026: "para destacar") */}
      <button type="button" id={id} className="btn btn-primary seletor-mes-atual" aria-label={m || !semValor ? rotulo + ': ' + MESES[mes - 1] + ' de ' + ano : semValor} aria-haspopup="dialog" aria-expanded={aberto}
        onClick={() => { setAnoGrade(ano); setAberto(a => !a); }}>
        <Icone nome="calendar" /><span>{m || !semValor ? MESES[mes - 1] + ' de ' + ano : semValor}</span><Icone nome="caretDown" className="menu-seta" />
      </button>
      {aberto && (
        <div className={'popover seletor-mes-pop' + (aDireita ? ' direita' : '')} role="dialog" aria-label={rotulo}>
          <div className="seletor-mes-ano">
            <button type="button" className="btn btn-ghost" aria-label="Ano anterior" onClick={() => setAnoGrade(a => a - 1)}><Icone nome="chevronLeft" /></button>
            <b>{anoGrade}</b>
            <button type="button" className="btn btn-ghost" aria-label="Próximo ano" disabled={passou(chave(anoGrade + 1, 1))} onClick={() => setAnoGrade(a => a + 1)}><Icone nome="chevronRight" /></button>
          </div>
          <div className="seletor-mes-grade">
            {MESES.map((nome, i) => {
              const v = chave(anoGrade, i + 1);
              return (
                <button key={nome} type="button" className={'seletor-mes-item' + (v === valor ? ' active' : '')} aria-pressed={v === valor} disabled={passou(v)}
                  onClick={e => {
                    // a grade sai da tela já com o mês tocado marcado (a cópia que some guardava o de antes)
                    e.currentTarget.parentElement?.querySelector('.active')?.classList.remove('active');
                    e.currentTarget.classList.add('active');
                    onMudar(v); setAberto(false);
                  }}>
                  {nome.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Estado local que volta ao valor inicial quando a chave muda (ex.: trocar de empresa). */
export function useEstadoPorChave<T>(chave: string, inicial: T): [T, (v: T | ((a: T) => T)) => void] {
  const [estado, setEstado] = useState<{ chave: string; v: T }>({ chave, v: inicial });
  const v = estado.chave === chave ? estado.v : inicial;
  const set = (x: T | ((a: T) => T)) => setEstado(s => ({ chave, v: typeof x === 'function' ? (x as (a: T) => T)(s.chave === chave ? s.v : inicial) : x }));
  return [v, set];
}

/** Campo "Escolher arquivos" (.file-picker) que aceita vários de uma vez; cada escolha soma à lista de quem chama. */
export function CampoArquivos({ id, onEscolher, aceitar, rotulo = 'Escolher arquivos', compacto, desabilitado, camera }: {
  id: string;
  onEscolher: (fs: File[]) => void;
  aceitar: string;
  rotulo?: string;
  /** só o ícone de importar no lugar da caixa tracejada (listas); o rótulo vira a dica (Vitor, 02/10/2026) */
  compacto?: boolean;
  desabilitado?: boolean;
  /** a foto da entrega (16/10/2026, como o Entregas): um arquivo só, e no celular abre a câmera de trás */
  camera?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      {compacto ? (
        <label className={'icon-btn' + (desabilitado ? ' is-locked' : '')} htmlFor={id} title={rotulo} aria-label={rotulo} aria-disabled={desabilitado || undefined}>
          <Icone nome="upload" />
        </label>
      ) : (
        <label className="file-picker" htmlFor={id} aria-disabled={desabilitado || undefined}>
          <span><Icone nome={camera ? 'camera' : 'upload'} /></span>
          <span className="file-picker-name">{rotulo}</span>
        </label>
      )}
      <input ref={input} type="file" id={id} accept={aceitar} multiple={!camera} capture={camera ? 'environment' : undefined} className="sr-only" disabled={desabilitado}
        onChange={ev => { const fs = Array.from(ev.target.files || []); if (input.current) input.current.value = ''; if (fs.length) onEscolher(fs); }} />
    </>
  );
}

/**
 * A área de soltar arquivos (12/11/2026, as Ferramentas de documentos: "arrastar e soltar o arquivo"): arrastar os
 * arquivos para cima dela ou clicar para escolher; o desenho da área do certificado A1 (a moldura tracejada grande, o
 * ícone na bolinha que pula quando o arquivo está por cima). Com `children`, ela não desenha a caixa: só aceita soltar
 * em cima do que estiver dentro (o arquivo já escolhido, para trocar soltando outro), com a moldura por cima.
 */
export function SoltarArquivos({ aceitar, multiplo, titulo, dica, icone = 'upload', desabilitada, onArquivos, children, className }: {
  aceitar: string;
  multiplo?: boolean;
  titulo?: ReactNode;
  dica?: ReactNode;
  icone?: NomeIcone;
  desabilitada?: boolean;
  onArquivos: (fs: File[]) => void;
  children?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const [sobre, setSobre] = useState(false);
  // o dragleave dispara ao passar por cima de cada filho: conta as entradas para saber quando saiu de verdade
  const dentro = useRef(0);
  const eventos = {
    onDragEnter: (ev: DragEvent) => { if (!ev.dataTransfer.types.includes('Files')) return; ev.preventDefault(); dentro.current++; if (!desabilitada) setSobre(true); },
    onDragOver: (ev: DragEvent) => { if (ev.dataTransfer.types.includes('Files')) ev.preventDefault(); },
    onDragLeave: () => { dentro.current = Math.max(0, dentro.current - 1); if (!dentro.current) setSobre(false); },
    onDrop: (ev: DragEvent) => {
      if (!ev.dataTransfer.types.includes('Files')) return;
      ev.preventDefault();
      dentro.current = 0;
      setSobre(false);
      const fs = Array.from(ev.dataTransfer.files);
      if (!desabilitada && fs.length) onArquivos(multiplo ? fs : fs.slice(0, 1));
    },
  };
  const classe = (base: string) => base + (sobre ? ' sobre' : '') + (desabilitada ? ' is-locked' : '') + (className ? ' ' + className : '');
  if (children) return <div className={classe('soltar-por-cima')} {...eventos}>{children}</div>;
  return (
    <label htmlFor={id} className={classe('soltar')} aria-disabled={desabilitada || undefined} {...eventos}>
      <span className="soltar-icone"><Icone nome={icone} /></span>
      <b>{titulo ?? (multiplo ? 'Arraste os arquivos para cá' : 'Arraste o arquivo para cá')}</b>
      <span className="soltar-ou">ou <u>clique para escolher</u> no computador</span>
      {dica && <small className="hint">{dica}</small>}
      <input id={id} type="file" className="sr-only" multiple={multiplo} accept={aceitar} disabled={desabilitada}
        onChange={ev => { const fs = Array.from(ev.target.files || []); ev.target.value = ''; if (fs.length) onArquivos(fs); }} />
    </label>
  );
}

/** A altura máxima do menu flutuante e o mínimo que ele precisa embaixo do botão (três itens) para não subir. */
const MENU_ALTURA = 420;
/** o do campo de escolha: cabe um ano de meses sem rolar (28/12/2026: a barra aparecia para rolar um item só) */
const MENU_ALTURA_DO_CAMPO = 560;
const MENU_ALTURA_MINIMA = 120;

/** Um item do MenuSuspenso. `marcado` (true/false) mostra a coluna do ✓, como os menus do GitHub. */
export type ItemMenu = { rotulo: ReactNode; icone?: NomeIcone; marcado?: boolean; dica?: ReactNode; desabilitado?: boolean; /** em vermelho (apagar, cancelar) */ perigo?: boolean; /** aberto pelo teclado, o foco começa neste (a opção marcada do CampoEscolha) */ focoInicial?: boolean; onClick: () => void } | 'separador';

/**
 * Botão com menu suspenso (.popover), como os do GitHub ("main ▾", "Code ▾"). A seta é sempre o triângulo
 * preenchido (padrão do app todo). Fecha ao escolher, ao clicar
 * fora e no Esc. Em vez de `itens`, pode receber `conteudo` (ex.: uma lista com busca), que ganha o `fechar`.
 * Pelo teclado (22/12/2026): Enter, Espaço e as setas abrem e levam o foco para dentro; o resto está no menuTeclado.ts.
 */
const ITENS_DO_BOTAO = new WeakMap<Element, () => (ItemMenu | 'separador')[]>();
/** Os itens do MenuSuspenso deste botão, sem abrir o menu (o botão direito da Área do Cliente mostra os do "⋯" da linha). */
export function itensDoMenuDoBotao(botao: Element): (ItemMenu | 'separador')[] | null { return ITENS_DO_BOTAO.get(botao)?.() ?? null; }

export function MenuSuspenso({ rotulo, icone, titulo, dica, className = 'btn btn-outline', classeAberto, itens, conteudo, direita, acima, largura, setaAntes, semSeta, animado, flutuante, compacto, larguraDoBotao }: {
  rotulo: ReactNode;
  icone?: NomeIcone;
  titulo?: string;
  dica?: string;
  className?: string;
  itens?: ItemMenu[];
  conteudo?: (fechar: () => void) => ReactNode;
  direita?: boolean;
  /** abre para cima (botão no pé da tela) */
  acima?: boolean;
  /** a setinha à esquerda do texto (no lugar do ícone), em vez de à direita */
  setaAntes?: boolean;
  /** sem a setinha: só o ícone (Vitor, 08/10/2026: o comprovante do Mandei) */
  semSeta?: boolean;
  /** classe a mais no botão enquanto o menu está aberto (ex.: apagar o botão de cima) */
  classeAberto?: string;
  largura?: number;
  /** abre com mola e os itens em cascata (animejs; 14/10/2026: o menu do avatar, "do clique ao perfil") */
  animado?: boolean;
  /**
   * o menu abre por cima da página, fixo na tela e fora da caixa que rola ((revisão da UI, 18/10/2026): no celular, o do comprovante do
   * Mandei saía cortado dentro da tabela). Acompanha o botão ao rolar. Abre sempre para baixo, colado no botão, e rola
   * por dentro quando falta espaço (Vitor, 12/11/2026: "bota eles para abrirem para baixo, não para cima"); só sobe
   * quando embaixo não cabem nem três itens (o botão no pé da tela).
   */
  flutuante?: boolean;
  /** o menu pequeno, para as linhas das tabelas (30/10/2026: "esse dropdown muito grande") */
  compacto?: boolean;
  /** (com flutuante) o menu da largura do botão: o campo de escolha (CampoEscolha, 12/11/2026) */
  larguraDoBotao?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const [lugar, setLugar] = useState<{ left: number; top?: number; bottom?: number; alto: number; largura?: number } | null>(null);
  /** aberto pelo teclado: em que ponta o foco entra */
  const entrada = useRef<'primeira' | 'ultima' | null>(null);
  const digitado = useRef<Digitado>({ texto: '', quando: 0 });
  /** o último gesto dentro do menu foi do teclado (só ele devolve o foco ao botão; com o mouse, tudo como sempre foi) */
  const peloTeclado = useRef(false);
  useLayoutEffect(() => {
    if (!aberto || !flutuante) { setLugar(null); return; }
    const medir = () => {
      const b = botao.current?.getBoundingClientRect(); if (!b) return;
      // a largura sem a barra de rolagem (30/11/2026: com o innerWidth, o menu perto da borda direita ficava espremido pela
      // largura da barra e o item mais comprido, o "Não se aplica" da Entrega, quebrava a linha: "ta torto")
      const tela = document.documentElement.clientWidth || window.innerWidth;
      const w = Math.min(largura || (larguraDoBotao ? b.width : 0) || pop.current?.offsetWidth || 200, tela - 16);
      const left = Math.max(8, Math.min(direita ? b.right - w : b.left, tela - w - 8));
      // o espaço livre embaixo e em cima do botão (4px de folga dele e 8px da borda da tela)
      const embaixo = window.innerHeight - b.bottom - 12;
      const emCima = b.top - 12;
      const sobe = acima || (embaixo < MENU_ALTURA_MINIMA && emCima > embaixo);
      const larg = larguraDoBotao ? { largura: w } : {};
      const teto = larguraDoBotao ? MENU_ALTURA_DO_CAMPO : MENU_ALTURA;
      const novo: NonNullable<typeof lugar> = sobe ? { left, bottom: window.innerHeight - b.top + 4, alto: Math.min(teto, emCima), ...larg } : { left, top: b.bottom + 4, alto: Math.min(teto, embaixo), ...larg };
      // no mesmo lugar, não redesenha: andar pelo teclado rola a lista, e o redesenho devolvia o foco à busca (22/12/2026)
      setLugar(l => (l && l.left === novo.left && l.top === novo.top && l.bottom === novo.bottom && l.alto === novo.alto && l.largura === novo.largura ? l : novo));
    };
    medir();
    window.addEventListener('scroll', medir, true);
    window.addEventListener('resize', medir);
    return () => { window.removeEventListener('scroll', medir, true); window.removeEventListener('resize', medir); };
  }, [aberto, flutuante, direita, acima, largura, larguraDoBotao]);
  // o foco entra quando o menu já está à vista (o flutuante nasce escondido, até medir o lugar)
  useLayoutEffect(() => {
    if (!aberto) { entrada.current = null; return; }
    if (!entrada.current || !pop.current || (flutuante && !lugar)) return;
    const qual = entrada.current;
    entrada.current = null;
    entrarNoMenu(pop.current, qual);
  }, [aberto, flutuante, lugar]);
  useLayoutEffect(() => {
    const el = pop.current;
    if (!aberto || !animado || !el || !animacoesPedidas()) return;
    // terminou: tira o estilo que ficou (o animador global não mexe neste menu: data-entrada-propria, abaixo)
    animate(el, { opacity: [0, 1], scale: [0.9, 1], translateY: [-6, 0], ease: spring({ bounce: 0.3, duration: 380 }), onComplete: a => { cleanInlineStyles(a); } });
    animate(el.querySelectorAll('.popover-item, .popover-sep'), { opacity: [0, 1], translateX: [direita ? 8 : -8, 0], duration: 300, delay: stagger(35, { start: 60 }), ease: 'outQuint', onComplete: a => { cleanInlineStyles(a); } });
  }, [aberto, animado, direita]);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { const t = e.target as Node; if (ref.current && !ref.current.contains(t) && !pop.current?.contains(t)) setAberto(false); };
    // o Esc com o foco fora do menu e do botão (os dois cuidam do seu, abaixo)
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (!document.activeElement || document.activeElement === document.body) botao.current?.focus({ preventScroll: true });
      setAberto(false);
    };
    // clicou na ferramenta da etapa (outra página, num iframe): o clique não chega aqui, mas esta janela perde o foco
    const saiu = () => setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    window.addEventListener('blur', saiu);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); window.removeEventListener('blur', saiu); };
  }, [aberto]);
  // escolheu pelo teclado (ou Esc): o foco que estava no menu volta ao botão, antes da ação (a janela que ela abrir o devolve a ele)
  const fechar = () => {
    if (peloTeclado.current && pop.current?.contains(document.activeElement)) botao.current?.focus({ preventScroll: true });
    setAberto(false);
  };
  const teclaNoBotao = (e: TeclaDoReact) => {
    // o Enter e o Espaço são do botão, não da tabela em volta (que abre o marcado); o Ctrl+Enter é da janela (salvar)
    if ((e.key === 'Enter' || e.key === ' ') && !e.ctrlKey && !e.metaKey) e.stopPropagation();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault(); e.stopPropagation();
      const qual = e.key === 'ArrowDown' ? 'primeira' : 'ultima';
      if (aberto && pop.current) entrarNoMenu(pop.current, qual);
      else { entrada.current = qual; setAberto(true); }
    } else if (e.key === 'Enter' && e.repeat) e.preventDefault(); // segurado: não fica abrindo e fechando
    else if (!aberto) return;
    else if (e.key === 'Delete' || e.key === 'Backspace') e.stopPropagation();
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAberto(false); }
    else if (e.key === 'Tab') {
      if (!e.shiftKey && pop.current && entrarPeloTab(pop.current)) { e.preventDefault(); e.stopPropagation(); }
      else setAberto(false);
    }
  };
  useEffect(() => {
    const b = botao.current;
    if (!b || !itens || larguraDoBotao) return;
    ITENS_DO_BOTAO.set(b, () => itens as (ItemMenu | 'separador')[]);
    return () => { ITENS_DO_BOTAO.delete(b); };
  }, [itens, larguraDoBotao]);
  const comMarca = itens?.some(i => i !== 'separador' && i.marcado !== undefined);
  return (
    <div className="popover-wrap" ref={ref}>
      <button ref={botao} type="button" className={className + (aberto && classeAberto ? ' ' + classeAberto : '')} title={dica} aria-haspopup="menu" aria-expanded={aberto} onKeyDown={teclaNoBotao}
        // o clique do Enter e do Espaço (e o do leitor de tela) vem sem contagem: o foco entra no menu; o do mouse, não
        onClick={e => { entrada.current = !aberto && e.detail === 0 ? 'primeira' : null; setAberto(a => !a); }}
        // só o ícone (sem rótulo): o nome vem do título ou da dica (revisão da UI, 16/10/2026: o leitor de tela não tinha o que ler)
        aria-label={rotulo === '' || rotulo == null ? titulo || dica : undefined}>
        {setaAntes && !semSeta && <Icone nome="caretDown" className="menu-seta antes" />}
        {icone && <Icone nome={icone} />}{rotulo}
        {!setaAntes && !semSeta && <Icone nome="caretDown" className="menu-seta" />}
      </button>
      {aberto && (() => {
        const menu = (
        <div ref={pop} className={'popover menu-pop' + (direita ? ' direita' : '') + (acima ? ' acima' : '') + (animado ? ' animado' : '') + (flutuante ? ' flutuante' : '') + (compacto ? ' compacto' : '')} data-entrada-propria={animado ? '' : undefined} role="menu" aria-label={titulo}
          onKeyDownCapture={() => { peloTeclado.current = true; }} onPointerDownCapture={() => { peloTeclado.current = false; }}
          // o clique do Enter e do Espaço vem sem contagem
          onClickCapture={e => { peloTeclado.current = e.detail === 0; }}
          onKeyDown={e => teclaNoMenu(e, pop.current, fechar, digitado.current)}
          style={{ ...(largura ? { width: largura } : {}), ...(lugar?.largura ? { width: lugar.largura, minWidth: 0 } : {}), ...(flutuante ? { position: 'fixed', right: 'auto', left: lugar?.left ?? -9999, top: lugar?.top ?? 'auto', bottom: lugar?.bottom ?? 'auto', maxHeight: lugar?.alto, visibility: lugar ? undefined : 'hidden' } : {}) }}>
          {/* sem título em cima (Vitor, 02/10/2026): o título fica só para o leitor de tela */}
          {itens?.map((it, i) => it === 'separador' ? <hr key={i} className="popover-sep" /> : (
            <button key={i} type="button" className={'popover-item' + (it.perigo ? ' perigo' : '')} role="menuitem" disabled={it.desabilitado} data-foco-inicial={it.focoInicial || undefined}
              onClick={() => { fechar(); it.onClick(); }}>
              {comMarca && <span className="popover-marca">{it.marcado && <Icone nome="check" />}</span>}
              {it.icone && <Icone nome={it.icone} />}
              <span className="popover-texto">{it.rotulo}</span>
              {it.dica != null && <span className="popover-dica">{it.dica}</span>}
            </button>
          ))}
          {conteudo?.(fechar)}
        </div>
        );
        return flutuante ? createPortal(menu, document.body) : menu;
      })()}
    </div>
  );
}

/**
 * O nome de uma conta na tabela: o código em negrito e o nome normal (Vitor, 02/10/2026), ex.: **81009** — Honorários
 * Contábeis; com várias contas ("81009 + 81010 — …"), cada código em negrito.
 */

/**
 * Um campo de escolha no desenho do nads (12/11/2026: a lista do <select> nativo, com o azul do sistema, destoava da Área do
 * Cliente): parece um campo (a borda, o fundo e a seta), e a lista abre no menu flutuante do nads, da largura do campo, com o
 * ✓ na escolhida. Flutuante: abre por cima da janela em que estiver (não é cortado por ela).
 */
export function CampoEscolha<T extends string>({ valor, opcoes, onMudar, vazio = 'Escolha', rotulo }: {
  valor: T | '';
  opcoes: readonly (T | { valor: T; rotulo: string })[];
  onMudar: (v: T) => void;
  /** o texto sem nada escolhido */
  vazio?: string;
  /** o nome do campo para o leitor de tela */
  rotulo?: string;
}) {
  const lista = opcoes.map(o => (typeof o === 'string' ? { valor: o, rotulo: o } : o));
  const atual = lista.find(o => o.valor === valor);
  return (
    <MenuSuspenso className={'campo-escolha' + (atual ? '' : ' vazio')} titulo={rotulo} dica={rotulo} flutuante larguraDoBotao
      rotulo={<span className="campo-escolha-txt">{atual?.rotulo ?? vazio}</span>}
      itens={lista.map(o => ({ rotulo: o.rotulo, marcado: o.valor === valor, focoInicial: o.valor === valor, onClick: () => onMudar(o.valor) }))} />
  );
}
export function TituloDaConta({ titulo }: { titulo: string }) {
  const partes = titulo.split(/(\b\d{4,6}\b)/);
  return <>{partes.map((p, i) => (i % 2 ? <b key={i}>{p}</b> : p))}</>;
}

/**
 * O nível da conta gov.br como medalha (Vitor, 07/10/2026: "os níveis como medalhas: P = prata, B = bronze, O = ouro"):
 * a moeda na cor do metal e o nome. Aceita a letra ou o nome; sem nível, o traço.
 */
export function MedalhaGov({ nivel }: { nivel: string }) {
  const n = nivel.trim().toUpperCase().charAt(0);
  const m = n === 'O' ? { classe: 'ouro', rotulo: 'Ouro' } : n === 'P' ? { classe: 'prata', rotulo: 'Prata' } : n === 'B' ? { classe: 'bronze', rotulo: 'Bronze' } : null;
  if (!m) return <span className="fraco">{nivel.trim() || '—'}</span>;
  return <span className={'medalha medalha-' + m.classe} title={'Nível ' + m.rotulo + ' (gov.br)'}><span className="medalha-moeda" aria-hidden="true">{m.rotulo.charAt(0)}</span>{m.rotulo}</span>;
}

/** O quadro da assinatura pronto para desenhar (no tamanho da tela e com o traço do Entregas). */
function quadroDaAssinatura(c: HTMLCanvasElement | null, altura: number) {
  const ctx = c?.getContext('2d');
  if (!c || !ctx) return null;
  const escala = window.devicePixelRatio || 1;
  // o tamanho de verdade na tela (dentro da borda): o desenho não estica
  const largura = c.clientWidth || 320;
  const alto = c.clientHeight || altura;
  if (c.width !== Math.round(largura * escala) || c.height !== Math.round(alto * escala)) {
    c.width = Math.round(largura * escala);
    c.height = Math.round(alto * escala);
  }
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#16211E';
  return { ctx, largura, alto };
}
function limparAssinatura(c: HTMLCanvasElement | null, altura: number) {
  const q = quadroDaAssinatura(c, altura);
  if (!q) return;
  q.ctx.fillStyle = '#FFFFFF';
  q.ctx.fillRect(0, 0, q.largura, q.alto);
}

/**
 * A assinatura com o dedo, a caneta ou o mouse (16/10/2026, a entrega de documentos no nads: "quero integrar no app … o
 * entregas"): o quadro branco (é papel: fica branco também no tema escuro), "Assine aqui" apagado no meio enquanto vazio, e
 * o Limpar. A cada traço devolve a imagem (PNG em data URL, fundo branco e traço escuro, como o Entregas grava); ao
 * limpar, null. Com `valor` vindo de fora (a assinatura já colhida), desenha ela.
 */
export function CampoAssinatura({ valor, onMudar, rotulo = 'Assinatura', altura: alturaNormal = 160, telaCheia, textoPronta = 'Assinatura colhida.' }: {
  valor: string | null; onMudar: (dataUrl: string | null) => void; rotulo?: string; altura?: number;
  /** o botão "Tela cheia" (16/10/2026, como o Entregas: o quadro ocupa a tela, em pé, sem girar o aparelho) */
  telaCheia?: boolean;
  /** o texto do estado com a assinatura (ex.: "Assinado no celular do cliente.") */
  textoPronta?: string;
}) {
  const quadro = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  /** o que este quadro devolveu por último (para não redesenhar a própria assinatura) */
  const devolvido = useRef<string | null | undefined>(undefined);
  const [vazio, setVazio] = useState(!valor);
  const [cheia, setCheia] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  // na tela cheia, o quadro ocupa todo o espaço que sobra do estado e dos botões (01/12/2026: no celular ficava pequeno,
  // com uma faixa vazia embaixo): mede o quadro de verdade e acompanha a tela (barra do navegador, girar o aparelho)
  const [alturaCheia, setAlturaCheia] = useState(0);
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!cheia || !el) return;
    const medir = () => setAlturaCheia(Math.round(el.clientHeight));
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cheia]);
  const altura = cheia ? alturaCheia || 320 : alturaNormal;
  // trocou de tamanho: a assinatura que já estava é redesenhada no quadro novo (esticada, como o Entregas)
  useLayoutEffect(() => {
    const atual = devolvido.current;
    limparAssinatura(quadro.current, altura);
    if (!atual) return;
    const img = new Image();
    img.onload = () => { const q = quadroDaAssinatura(quadro.current, altura); if (q) q.ctx.drawImage(img, 0, 0, q.largura, q.alto); };
    img.src = atual;
  }, [altura, cheia]);

  // a assinatura de fora (ou o "limpar" de fora): redesenha só quando o valor não é o que este quadro acabou de devolver
  useEffect(() => {
    if (valor === devolvido.current) return;
    devolvido.current = valor;
    limparAssinatura(quadro.current, altura);
    setVazio(!valor);
    if (!valor) return;
    const img = new Image();
    img.onload = () => { const q = quadroDaAssinatura(quadro.current, altura); if (q) q.ctx.drawImage(img, 0, 0, q.largura, q.alto); };
    img.src = valor;
  }, [valor, altura]);

  const ponto = (ev: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) => {
    const r = ev.currentTarget.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const conteudo = (
    <div className={'assinatura' + (cheia ? ' assinatura-cheia' : '')}>
      <div ref={caixa} className="assinatura-quadro" style={cheia ? undefined : { height: altura }}>
        <canvas ref={quadro} aria-label={rotulo} role="img"
          onPointerDown={ev => {
            const q = quadroDaAssinatura(quadro.current, altura);
            if (!q) return;
            ev.currentTarget.setPointerCapture(ev.pointerId);
            desenhando.current = true;
            const { x, y } = ponto(ev);
            q.ctx.beginPath();
            q.ctx.moveTo(x, y);
            q.ctx.lineTo(x + 0.1, y + 0.1);
            q.ctx.stroke();
            setVazio(false);
          }}
          onPointerMove={ev => {
            if (!desenhando.current) return;
            const ctx = quadro.current?.getContext('2d');
            if (!ctx) return;
            const { x, y } = ponto(ev);
            ctx.lineTo(x, y);
            ctx.stroke();
          }}
          onPointerUp={() => {
            if (!desenhando.current) return;
            desenhando.current = false;
            const url = quadro.current?.toDataURL('image/png') || null;
            devolvido.current = url;
            onMudar(url);
          }}
          onPointerCancel={() => { desenhando.current = false; }} />
        {vazio && <span className="assinatura-vazia" aria-hidden="true"><Icone nome="lapis" />Assine aqui</span>}
      </div>
      <div className="assinatura-pe">
        <span className={'assinatura-status' + (vazio ? '' : ' ok')}>{vazio ? 'Sem assinatura ainda.' : <><Icone nome="checkCircle" />{textoPronta}</>}</span>
        {telaCheia && (
          <button type="button" className="btn btn-ghost" onClick={() => setCheia(c => !c)}>
            <Icone nome={cheia ? 'minimizar' : 'maximizar'} />{cheia ? 'Sair da tela cheia' : 'Tela cheia'}
          </button>
        )}
        <button type="button" className="btn btn-ghost" disabled={vazio}
          onClick={() => { devolvido.current = null; limparAssinatura(quadro.current, altura); setVazio(true); onMudar(null); }}>
          <Icone nome="x" />Limpar
        </button>
      </div>
    </div>
  );
  // a tela cheia vai direto no body: dentro da janela (o fundo com desfoque e a animação) o "fixed" ficava preso na moldura
  return cheia ? createPortal(conteudo, document.body) : conteudo;
}

/**
 * O × de cancelar com o carregamento em volta (Vitor, 07/12/2026: "só deixar o botão de X enquanto em volta desse botão tem o
 * feedback do carregamento... iria economizar espaço"), no lugar da barra com o botão ao lado. pct de 0 a 100; conectando: um
 * pedaço girando; fila: a volta toda amarela. Sem onCancelar (não dá para cancelar agora), só a volta.
 */
export function CancelarComProgresso({ pct = 0, conectando = false, fila = false, titulo, rotulo = 'Cancelar', onCancelar, disabled, className = '' }: {
  pct?: number; conectando?: boolean; fila?: boolean; titulo?: string; rotulo?: string; onCancelar?: () => void; disabled?: boolean; className?: string;
}) {
  const feito = Math.max(4, Math.min(100, Math.round(pct)));
  const classe = 'icon-btn icon-btn-sm x-progresso' + (conectando ? ' conectando' : fila ? ' fila' : '') + (className ? ' ' + className : '');
  const volta = 'M14 1H21A6 6 0 0 1 27 7V21A6 6 0 0 1 21 27H7A6 6 0 0 1 1 21V7A6 6 0 0 1 7 1Z';
  const anel = (
    <svg className="x-progresso-volta" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path className="trilho" d={volta} />
      <path className="feito" d={volta} pathLength={100} style={conectando || fila ? undefined : { strokeDasharray: feito + ' 100' }} />
    </svg>
  );
  if (!onCancelar) return <span className={classe + ' so-volta'} title={titulo}>{anel}</span>;
  return <button type="button" className={classe} onClick={onCancelar} disabled={disabled} title={titulo} aria-label={rotulo}>{anel}<Icone nome="x" /></button>;
}
