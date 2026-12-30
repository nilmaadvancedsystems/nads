// Só para olhar as animações da Área, quantas vezes quiser, sem mexer em nada de verdade (29/12/2026; o dono: "faz todas as
// animacoes e coloca em um local host"). São as mesmas peças das telas. Só na versão de exemplo: o site de verdade não leva.
import '../cliente.css';
import './guias.css';
import './solicitacoes.css';
import './inicio.css';
import { Icone } from '@nads/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BotaoVivo } from '../partes/BotaoVivo';
import { useDevagar } from '../partes/devagar';
import { abrirDoQuadro, carimbarGuia, dobrarNoEnvelope, trocarDeMarca, voltarAoQuadro } from '../partes/movimentosDaTela';
import { Quadro, Reais, Valor } from '../partes/Quadro';
import { SiglaDaGuia } from '../partes/SiglaDaGuia';
import './verAnimacoes.css';

const espera = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const Caso = ({ titulo, onde, refazer, children }: { titulo: string; onde: string; refazer?: () => void; children: ReactNode }) => (
  <section className="card ver-caso">
    <header><div><h2>{titulo}</h2><p>{onde}</p></div>{refazer && <button type="button" className="btn" onClick={refazer}><Icone nome="repeat" width={15} height={15} />De novo</button>}</header>
    {children}
  </section>
);

const GUIAS = [
  { id: 'v1', tipo: 'DAS' as const, nome: 'DAS', ref: '11/2026', valor: 1284.37 },
  { id: 'v2', tipo: 'FGTS' as const, nome: 'FGTS', ref: '11/2026', valor: 612.8 },
  { id: 'v3', tipo: 'DARF' as const, nome: 'DARF INSS', ref: '11/2026', valor: 948.15 },
];
function GuiaPaga() {
  const [fora, setFora] = useState<readonly string[]>([]);
  const lista = GUIAS.filter(g => !fora.includes(g.id));
  const pagar = (id: string) => void carimbarGuia(id).then(() => setFora(f => [...f, id]));
  return (
    <Caso titulo="Guia paga" onde="Guias › Já paguei" refazer={() => setFora([])}>
      <nav className="cli-fat-abas cli-gu-abas"><span className="cli-fat-aba ativa">A pagar</span><span className="cli-fat-aba" data-aba="todas">Todas</span></nav>
      <div className="cli-gu-total"><Valor v={lista.reduce((s, g) => s + g.valor, 0)} grande rola="ver-guias" /></div>
      <ul className="cli-gu-itens">
        {lista.map(g => (
          <li key={g.id} data-guia={g.id} className="cli-gu-linha">
            <span className="cli-gu-abre">
              <span className="cli-gu-logo"><SiglaDaGuia tipo={g.tipo} tamanho={36} /></span>
              <span className="cli-gu-txt"><b>{g.nome}</b></span>
              <span className="cli-gu-valor"><Reais v={g.valor} /></span>
            </span>
            <button type="button" className="btn btn-sm" onClick={() => pagar(g.id)}><Icone nome="check" width={15} height={15} />Já paguei</button>
          </li>
        ))}
      </ul>
    </Caso>
  );
}

function Solicitacao() {
  const raiz = useRef<HTMLDivElement>(null);
  const [indo, setIndo] = useState(false);
  const [foi, setFoi] = useState(false);
  async function enviar() {
    setIndo(true);
    const voar = await dobrarNoEnvelope(raiz.current!);
    setIndo(false); setFoi(true);
    void voar();
  }
  const item = (nome: string, quando: string, atual = false) => <li><button type="button" className="cli-cx-item" aria-current={atual ? 'true' : undefined}><span><b>{nome}</b><small>{quando}</small></span></button></li>;
  return (
    <Caso titulo="Solicitação enviada" onde="Solicitações › Enviar solicitação" refazer={() => setFoi(false)}>
      <div ref={raiz} className="ver-solicitacao">
        <ul className="cli-sc-itens">{foi && item('Mudança de endereço', 'agora', true)}{item('Certidão negativa', 'ontem')}{item('Férias da Ana', '18/12')}</ul>
        {foi ? <p className="cli-cx-vazio">A conversa abre aqui.</p> : (
          <div className="cli-cx-nova">
            <div className="field"><label htmlFor="ver-assunto">Assunto</label><input id="ver-assunto" type="text" defaultValue="Mudança de endereço" /></div>
            <div className="field"><label htmlFor="ver-texto">O que você precisa</label><textarea id="ver-texto" rows={4} defaultValue="Mudamos para a rua nova no começo do mês." /></div>
            <button type="button" className="btn btn-primary" disabled={indo} onClick={() => void enviar()}><Icone nome="seta" width={16} height={16} />Enviar solicitação</button>
          </div>
        )}
      </div>
    </Caso>
  );
}

function CartaoQueVira() {
  const raiz = useRef<HTMLDivElement>(null);
  const [tela, setTela] = useState('');
  return (
    <Caso titulo="O quadro que vira a tela" onde="Início › o nome de um quadro; o menu Início faz o caminho de volta">
      <div ref={raiz}><div className="cli-main ver-tela">
        {tela ? (
          <div className="ver-aberta">
            <button type="button" className="btn btn-sm" onClick={() => voltarAoQuadro(() => setTela(''), raiz.current!)}><Icone nome="chevronLeft" width={15} height={15} />Início</button>
            <h1 className="page-title">{tela}</h1>
            <ul className="cli-gu-itens">{GUIAS.map(g => <li key={g.id} className="cli-gu-linha"><span className="cli-gu-abre"><span className="cli-gu-logo"><SiglaDaGuia tipo={g.tipo} tamanho={36} /></span><span className="cli-gu-txt"><b>{g.nome}</b></span><span className="cli-gu-valor"><Reais v={g.valor} /></span></span></li>)}</ul>
          </div>
        ) : (
          <div className="ver-quadros">
            {([['Faturamento', 48210.5], ['Guias a pagar', 2845.32], ['Impostos em 2026', 31077.9]] as const).map(([nome, v]) => (
              <Quadro key={nome} titulo={nome} onAbrir={q => abrirDoQuadro(q, () => setTela(nome), raiz.current!)}><Valor v={v} /></Quadro>
            ))}
          </div>
        )}
      </div></div>
    </Caso>
  );
}

const EMPRESAS = [
  { nome: 'Padaria Boa Massa', cnpj: '00.000.000/0001-91', iniciais: 'PB', faturado: 48210.5, guias: 2845.32 },
  { nome: 'Oficina Dois Irmãos', cnpj: '11.111.111/0001-11', iniciais: 'OD', faturado: 91744.08, guias: 7310.4 },
  { nome: 'Mercado da Praça', cnpj: '22.222.222/0001-22', iniciais: 'MP', faturado: 15630, guias: 932.77 },
];
function TrocaDeEmpresa() {
  const raiz = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  const e = EMPRESAS[n];
  return (
    <Caso titulo="Trocar de empresa" onde="No alto da Área › o nome da empresa">
      <div ref={raiz} className="ver-troca">
        <div className="cli-empresa cli-empresa-troca"><span className="cli-empresa-ico ver-iniciais">{e.iniciais}</span><div className="cli-empresa-txt"><b>{e.nome}</b><small>CNPJ {e.cnpj}</small></div></div>
        <div className="ver-quadros"><Quadro titulo="Faturado em novembro"><Valor v={e.faturado} rola="ver-faturado" /></Quadro><Quadro titulo="Guias a pagar"><Valor v={e.guias} rola="ver-a-pagar" /></Quadro></div>
        <div className="ver-outras">
          {EMPRESAS.map((x, i) => i !== n && (
            <button key={x.nome} type="button" className="cli-troca-item" onClick={ev => trocarDeMarca(ev.currentTarget.querySelector('.cli-troca-marca'), () => setN(i), raiz.current!)}>
              <span className="cli-troca-marca">{x.iniciais}</span><span className="cli-troca-txt"><b className="cli-troca-um">{x.nome}</b><small>CNPJ {x.cnpj}</small></span>
            </button>
          ))}
        </div>
      </div>
    </Caso>
  );
}

export function VerAnimacoes() {
  const [lento, setLento] = useState(false);
  const [escuro, setEscuro] = useState(document.documentElement.dataset.theme === 'dark');
  useDevagar(lento);
  useEffect(() => { document.title = 'Animações da Área do Cliente'; }, []);
  const internet = (deu: boolean, ms = 900) => async () => { await espera(ms); return deu; };
  return (
    <div className="cli-app ver-animacoes">
      <header className="ver-topo">
        <h1 className="page-title">Animações da Área do Cliente</h1>
        <label><input type="checkbox" checked={lento} onChange={e => setLento(e.target.checked)} /> Devagar</label>
        <label><input type="checkbox" checked={escuro} onChange={e => { setEscuro(e.target.checked); document.documentElement.dataset.theme = e.target.checked ? 'dark' : 'light'; }} /> Escuro</label>
        <a href="/cliente/ver-envio">Enviar documento</a><a href="/cliente/ver-entrada">Senha</a><a href="/cliente/exemplo">A Área inteira</a>
      </header>
      <div className="ver-grade">
        <Caso titulo="Copiar o Pix" onde="Guias, e a guia aberta">
          <div className="ver-botoes">
            <BotaoVivo className="btn btn-primary" icone="copiar" rotulo="Copiar Pix" feito="Copiado" fazer={internet(true, 60)} />
            <BotaoVivo className="cli-q-pilula pequena" rotulo="Copiar Pix" feito="Copiado" fazer={internet(true, 60)} />
          </div>
        </Caso>
        <Caso titulo="Baixar documento" onde="Guias e Documentos">
          <div className="ver-botoes">
            <BotaoVivo className="btn btn-primary" icone="download" rotulo="Baixar" feito="Baixado" fazer={internet(true)} />
            <BotaoVivo className="btn" icone="download" rotulo="Baixar o boleto" feito="Baixado" fazer={internet(true, 2200)} />
            <BotaoVivo className="cli-q-pilula pequena" rotulo="Baixar" feito="Baixado" fazer={internet(true)} />
            <BotaoVivo className="icon-btn" icone="download" rotulo="" feito="Baixado" fazer={internet(true)} aria-label="Baixar" />
            <BotaoVivo className="btn" icone="download" rotulo="Quando não dá" feito="Baixado" fazer={internet(false)} />
          </div>
        </Caso>
        <GuiaPaga />
        <Solicitacao />
        <CartaoQueVira />
        <TrocaDeEmpresa />
      </div>
    </div>
  );
}
