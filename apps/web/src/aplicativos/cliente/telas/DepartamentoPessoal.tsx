// O Registro da Área do Cliente (12/11/2026: "a função de registro, onde o cliente vai ter acesso aos funcionários
// registrados, folha de pagamento, férias e afins"), no lugar da "Gestão de empregados" do protótipo (Vitor, 16/10/2026):
// o título com Solicitar admissão e Programar férias; os quatro números; os funcionários (pelas guias do FGTS, com o CPF
// mascarado; quem saiu, no interruptor) com a ficha de cada um e os documentos dele; e os documentos do DP mês a mês, por
// categoria (a folha, os recibos, o pró-labore, as férias, as rescisões, o ponto, o FGTS e o INSS), para baixar. Os
// pedidos abrem em janela, como no protótipo, e viram uma solicitação do tipo certo.
// 28/12/2026 (pela referência da Attio): a equipe é uma tabela de borda a borda e a ficha entra pela direita, por cima dela; as férias
// são a lista de quem programar; a folha, os documentos e a conta do custo; o calendário, a folhinha do mês e a lista das datas. As janelas dos pedidos não mudaram.
import { animacoesPedidas, BotaoFechar, CampoData, CampoEscolha, Icone, useJanela, useRetorno } from '@nads/ui';
import { IconeDoArquivo } from '../partes/IconeDoArquivo';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Avatar } from '../partes/Avatar';
import { CalendarioDasFerias } from '../partes/CalendarioDasFerias';
import { CamposDaAdmissao } from '../partes/CamposDaAdmissao';
import { JanelaDeAdmissao } from '../partes/JanelaDeAdmissao';
import { EscolhaDaPessoa, type PessoaDasFerias } from '../partes/EscolhaDaPessoa';
import { JanelaDeFerias } from '../partes/JanelaDeFerias';
import { JanelaDoArquivo } from '../partes/JanelaDoArquivo';
import { useCelular } from '../partes/useCelular';
import { Vazio } from '../partes/Vazio';
import { AVISOS_DA_DEMISSAO, MOTIVOS_DA_DEMISSAO, avisosDoMotivo, contaDasFerias, erroDaAdmissao, erroDaEtapaDaAdmissao, ETAPAS_DA_ADMISSAO, primeiraDataDasFerias, type PedidoDeAdmissao, type PedidoDeDemissao, type PedidoDeFerias } from '../dados/regras';
import { useDp, type DadosDoPedido, type Pedido } from './useDp';
import type { DaCasca } from './useAreaCliente';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { ListaDoQuadro, Quadro, Reais, Valor } from '../partes/Quadro';
import { SolicitacoesDoRh } from '../partes/SolicitacoesDoRh';
import './registro.css';

const TITULO = { ferias: 'Programar férias', demissao: 'Demitir um funcionário' };

/** o formulário de um pedido dentro da janela; cada mudança volta para quem abriu (que envia ao fechar com "Enviar")
 *  (13/11/2026: "melhore visualmente esses dois, principalmente a parte de programar férias"): as férias escolhem a pessoa
 *  por cartões (com o selo das férias de cada um), os dias em botões e mostram a conta (o pagamento, de quando a quando e a
 *  volta); a admissão tem a foto no alto, os campos em dois blocos e o prazo do eSocial pela data. */
/** o que está em andamento na ficha: o segundo clique no mesmo item não faz nada; fechar não interrompe o que já começou */
function useAndamento() {
  const emCurso = useRef(new Set<string>());
  const [ids, setIds] = useState<string[]>([]);
  // a ação começa no próprio clique (o recibo abre a aba na hora, senão o navegador bloqueia)
  const fazer = async (id: string, acao: () => Promise<void>) => {
    if (emCurso.current.has(id)) return;
    emCurso.current.add(id);
    setIds([...emCurso.current]);
    try { await acao(); } finally { emCurso.current.delete(id); setIds([...emCurso.current]); }
  };
  return { emAndamento: (id: string) => ids.includes(id), fazer };
}

/** a barra dos passos do registro: o número (ou o ✓ do passo pronto) e o nome; tocar leva ao passo */
function BarraDosPassos({ passo, prontos, aoIr }: { passo: number; prontos: boolean[]; aoIr: (i: number) => void }) {
  return (
    <ol className="cli-pa-passos cli-largo" aria-label="Os passos do registro">
      {ETAPAS_DA_ADMISSAO.map((x, i) => (
        <li key={x.id} className={(i === passo ? 'agora' : '') + (prontos[i] ? ' pronto' : '')}>
          <button type="button" aria-current={i === passo ? 'step' : undefined} onClick={() => aoIr(i)}>
            <i aria-hidden="true">{prontos[i] && i !== passo ? <Icone nome="check" width={12} height={12} /> : i + 1}</i>
            <span>{x.nome}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export function FormDoPedido({ pedido, inicial, erro, nomes, equipe, hoje, aoMudar, cargos = [] }: { pedido: Pedido; inicial: DadosDoPedido; erro: string; nomes: string[]; equipe: PessoaDasFerias[]; hoje: Date; aoMudar: (d: DadosDoPedido) => void; cargos?: string[] }) {
  const [d, setD] = useState(inicial);
  const [passo, irAoPasso] = useState(0);
  // pelo valor de antes (duas mudanças seguidas não se atropelam)
  const mudar = (m: Partial<PedidoDeAdmissao & PedidoDeFerias & PedidoDeDemissao>) => setD(antes => { const novo = { ...antes, ...m } as DadosDoPedido; aoMudar(novo); return novo; });
  const a = d as PedidoDeAdmissao, f = d as PedidoDeFerias, x = d as PedidoDeDemissao;
  const funcionario = (valor: string) => (
    <div className="field cli-largo">
      <label>Funcionário</label>
      <CampoEscolha rotulo="Funcionário" valor={valor} opcoes={nomes} onMudar={v => mudar({ empregado: v })} />
    </div>
  );
  const escolhida = pedido === 'ferias' ? equipe.find(p => p.nome === f.empregado) : undefined;
  const sugestao = primeiraDataDasFerias(hoje);
  const contaF = pedido === 'ferias' ? contaDasFerias(f, hoje, escolhida?.limite, escolhida?.aPartirDe) : null;
  return (
    <div className={'cli-app cli-janela cli-pedido' + (pedido === 'ferias' ? ' cli-pf' : pedido === 'admissao' ? ' cli-pa' : ' cli-pd')}>
      {pedido === 'admissao' && (
        <>
          <BarraDosPassos passo={passo} prontos={ETAPAS_DA_ADMISSAO.map(e => !erroDaEtapaDaAdmissao(a, e.id))} aoIr={irAoPasso} />
          <CamposDaAdmissao etapa={ETAPAS_DA_ADMISSAO[passo].id} a={a} mudar={mudar} cargos={cargos} hoje={hoje} />
          {/* Voltar e Continuar; no último passo, o lembrete do Enviar */}
          <div className="cli-pa-navegar cli-largo">
            {passo > 0 ? <button type="button" className="btn btn-outline" onClick={() => irAoPasso(passo - 1)}><Icone nome="chevronLeft" width={16} height={16} />Voltar</button> : <span />}
            <span className="hint">Passo {passo + 1} de {ETAPAS_DA_ADMISSAO.length}</span>
            {passo < ETAPAS_DA_ADMISSAO.length - 1
              ? <button type="button" className="btn btn-primary" onClick={() => irAoPasso(passo + 1)}>Continuar<Icone nome="chevronRight" width={16} height={16} /></button>
              : <span className="hint cli-pa-fim">{!erroDaAdmissao(a) ? 'Tudo pronto: é só enviar.' : 'Falta preencher os passos sem ✓.'}</span>}
          </div>
        </>
      )}
      {pedido === 'ferias' && (
        <>
          {/* (13/11/2026: "não quero scroll para baixo") tudo numa tela só: a pessoa numa lista que abre, o calendário à
              esquerda e, à direita, a conta, os avisos e o 13º; a data se escolhe só no calendário */}
          <div className="cli-largo cli-pf-quem">
            {/* em lista que abre (29/12/2026: "funcionarios em dropdown"), com quem pode e quem ainda não pode ("um dropdown mais bonitinho") */}
            {equipe.length ? <EscolhaDaPessoa equipe={equipe} nome={f.empregado} aoEscolher={v => mudar({ empregado: v })} />
              : <p className="hint">Nenhum funcionário ativo no registro.</p>}
          </div>
          {/* primeiro a pessoa, depois os dias (29/12/2026: "coloca pra ele colocar o usuario primeiro, antes de colocar os dias") */}
          <div className={'cli-pf-quando cli-largo' + (f.empregado ? '' : ' travado')} inert={!f.empregado}>
            <CalendarioDasFerias pedido={f} hoje={hoje} aoMarcar={m => mudar(m)} />
            <div className="cli-pf-lado">
              {/* os dias só pelo calendário (29/12/2026: "remove esses negocio de selecionar dias corridos"). O resumo está sempre aqui e se
                  preenche ao marcar; a marca de cada linha é a mesma do dia no calendário, no lugar da legenda (29/12/2026: "melhora isso tbm") */}
              <p className="cli-pf-titulo" aria-live="polite"><b>{!f.empregado ? 'Primeiro, escolha quem vai sair' : contaF ? contaF.dias + ' dias de férias' : 'Agora marque os dias'}</b>{!!contaF?.vende && <span>vende {contaF.vende} dias</span>}</p>
              <dl className="cli-pf-conta">
                {([['ferias', 'Primeiro dia', contaF && f.inicio], ['ferias', 'Último dia', contaF?.ate], ['pag', 'Pagamento até', contaF?.pagarAte], ['volta', 'Volta ao trabalho', contaF?.volta]] as const).map(([marca, rotulo, valor]) => (
                  <div key={rotulo}><dt><i className={marca} aria-hidden="true" />{rotulo}</dt><dd className={valor ? undefined : 'vazio'}>{valor ?? '–'}</dd></div>
                ))}
              </dl>
              {!!f.empregado && !contaF && (
                <button type="button" className="cli-q-pilula cli-pf-sugerir" title="A primeira segunda com 30 dias de aviso" onClick={() => mudar({ inicio: sugestao })}>
                  <Icone nome="lampada" width={15} height={15} />Começar em {sugestao}
                </button>
              )}
              {!!contaF?.avisos.length && (
                <div className="cli-pf-aviso" role="note">
                  <Icone nome="alert" width={14} height={14} />
                  {contaF.avisos.length === 1 ? <span>{contaF.avisos[0]}</span> : <ul>{contaF.avisos.map(t => <li key={t}>{t}</li>)}</ul>}
                </div>
              )}
              <label className="cli-pf-chave">
                <input type="checkbox" role="switch" checked={f.adiantar13} onChange={e => mudar({ adiantar13: e.target.checked })} />
                <span className="cli-pf-chave-trilho" aria-hidden="true" />
                <span className="cli-pf-chave-txt"><b>Adiantar metade do 13º</b><span className="hint">Paga junto com as férias</span></span>
              </label>
            </div>
          </div>
        </>
      )}
      {pedido === 'demissao' && (
        <>
          {/* (23/11/2026: "se a pessoa nao entender, como ela vai preencher isso?") o motivo em cartões, cada um com a frase
              do que é; o aviso prévio só quando cabe no motivo, com a explicação do escolhido; e o "Ainda não sei" */}
          {funcionario(x.empregado)}
          <div className="field cli-largo">
            <span className="cli-sol-form-rotulo" id="cli-motivo">Por que a pessoa vai sair?</span>
            <div className="cli-dm-motivos" role="radiogroup" aria-labelledby="cli-motivo">
              {MOTIVOS_DA_DEMISSAO.map(m => (
                <button key={m.valor} type="button" role="radio" aria-checked={x.motivo === m.valor} className={'cli-dm-motivo' + (x.motivo === m.valor ? ' sel' : '')}
                  onClick={() => mudar({ motivo: m.valor, aviso: avisosDoMotivo(m.valor).includes(x.aviso) ? x.aviso : avisosDoMotivo(m.valor)[0] ?? '' })}>
                  <span className="cli-dm-marca" aria-hidden="true" />
                  <span className="cli-dm-txt"><b>{m.titulo}</b><span>{m.explica}</span></span>
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="cli-ud">Último dia de trabalho</label>
            <CampoData id="cli-ud" rotulo="Último dia de trabalho" valor={x.ultimoDia} onMudar={v => mudar({ ultimoDia: v })} />
            <span className="hint cli-dm-dica">{x.aviso === 'Trabalhado' ? 'O último dia do aviso.' : 'O último dia em que a pessoa vai trabalhar.'} Não tem certeza? Ponha a data mais provável.</span>
          </div>
          {avisosDoMotivo(x.motivo).length > 0 && (
            <div className="field">
              <span className="cli-sol-form-rotulo" id="cli-aviso">Aviso prévio</span>
              <span className="cli-sol-prioridade cli-dm-avisos" role="radiogroup" aria-labelledby="cli-aviso">
                {avisosDoMotivo(x.motivo).map(a => <button key={a} type="button" role="radio" aria-checked={x.aviso === a} className={x.aviso === a ? 'on' : ''} onClick={() => mudar({ aviso: a })}>{a}</button>)}
              </span>
              {AVISOS_DA_DEMISSAO[x.aviso] && <span className="hint cli-dm-dica">{AVISOS_DA_DEMISSAO[x.aviso]}</span>}
            </div>
          )}
          <div className="field cli-largo"><label htmlFor="cli-dm-obs">Quer contar mais alguma coisa? <span className="cli-pf-opc">opcional</span></label><textarea id="cli-dm-obs" rows={2} value={x.observacoes} onChange={e => mudar({ observacoes: e.target.value })} placeholder="Ex.: ele vai tirar as férias vencidas antes; já conversamos com ele" /></div>
        </>
      )}
      {erro && <p className="cli-erro cli-largo" role="alert">{erro}</p>}
    </div>
  );
}

type VM = ReturnType<typeof useDp>;
type Doc = VM['funcionarios'][number]['docs'][number];

/** Uma linha de documento, na folha e na ficha: o ícone pelo tipo, o nome (tocar abre a visualização) e o Baixar. */
function LinhaDoDocumento({ d, sub, vm }: { d: Doc; sub: string; vm: VM }) {
  const abrindo = vm.vista.abrindo === d.id;
  return (
    <li className="cli-reg-doc cli-rg-doc">
      <IconeDoArquivo formato={d.formato} tamanho={32} />
      {d.podeBaixar ? (
        <button type="button" className="cli-reg-doc-txt cli-biblioteca-abrir" disabled={abrindo} onClick={() => vm.verDoc(d.id)} title={'Ver ' + d.nome}>
          <b>{d.nome}</b>
          {(abrindo || sub) && <span className="hint">{abrindo ? 'Abrindo…' : sub}</span>}
        </button>
      ) : (
        <span className="cli-reg-doc-txt">
          <b>{d.nome}</b>
          <span className="hint">Grande demais: peça ao escritório</span>
        </span>
      )}
      {d.podeBaixar && <button type="button" className="icon-btn cli-rg-baixar" title="Baixar" aria-label={'Baixar ' + d.nome} disabled={vm.baixando === d.id} onClick={() => vm.baixar(d.id)}><Icone nome="download" width={17} height={17} /></button>}
    </li>
  );
}

/** a situação: a bolinha na cor do aviso e o texto, sem fundo */
const Situacao = ({ tom, children }: { tom: string; children: ReactNode }) => <span className={'cli-eq-ferias cli-rg-ponto t-' + tom}>{children}</span>;

/** a linha da equipe: o rosto, o nome e as colunas. O rótulo do dado só aparece quando não é o do cabeçalho da coluna */
function LinhaDaPessoa({ nome, sub, selo, tempo, coluna, salario, onAbrir }: { nome: string; sub: string; selo?: { rotulo: string; tom: string } | null; tempo: string; coluna: string; salario: string | number; onAbrir: () => void }) {
  return (
    <li>
      <button type="button" className="cli-q-linha cli-eq-cartao cli-rg-pessoa" aria-haspopup="dialog" onClick={onAbrir}>
        <Avatar nome={nome} tamanho={44} />
        <span className="cli-q-nome"><b>{nome}</b><small>{sub}</small></span>
        <span className="cli-rg-selo">{selo && <Situacao tom={selo.tom}>{selo.rotulo}</Situacao>}</span>
        <span className="cli-rg-dado tempo"><span className="sr-only">{coluna} </span>{tempo}</span>
        <span className="cli-rg-dado valor"><span className="sr-only">Salário </span>{typeof salario === 'number' ? <Reais v={salario} /> : salario}</span>
      </button>
    </li>
  );
}

interface AcaoDaFicha { rotulo: string; classe?: string; fazer: () => void }

/** A ficha (28/12/2026, no meio da tela desde 29/12/2026): abre por cima da lista, com o nome e as ações no alto e os dados em
 *  linhas. Fecha no ×, no Esc e fora dela, e o foco volta para a linha (useJanela). A ação roda depois que ela saiu. */
function PainelDaPessoa({ nome, cargo, acoes, aoFechar, children }: { nome: string; cargo: string; acoes: AcaoDaFicha[]; aoFechar: () => void; children: ReactNode }) {
  const fundo = useRef<HTMLDivElement>(null), painel = useRef<HTMLDivElement>(null), saindo = useRef(false);
  const sair = (depois?: () => void) => {
    if (saindo.current) return;
    saindo.current = true;
    const fim = () => { aoFechar(); depois?.(); };
    if (!animacoesPedidas() || !fundo.current || !painel.current) { fim(); return; }
    const jeito = { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' as const };
    fundo.current.animate([{ opacity: 1 }, { opacity: 0 }], jeito);
    void painel.current.animate([{ scale: 1, translate: '0 0' }, { scale: .96, translate: '0 10px' }], jeito).finished.catch(() => undefined).then(fim);
  };
  useJanela(painel, () => sair());
  useLayoutEffect(() => {
    if (!animacoesPedidas()) return;
    const a = painel.current?.animate([{ opacity: 0, scale: .94, translate: '0 14px' }, { opacity: 1, scale: 1, translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    return () => a?.cancel();
  }, []);
  return createPortal(
    <div ref={fundo} className="modal-overlay cli-fp-fundo" data-entrada-propria="" data-saida-propria="" data-fecha-fora="" onMouseDown={e => { if (e.target === e.currentTarget) sair(); }}>
      <div ref={painel} className="cli-app cli-fp" role="dialog" aria-modal="true" aria-labelledby="cli-fp-nome">
        <header className="cli-fp-topo">
          <div className="cli-fp-quem">
            <Avatar nome={nome} tamanho={52} />
            <div><h2 id="cli-fp-nome">{nome}</h2><p>{cargo}</p></div>
            <BotaoFechar className="cli-fp-fechar" onClick={() => sair()} />
          </div>
          {acoes.length > 0 && <div className="cli-fp-acoes">{acoes.map(a => <button key={a.rotulo} type="button" className={'cli-q-pilula ' + (a.classe ?? '')} onClick={() => sair(a.fazer)}>{a.rotulo}</button>)}</div>}
        </header>
        <div className="cli-fp-corpo">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** um grupo da ficha; com muita coisa, recolhido */
function Grupo({ titulo, n, children }: { titulo: string; n: number; children: ReactNode }) {
  if (!n) return null;
  return n > 5
    ? <details className="cli-fp-grupo cli-rg-detalhes"><summary><Icone nome="chevronRight" width={15} height={15} />{titulo}<small>{n}</small></summary>{children}</details>
    : <section className="cli-fp-grupo"><h3>{titulo}</h3>{children}</section>;
}

/** (27/11/2026: "faz puxar o recibo de pró-labore pelo sci report") os recibos da pessoa (pró-labore, salário, férias, 13º) */
function RecibosDaPessoa({ recibos, onAbrir }: { recibos: { id: string; nome: string; quando: string }[]; onAbrir: (id: string) => Promise<void> }) {
  const { emAndamento, fazer } = useAndamento();
  return (
    <Grupo titulo="Recibos" n={recibos.length}>
      <ul className="cli-reg-docs">
        {recibos.map(r => (
          <li key={r.id} className="cli-recibo">
            <span className="cli-recibo-nome"><b>{r.nome}</b><span className="hint">{r.quando}</span></span>
            <button type="button" className="cli-q-pilula pequena" aria-label={'Ver ' + r.nome + ' de ' + r.quando} disabled={emAndamento(r.id)} onClick={() => void fazer(r.id, () => onAbrir(r.id))}>{emAndamento(r.id) ? 'Abrindo…' : 'Ver'}</button>
          </li>
        ))}
      </ul>
    </Grupo>
  );
}

/** um dado da ficha: o rótulo à esquerda, o valor à direita */
const Dado = ({ rotulo, sub, children }: { rotulo: string; sub?: string; children: ReactNode }) => <div><dt>{rotulo}</dt><dd>{children}{sub && <small>{sub}</small>}</dd></div>;
/** "há 5 anos"; quem entrou agora, "este mês" */
const haQuanto = (tempo: string) => (!tempo || tempo === 'este mês' ? tempo : 'há ' + tempo);

function DataDoDp({ d }: { d: VM['calendario']['datas'][number] }) {
  return (
    <li className={'cli-q-linha cli-rg-data' + (d.passou ? ' passou' : '')}>
      <span className="cli-rg-dia">{d.dia && <b>{Number(d.dia)}</b>}<small>{d.semana}</small></span>
      <span className="cli-q-nome"><b>{d.titulo}</b><small>{d.detalhe}</small></span>
      {d.quando && <span className="cli-rg-quando">{d.quando}</span>}
    </li>
  );
}

export function DepartamentoPessoal({ topo, ...props }: DaCasca & { topo: HTMLElement | null }) {
  const vm = useDp(props);
  const { modal } = useRetorno();
  const [aberta, setAberta] = useState('');
  /** enviou o pedido: a tela já mostra onde ele está */
  const verSolicitacoes = () => { setAberta(''); vm.escolherAba('solicitacoes'); };

  /** a admissão aberta na janela de etapas */
  const [admissao, setAdmissao] = useState<PedidoDeAdmissao | null>(null);
  // fechou sem enviar: a admissão nova volta preenchida; só na memória, por ter o CPF (28/12/2026)
  const rascunho = useRef<PedidoDeAdmissao | null>(null);
  /** abre a janela do pedido; se faltar algo, abre de novo com o que já foi preenchido e o aviso */
  const abrirPedido = async (pedido: Exclude<Pedido, 'admissao'>, dados: DadosDoPedido, erro = ''): Promise<void> => {
    let atual = dados;
    const enviar = await modal<boolean>({
      titulo: TITULO[pedido],
      corpo: <FormDoPedido pedido={pedido} inicial={dados} erro={erro} nomes={vm.nomes} equipe={vm.equipeDasFerias} hoje={vm.hoje} aoMudar={d => { atual = d; }} />,
      botoes: [{ rotulo: 'Enviar ao escritório', valor: true, variante: 'btn-primary' }, { rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }],
    });
    if (!enviar) return;
    const problema = await vm.pedir(pedido, atual, true);
    if (problema) await abrirPedido(pedido, atual, problema);
    else verSolicitacoes();
  };

  /** no celular as férias vão por etapas; no computador, numa tela só */
  const celular = useCelular();
  const [ferias, setFerias] = useState<PedidoDeFerias | null>(null);
  const programarFerias = (f: PedidoDeFerias) => { if (celular) setFerias(f); else void abrirPedido('ferias', f); };

  const pedirAdmissao = () => setAdmissao(rascunho.current ?? vm.novaAdmissao());

  const fechar = () => setAberta('');
  /** a ficha de quem está nas guias do FGTS */
  const ficha = (f: VM['funcionarios'][number]) => {
    const ferias = f.ativo ? vm.ferias.find(x => x.id === f.id) : undefined;
    const fora = f.ativo ? f.afastado : f.situacao;
    return (
      <PainelDaPessoa nome={f.nome} cargo={f.cargoOuFuncao} aoFechar={fechar} acoes={[
        ...(f.ativo ? [{ rotulo: 'Programar férias', classe: 'principal', fazer: () => programarFerias(vm.novasFerias(f.nome)) }] : []),
        ...(f.ativo ? [{ rotulo: 'Demitir', classe: 'cli-fp-demitir', fazer: () => void abrirPedido('demissao', vm.novaDemissao(f.nome)) }] : []),
      ]}>
        <dl className="cli-fp-dados">
          {fora && <Dado rotulo="Situação"><Situacao tom="neutro">{fora}</Situacao></Dado>}
          {f.salarioBase != null ? <Dado rotulo="Salário"><span><Reais v={f.salarioBase} /></span></Dado>
            : f.remuneracao != null && <Dado rotulo={'Remuneração' + (vm.competencia && f.ativo ? ' de ' + vm.competencia : '')}><span><Reais v={f.remuneracao} /></span></Dado>}
          {f.liquido != null && <Dado rotulo="Último líquido"><span><Reais v={f.liquido} /></span></Dado>}
          {ferias && <Dado rotulo="Férias" sub={ferias.resto}><Situacao tom={ferias.tom}>{ferias.frase}</Situacao></Dado>}
          <Dado rotulo={f.admissao ? 'Admissão' : 'No registro desde'} sub={haQuanto(f.tempo)}>{f.admissao || f.desde || '—'}</Dado>
          {f.matricula && <Dado rotulo="Matrícula">{f.matricula}</Dado>}
          <Dado rotulo="CPF">{f.cpf || '—'}</Dado>
        </dl>
        <RecibosDaPessoa recibos={f.recibos} onAbrir={vm.abrirRecibo} />
        <Grupo titulo="Documentos" n={f.docs.length}><ul className="cli-reg-docs">{f.docs.map(d => <LinhaDoDocumento key={d.id} d={d} sub={d.detalhe} vm={vm} />)}</ul></Grupo>
      </PainelDaPessoa>
    );
  };
  /** (26/11/2026: "nao tem como abrir o funcionario com click") a ficha de quem veio do sistema de folha (RH NET), sem salário; na
   *  admissão não liberada, a própria empresa completa e libera */
  const fichaDoRh = (c: VM['rhnet'][number]) => (
    <PainelDaPessoa nome={c.nome} cargo={c.tipo} aoFechar={fechar}
      acoes={c.podeCompletar ? [{ rotulo: 'Completar e liberar', classe: 'principal', fazer: () => setAdmissao(vm.completarAdmissao({ id: c.id, nome: c.nome, entrada: c.pe.entrada })) }] : []}>
      <dl className="cli-fp-dados">
        {c.selo && <Dado rotulo="Situação"><Situacao tom={c.selo.tom}>{c.situacao}</Situacao></Dado>}
        <Dado rotulo="Entrada" sub={haQuanto(c.tempo)}>{c.pe.entrada}</Dado>
        <Dado rotulo="CPF">{c.cpf}</Dado>
      </dl>
      <p className="cli-fp-nota">{c.explica}{c.podeCompletar && ' Falta completar o cadastro: preencha tudo e libere.'}</p>
      <RecibosDaPessoa recibos={c.recibos} onAbrir={vm.abrirRecibo} />
    </PainelDaPessoa>
  );
  const pessoaAberta = vm.funcionarios.find(f => f.id === aberta), doRhAberto = vm.rhnet.find(c => c.id === aberta);

  /** ← e → andam pelas abas */
  const andarNasAbas = (e: KeyboardEvent<HTMLElement>) => {
    const passo = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const ids = vm.abas.map(x => x.id), nova = ids[(ids.indexOf(vm.aba) + passo + ids.length) % ids.length];
    vm.escolherAba(nova);
    e.currentTarget.querySelector<HTMLElement>('[data-aba="' + nova + '"]')?.focus();
  };

  const colunaDoTempo = vm.mostrarSaidas ? 'Saiu em' : 'Registrado há';
  const temSelo = [...vm.funcionarios, ...vm.rhnet].some(x => x.selo);
  // sem o salário de ninguém (o cadastro do DP não traz), a coluna sai: só com traços, não diz nada (29/12/2026)
  const temSalario = vm.funcionarios.some(f => typeof f.pe.salario === 'number');
  const custo = vm.custoDoMes, h = custo?.holerite;
  const { datas, comeca, dias } = vm.calendario;
  const pedidos = (
    <div role="group" aria-label="Pedidos do RH">
      <button type="button" className={celular ? undefined : 'btn btn-primary'} aria-label="Solicitar admissão" onClick={pedirAdmissao}>
        <Icone nome="plus" width={17} height={17} /><span className="longo">Solicitar admissão</span><span className="curto">Admissão</span>
      </button>
      <button type="button" className={celular ? undefined : 'btn'} aria-label="Programar férias" onClick={() => programarFerias(vm.novasFerias())}>
        <Icone nome="calendar" width={17} height={17} /><span className="longo">Programar férias</span><span className="curto">Férias</span>
      </button>
    </div>
  );
  const paraProgramar = vm.ferias.filter(x => x.podeProgramar), emDia = vm.ferias.filter(x => !x.podeProgramar);
  return (
    <>
      {/* sem título na tela: o menu já diz onde a pessoa está (29/12/2026: "tira esse titulo, para aproveitar espaco") */}
      <h1 className="sr-only">RH</h1>
      {/* os dois pedidos: no celular, na barrinha do alto com a empresa; no computador, na linha das abas (29/12/2026: "deixa esses
          botoes na tela debaixo no pc") */}
      {celular && topo && createPortal(<div className="cli-abas-topo cli-rh-topo">{pedidos}<AjudaDaTela /></div>, topo)}

      <div className="cli-rg-barra">
        <nav className="cli-fat-abas cli-rg-abas" role="tablist" aria-label="Partes do RH" onKeyDown={andarNasAbas}>
          {vm.abas.map(x => (
            <button key={x.id} id={'cli-rg-aba-' + x.id} type="button" role="tab" data-aba={x.id} aria-selected={vm.aba === x.id} aria-controls="cli-rg-painel" tabIndex={vm.aba === x.id ? 0 : -1} className={'cli-fat-aba' + (vm.aba === x.id ? ' ativa' : '')} onClick={() => vm.escolherAba(x.id)}>
              {x.rotulo}{x.conta > 0 && <span className="cli-aba-conta" title="Férias vencendo">{x.conta}</span>}
            </button>
          ))}
        </nav>
        {/* um mês só para a aba Folha: o custo e os documentos mudam juntos */}
        {vm.aba === 'folha' && vm.meses.length > 1 && <span className="cli-biblioteca-mes-campo cli-rg-mes"><CampoEscolha rotulo="Mês da folha" valor={vm.mes} opcoes={vm.meses} onMudar={vm.mudarMes} /></span>}
        {!celular && <div className="cli-rh-pedidos">{pedidos}<AjudaDaTela /></div>}
      </div>

      <div id="cli-rg-painel" className="cli-q-grade cli-rg-painel" role="tabpanel" aria-labelledby={'cli-rg-aba-' + vm.aba}>
        {/* a equipe (28/12/2026, pela referência da Attio): a tabela de borda a borda; tocar na pessoa abre a ficha por cima */}
        {vm.aba === 'equipe' && <div className="largo cli-rg-juntos"><Quadro className="cli-reg-equipe">
          {vm.temFuncionarios || vm.temRhNet ? (
            <>
              {/* só o filtro e a busca (29/12/2026: "tira esses 5 ativos, 1 socio e 1 em adimissao ... remove esse 1 com ferias vencendo tbm");
                  sem funcionário pelas guias (só o sócio do RH NET), não há o que filtrar */}
              {vm.temFuncionarios && <div className="cli-rg-procurar">
                <div className="cli-rg-filtro" role="group" aria-label="Quem mostrar">
                  {vm.filtros.map(x => <button key={x.id} type="button" aria-pressed={x.ativo} title={x.id === 'experiencia' ? 'Até 90 dias da admissão' : undefined} onClick={x.escolher}>{x.rotulo}</button>)}
                </div>
                <label className="cli-busca cli-reg-busca">
                  <Icone nome="search" width={17} height={17} />
                  <input type="text" value={vm.busca} onChange={e => vm.mudarBusca(e.target.value)} placeholder="Nome, CPF ou matrícula" aria-label="Buscar funcionário" />
                </label>
              </div>}
              {vm.funcionarios.length || vm.rhnet.length ? <div className={'cli-rg-tabela' + (temSelo ? '' : ' sem-selo') + (temSalario ? '' : ' sem-salario')} style={{ ['--pessoas' as string]: vm.funcionarios.length + vm.rhnet.length }}>
                <div className="cli-rg-cabecalho" aria-hidden="true"><span>Pessoa</span><span className="cli-rg-selo">Situação</span><span>{colunaDoTempo}</span><span>Salário</span></div>
                <ListaDoQuadro>
                  {vm.funcionarios.map(f => <LinhaDaPessoa key={f.id} nome={f.nome} sub={f.cargoOuFuncao} selo={f.selo} coluna={colunaDoTempo} onAbrir={() => setAberta(f.id)}
                    tempo={f.pe.tempo} salario={f.pe.salario} />)}
                  {/* (25/11/2026) quem está no sistema de folha da SCI (RH NET): a mesma linha, com o traço no salário */}
                  {vm.rhnet.map(c => <LinhaDaPessoa key={c.id} nome={c.nome} sub={c.sub} selo={c.selo} coluna={colunaDoTempo} onAbrir={() => setAberta(c.id)}
                    tempo={c.tempo || '—'} salario="—" />)}
                </ListaDoQuadro>
              </div> : <p className="cli-rg-ninguem">{vm.busca ? <>Ninguém com esse nome. <button type="button" className="cli-link-mini" onClick={() => vm.mudarBusca('')}>Limpar a busca</button></>
                : vm.quem === 'experiencia' ? 'Ninguém em período de experiência.' : vm.mostrarSaidas ? 'Nenhum funcionário inativo.' : 'Nenhum funcionário ativo.'}</p>}
            </>
          ) : <Vazio icone="equipe" titulo="Nenhum funcionário no registro" texto="Os funcionários aparecem aqui quando o escritório faz o registro deles." />}
        </Quadro>
        {/* o calendário do DP (28/12/2026, "calendario estranho"): a folhinha do mês, com o compromisso dentro do dia; a lista embaixo.
            Junto da equipe desde 29/12/2026 ("calendario e equipe na mesma tela") */}
        <Quadro titulo={<span aria-live="polite">{vm.calendario.titulo}</span>} className="cli-cd" acoes={<span className="cli-rg-troca">
          <button type="button" className="icon-btn" onClick={vm.calendario.anterior} aria-label="Mês anterior"><Icone nome="chevronLeft" width={17} height={17} /></button>
          <button type="button" className="icon-btn" onClick={vm.calendario.proximo} aria-label="Próximo mês"><Icone nome="chevronRight" width={17} height={17} /></button>
        </span>}>
          {datas.length ? <>
            <div className="cli-rg-mes-e-datas">
              {/* a folhinha só situa (a lista ao lado diz tudo): fica fora do leitor de tela */}
              <div className="cli-rg-folhinha" aria-hidden="true">
                {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((s, i) => <span key={i} className="semana">{s}</span>)}
                {Array.from({ length: comeca }, (_, i) => <span key={'v' + i} />)}
                {Array.from({ length: dias }, (_, i) => {
                  const doDia = datas.filter(d => Number(d.dia) === i + 1);
                  return <span key={i} className={'dia' + (vm.calendario.hoje === i + 1 ? ' hoje' : '') + (doDia.length ? ' tem' : '') + (doDia.length && doDia.every(d => d.passou) ? ' passou' : '')} title={doDia.map(d => d.titulo).join(' e ') || undefined}>{i + 1}</span>;
                })}
              </div>
              <ListaDoQuadro className="cli-rg-agenda">{datas.map(d => <DataDoDp key={d.chave} d={d} />)}</ListaDoQuadro>
            </div>
          </> : <Vazio icone="calendar" titulo="Nada neste mês" texto="Sem funcionário ativo, o DP não tem datas." />}
          {vm.calendario.datas.length > 0 && <p className="cli-rg-nota">As datas não contam os feriados: quando cai num deles, o escritório avisa.</p>}
        </Quadro></div>}

        {/* as férias de cada um (13/11/2026): quem já pode tirar, a mais urgente primeiro; embaixo, quem ainda está completando o ano */}
        {vm.aba === 'ferias' && (vm.ferias.length ? <Quadro className="largo cli-fe">
          {([['Para programar', paraProgramar], ['Em dia', emDia]] as const).map(([titulo, lista]) => lista.length > 0 && (
            <section key={titulo}>
              <h2>{titulo}</h2>
              <ListaDoQuadro>
                {lista.map(x => (
                  <li key={x.id} className="cli-q-linha cli-fe-linha">
                    <Avatar nome={x.nome} tamanho={38} />
                    <span className="cli-q-nome"><b>{x.nome}</b><small>{x.frase}</small></span>
                    {x.podeProgramar && <Situacao tom={x.tom}>{x.falta}</Situacao>}
                    {x.podeProgramar && <button type="button" className="btn cli-q-pilula pequena" aria-label={'Programar férias de ' + x.nome} onClick={() => programarFerias(vm.novasFerias(x.nome))}>Programar</button>}
                  </li>
                ))}
              </ListaDoQuadro>
            </section>
          ))}
          <p className="cli-rg-nota">{vm.notaDasFerias}</p>
        </Quadro> : <Quadro className="largo cli-fe"><Vazio icone="calendar" titulo={vm.ativosN ? 'As férias ainda não estão aqui' : 'Nenhum funcionário ativo'} texto={vm.ativosN ? 'Os períodos aparecem quando o escritório salva a previsão de férias.' : 'As férias aparecem aqui pelo tempo de cada um no registro.'} /></Quadro>)}

        {vm.aba === 'solicitacoes' && <SolicitacoesDoRh pedidos={vm.pedidosFeitos} />}

        {/* a folha do mês (28/12/2026, "folha tmb n gostei"): os documentos numa lista só e, ao lado, a conta do custo */}
        {vm.aba === 'folha' && <div className={'cli-rg-folha' + (custo ? '' : ' sem-custo')}>
          <Quadro className="cli-reg-folha" titulo="Documentos do mês"
            acoes={vm.docsDoMesN > 1 && <button type="button" className="cli-q-pilula pequena" disabled={!!vm.juntando} onClick={vm.baixarFolha} title={vm.separados ? 'Baixar todos os documentos do mês, um por um' : 'Baixar todos os documentos do mês num .zip'}>{vm.juntando || 'Baixar todos'}</button>}>
            {vm.grupos.length ? <ul className="cli-reg-docs">{vm.grupos.flatMap(g => g.docs.map(d => <LinhaDoDocumento key={d.id} d={d} sub={d.quem} vm={vm} />))}</ul>
              : <Vazio icone="pastaAberta" titulo="Nenhum documento ainda" texto="A folha, os recibos e as guias deste mês aparecem aqui quando o escritório salva na pasta da empresa." />}
          </Quadro>
          {custo && <Quadro titulo={custo.competencia === vm.mes ? 'Custo da folha no mês' : 'Custo da folha em ' + custo.mes} className="cli-cf">
            <Valor v={custo.total} />
            {!!custo.variacao && <p className="cli-q-sub">{String(Math.abs(custo.variacao)).replace('.', ',')}% {custo.variacao > 0 ? 'a mais' : 'a menos'} que no mês anterior</p>}
            <dl>
              <div><dt>Salários</dt><dd><Reais v={custo.salarios} /></dd></div>
              <div><dt>FGTS</dt><dd><Reais v={custo.fgts} /></dd></div>
              {custo.porFuncionario != null && <div><dt>Por funcionário</dt><dd><Reais v={custo.porFuncionario} /></dd></div>}
              {h && <>
                <div><dt>INSS descontado</dt><dd><Reais v={h.inss} /></dd></div>
                <div><dt>IRRF descontado</dt><dd><Reais v={h.irrf} /></dd></div>
                <div><dt>Todos os descontos</dt><dd><Reais v={h.descontos} /></dd></div>
                <div><dt>Líquido pago</dt><dd><Reais v={h.liquido} /></dd></div>
              </>}
            </dl>
          </Quadro>}
        </div>}

      </div>
      {pessoaAberta ? ficha(pessoaAberta) : doRhAberto && fichaDoRh(doRhAberto)}
      {ferias && <JanelaDeFerias inicial={ferias} equipe={vm.equipeDasFerias} hoje={vm.hoje} fechar={() => setFerias(null)}
        enviar={async f => { const problema = await vm.pedir('ferias', f, true); if (!problema) { setFerias(null); verSolicitacoes(); } return problema; }} />}
      {admissao && <JanelaDeAdmissao inicial={admissao} cargos={vm.cargos} hoje={vm.hoje}
        enviar={async a => { const problema = await vm.pedir('admissao', a, true); if (!problema) { if (!a.idNoRhNet) rascunho.current = null; setAdmissao(null); verSolicitacoes(); } return problema; }}
        fechar={a => { if (!a.idNoRhNet) rascunho.current = a; setAdmissao(null); }} />}
      {vm.vista.aberto && <JanelaDoArquivo arquivo={vm.vista.aberto} onBaixar={vm.vista.baixar} onFechar={vm.vista.fechar} onCompartilhar={vm.vista.compartilhar}
        onAnterior={vm.setas.anterior} onProximo={vm.setas.proximo} posicao={vm.setas.posicao} abrindo={!!vm.vista.abrindo} />}
    </>
  );
}
