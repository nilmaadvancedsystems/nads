// @vitest-environment jsdom
// Atualizar a versão devolve o que a pessoa digitou, e só isso: nada é clicado nem gravado sozinho (30/12/2026).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useId, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atualizarSemPerder, iniciarContinuidade } from './continuidade';

const gravou = vi.fn();
const passar = (ms = 1500) => vi.advanceTimersByTime(ms);

// o reload do jsdom não existe: a página "volta" desmontando e montando a tela de novo
const atualizarE = (volta: React.ReactElement) => { atualizarSemPerder(); cleanup(); iniciarContinuidade(); return render(volta); };
/** como a pessoa: o foco vem antes da digitação */
const mexer = (el: HTMLElement, valor: string) => { el.focus(); fireEvent.change(el, { target: { value: valor } }); };
const marcar = (el: HTMLElement) => { el.focus(); fireEvent.click(el); };
const valor = (nome: string) => (screen.getByLabelText(nome) as HTMLInputElement).value;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined); // o "not implemented: navigation" do reload
  sessionStorage.clear();
  gravou.mockClear();
  iniciarContinuidade();
});
afterEach(() => { passar(20000); cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

interface Nota { id: string; conta: string; ok: boolean; obs?: string }
const CONFERIDAS: Nota[] = [{ id: 'A', conta: '100', ok: true }, { id: 'B', conta: '200', ok: true }];
const REVISAR: Nota[] = [{ id: 'C', conta: '743', ok: false }, { id: 'D', conta: '', ok: false }];

/** Uma lista em que cada campo grava na hora, em tabela ou em div; o select só tem a opção escolhida (o SeletorLeve). */
function Lista({ notas, em, rotulos = 'iguais' }: { notas: Nota[]; em: 'tr' | 'li' | 'div'; rotulos?: 'iguais' | 'da nota' }) {
  const nome = (campo: string, n: Nota) => (rotulos === 'iguais' ? campo : campo + ' de ' + n.id);
  const linhas = notas.map(n => {
    const campos = <>
      <span>Nota {n.id}</span>
      <select aria-label={nome('Conta', n)} value={n.conta} onChange={e => gravou(n.id, 'conta', e.target.value)}>{[...new Set([n.conta, '100', '900'])].map(o => <option key={o} value={o}>{o}</option>)}</select>
      <input type="checkbox" aria-label={nome('Ok', n)} checked={n.ok} onChange={() => gravou(n.id, 'ok')} />
      <input type="text" aria-label={nome('Observação', n)} value={n.obs || ''} onChange={e => gravou(n.id, 'obs', e.target.value)} />
    </>;
    return em === 'tr' ? <tr key={n.id}><td>{campos}</td></tr> : em === 'li' ? <li key={n.id}>{campos}</li> : <div key={n.id}>{campos}</div>;
  });
  return em === 'tr' ? <table><tbody>{linhas}</tbody></table> : em === 'li' ? <ul>{linhas}</ul> : <div>{linhas}</div>;
}

describe('a lista que grava na hora', () => {
  for (const em of ['tr', 'li', 'div'] as const) for (const rotulos of ['iguais', 'da nota'] as const) {
    it(em + ', rótulos ' + rotulos + ': volta com outras linhas e nada é gravado', () => {
      render(<Lista notas={CONFERIDAS} em={em} rotulos={rotulos} />);
      const contas = screen.getAllByRole('combobox');
      mexer(contas[0], '900');
      marcar(screen.getAllByRole('checkbox')[1]);
      mexer(screen.getAllByRole('textbox')[0], 'conferi com o fornecedor');
      gravou.mockClear();
      atualizarE(<Lista notas={REVISAR} em={em} rotulos={rotulos} />);
      passar(12000);
      expect(gravou).not.toHaveBeenCalled();
    });
    it(em + ', rótulos ' + rotulos + ': as mesmas linhas em outra ordem, sem mexer em nada', () => {
      render(<Lista notas={CONFERIDAS} em={em} rotulos={rotulos} />);
      atualizarE(<Lista notas={[{ ...CONFERIDAS[1], ok: false }, CONFERIDAS[0]]} em={em} rotulos={rotulos} />);
      passar(12000);
      expect(gravou).not.toHaveBeenCalled();
    });
  }
  it('uma linha só antes e outra depois, com o mesmo rótulo: a observação não vai para a nota errada', () => {
    render(<Lista notas={[CONFERIDAS[0]]} em="tr" />);
    mexer(screen.getByRole('textbox'), 'só da nota A');
    gravou.mockClear();
    atualizarE(<Lista notas={[REVISAR[0]]} em="tr" />);
    passar(12000);
    expect(gravou).not.toHaveBeenCalled();
  });
  for (const classe of ['pt-tarefa', 'dp']) it('a escolha na linha em div .' + classe + ' (uma só na tela) não volta', () => {
    const Linha = ({ id }: { id: string }) => { const [v, setV] = useState(''); return <div className={classe}><span>{id}</span><select aria-label="Conta" value={v} onChange={e => { setV(e.target.value); gravou(id, e.target.value); }}><option value="">—</option><option>100</option></select></div>; };
    render(<Linha id="A" />);
    mexer(screen.getByRole('combobox'), '100');
    gravou.mockClear();
    atualizarE(<Linha id="B" />);
    passar(12000);
    expect(gravou).not.toHaveBeenCalled();
  });
  it('o texto que estava sendo digitado na linha volta na linha dele, em outra ordem', () => {
    const Linhas = ({ ids }: { ids: string[] }) => <table><tbody>{ids.map(id => <Linha key={id} id={id} />)}</tbody></table>;
    const Linha = ({ id }: { id: string }) => { const [t, setT] = useState(''); return <tr><td>Nota {id}</td><td><input aria-label="Observação" value={t} onChange={e => setT(e.target.value)} /></td></tr>; };
    render(<Linhas ids={['A', 'B']} />);
    mexer(screen.getAllByRole('textbox')[0], 'texto da A');
    atualizarE(<Linhas ids={['B', 'A']} />);
    passar();
    expect(screen.getAllByRole('textbox').map(e => (e as HTMLInputElement).value)).toEqual(['', 'texto da A']);
  });
});

describe('fora de lista', () => {
  it('a chave que grava na hora não é clicada, nem com id', () => {
    const Chave = ({ ligada }: { ligada: boolean }) => <label><input id="chave" type="checkbox" checked={ligada} onChange={() => gravou('chave')} />Avisar os clientes</label>;
    render(<Chave ligada />);
    atualizarE(<Chave ligada={false} />);
    passar(12000);
    expect(gravou).not.toHaveBeenCalled();
  });
  it('a escolha em que a pessoa não mexeu fica com o que o banco trouxe', () => {
    const Campo = ({ v }: { v: string }) => <select id="situacao" value={v} onChange={e => gravou(e.target.value)}><option value="a">A</option><option value="b">B</option></select>;
    render(<Campo v="a" />);
    atualizarE(<Campo v="b" />);
    passar(12000);
    expect(gravou).not.toHaveBeenCalled();
  });
  it('a escolha não é devolvida sem a opção, nem depois que a pessoa já mexeu na página', () => {
    const Campo = ({ opcoes }: { opcoes: string[] }) => { const [v, setV] = useState(''); return <select aria-label="Banco" value={v} onChange={e => { setV(e.target.value); gravou(e.target.value); }}><option value="">Todos</option>{opcoes.map(o => <option key={o}>{o}</option>)}</select>; };
    render(<Campo opcoes={['X', 'Y']} />);
    mexer(screen.getByRole('combobox'), 'X');
    gravou.mockClear();
    const tela = atualizarE(<Campo opcoes={['Y']} />);
    passar(1000);
    expect(gravou).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    tela.rerender(<Campo opcoes={['X', 'Y']} />);
    passar(12000);
    expect(gravou).not.toHaveBeenCalled();
  });
  it('o campo que já traz outro valor (outra empresa, outra pessoa gravou) não é trocado', () => {
    const Campo = ({ inicial }: { inicial: string }) => { const [v, setV] = useState(inicial); return <input aria-label="E-mail" value={v} onChange={e => setV(e.target.value)} />; };
    render(<Campo inicial="um@exemplo.com" />);
    mexer(screen.getByRole('textbox'), 'dois@exemplo.com');
    atualizarE(<Campo inicial="tres@exemplo.com" />);
    passar(12000);
    expect(valor('E-mail')).toBe('tres@exemplo.com');
  });
});

/** Um formulário comum e a barra de filtros; o segundo desenho tem mais um elemento em cima (a versão nova mudou a tela). */
function Formulario({ novo = false }: { novo?: boolean }) {
  const id = useId();
  const [f, setF] = useState({ nome: '', valor: '', texto: '', tipo: 'todos', dia: '', senha: '' });
  const mudar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(x => ({ ...x, [k]: e.target.value }));
  return <>
    {novo && <div><input type="search" placeholder="Busca nova" /></div>}
    <label><span>Tipo</span><select value={f.tipo} onChange={mudar('tipo')}><option value="todos">Todos</option><option value="nf">NF</option></select></label>
    <label htmlFor={id + '-nome'}>Nome</label><input id={id + '-nome'} value={f.nome} onChange={mudar('nome')} />
    <div><span>Valor</span><input data-testid="valor" value={f.valor} onChange={mudar('valor')} onBlur={() => setF(x => ({ ...x, valor: x.valor && x.valor.replace(/,00$/, '') + ',00' }))} /></div>
    <textarea id="texto" value={f.texto} onChange={mudar('texto')} />
    <input type="date" name="dia" value={f.dia} onChange={mudar('dia')} />
    <input type="password" aria-label="Senha" value={f.senha} onChange={mudar('senha')} />
  </>;
}

describe('o formulário comum', () => {
  const preencher = () => {
    mexer(screen.getByLabelText('Tipo'), 'nf');
    mexer(screen.getByLabelText('Nome'), 'Maria Inventada');
    mexer(screen.getByTestId('valor'), '420');
    mexer(document.getElementById('texto') as HTMLElement, 'uma linha\noutra linha');
    mexer(document.querySelector('[name=dia]') as HTMLElement, '2026-12-30');
    mexer(screen.getByLabelText('Senha'), 'inventada');
  };
  const conferir = () => {
    expect(valor('Tipo')).toBe('nf');
    expect(valor('Nome')).toBe('Maria Inventada');
    expect((screen.getByTestId('valor') as HTMLInputElement).value).toBe('420,00');
    expect((document.getElementById('texto') as HTMLTextAreaElement).value).toBe('uma linha\noutra linha');
    expect((document.querySelector('[name=dia]') as HTMLInputElement).value).toBe('2026-12-30');
    expect(valor('Senha')).toBe('');
  };
  it('volta inteiro, mesmo com a tela diferente na versão nova, e de novo na atualização seguinte', () => {
    render(<Formulario />);
    preencher();
    atualizarE(<Formulario novo />);
    passar();
    conferir();
    expect(JSON.stringify(sessionStorage)).not.toContain('inventada"');
    passar(20000);
    atualizarE(<Formulario novo />);
    passar();
    conferir();
  });
  it('o texto do formulário que a pessoa reabre depois de atualizar ainda volta', () => {
    render(<Formulario />);
    preencher();
    const tela = atualizarE(<button type="button">Abrir</button>);
    passar(900);
    fireEvent.pointerDown(screen.getByRole('button'));
    tela.rerender(<Formulario />);
    passar(900);
    expect(valor('Nome')).toBe('Maria Inventada');
  });
  it('o que a pessoa já começou a digitar de novo não é trocado', () => {
    render(<Formulario />);
    preencher();
    atualizarE(<Formulario />);
    mexer(screen.getByLabelText('Nome'), 'João');
    passar();
    expect(valor('Nome')).toBe('João');
  });
  it('a foto da versão anterior (sem o valor de antes) não quebra: devolve o texto no campo vazio, e não clica', () => {
    const campos = [{ k: '#texto', v: 'da foto antiga' }, { k: '#chave', v: true }, { k: 'DIV:0>INPUT:1', v: 'solto' }, { k: 'INPUT[name="dia"]', v: '2026-01-01' }];
    sessionStorage.setItem('nads-campos:' + location.pathname + location.search, JSON.stringify({ campos, rolagem: 0, em: Date.now() }));
    sessionStorage.setItem('nads-atualizando', '1');
    iniciarContinuidade();
    render(<><Formulario /><input id="chave" type="checkbox" checked={false} onChange={() => gravou('chave')} /></>);
    passar(12000);
    expect((document.getElementById('texto') as HTMLTextAreaElement).value).toBe('da foto antiga');
    expect((document.querySelector('[name=dia]') as HTMLInputElement).value).toBe('');
    expect(gravou).not.toHaveBeenCalled();
  });
});

describe('o campo que serve a vários registros', () => {
  /** a página das Anotações: grava sozinha a cada tecla */
  function Pagina({ id }: { id: string }) {
    const [p, setP] = useState({ titulo: '', a: '', b: '' });
    const mudar = (k: keyof typeof p) => (e: { target: { value: string } }) => { setP(x => ({ ...x, [k]: e.target.value })); gravou(id, k, e.target.value); };
    return <div className="anot-papel">
      <textarea aria-label="Título da página" value={p.titulo} onChange={mudar('titulo')} />
      <div><textarea data-bloco={id + '1'} placeholder="Escreva" value={p.a} onChange={mudar('a')} /></div>
      <div><textarea data-bloco={id + '2'} placeholder="Escreva" value={p.b} onChange={mudar('b')} /></div>
    </div>;
  }
  const textos = () => screen.getAllByRole('textbox').map(e => (e as HTMLTextAreaElement).value);
  const escrever = () => ['Título', 'primeiro', 'segundo'].forEach((t, i) => mexer(screen.getAllByRole('textbox')[i], t));
  it('a página nova das Anotações não recebe (nem grava) o texto da outra', () => {
    render(<Pagina id="A" />);
    escrever();
    gravou.mockClear();
    atualizarE(<Pagina id="B" />);
    passar(12000);
    expect(textos()).toEqual(['', '', '']);
    expect(gravou).not.toHaveBeenCalled();
  });
  it('a mesma página das Anotações recebe de volta o que não chegou ao banco, cada bloco no seu', () => {
    render(<Pagina id="A" />);
    escrever();
    atualizarE(<Pagina id="A" />);
    passar();
    expect(textos()).toEqual(['Título', 'primeiro', 'segundo']);
  });
  function Conversa({ de }: { de: string }) {
    const [t, setT] = useState('');
    return <div><header><button type="button" className="zap-topo-contato"><b>{de}</b><small>online</small></button></header>
      <div className="zap-pe"><form><textarea aria-label="Digite uma mensagem" value={t} onChange={e => setT(e.target.value)} /></form></div></div>;
  }
  it('o rascunho do WhatsApp volta só na conversa dele', () => {
    render(<Conversa de="Cliente Um" />);
    mexer(screen.getByRole('textbox'), 'o valor da sua guia');
    const tela = atualizarE(<Conversa key="2" de="Cliente Dois" />);
    passar();
    expect(textos()).toEqual(['']);
    tela.rerender(<Conversa key="1" de="Cliente Um" />);
    passar();
    expect(textos()).toEqual(['o valor da sua guia']);
  });
});
