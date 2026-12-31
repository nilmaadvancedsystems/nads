// Drive › Pastas, com a cara do GitHub e só com as peças do nads (Vitor, 30/09/2026). Na pasta do ano, a página inicial de
// um repositório: o nome em cima, a barra (o ano ▾ como o "main ▾", o contador como o "6 Branches",
// a busca com o T), o card com a lista dos clientes na largura toda. Abriu um cliente: o navegador de
// arquivos — à esquerda, o painel com as pastas e os arquivos dele (a aberta marcada, com a pasta aberta) e, à direita, a
// trilha (ANO / CLIENTE / PASTA /, copiar e o atualizar) e o card com a lista (com o ".."); o painel e a lista
// rolam cada um por si, até o fim da janela. A caixinha de cada linha marca (a do título marca todos; 30/10/2026: "assim
// como se faz no explorer, podendo selecionar vários e baixar"). Com itens marcados, um popup embaixo: quantos, Baixar e Limpar
// (várias pastas: um .zip de cada; os arquivos juntos num .zip). A lista é a do Explorador do Windows (31/12/2026):
// Nome, Data de modificação, Tipo e Tamanho, separada por data. Um clique na pasta entra; no arquivo, mostra no painel ao lado
// (PainelDaPrevia); o duplo clique abre maior, na janela. Ctrl e Shift marcam; o botão
// direito abre o menu (MenuDeContexto); arrastar arquivos, ou o + do painel, manda para o Claudio Secretário. Tela cheia cobre
// o nads (Esc sai). "T" vai para a busca, como no GitHub.
import { createPortal } from 'react-dom';
import type { entregas as e } from '@nads/core';
import { cleanInlineStyles } from 'animejs';
import { Alerta, animar, entrar, GAVETA, Icone, MenuSuspenso, semMovimentoForte, useCarregando, useEntradaAnimada, useLinhasQueSeMovem, useRetorno, Vazio } from '@nads/ui';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { JanelaDoArquivo } from '../../../cliente/partes/JanelaDoArquivo';
import '../area-cliente/base/janelaDoArquivo.css';
import { EnviarAoSecretario } from './EnviarAoSecretario';
import { MenuDeContexto, type LinhaDoMenu, type MenuAberto } from './MenuDeContexto';
import { useEnvioAoSecretario } from './useEnvioAoSecretario';
import { PainelDaPrevia } from './PainelDaPrevia';
import { VisualizadorDePlanilha } from './VisualizadorDePlanilha';
import { BotaoEnviar } from './SeusEnvios';
import { useExploradorDoDrive, type VmDrive } from './useExploradorDoDrive';

type AoMenu = (ev: MouseEvent, x: e.EntradaDoExplorador | null) => void;

/** Onde abrir o menu: no mouse, ou (tecla de menu / Shift+F10) embaixo do elemento. */
function pontoDoMenu(ev: MouseEvent): { x: number; y: number } {
  if (ev.clientX || ev.clientY) return { x: ev.clientX, y: ev.clientY };
  const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: r.left + 24, y: r.bottom };
}

function baixar(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Abre a linha: a pasta entra; o arquivo vai para o painel ao lado (ou, `maior` ou sem painel na tela, para a janela). */
type Abrir = (x: Pick<e.EntradaDoExplorador, 'id' | 'pasta'>, maior?: boolean) => void;

function IconeDaEntrada({ x }: { x: e.EntradaDoExplorador }) {
  const nome = x.pasta ? 'pasta' : /Google|texto|Word/.test(x.tipo) ? 'fileText' : 'arquivo';
  return <Icone nome={nome} className={'drive-ico' + (x.pasta ? ' pasta' : '')} />;
}

/** As colunas da lista, como as do Explorador do Windows (31/12/2026, os prints do dono). */
const COLUNAS_DA_LISTA: { id: e.ColunaDoExplorador; rotulo: string; num?: boolean }[] = [
  { id: 'nome', rotulo: 'Nome' }, { id: 'data', rotulo: 'Data de modificação' }, { id: 'tipo', rotulo: 'Tipo' }, { id: 'tamanho', rotulo: 'Tamanho', num: true },
];

/** O "Classificar" do Explorador: por qual coluna, em que sentido e se a lista vem separada por data. */
function Classificar({ vm }: { vm: VmDrive }) {
  return <MenuSuspenso icone="ordenar" rotulo="Classificar" titulo="Classificar" direita itens={[
    ...COLUNAS_DA_LISTA.map(c => ({ rotulo: c.rotulo, marcado: vm.coluna === c.id, onClick: () => { if (vm.coluna !== c.id) vm.ordenarPor(c.id); } })),
    'separador',
    { rotulo: 'Crescente', marcado: !vm.desc, onClick: () => vm.mudarSentido(false) },
    { rotulo: 'Decrescente', marcado: vm.desc, onClick: () => vm.mudarSentido(true) },
    'separador',
    { rotulo: 'Agrupar por data', marcado: vm.agrupado, onClick: vm.alternarGrupos },
  ]} />;
}

/**
 * A lista: o card da tabela (o ".." quando dá para subir) e, com itens marcados, o popup embaixo da tela: quantos e o que fazer com eles
 * (31/12/2026: "ao invés de ser aqui, quando eu seleciono vem um popup lá embaixo"; era uma faixa em cima, que empurrava a lista).
 */
function Lista({ vm, aoMenu, abrir, acima, baixarMarcados }: { vm: VmDrive; aoMenu: AoMenu; abrir: Abrir; acima: boolean; baixarMarcados: () => void }) {
  // os grupos fechados na setinha; valem enquanto a tela está aberta
  const [fechados, setFechados] = useState<ReadonlySet<string>>(new Set());
  const alternarGrupo = (id: string) => setFechados(f => { const n = new Set(f); if (!n.delete(id)) n.add(id); return n; });
  // a tela inicial: só clientes, em várias colunas (31/12/2026: "muito grande, muito vazio", a lista esticada de ponta a ponta)
  const soClientes = vm.naRaiz && vm.entradas.length > 0 && vm.entradas.every(x => x.pasta);
  // abriu outra pasta (ou acabou de carregar): as linhas chegam em cascata, do jeito do app
  const pastaAberta = vm.trilha.map(t => t.p || t.c).join('/'); // digitar na busca não anima (teclado)
  // trocar de pasta é o tempo todo: a lista só acende rápido, sem cascata (uma cascata a cada pasta enjoa)
  const lista = useEntradaAnimada<HTMLDivElement>('.table-wrap', [pastaAberta, vm.carregando], 'repetida');
  // ordenou (ou o robô mexeu na pasta): as linhas deslizam até o lugar novo; trocar de pasta e buscar não
  const linhasQueSeMovem = useLinhasQueSeMovem<HTMLTableElement>(vm.carregando ? '' : vm.entradas.map(x => x.id).join('|'), pastaAberta + '?' + vm.busca);
  const m = vm.marcados.length;
  const linha = (x: e.EntradaDoExplorador) => ({
    'data-linha': x.id,
    className: 'linha-abre' + (vm.estaMarcado(x.id) || vm.abertoId === x.id || vm.abrindo === x.id ? ' linha-atual' : ''),
    tabIndex: 0,
    'aria-selected': vm.estaMarcado(x.id),
    onContextMenu: (ev: MouseEvent) => aoMenu(ev, x),
    onClick: (ev: MouseEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) vm.selecionar(x.id, { ctrl: ev.ctrlKey || ev.metaKey, shift: ev.shiftKey });
      else abrir(x);
    },
    onDoubleClick: () => { if (!x.pasta) abrir(x, true); },
    onKeyDown: (ev: KeyboardEvent) => {
      if (ev.key === 'Enter') { ev.preventDefault(); abrir(x); }
      else if (ev.key === ' ') { ev.preventDefault(); vm.selecionar(x.id, { ctrl: true }); }
    },
  });
  return (
    <>
    <div ref={lista} className={'card drive-card' + (m > 0 ? ' com-marcados' : '')} onContextMenu={ev => aoMenu(ev, null)}>
      {soClientes ? clientes() : tabela()}
    </div>
    {m > 0 && createPortal(marcados(), document.body)}
    </>
  );
  // marcados() e tabela() são chamadas, não componentes: um componente declarado aqui dentro seria outro a cada
  // render, e o React remontaria a tabela inteira (a cascata se perdia no meio, a rolagem voltava ao topo)
  function marcados() {
    return (
      <div className="drive-marcados" role="region" aria-label="Itens selecionados">
        <b aria-live="polite">{m} {m === 1 ? 'selecionado' : 'selecionados'}{vm.tamanhoMarcado ? ' · ' + vm.tamanhoMarcado : ''}</b>
        <button type="button" className="btn btn-outline" onClick={baixarMarcados}><Icone nome="download" width={16} height={16} />{m > 1 || vm.marcados.some(x => x.pasta) ? 'Baixar (.zip)' : 'Baixar'}</button>
        <button type="button" className="btn btn-ghost" onClick={vm.limparSelecao}>Limpar</button>
      </div>
    );
  }
  function clientes() {
    return (
      <ul className="drive-clientes">
        {vm.entradas.map(x => {
          const { className, 'aria-selected': marcado, ...gestos } = linha(x);
          const partes = /^(\d+) - (.+)$/.exec(x.nome);
          return (
            <li key={x.id} {...gestos} className={className} title={x.nome + (x.data ? '\nModificada em ' + vm.quando(x.data) : '')}>
              <input type="checkbox" aria-label={'Marcar ' + x.nome} checked={marcado} onClick={ev => ev.stopPropagation()}
                onChange={ev => vm.selecionar(x.id, { ctrl: true, shift: (ev.nativeEvent as globalThis.MouseEvent).shiftKey })} />
              <IconeDaEntrada x={x} />
              {partes && <span className="drive-codigo">{partes[1]}</span>}
              <b>{partes ? partes[2] : x.nome}</b>
            </li>
          );
        })}
      </ul>
    );
  }
  function umaLinha(x: e.EntradaDoExplorador) {
    return (
      <tr key={x.id} {...linha(x)}>
        {/* a caixinha marca sem abrir (como a do Explorador do Windows); o clique na linha continua abrindo */}
        <td className="lcdpr-marca" onClick={ev => ev.stopPropagation()} onDoubleClick={ev => ev.stopPropagation()}>
          <input type="checkbox" aria-label={'Marcar ' + x.nome} checked={vm.estaMarcado(x.id)}
            onChange={ev => vm.selecionar(x.id, { ctrl: true, shift: (ev.nativeEvent as globalThis.MouseEvent).shiftKey })} />
        </td>
        <td className="drive-col-nome"><span className="drive-nome" title={x.nome}><IconeDaEntrada x={x} /><span>{x.nome}{x.onde && <span className="fraco drive-onde">{x.onde}</span>}</span></span></td>
        <td className="fraco drive-col-data">{vm.quando(x.data)}</td>
        <td className="fraco drive-col-tipo">{x.tipo}</td>
        <td className="fraco num drive-col-tamanho">{!x.pasta && x.bytes ? vm.tamanho(x.bytes) : ''}</td>
      </tr>
    );
  }
  function tabela() {
    return (
      <>
      <div className="table-wrap">
        <table ref={linhasQueSeMovem}>
          <thead>
            <tr>
              <th className="lcdpr-marca">
                <input type="checkbox" aria-label={vm.todosMarcados ? 'Desmarcar todos' : 'Marcar todos'} title={vm.todosMarcados ? 'Desmarcar todos' : 'Marcar todos'}
                  checked={vm.todosMarcados} disabled={!vm.entradas.length} onChange={vm.alternarTodos}
                  ref={el => { if (el) el.indeterminate = vm.algunsMarcados; }} />
              </th>
              {COLUNAS_DA_LISTA.map(c => (
                <th key={c.id} className={'th-sort drive-col-' + c.id + (c.num ? ' num' : '')} onClick={() => vm.ordenarPor(c.id)}
                  aria-sort={vm.coluna === c.id ? (vm.desc ? 'descending' : 'ascending') : undefined}>
                  {c.rotulo}{vm.coluna === c.id && <Icone nome="caretDown" className={'th-seta' + (vm.desc ? '' : ' cima')} />}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {acima && (
              <tr className="linha-abre" tabIndex={0} onClick={vm.subir} onKeyDown={ev => { if (ev.key === 'Enter') vm.subir(); }} title="A pasta de cima">
                <td className="lcdpr-marca" />
                <td colSpan={COLUNAS_DA_LISTA.length}><span className="drive-nome"><Icone nome="pasta" className="drive-ico pasta" />..</span></td>
              </tr>
            )}
            {!vm.grupos ? vm.entradas.map(umaLinha) : vm.grupos.map(g => (
              <Fragment key={g.id}>
                <tr className="drive-secao">
                  <td colSpan={COLUNAS_DA_LISTA.length + 1}>
                    <button type="button" aria-expanded={!fechados.has(g.id)} onClick={() => alternarGrupo(g.id)}><Icone nome="chevronRight" />{g.rotulo}</button>
                  </td>
                </tr>
                {!fechados.has(g.id) && g.itens.map(umaLinha)}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {!vm.carregando && !vm.entradas.length && <Vazio icone="pasta" titulo={vm.procurando ? 'Procurando…' : vm.buscando ? 'Nada com essa busca' : 'Esta pasta está vazia'} texto={(vm.buscando && !vm.procurando && vm.avisoDaBusca) || undefined} />}
      </>
    );
  }
}

/** A barra lateral do cliente: as pastas dele (a aberta marcada), nos itens da barra lateral do nads. */
function Arvore({ vm, abrir, aoMenu }: { vm: VmDrive; abrir: Abrir; aoMenu: (ev: MouseEvent, no: e.NoDaArvore) => void }) {
  const cliente = vm.pastaCliente?.id || '';
  const nos = vm.arvore.filter(no => no.cliente === cliente && no.nivel >= 1);
  // abriu uma pasta: as subpastas que apareceram só acendem rápido (as que já estavam ficam paradas)
  const raiz = useRef<HTMLDivElement>(null);
  const antes = useRef<Set<string> | null>(null);
  const chave = nos.map(no => no.id).join('|');
  useLayoutEffect(() => {
    const ids = new Set(chave ? chave.split('|') : []);
    const eram = antes.current;
    antes.current = ids;
    if (!eram || !raiz.current) return;
    const novos = Array.from(raiz.current.querySelectorAll<HTMLElement>(':scope > .drive-no')).filter(el => !eram.has(el.dataset.no || ''));
    if (novos.length && novos.length < ids.size) entrar('repetida', novos);
  }, [chave]);
  return (
    <div ref={raiz} className="subnav-itens" role="tree" aria-label="Pastas">
      {nos.map(no => (
        <div key={no.id} data-no={no.id} className="drive-no" style={{ paddingLeft: (no.nivel - 1) * 16 }} role="treeitem" aria-selected={vm.naPasta(no.id)} aria-expanded={no.temFilhos ? no.aberto : undefined}>
          {no.arquivo ? (
            <>
              <span className="imp-seta" />
              <button type="button" className={'subnav-item' + (vm.abertoId === no.id ? ' active' : '')} title={no.nome} onDoubleClick={() => abrir({ id: no.id, pasta: false }, true)} onClick={() => abrir({ id: no.id, pasta: false })}>
                <Icone nome="arquivo" className="drive-ico" /><span>{no.nome}</span>
              </button>
            </>
          ) : <>
          {no.temFilhos
            ? <button type="button" className={'imp-seta' + (no.aberto ? ' aberta' : '')} aria-label={(no.aberto ? 'Fechar ' : 'Abrir ') + no.nome} onClick={() => vm.alternarNo(no.id)}><Icone nome="caretDown" /></button>
            : <span className="imp-seta" />}
          <button type="button" className={'subnav-item' + (vm.naPasta(no.id) ? ' active' : '')} title={no.nome} onClick={() => vm.abrirNo(no)} onContextMenu={ev => aoMenu(ev, no)}>
            <Icone nome={no.aberto ? 'pastaAberta' : 'pasta'} className="drive-ico pasta" /><span>{no.nome}</span>
            {no.carregando && <span className="drive-girando" aria-label="carregando" />}
          </button>
          </>}
        </div>
      ))}
    </div>
  );
}

/** A busca (a mesma das listas do nads), com o T no canto como o "Go to file" do GitHub. */
function Busca({ vm, campo, larga }: { vm: VmDrive; campo: RefObject<HTMLInputElement | null>; larga?: boolean }) {
  return (
    <label className={'busca-curta' + (larga ? ' larga' : '')}>
      <Icone nome="search" />
      <input ref={campo} type="text" placeholder={vm.naRaiz ? (vm.semCadastro ? 'Produtor, ou nome e pdf' : 'Cliente, ou 292 pdf') : 'Nome ou tipo (pdf, planilha)'} aria-label={vm.placeholderBusca} value={vm.busca}
        onChange={ev => vm.setBusca(ev.target.value)} onKeyDown={ev => { if (ev.key === 'Escape') { vm.setBusca(''); ev.currentTarget.blur(); } }} />
      {!vm.busca && <kbd>T</kbd>}
    </label>
  );
}

/** O ano, como o "main ▾" do GitHub: o corrente e as outras pastas de ano do Drive (12/11/2026). */
function Ano({ vm }: { vm: VmDrive }) {
  const anos = vm.anos.length ? vm.anos : [{ nome: vm.ano, rotulo: vm.ano, marcado: true }];
  return <MenuSuspenso icone="calendar" rotulo={<span className="drive-ano-nome">{vm.ano}</span>} titulo="Pasta do ano" dica="Escolher a pasta do ano no Drive"
    itens={anos.map(a => ({ rotulo: a.rotulo, marcado: a.marcado, onClick: () => vm.escolherAno(a.nome) }))} />;
}


export function ExploradorDoDrive({ naEmpresa = false }: { naEmpresa?: boolean } = {}) {
  const vm = useExploradorDoDrive({ naEmpresa });
  const envio = useEnvioAoSecretario(vm.semCadastro ? null : vm.pastaCliente);
  const { toast } = useRetorno();
  useCarregando(vm.carregando);
  // as opções do menu rodam depois de a seleção mudar: usam sempre o ViewModel mais novo
  const atual = useRef(vm);
  atual.current = vm;
  const busca = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<MenuAberto | null>(null);
  const [soltando, setSoltando] = useState(false);
  // o painel "Arquivos" abre e fecha deslizando: ao fechar, uma cópia dele sai para a esquerda e a lista da direita
  // desliza até o lugar novo (em vez de pular); ao abrir, ele entra da esquerda e a lista abre espaço
  const painel = useRef<HTMLElement>(null);
  const direita = useRef<HTMLDivElement>(null);
  const direitaAntes = useRef<number | null>(null);
  const alternarPainel = () => {
    direitaAntes.current = direita.current?.getBoundingClientRect().left ?? null;
    const p = painel.current;
    if (p && vm.mostrarArvore && !semMovimentoForte()) {
      const r = p.getBoundingClientRect();
      const f = p.cloneNode(true) as HTMLElement;
      f.setAttribute('data-fantasma', '');
      f.setAttribute('aria-hidden', 'true');
      Object.assign(f.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: '0', zIndex: '6', pointerEvents: 'none' });
      document.body.appendChild(f);
      animar(f, { opacity: 0, translateX: -56, duration: 380, ease: GAVETA, onComplete: () => f.remove() });
    }
    vm.alternarArvore();
  };
  useLayoutEffect(() => {
    const d = direita.current;
    const x0 = direitaAntes.current;
    direitaAntes.current = null;
    if (!d || x0 === null || semMovimentoForte()) return;
    const dx = x0 - d.getBoundingClientRect().left;
    if (Math.abs(dx) > 1) d.animate([{ translate: dx + 'px 0' }, { translate: '0 0' }], { duration: 440, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    if (vm.mostrarArvore && painel.current) animar(painel.current, { opacity: [0, 1], translateX: [-56, 0], duration: 440, ease: GAVETA, onComplete: a => { cleanInlineStyles(a); } });
  }, [vm.mostrarArvore]);
  // cada download sai quando o robô termina o dele (as pastas, um .zip cada; os arquivos, juntos). A seleção limpa já no
  // clique: não pede duas vezes nem apaga a que a pessoa fizer enquanto o robô prepara
  const baixarMarcados = () => { const v = atual.current; void v.baixarMarcados(baixar); v.limparSelecao(); };
  // o arquivo aberto: no painel ao lado da lista ou, maior, na janela (sem o painel na tela, sempre na janela)
  const previa = useRef<HTMLElement>(null);
  const [maior, setMaior] = useState(false);
  const temPainel = () => (previa.current?.offsetWidth ?? 0) > 0;
  const abrir: Abrir = (x, grande = false) => {
    const v = atual.current;
    if (x.pasta) { v.entrar(x.id); return; }
    setMaior(grande || !temPainel());
    // o duplo clique já pediu no primeiro: não pede duas vezes
    if (v.abertoId === x.id || v.abrindo === x.id) return;
    void (v.podeVerPlanilha(x.id) ? v.verPlanilha(x.id) : v.verArquivo(x.id));
  };
  const fecharJanela = () => { setMaior(false); if (!temPainel()) atual.current.fecharPrevia(); };
  const baixarUm = (id: string) => { void atual.current.baixarArquivo(id).then(baixar, () => undefined); };
  const baixarPasta = () => { atual.current.linkDaPasta().then(baixar, () => {}); };
  const copiar = (texto: string, oque: string) => {
    navigator.clipboard.writeText(texto).then(() => toast(oque + ' copiado.'), () => toast('Não consegui copiar (o navegador não deixou).'));
  };
  const nomes = (l: e.EntradaDoExplorador[]) => l.map(i => i.nome).join('\n');
  const caminhoDaPasta = [vm.ano, ...vm.trilha.map(p => p.nome)].join(' › ');

  /** O que o botão direito no fundo da lista oferece. */
  const linhasDoFundo = (): LinhaDoMenu[] => {
    const v = atual.current;
    // por enquanto, só baixar a pasta (Vitor, 01/10/2026: "tira todas as funções, só deixa download da pasta")
    return [{ rotulo: 'Baixar esta pasta (.zip)', icone: 'download', desabilitado: !v.podeBaixarPasta, onClick: baixarPasta }];
  };

  /** O menu de uma linha (ou do fundo, com x = null), como o do Windows. */
  const abrirMenu: AoMenu = (ev, x) => {
    ev.preventDefault();
    ev.stopPropagation();
    const v = atual.current;
    // na página inicial não há pasta para baixar: o menu só teria um item apagado (31/12/2026)
    if (!x && !v.podeBaixarPasta) return;
    if (!x) { setMenu({ ...pontoDoMenu(ev), linhas: linhasDoFundo() }); return; }
    v.selecionarParaMenu(x.id);
    const varios = v.estaMarcado(x.id) && v.marcados.length > 1 ? v.marcados : [x];
    const n = varios.length;
    const baixarRotulo = n > 1 ? 'Baixar ' + n + ' itens (.zip)' : x.pasta ? 'Baixar pasta (.zip)' : 'Baixar';
    // enxuto (Vitor, 06/10/2026: "muitos botões com funções idênticas"): sem a fileira de ícones (repetia a lista), sem
    // Propriedades, Copiar caminho, Selecionar tudo (é o Ctrl+A) e Enviar (é o + do painel, não é do item)
    setMenu({
      ...pontoDoMenu(ev),
      linhas: [
        { rotulo: 'Abrir', icone: x.pasta ? 'pasta' : 'arquivo', atalho: 'Enter', desabilitado: n > 1, onClick: () => abrir(x, true) },
        { rotulo: baixarRotulo, icone: 'download', onClick: baixarMarcados },
        'separador',
        { rotulo: n > 1 ? 'Copiar nomes' : 'Copiar nome', icone: 'copiar', onClick: () => copiar(nomes(varios), n > 1 ? 'Nomes' : 'Nome') },
      ],
    });
  };
  const menuDaArvore = (ev: MouseEvent, no: e.NoDaArvore) => {
    ev.preventDefault();
    ev.stopPropagation();
    const linhas: LinhaDoMenu[] = [{ rotulo: 'Abrir', icone: 'pasta', onClick: () => atual.current.abrirNo(no) }];
    if (no.temFilhos) linhas.push({ rotulo: no.aberto ? 'Recolher' : 'Expandir', icone: no.aberto ? 'caretDown' : 'chevronRight', onClick: () => atual.current.alternarNo(no.id) });
    linhas.push('separador', { rotulo: 'Copiar nome', icone: 'copiar', onClick: () => copiar(no.nome, 'Nome') });
    setMenu({ ...pontoDoMenu(ev), linhas });
  };
  // arrastar arquivos do computador para o Drive: abre o envio com eles
  const temArquivos = (ev: DragEvent) => Array.from(ev.dataTransfer?.types || []).includes('Files');
  const arrastando = (ev: DragEvent) => { if (!temArquivos(ev) || envio.aberto) return; ev.preventDefault(); setSoltando(true); };
  const soltar = (ev: DragEvent) => {
    if (!temArquivos(ev) || envio.aberto) return;
    ev.preventDefault();
    setSoltando(false);
    envio.abrir(Array.from(ev.dataTransfer.files || []));
  };

  const teclas = (ev: KeyboardEvent) => {
    // com o arquivo aberto por cima, o teclado é da janela (o Backspace subia a pasta atrás dela)
    if ((ev.target as Element).closest('[aria-modal]')) return;
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement) return;
    if (ev.altKey && ev.key === 'ArrowLeft') { ev.preventDefault(); vm.voltar(); }
    else if (ev.altKey && ev.key === 'ArrowRight') { ev.preventDefault(); vm.avancar(); }
    else if ((ev.altKey && ev.key === 'ArrowUp') || ev.key === 'Backspace') { ev.preventDefault(); vm.subir(); }
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a') { ev.preventDefault(); vm.selecionarTodos(); }
  };
  // Esc (fora dos campos): limpa a seleção; sem seleção, sai da tela cheia. "T": vai para a busca (como no GitHub)
  const esc = useRef(() => {});
  esc.current = () => { if (vm.marcados.length) vm.limparSelecao(); else if (vm.telaCheia) vm.alternarTelaCheia(); };
  useEffect(() => {
    const tecla = (ev: globalThis.KeyboardEvent) => {
      if (ev.defaultPrevented || ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement || ev.target instanceof HTMLTextAreaElement) return;
      if (document.querySelector('[aria-modal]')) return;
      if (ev.key === 'Escape') esc.current();
      else if ((ev.key === 't' || ev.key === 'T') && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); busca.current?.focus(); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  // no navegador de arquivos (o cliente), como no GitHub: a página não rola; o painel e a lista rolam cada um por si,
  // do cabeçalho até o fim da janela. No celular, a página rola como sempre.
  const naRaiz = vm.trilha.length === 0;
  const navegador = useRef<HTMLDivElement>(null);
  const [alturaNav, setAlturaNav] = useState<number | null>(null);
  useLayoutEffect(() => {
    const medir = () => {
      const el = navegador.current;
      if (!el || vm.telaCheia || window.innerWidth <= 768) { setAlturaNav(null); return; }
      setAlturaNav(Math.max(320, Math.floor(window.innerHeight - (el.getBoundingClientRect().top + window.scrollY))));
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [vm.telaCheia, naRaiz, vm.mostrarArvore]);
  const travar = !naRaiz && alturaNav !== null;
  useEffect(() => {
    if (!travar) return;
    const html = document.documentElement;
    const antes = html.style.overflow;
    window.scrollTo(0, 0);
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = antes; };
  }, [travar]);
  // na tela cheia, a página de trás não rola
  useEffect(() => {
    if (!vm.telaCheia) return;
    const html = document.documentElement;
    const antes = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = antes; };
  }, [vm.telaCheia]);

  // a página inicial (só a pasta do ano, com os clientes) ou o navegador de arquivos (o cliente e as pastas dele)
  const atualizar = (
    <button type="button" className={'icon-btn' + (vm.atualizandoMapa ? ' girando' : '')} title={vm.atualizandoMapa || vm.dicaDoAtualizar}
      aria-label="Atualizar o mapa" disabled={!!vm.atualizandoMapa} onClick={vm.atualizarMapa}><Icone nome={vm.atualizandoMapa ? 'girar' : 'repeat'} /></button>
  );
  const corpo: ReactNode = naRaiz ? (
    <div className="drive-inicio">
      {/* uma linha só (31/12/2026): o ano, a pesquisa no meio, esticada, e os botões; tudo da mesma altura */}
      <div className="tarefas-barra-topo drive-barra">
        <Ano vm={vm} />
        <Busca vm={vm} campo={busca} />
        <BotaoEnviar vm={envio} />
        {atualizar}
      </div>
      {vm.semMapa ? (
        <div className="card drive-card">
          <Vazio icone="calendar" titulo={'A pasta ' + vm.ano + ' ainda não foi mapeada'}
            texto="O robô mapeia sozinho de madrugada. Para ver agora, clique em Mapear: leva cerca de um minuto e as pastas ficam aqui para todos.">
            <button type="button" className="btn btn-primary" disabled={!!vm.atualizandoMapa} onClick={vm.atualizarMapa}>
              <Icone nome={vm.atualizandoMapa ? 'girar' : 'repeat'} />{vm.atualizandoMapa ? 'Mapeando…' : 'Mapear ' + vm.ano}
            </button>
          </Vazio>
        </div>
      ) : comPainel(false)}
    </div>
  ) : (
    <div ref={navegador} className={'drive-navegador' + (vm.mostrarArvore ? '' : ' sem-painel') + (alturaNav && !vm.telaCheia ? ' com-altura' : '')} style={alturaNav && !vm.telaCheia ? { height: alturaNav } : undefined}>
      {vm.mostrarArvore && (
        <nav ref={painel} className="subnav drive-painel" aria-label="Arquivos">
          <div className="tarefas-barra-topo">
            <button type="button" className="icon-btn" title="Fechar o painel" aria-label="Fechar o painel" onClick={alternarPainel}><Icone nome="painel" /></button>
            <span className="drive-painel-titulo">Arquivos</span>
          </div>
          <div className="tarefas-barra-topo">
            <span className="drive-ano-largo"><Ano vm={vm} /></span>
            <span className="drive-grupo">
              <button type="button" className="icon-btn" title="Enviar para o Claudio Secretário" aria-label="Enviar para o Claudio Secretário" onClick={() => envio.abrir()}><Icone nome="plus" /></button>
              <button type="button" className="icon-btn" title="Ir para arquivo (T)" aria-label="Ir para arquivo" onClick={() => busca.current?.focus()}><Icone nome="search" /></button>
            </span>
          </div>
          <Busca vm={vm} campo={busca} larga />
          <Arvore vm={vm} abrir={abrir} aoMenu={menuDaArvore} />
        </nav>
      )}
      <div ref={direita} className="drive-direita">
        <div className="tarefas-barra-topo">
          {!vm.mostrarArvore && <button type="button" className="icon-btn" title="Abrir o painel" aria-label="Abrir o painel" onClick={alternarPainel}><Icone nome="painel" /></button>}
          <nav className="gh-crumbs drive-trilha" aria-label="Caminho">
            {/* o ano na frente, clicável (31/12/2026: "coloca 2026 / 14", "ao invés de Voltar"): volta para os clientes */}
            <span style={{ display: 'contents' }}><button type="button" className="gh-crumb" title="Voltar para todas as pastas" onClick={vm.irParaRaiz}>{vm.ano}</button></span>
            {vm.trilha.map((p, i) => (
              <span key={p.c + '|' + p.p} style={{ display: 'contents' }}>
                <span className="gh-sep">/</span>
                {i === vm.trilha.length - 1 ? <span className="gh-crumb gh-crumb-fim">{p.nome}</span> : <button type="button" className="gh-crumb" onClick={() => vm.irPara(p.c, p.p)}>{p.nome}</button>}
              </span>
            ))}
            <span className="gh-sep">/</span>
          </nav>
          <button type="button" className="icon-btn" title="Copiar o caminho" aria-label="Copiar o caminho" onClick={() => copiar(caminhoDaPasta, 'Caminho')}><Icone nome="copiar" /></button>
          <span className="tarefas-barra-espaco" />
          <Classificar vm={vm} />
          <button type="button" className="btn btn-outline drive-visualizar" aria-pressed={vm.mostrarPrevia} title="Mostrar o arquivo ao lado da lista" onClick={vm.alternarPrevia}><Icone nome="painel" />Visualizar</button>
          {atualizar}
        </div>
        {comPainel(vm.podeSubir)}
      </div>
    </div>
  );

  // função, não constante: usada no corpo, acima
  function comPainel(acima: boolean) {
    const lista = <Lista vm={vm} aoMenu={abrirMenu} abrir={abrir} acima={acima} baixarMarcados={baixarMarcados} />;
    // na lista dos clientes não há arquivo para ver; na busca "292 pdf", há
    if (!vm.mostrarPrevia || (vm.naRaiz && vm.entradas.every(x => x.pasta))) return lista;
    return (
      <div className="drive-com-previa">
        <div>
          {lista}
          <PainelDaPrevia vm={vm} caixa={previa} altura={alturaNav && !vm.naRaiz && !vm.telaCheia ? alturaNav - 84 : undefined} abrirMaior={() => setMaior(true)} baixar={baixarUm} />
        </div>
      </div>
    );
  }

  return (
    <section className={'drive' + (vm.telaCheia ? ' tela-cheia' : '') + (soltando ? ' soltando' : '')}
      onKeyDown={teclas} onDragOver={arrastando} onDragLeave={ev => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setSoltando(false); }} onDrop={soltar}>
      {vm.erro && <Alerta naLinha titulo="" texto={vm.erro} />}
      {corpo}
      {/* os envios em andamento já aparecem em Seus envios (o quadro da raiz ou a janela) */}
      {vm.pedidos.length > 0 || vm.atualizandoMapa ? (
        <div className="drive-pedidos" role="status" aria-live="polite">
          {vm.atualizandoMapa && <div className="drive-pedido"><span className="drive-girando" aria-hidden="true" />{vm.atualizandoMapa}</div>}
          {vm.pedidos.map(p => <div key={p.id} className="drive-pedido"><span className="drive-girando" aria-hidden="true" />{p.texto}</div>)}
        </div>
      ) : null}
      {soltando && <div className="explorador-soltar" aria-hidden="true"><Icone nome="upload" />Solte para enviar ao Claudio Secretário</div>}
      {menu && <MenuDeContexto menu={menu} onFechar={() => setMenu(null)} />}
      {maior && vm.planilha && <VisualizadorDePlanilha key={vm.planilha.id} nome={vm.planilha.nome} planilha={vm.planilha.dados} fechar={fecharJanela} baixar={() => baixarUm(vm.planilha!.id)} />}
      {maior && vm.arquivo && <JanelaDoArquivo arquivo={vm.arquivo.arquivo} onFechar={fecharJanela} onBaixar={() => baixarUm(vm.arquivo!.id)} />}
      <EnviarAoSecretario vm={envio} abrirDestino={vm.abrirDestino} />
    </section>
  );
}
