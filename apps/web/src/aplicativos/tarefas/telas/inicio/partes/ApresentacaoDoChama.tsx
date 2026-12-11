// A apresentação do Chama pela corujinha, num passo a passo (Vitor, 10/12/2026: "mostra a tela da corujinha o passo a passo, essa
// animacao vai ter proximo, entao faca pequenas animacoes enquanto o usuario interage"; "represente visualmente os botoes do nads").
// A câmera fica nas costas dela e a tela do notebook mostra o nads, com os botões de verdade: clicar neles anda igual ao Próximo.
import { Icone } from '@nads/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { Asa, ASA_D, ASA_E, Coruja, CorujaDeCostas, Duvida, NaMesa, Selo } from './CorujaDoAviso';

/** o notebook da coruja, visto das costas dela, com o nads na tela */
function TelaDaCoruja({ children }: { children: ReactNode }) {
  return (
    <div className="chama-notebook">
      <div className="chama-tela">
        <div className="chama-tela-topo"><span className="chama-tela-n">N</span>NADS</div>
        {children}
      </div>
      <div className="chama-base" />
      <svg className="chama-coruja" viewBox="48 56 104 80" aria-hidden="true"><CorujaDeCostas /></svg>
    </div>
  );
}
/** o fundo cinza da página, sem nada escrito */
const Linhas = () => <div className="chama-linhas" aria-hidden="true"><span /><span /><span /></div>;

/** o balãozinho com a mãozinha do Chama */
const BolhaDaMao = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="17" fill="#2E8B57" stroke="#2B2B2F" strokeWidth="3" />
    <circle cx="-15" cy="19" r="4" fill="#2E8B57" stroke="#2B2B2F" strokeWidth="2.5" />
    <g transform="translate(-10 -10) scale(.83)" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 11V6a2 2 0 0 0-4 0" /><path d="M14 10V4a2 2 0 0 0-4 0v2" /><path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
    </g>
  </g>
);

const PASSOS = [
  { titulo: 'Precisa de alguém? Chama!', texto: 'Para tirar uma dúvida ou só chamar o coleguinha até a sua mesa.' },
  { titulo: 'Abra o suporte e toque na mãozinha', texto: 'O suporte fica no canto de baixo da tela. Ao abrir, a mãozinha aparece do lado do X: clique nela.' },
  { titulo: 'Cole um print e comente', texto: 'No print, aponte o que está errado e comente. Experimente: clique numa linha.' },
  { titulo: 'Conte a dúvida ou só chame', texto: 'O print comentado vai junto com a dúvida. Sem dúvida? O Só chamar chama o coleguinha.' },
  { titulo: 'A resposta vem na hora', texto: 'Esta é a tela de quem vai ajudar: responde Já vou, ou pede 1, 5 ou 10 minutos.' },
  { titulo: 'Pronto, resolvido!', texto: 'A pessoa vai até a sua mesa. Quando acabar, marque Entendido.' },
];
/** o print de exemplo: o balancete, com o fornecedor devedor (o que salta aos olhos) */
const PRINT = [
  { conta: 'Caixa', saldo: '1.250,00 D', comentario: 'Esse saldo está certo?' },
  { conta: 'Banco', saldo: '8.430,00 D', comentario: 'Não bate com o extrato' },
  { conta: 'Fornecedores', saldo: '320,00 D', comentario: 'Por que está devedor?' },
];
const ULTIMO = PASSOS.length - 1;

export function ApresentacaoDoChama({ quem, quando, aoTerminar }: { quem: string; quando: string; aoTerminar: () => void }) {
  const [passo, setPasso] = useState(0);
  /** o que a pessoa já clicou neste passo: a resposta da tela */
  const [feito, setFeito] = useState('');
  const ir = (n: number) => { setFeito(''); setPasso(Math.max(0, Math.min(ULTIMO, n))); };
  // chamou (ou a outra respondeu): a tela mostra, e o passo anda sozinho; o suporte aberto espera a mãozinha
  const anda = (passo === 3 || passo === 4) && !!feito;
  useEffect(() => {
    if (!anda) return;
    const t = window.setTimeout(() => { setFeito(''); setPasso(p => p + 1); }, 1300);
    return () => window.clearTimeout(t);
  }, [anda]);

  // o suporte abre sozinho para a mãozinha aparecer, se a pessoa não clicar antes
  const espera = passo === 1 && !feito;
  useEffect(() => {
    if (!espera) return;
    const t = window.setTimeout(() => setFeito('aberto'), 1800);
    return () => window.clearTimeout(t);
  }, [espera]);

  const cena = passo === 0 ? (
    <button type="button" className="chama-solta" aria-label="Fazer um carinho nas corujinhas" onClick={() => setFeito(f => f + '.')}>
      <svg key={feito} className={'cj-quadro' + (feito ? ' chama-pula' : '')} viewBox="4 10 192 148" width="280" height="216" aria-hidden="true">
        {/* as duas corujinhas (Vitor, 10/12/2026: "nao somente duvida, coloca tbm para chamar o coleguinha"): a da esquerda tem a
            dúvida, depois só chama; o coleguinha chega e acena */}
        <NaMesa x={-14} olhar={feito ? 'feliz' : 'frente'} />
        <g transform="translate(88 52) scale(.62)"><g className="cj-chega-d">
          <Coruja olhar={feito ? 'feliz' : 'frente'} /><Asa d={ASA_E} /><Asa className="chama-acena" d="M144 108 q28 -6 34 -44 q-26 4 -38 30 Z" />
        </g></g>
        {!feito && <>
          <g className="chama-alterna"><Duvida x={62} y={32} /></g>
          <g className="chama-alterna depois"><BolhaDaMao x={62} y={32} /></g>
        </>}
      </svg>
    </button>
  ) : passo === 1 ? (
    <TelaDaCoruja>
      <Linhas />
      {feito && <div className="chama-balao"><b>Suporte</b><span /><span /></div>}
      {/* a mãozinha em destaque (Vitor, 10/12/2026: "detalha na animacao essa mao"): a tela escurece, ela cresce, acena, e a seta mostra */}
      {feito && <>
        <div className="chama-escuro" aria-hidden="true" />
        <span className="chama-rotulo" aria-hidden="true"><b>Mãozinha do Chama</b>Clique aqui
          <svg viewBox="0 0 44 30" width="44" height="30"><path d="M2 6 C18 2 32 8 37 24 M28 18 L38 26 L42 14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <button type="button" className="btn suporte-botao-mesa chama-mao" aria-label="Chama" onClick={() => ir(2)}><Icone nome="mao" /></button>
      </>}
      <button type="button" className={'btn btn-primary suporte-botao' + (feito ? '' : ' cj-tocar')} aria-label={feito ? 'Fechar o suporte' : 'Suporte'} onClick={() => setFeito(f => (f ? '' : 'aberto'))}>
        <Icone nome={feito ? 'x' : 'mensagem'} />
      </button>
    </TelaDaCoruja>
  ) : passo === 2 ? (
    <TelaDaCoruja>
      <div className="chama-print">
        <div className="chama-print-topo"><b>Comentar o print</b><button type="button" className="btn btn-sm btn-primary" onClick={() => ir(3)}><Icone nome="check" />Pronto</button></div>
        <div className="chama-print-folha">
          {PRINT.map((x, i) => {
            const on = feito === x.conta;
            return (
              <button key={x.conta} type="button" className={'chama-print-linha' + (on ? ' marcada' : !feito && i === 2 ? ' cj-tocar' : '')} onClick={() => setFeito(x.conta)}>
                <span>{x.conta}</span><span>{x.saldo}</span>
                {on && <><i className="chama-print-n" aria-hidden="true">1</i><em key={x.conta} className="chama-print-nota">{x.comentario}</em></>}
              </button>
            );
          })}
        </div>
      </div>
    </TelaDaCoruja>
  ) : passo === 3 ? (
    <TelaDaCoruja>
      <div className="chama-janela">
        {feito ? <p className="chama-ok"><Icone nome="checkCircle" />Chamada enviada</p> : <>
          <span className="chama-quem"><b>Chama</b><span className="chama-anexo"><Icone nome="imagem" />Print · 1 comentário</span></span>
          <span className="chama-campo"><span>Meu balancete não bate</span></span>
          <span className="chama-fila">
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setFeito('so')}><Icone nome="mao" />Só chamar</button>
            <button type="button" className="btn btn-sm btn-primary cj-tocar" onClick={() => setFeito('duvida')}><Icone nome="mensagem" />Chamar com a dúvida</button>
          </span>
        </>}
      </div>
    </TelaDaCoruja>
  ) : passo === 4 ? (
    <TelaDaCoruja>
      <div className="chama-janela">
        {feito ? <p className="chama-ok"><Icone nome="checkCircle" />{feito}</p> : <>
          <span className="chama-quem"><span className="mesa-avatar" aria-hidden="true">C</span><span><b>Corujinha</b> chamou você</span></span>
          <span className="chama-campo">Meu balancete não bate</span>
          <span className="chama-fila">
            <button type="button" className="btn btn-sm btn-primary cj-tocar" onClick={() => setFeito('Já vou')}><Icone nome="check" />Já vou</button>
            {[1, 5, 10].map(t => <button key={t} type="button" className="btn btn-sm btn-outline" onClick={() => setFeito('Vou em ' + t + ' min')}>{t} min</button>)}
          </span>
        </>}
      </div>
    </TelaDaCoruja>
  ) : (
    <div className="chama-fim">
      <svg className="cj-quadro" viewBox="0 0 200 176" width="180" height="158" aria-hidden="true">
        <NaMesa x={-12} olhar="feliz" digitando />
        <g transform="translate(86 52) scale(.62)"><g className="cj-chega-d"><Coruja olhar="feliz" /><Asa d={ASA_E} /><Asa d={ASA_D} /></g></g>
        {feito && <Selo x={100} y={34} />}
      </svg>
      <button type="button" className={'btn btn-sm ' + (feito ? 'btn-outline' : 'btn-primary cj-tocar')} onClick={() => setFeito('entendido')}><Icone nome="checkCircle" />Entendido</button>
    </div>
  );

  return (
    <>
      <div className="coruja-aviso chama">
        <div key={passo} className="chama-cena">{cena}</div>
        <div className="cj-pontos">{PASSOS.map((_, i) => <span key={i} className={i === passo ? 'on' : i < passo ? 'foi' : ''} />)}</div>
      </div>
      <div className="pc-topo">
        <span className="pc-icone" aria-hidden="true"><Icone nome="sino" /></span>
        <span className="pc-rotulo">Atualização</span>
        <span className="pc-meta">{[quem, quando].filter(Boolean).join(' · ')}</span>
      </div>
      <div key={passo} className="chama-fala" aria-live="polite">
        <h2 id="pc-aviso-titulo" className="pc-titulo">{PASSOS[passo].titulo}</h2>
        <p className="pc-texto">{PASSOS[passo].texto}</p>
      </div>
      <div className="pc-acoes chama-acoes">
        {passo > 0 && <button type="button" className="btn btn-ghost" onClick={() => ir(passo - 1)}>Voltar</button>}
        {passo < ULTIMO
          ? <button key="proximo" type="button" className="btn btn-primary" autoFocus onClick={() => ir(passo + 1)}>Próximo<Icone nome="chevronRight" /></button>
          : <button key="recebido" type="button" className="btn btn-primary" onClick={aoTerminar}><Icone nome="check" />Recebido</button>}
      </div>
    </>
  );
}
