// @vitest-environment jsdom
// O menu suspenso pelo teclado (22/12/2026: "pelo teclado não se chega às opções dos menus"), na página e dentro de uma janela.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CampoEscolha, MenuSuspenso, type ItemMenu } from './componentes';
import { useJanela } from './janela';
import { focarAoAbrir } from './menuTeclado';

// o jsdom não mede nada, e o foco preso da janela só conta quem tem tamanho
beforeAll(() => { vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(10); });
afterEach(cleanup);

const foco = () => document.activeElement as HTMLElement;
/** a tecla no elemento em foco, como no navegador: sem preventDefault, o Enter e o Espaço clicam no botão que ficou com o foco */
function apertar(key: string, mais: object = {}) {
  const el = foco();
  const segue = fireEvent.keyDown(el, { key, ...mais });
  if (segue && (key === 'Enter' || key === ' ') && foco().matches('button')) fireEvent.click(foco(), { detail: 0 });
  return segue;
}
const botao = (nome: string) => screen.getByRole('button', { name: nome });
const aberto = () => screen.queryByRole('menu') !== null;

const escolhido = vi.fn();
afterEach(() => { escolhido.mockClear(); });
const item = (rotulo: string, mais: object = {}): ItemMenu => ({ rotulo, onClick: () => escolhido(rotulo), ...mais });
const ITENS: ItemMenu[] = [item('Zero', { desabilitado: true }), item('Abril'), 'separador', item('Maio', { desabilitado: true }), item('Junho'), item('Julho'), item('Água')];

function comMenu(flutuante = false) {
  render(<><MenuSuspenso rotulo="Mês" flutuante={flutuante} itens={ITENS} /><button type="button">depois</button></>);
  botao('Mês').focus();
}

describe.each([['na página', false], ['flutuante', true]])('a lista de opções (%s)', (_, flutuante) => {
  it.each(['Enter', ' ', 'ArrowDown'])('abre com "%s" na primeira opção habilitada', tecla => {
    comMenu(flutuante);
    expect(botao('Mês').getAttribute('aria-haspopup')).toBe('menu');
    expect(botao('Mês').getAttribute('aria-expanded')).toBe('false');
    apertar(tecla);
    expect(botao('Mês').getAttribute('aria-expanded')).toBe('true');
    expect(foco().textContent).toBe('Abril');
  });

  it('a seta para cima abre na última', () => {
    comMenu(flutuante);
    apertar('ArrowUp');
    expect(foco().textContent).toBe('Água');
  });

  it('as setas pulam a desabilitada e dão a volta; Home e End vão às pontas', () => {
    comMenu(flutuante);
    apertar('ArrowDown');
    apertar('ArrowDown');
    expect(foco().textContent).toBe('Junho');
    apertar('End');
    expect(foco().textContent).toBe('Água');
    apertar('ArrowDown');
    expect(foco().textContent).toBe('Abril');
    apertar('ArrowUp');
    expect(foco().textContent).toBe('Água');
    apertar('Home');
    expect(foco().textContent).toBe('Abril');
  });

  it('a letra vai à próxima opção que começa com ela, sem ligar para o acento', () => {
    comMenu(flutuante);
    apertar('ArrowDown');
    apertar('j');
    expect(foco().textContent).toBe('Junho');
    apertar('j');
    expect(foco().textContent).toBe('Julho');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 5000 });
    apertar('a');
    vi.useRealTimers();
    expect(foco().textContent).toBe('Água');
  });

  it('o Enter escolhe, fecha e devolve o foco ao botão', () => {
    comMenu(flutuante);
    apertar('Enter');
    apertar('ArrowDown');
    apertar('Enter');
    expect(escolhido.mock.calls).toEqual([['Junho']]);
    expect(aberto()).toBe(false);
    expect(foco()).toBe(botao('Mês'));
  });

  it('o Enter segurado ao abrir não escolhe', () => {
    comMenu(flutuante);
    apertar('Enter');
    apertar('Enter', { repeat: true });
    expect(escolhido).not.toHaveBeenCalled();
    expect(aberto()).toBe(true);
  });

  it('o Esc fecha e devolve o foco', () => {
    comMenu(flutuante);
    apertar('ArrowDown');
    apertar('Escape');
    expect(aberto()).toBe(false);
    expect(foco()).toBe(botao('Mês'));
  });

  it('o Tab fecha e segue a partir do botão', () => {
    comMenu(flutuante);
    apertar('ArrowDown');
    expect(apertar('Tab')).toBe(true); // o navegador leva ao próximo
    expect(aberto()).toBe(false);
    expect(foco()).toBe(botao('Mês'));
  });
});

describe('o mouse', () => {
  it('abre sem mexer no foco, e a seta entra', () => {
    comMenu(true);
    fireEvent.click(botao('Mês'), { detail: 1 });
    expect(aberto()).toBe(true);
    expect(foco()).toBe(botao('Mês'));
    apertar('ArrowDown');
    expect(foco().textContent).toBe('Abril');
  });

  it('o clique fora fecha sem puxar o foco para o botão', () => {
    comMenu(true);
    apertar('ArrowDown');
    fireEvent.mouseDown(botao('depois'));
    expect(aberto()).toBe(false);
    expect(foco()).not.toBe(botao('Mês'));
  });
});

describe('quem está em volta', () => {
  it('as teclas do menu não chegam à linha que tem o botão', () => {
    const naLinha = vi.fn();
    render(<div onKeyDown={e => naLinha(e.key)}><MenuSuspenso rotulo="Mês" flutuante itens={ITENS} /></div>);
    botao('Mês').focus();
    apertar('ArrowDown');
    apertar('ArrowDown');
    apertar('Enter');
    expect(escolhido).toHaveBeenCalledOnce();
    expect(naLinha).not.toHaveBeenCalled();
  });

  it('sem nada habilitado, o Esc ainda vale', () => {
    render(<MenuSuspenso rotulo="Mês" flutuante itens={[item('Zero', { desabilitado: true })]} />);
    botao('Mês').focus();
    apertar('ArrowDown');
    expect(foco()).toBe(screen.getByRole('menu'));
    apertar('Escape');
    expect(foco()).toBe(botao('Mês'));
  });
});

function Janela({ fechar }: { fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [v, setV] = useState<'Prata' | 'Ouro' | ''>('');
  useJanela(ref, fechar);
  return <div ref={ref} role="dialog"><button type="button">primeiro</button><CampoEscolha rotulo="Nível" valor={v} opcoes={['Prata', 'Ouro']} onMudar={setV} /></div>;
}

describe('dentro de uma janela', () => {
  const abrir = () => {
    const fechar = vi.fn();
    render(<Janela fechar={fechar} />);
    const campo = screen.getByTitle('Nível');
    act(() => { campo.focus(); });
    return { fechar, campo };
  };

  it('o foco chega às opções e o Enter escolhe', () => {
    const { campo } = abrir();
    apertar('Enter');
    apertar('ArrowDown');
    expect(foco().textContent).toBe('Ouro');
    apertar('Enter');
    expect(campo.textContent).toBe('Ouro');
    expect(foco()).toBe(campo);
  });

  it('o Esc fecha só o menu; o segundo fecha a janela', () => {
    const { fechar, campo } = abrir();
    apertar('ArrowDown');
    apertar('Escape');
    expect(aberto()).toBe(false);
    expect(foco()).toBe(campo);
    expect(fechar).not.toHaveBeenCalled();
    apertar('Escape');
    expect(fechar).toHaveBeenCalledOnce();
  });

  it('aberto pelo mouse, o Esc também fecha só o menu', () => {
    const { fechar, campo } = abrir();
    fireEvent.click(campo, { detail: 1 });
    apertar('Escape');
    expect(aberto()).toBe(false);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('o Tab do menu segue o giro da janela', () => {
    abrir();
    apertar('ArrowDown');
    apertar('Tab');
    expect(aberto()).toBe(false);
    expect(foco()).toBe(botao('primeiro'));
  });
});

// como o Transmitir da REINF
function ComControles({ mandar }: { mandar: () => void }) {
  const [sim, setSim] = useState(false);
  return (
    <MenuSuspenso rotulo="Transmitir" flutuante conteudo={fechar => (
      <>
        <label className="popover-item"><input type="checkbox" checked={sim} onChange={() => setSim(x => !x)} />R-2000</label>
        <label className="popover-item"><input type="checkbox" />R-4000</label>
        <button type="button" disabled={!sim} onClick={() => { mandar(); fechar(); }}>Confirmar</button>
      </>
    )} />
  );
}

describe('o menu com controles', () => {
  it('o foco entra na primeira caixinha, o Tab gira lá dentro e o botão confirma', () => {
    const mandar = vi.fn();
    render(<ComControles mandar={mandar} />);
    botao('Transmitir').focus();
    apertar('Enter');
    const [um, dois] = screen.getAllByRole('checkbox');
    expect(foco()).toBe(um);
    expect(apertar('ArrowDown')).toBe(true); // a seta não é do menu
    expect(foco()).toBe(um);
    apertar('Tab', { shiftKey: true });
    expect(foco()).toBe(dois); // o Confirmar está desabilitado
    apertar('Tab');
    expect(foco()).toBe(um);
    fireEvent.click(um);
    apertar('Tab', { shiftKey: true });
    expect(foco()).toBe(botao('Confirmar'));
    apertar('Enter');
    expect(mandar).toHaveBeenCalledOnce();
    expect(aberto()).toBe(false);
    expect(foco()).toBe(botao('Transmitir'));
  });

  it('aberto pelo mouse, o Tab do botão entra no menu; o Esc devolve o foco', () => {
    render(<ComControles mandar={() => undefined} />);
    botao('Transmitir').focus();
    fireEvent.click(botao('Transmitir'), { detail: 1 });
    apertar('Tab');
    expect(foco()).toBe(screen.getAllByRole('checkbox')[0]);
    apertar('Escape');
    expect(aberto()).toBe(false);
    expect(foco()).toBe(botao('Transmitir'));
  });

  it('o Enter da busca escolhe e não abre o menu de novo', () => {
    render(<MenuSuspenso rotulo="Conta" conteudo={fechar => (
      <><input aria-label="Buscar" onKeyDown={e => { if (e.key === 'Enter') { escolhido('achada'); fechar(); } }} /><button type="button" className="popover-item">Caixa</button></>
    )} />);
    botao('Conta').focus();
    apertar('Enter');
    expect(foco()).toBe(screen.getByLabelText('Buscar'));
    apertar('Enter');
    expect(escolhido).toHaveBeenCalledOnce();
    expect(aberto()).toBe(false);
    expect(foco()).toBe(botao('Conta'));
  });

  it('rolar a lista não devolve o foco à busca', async () => {
    render(<MenuSuspenso rotulo="Cliente" flutuante conteudo={() => (
      <><input aria-label="Buscar" ref={el => { if (el && document.activeElement !== el) setTimeout(() => el.focus(), 0); }} /><button type="button" className="popover-item">Um</button></>
    )} />);
    botao('Cliente').focus();
    apertar('Enter');
    const esperar = () => act(() => new Promise<void>(r => { setTimeout(r, 20); }));
    await esperar(); // o foco que a própria busca pede ao abrir
    expect(foco()).toBe(screen.getByLabelText('Buscar'));
    act(() => { botao('Um').focus(); });
    fireEvent.scroll(screen.getByRole('menu'));
    await esperar();
    expect(foco().textContent).toBe('Um');
  });
});

describe('o que não sobe para a tela em volta', () => {
  /** a tabela com o botão dentro: as teclas que chegaram a ela */
  function naTabela(menu: React.ReactNode) {
    const subiu: string[] = [];
    render(<div onKeyDown={e => { subiu.push((e.ctrlKey ? 'Ctrl+' : '') + e.key); }}>{menu}</div>);
    return subiu;
  }
  const comBusca = <MenuSuspenso rotulo="Conta" flutuante conteudo={() => <><label className="busca-curta"><input aria-label="Buscar" /></label><button type="button" className="popover-item">Caixa</button></>} />;

  it('o Enter e o Espaço do botão; o Ctrl+Enter passa', () => {
    const subiu = naTabela(<MenuSuspenso rotulo="Mês" flutuante itens={ITENS} />);
    botao('Mês').focus();
    apertar('Enter');
    apertar('Escape');
    apertar(' ');
    apertar('Escape');
    expect(subiu).toEqual([]);
    fireEvent.keyDown(foco(), { key: 'Enter', ctrlKey: true });
    expect(subiu).toEqual(['Ctrl+Enter']);
  });

  it('o Delete e o Backspace da lista, e do botão com o menu aberto', () => {
    const subiu = naTabela(<MenuSuspenso rotulo="Mês" flutuante itens={ITENS} />);
    botao('Mês').focus();
    fireEvent.click(botao('Mês'), { detail: 1 });
    apertar('Delete');
    apertar('Backspace');
    apertar('ArrowDown');
    apertar('Delete');
    apertar('Backspace');
    expect(subiu).toEqual([]);
    apertar('Escape');
    apertar('Delete'); // fechado, é da tabela
    expect(subiu).toEqual(['Delete']);
  });

  it('na busca, o que se digita, apaga ou anda fica no campo', () => {
    const subiu = naTabela(comBusca);
    botao('Conta').focus();
    apertar('Enter');
    const campo = screen.getByLabelText('Buscar');
    for (const t of [' ', 'c', 'Home', 'End', 'Delete', 'Backspace']) {
      expect(apertar(t), t).toBe(true); // sem preventDefault: o campo recebe
      expect(foco(), t).toBe(campo);
    }
    expect(subiu.filter(t => t !== 'Home' && t !== 'End')).toEqual([]);
  });

  it.each([['na lista', <MenuSuspenso key="l" rotulo="Conta" flutuante itens={ITENS} />], ['na busca', comBusca]])('o Ctrl+Enter e o Meta+Enter passam para a janela (%s)', (_, menu) => {
    const salvar = vi.fn();
    const ouvir = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) salvar(); };
    document.addEventListener('keydown', ouvir);
    render(menu);
    botao('Conta').focus();
    apertar('ArrowDown');
    fireEvent.keyDown(foco(), { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(foco(), { key: 'Enter', metaKey: true });
    document.removeEventListener('keydown', ouvir);
    expect(salvar).toHaveBeenCalledTimes(2);
  });
});

describe('com o mouse, o foco é o de sempre', () => {
  const clicar = (el: HTMLElement) => { fireEvent.pointerDown(el); fireEvent.mouseDown(el); el.focus(); fireEvent.click(el, { detail: 1 }); };

  it.each(['ArrowDown', 'mouse'])('escolher com o mouse não leva o foco ao botão (aberto por: %s)', como => {
    comMenu(true);
    if (como === 'mouse') fireEvent.click(botao('Mês'), { detail: 1 }); else apertar(como);
    const pedido = vi.spyOn(botao('Mês'), 'focus');
    clicar(screen.getByRole('menuitem', { name: 'Junho' }));
    expect(escolhido.mock.calls).toEqual([['Junho']]);
    expect(aberto()).toBe(false);
    expect(pedido).not.toHaveBeenCalled();
    expect(foco()).not.toBe(botao('Mês'));
  });

  it('aberto pelo mouse e escolhido com o Enter, o foco volta', () => {
    comMenu(true);
    fireEvent.click(botao('Mês'), { detail: 1 });
    apertar('ArrowDown');
    apertar('Enter');
    expect(escolhido.mock.calls).toEqual([['Abril']]);
    expect(foco()).toBe(botao('Mês'));
  });

  it('abrir e fechar clicando no botão não mexe no foco', () => {
    comMenu(true);
    const pedido = vi.spyOn(botao('Mês'), 'focus');
    fireEvent.click(botao('Mês'), { detail: 1 });
    fireEvent.click(botao('Mês'), { detail: 1 });
    expect(aberto()).toBe(false);
    expect(pedido).not.toHaveBeenCalled();
  });
});

describe('onde o foco vai', () => {
  it('digitar "11" vai às 11:00, e "22" às 22:00', () => {
    render(<MenuSuspenso rotulo="Hora" flutuante itens={Array.from({ length: 48 }, (_, k) => item(String(Math.floor(k / 2)).padStart(2, '0') + (k % 2 ? ':30' : ':00')))} />);
    botao('Hora').focus();
    apertar('ArrowDown');
    apertar('1');
    expect(foco().textContent).toBe('10:00');
    apertar('1');
    expect(foco().textContent).toBe('11:00');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 5000 });
    apertar('2');
    apertar('2');
    vi.useRealTimers();
    expect(foco().textContent).toBe('22:00');
  });

  it('o campo de escolha abre na opção marcada; sem escolha, na primeira', () => {
    const { rerender } = render(<CampoEscolha rotulo="Nível" valor="Ouro" opcoes={['Prata', 'Ouro', 'Bronze']} onMudar={() => undefined} />);
    screen.getByTitle('Nível').focus();
    apertar('ArrowDown');
    expect(foco().textContent).toBe('Ouro');
    apertar('Escape');
    rerender(<CampoEscolha rotulo="Nível" valor="" opcoes={['Prata', 'Ouro', 'Bronze']} onMudar={() => undefined} />);
    apertar('ArrowDown');
    expect(foco().textContent).toBe('Prata');
  });

  it('as setas vão da busca aos itens e voltam', () => {
    render(<MenuSuspenso rotulo="Conta" flutuante conteudo={() => <><label className="busca-curta"><input aria-label="Buscar" /></label><button type="button" className="popover-item">Um</button><button type="button" className="popover-item">Dois</button></>} />);
    botao('Conta').focus();
    apertar('Enter');
    apertar('ArrowDown');
    expect(foco().textContent).toBe('Um');
    apertar('ArrowDown');
    apertar('ArrowDown'); // no último, fica
    expect(foco().textContent).toBe('Dois');
    apertar('ArrowUp');
    apertar('ArrowUp');
    expect(foco()).toBe(screen.getByLabelText('Buscar'));
  });

  it('os dados que chegam não levam o foco de volta à busca', async () => {
    const esperar = () => act(() => new Promise<void>(r => { setTimeout(r, 20); }));
    const Clientes = ({ nomes }: { nomes: string[] }) => <MenuSuspenso rotulo="Cliente" flutuante conteudo={() => <><input aria-label="Buscar" ref={focarAoAbrir} />{nomes.map(n => <button key={n} type="button" className="popover-item">{n}</button>)}</>} />;
    const { rerender } = render(<Clientes nomes={['Um']} />);
    botao('Cliente').focus();
    apertar('Enter');
    await esperar();
    expect(foco()).toBe(screen.getByLabelText('Buscar'));
    act(() => { botao('Um').focus(); });
    rerender(<Clientes nomes={['Um', 'Dois']} />);
    await esperar();
    expect(foco().textContent).toBe('Um');
  });
});
