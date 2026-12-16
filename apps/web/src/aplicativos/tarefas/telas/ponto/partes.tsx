// As peças das telas do Ponto: a janela com o gravar, o campo de horas, o período e a calculadora.
import { ponto as p } from '@nads/core';
import { BotaoFechar, CampoDataComCalendario, Icone, MenuSuspenso, useJanela, type NomeIcone } from '@nads/ui';
import { useRef, useState, type ReactNode } from 'react';
import { isoDe } from './usePonto';

export function JanelaDoPonto({ icone, area, titulo, fechar, salvar, rotuloSalvar = 'Gravar', salvando, erro, pe, larga, children }: {
  icone: NomeIcone; area: string; titulo: string; fechar: () => void; salvar?: () => void; rotuloSalvar?: string; salvando?: boolean; erro?: string; pe?: ReactNode; larga?: boolean; children: ReactNode;
}) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar);
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={janela} className={'modal registro-novo ponto-janela' + (larga ? ' larga' : '')} role="dialog" aria-modal="true" aria-label={titulo}>
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome={icone} />{area}<Icone nome="chevronRight" /><b>{titulo}</b></span>
          <BotaoFechar onClick={fechar} />
        </header>
        <div className="registro-corpo">
          {children}
          {erro && <ul className="registro-erros"><li><Icone nome="alert" />{erro}</li></ul>}
        </div>
        <footer className="registro-pe">
          {pe}
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" onClick={fechar}>{salvar ? 'Cancelar' : 'Fechar'}</button>
          {salvar && <button type="button" className="btn btn-primary" disabled={salvando} onClick={salvar}>{salvando ? <span className="btn-spinner" aria-hidden="true" /> : <Icone nome="check" width={16} height={16} />}{rotuloSalvar}</button>}
        </footer>
      </div>
    </div>
  );
}

export const Campo = ({ rotulo, children, inteiro }: { rotulo: string; children: ReactNode; inteiro?: boolean }) => (
  <div className={'field ponto-campo' + (inteiro ? ' inteiro' : '')}><span className="field-rotulo">{rotulo}</span>{children}</div>
);

export const Texto = ({ valor, onMudar, rotulo, dica }: { valor: string; onMudar: (v: string) => void; rotulo: string; dica?: string }) => (
  <input type="text" value={valor} onChange={e => onMudar(e.target.value)} aria-label={rotulo} placeholder={dica} />
);

export function Numero({ valor, onMudar, rotulo }: { valor: number; onMudar: (v: number) => void; rotulo: string }) {
  const [texto, setTexto] = useState(String(valor).replace('.', ','));
  return <input type="text" inputMode="decimal" className="num ponto-hora" value={texto} aria-label={rotulo}
    onChange={e => { setTexto(e.target.value); const n = Number(e.target.value.replace(',', '.')); if (Number.isFinite(n) && n >= 0) onMudar(n); }}
    onBlur={() => setTexto(String(valor).replace('.', ','))} />;
}

/** Horas digitadas com ou sem os dois-pontos (0730). relogio: de 00:00 a 23:59; sem ele, uma duração. Vazio = nulo. */
export function Hora({ valor, onMudar, rotulo, relogio }: { valor: number | null; onMudar: (v: number | null) => void; rotulo: string; relogio?: boolean }) {
  const mostrar = (v: number | null) => (v === null ? '' : relogio ? p.horaCerta(v) : p.duracao(v));
  const ler = (t: string) => (relogio ? p.horaDoDia(t) : p.minutosDe(t));
  const [texto, setTexto] = useState(mostrar(valor));
  return <input type="text" inputMode="numeric" className={'num ponto-hora' + (texto.trim() && ler(texto) === null ? ' com-erro' : '')} value={texto} placeholder="--:--" maxLength={7} aria-label={rotulo}
    onFocus={e => e.target.select()}
    onChange={e => { const t = e.target.value; setTexto(t); const n = ler(t); if (!t.trim()) onMudar(null); else if (n !== null) onMudar(n); }}
    onBlur={() => setTexto(mostrar(valor))} />;
}

/** Duas datas e o botão de confirmar. */
export function DuasDatas({ inicio = '', fim = '', botao, onPronto }: { inicio?: string; fim?: string; botao: string; onPronto: (inicio: string, fim: string) => void }) {
  const [de, setDe] = useState(p.dataBr(inicio));
  const [ate, setAte] = useState(p.dataBr(fim));
  const a = isoDe(de), b = isoDe(ate);
  return (
    <div className="ponto-datas">
      <CampoDataComCalendario valor={de} onMudar={setDe} rotulo="De" />
      <span className="fraco">a</span>
      <CampoDataComCalendario valor={ate} onMudar={setAte} rotulo="Até" />
      <button type="button" className="btn btn-outline" disabled={!a || !b || a > b} onClick={() => onPronto(a, b)}>{botao}</button>
    </div>
  );
}

const iniciais = (nome: string) => { const l = nome.split(/\s+/).filter(Boolean); return ((l[0]?.[0] ?? '') + (l.length > 1 ? l[l.length - 1][0] : '')).toUpperCase(); };
export const Pessoa = ({ nome, sub }: { nome: string; sub?: string }) => (
  <span className="ponto-pessoa">
    <span className="ponto-iniciais" aria-hidden="true">{iniciais(nome)}</span>
    <span><b>{nome}</b>{sub && <small>{sub}</small>}</span>
  </span>
);

export const Horas = ({ n }: { n: number }) => (n ? p.duracao(n) : <span className="fraco">—</span>);
export const Saldo = ({ minutos: n }: { minutos: number }) => <span className={n > 0 ? 'ponto-mais' : n < 0 ? 'ponto-menos' : 'fraco'}>{n > 0 ? '+' : ''}{p.duracao(n)}</span>;

export function Calculadora() {
  const [conta, setConta] = useState('');
  const [ini, setIni] = useState<number | null>(null);
  const [fim, setFim] = useState<number | null>(null);
  const total = p.calcularHoras(conta);
  return (
    <MenuSuspenso rotulo="Calculadora" icone="hash" titulo="Calculadora de horas" direita largura={280} conteudo={() => (
      <div className="ponto-menu">
        <b>Somar e subtrair</b>
        <input type="text" autoFocus value={conta} onChange={e => setConta(e.target.value)} placeholder="08:00 + 01:30 - 00:15" aria-label="Conta de horas" />
        <output className="num">{total === null ? '—' : p.duracao(total)}</output>
        <b>Entre dois horários</b>
        <div className="ponto-datas"><Hora relogio valor={ini} onMudar={setIni} rotulo="Das" /><span className="fraco">às</span><Hora relogio valor={fim} onMudar={setFim} rotulo="Às" /></div>
        <output className="num">{ini === null || fim === null ? '—' : p.duracao((fim - ini + p.DIA) % p.DIA)}</output>
      </div>
    )} />
  );
}
