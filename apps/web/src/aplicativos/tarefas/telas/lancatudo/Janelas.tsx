// As janelas do Lançatudo, no desenho das janelas de registro do nads (Novo lançamento do LCDPR, empresa do Cadastro).
// A da linha é o "Lançamentos (Cadastramento)" do Alterdata no desenho da do LCDPR (17/11/2026: "essa tela de lançamento pode
// ser a mesma do lcdpr, só que no estilo do alterdata normal"): data e valor, a conta devedora e a credora com a lupa, o
// histórico padrão e o histórico; à direita, como vai para o Alterdata. A lupa (F2) troca o corpo pelo plano de contas em
// árvore, como o eContador (17/11/2026: "quero que abra o plano de contas assim como no econtador"), a mesma árvore da
// janela do plano (as linhas marcadas e a regra). Só desenham: tudo vem dos ViewModels.
import { lancatudo as lt } from '@nads/core';
import { AssociarNota } from './AssociarNota';
import { LogoDaConta } from './LogoDaConta';
import { BotaoFechar, Icone, LogoBanco, MenuSuspenso, useJanela } from '@nads/ui';
import { enterAvanca } from '../../../../comum/enterAvanca';
import { useNovidade } from '../../../../comum/novidades';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { ROTULO_DA_PARTIDA, useJanelaDaLinha } from './useJanelaDaLinha';
import { useJanelaDoPlano } from './useJanelaDoPlano';
import { ROTULO_SITUACAO, textoDoLote, type useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type Linha = NonNullable<Vm['linhaAberta']>;

export const SELO_DA_SITUACAO: Record<Linha['situacao'], string> = {
  conciliada: 'badge badge-suave badge-ok', sugerida: 'badge badge-suave badge-warn', pendente: 'badge badge-suave badge-warn',
  ignorada: 'badge badge-suave badge-neutral', 'no-razao': 'badge badge-suave badge-neutral',
};

/** Um campo com o rótulo em cima (o mesmo da janela do LCDPR). */
function Campo({ rotulo, para, className, children }: { rotulo: string; para?: string; className?: string; children: ReactNode }) {
  return (
    <div className={'lcdpr-campo' + (className ? ' ' + className : '')}>
      <label className="lcdpr-rotulo" htmlFor={para}>{rotulo}</label>
      {children}
    </div>
  );
}

/** O nome no começo do caminho das janelas: o Lançatudo e, dentro do minimum, o Extratudo (25/11/2026). */
const NomeDoApp = createContext('Infinitus'); // o Lançatudo virou o Infinitus (16/12/2026)
export const NomeDoAppDasJanelas = NomeDoApp.Provider;

export function Janela({ titulo, caminho, selo, fechar, children, pe, className = '', classeDoFundo = '', app: appPedido, topo }: {
  titulo: string; caminho?: ReactNode; selo?: ReactNode; fechar: () => void; children: ReactNode; pe?: ReactNode; className?: string; classeDoFundo?: string;
  /** o nome do aplicativo no começo do caminho (o ShadersCI usa a mesma janela) */
  app?: string;
  /**
   * o que vai no topo no lugar do caminho, na linha do X (o lançamento do minimum, 24/11/2026: "remove esse cabecalho de
   * diretorio de sistema"; "Deixa o botao fechar na mesma linha do lancamento multiplo")
   */
  topo?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useJanela(ref, fechar);
  const doContexto = useContext(NomeDoApp);
  const app = appPedido ?? doContexto;
  return (
    <div className={'modal-overlay lt-fundo ' + classeDoFundo} onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={ref} className={'modal registro-novo lt-janela ' + className} role="dialog" aria-modal="true" aria-label={titulo}>
        <header className="registro-topo">
          {topo
            ? <div className="registro-topo-conteudo">{topo}</div>
            : <span className="registro-caminho"><Icone nome="landmark" />{app}<Icone nome="chevronRight" />{caminho || <b>{titulo}</b>}</span>}
          {selo}
          <BotaoFechar onClick={fechar} />
        </header>
        {children}
        {pe && <footer className="registro-pe">{pe}</footer>}
      </div>
    </div>
  );
}

/** O botão da conta escolhida (código em negrito e o nome; vazio, "Escolher no plano"): abre o plano de contas. */
export function BotaoDaConta({ conta, nome, abrir }: { conta: string | null; nome?: string; abrir: () => void }) {
  return (
    <button type="button" className={'lt-conta-botao' + (conta ? '' : ' vazio')} onClick={e => { e.stopPropagation(); abrir(); }}
      title={conta ? 'Trocar a conta (o plano de contas)' : 'Escolher a conta no plano de contas'}>
      {conta ? <><b className="num">{conta}</b><span>{nome || 'Fora do plano'}</span></> : <><Icone nome="search" />Escolher no plano</>}
    </button>
  );
}

// ------------------------------------------------------------------------------------------------- a árvore do plano
/** O plano de contas em árvore (a busca, os grupos que abrem e fecham, as setas e o Enter), dentro de uma janela. */
function ArvoreDoPlano({ vm, conta, escolher }: { vm: Vm; conta: string | null; escolher: (codigo: string) => void }) {
  const p = useJanelaDoPlano(vm.linhasDoPlano, conta, escolher);
  const lista = useRef<HTMLDivElement>(null);
  // a conta destacada sempre à vista (as setas andam pela lista)
  useEffect(() => { lista.current?.querySelector('.lt-plano-linha.destacada')?.scrollIntoView({ block: 'nearest' }); }, [p.destacada]);
  return (
    <div className="registro-corpo lt-plano-corpo">
      <div className="lt-plano-topo">
        <label className="busca-curta larga">
          <Icone nome="search" />
          <input type="text" autoFocus placeholder="Código reduzido, classificação ou parte do nome" aria-label="Buscar no plano de contas" value={p.busca}
            onChange={e => p.setBusca(e.target.value)} onKeyDown={e => { if (p.tecla(e.key)) e.preventDefault(); }} />
        </label>
        {!p.semPlano && !p.busca && (
          <span className="lt-plano-acoes">
            <button type="button" className="btn btn-ghost" onClick={p.abrirTudo}>Abrir tudo</button>
            <button type="button" className="btn btn-ghost" onClick={p.fecharTudo}>Fechar tudo</button>
          </span>
        )}
      </div>
      {p.digitado && (
        <button type="button" className="lt-plano-usar" onClick={() => escolher(p.digitado)}>
          <Icone nome="plus" /><span>Usar o código <b className="num">{p.digitado}</b></span>
          <span className="hint">{p.semPlano ? 'a empresa ainda não tem plano de contas no Cadastro' : 'não está no plano de contas da empresa'}</span>
        </button>
      )}
      {p.semPlano ? (
        <p className="lt-plano-vazio">A empresa ainda não tem plano de contas no Cadastro (Configurações › Empresas › Plano de contas). Digite o código reduzido da conta.</p>
      ) : (
        <div className="lt-plano" ref={lista} role="tree" aria-label="Plano de contas">
          <div className="lt-plano-cabeca" aria-hidden="true"><span>Classificação</span><span>Conta</span><span className="num">Reduzido</span></div>
          {p.visiveis.map(l => {
            const fechado = p.fechados.has(l.codigo) && !p.busca;
            const atual = l.codigo === conta;
            return (
              <div key={l.codigo} role="treeitem" aria-level={l.nivel} aria-expanded={l.temFilhos ? !fechado : undefined} aria-selected={atual}
                className={'lt-plano-linha' + (l.sintetica ? ' sintetica' : '') + (l.codigo === p.destacada ? ' destacada' : '') + (atual ? ' atual' : '')}
                onMouseEnter={() => { if (!l.sintetica) p.setDestaque(l.codigo); }}
                onClick={() => (l.sintetica ? (l.temFilhos && !p.busca ? p.alternar(l.codigo) : undefined) : escolher(l.codigo))}>
                <span className="lt-plano-class num">{l.classificacao}</span>
                <span className="lt-plano-nome" style={{ paddingLeft: (l.nivel - 1) * 16 }}>
                  {l.temFilhos ? <Icone nome={fechado ? 'chevronRight' : 'caretDown'} /> : <span className="lt-plano-folha" />}
                  <LogoDaConta nome={l.sintetica ? "" : l.nome} vaga />
                  <span className="lt-corta">{l.nome}</span>
                  {atual && <Icone nome="check" />}
                </span>
                <span className="lt-plano-cod num">{l.sintetica ? '' : <span className="lt-plano-chip">{l.codigo}</span>}</span>
              </div>
            );
          })}
          {!p.visiveis.length && <p className="lt-plano-vazio">Nenhuma conta com essa busca.</p>}
        </div>
      )}
      <p className="registro-dica"><Icone nome="ajuda" />{p.total ? p.total + ' contas analíticas · ' : ''}↑ ↓ andam, Enter escolhe. Os grupos, em cinza, só agrupam: escolha uma conta.</p>
    </div>
  );
}

/** A janela do plano de contas (para as linhas marcadas, a da lista e a regra). */
export function JanelaDoPlano({ vm }: { vm: Vm }) {
  const alvo = vm.escolhendo!;
  return (
    <Janela titulo="Plano de contas" fechar={vm.fecharPlano} className="lt-janela-plano" classeDoFundo="lt-plano-fundo"
      selo={alvo.quantas > 1 ? <span className="badge badge-neutral">{alvo.quantas} linhas</span> : undefined}>
      <ArvoreDoPlano vm={vm} conta={alvo.conta} escolher={vm.escolherNoPlano} />
    </Janela>
  );
}

// ------------------------------------------------------------------------------------------------- a linha
/** O código, a lupa e o nome (o campo de conta do Alterdata); a conta do banco fica fixa, sem lupa. */
function ContaComLupa({ id, rotulo, conta, lado, abrir, mudar }: {
  id: string; rotulo: string; conta: { codigo: string; nome: string; editavel: boolean }; lado: 'd' | 'c'; abrir: () => void; mudar: (v: string) => void;
}) {
  return (
    <span className="lcdpr-codigo">
      <input id={id} type="text" className={'lcdpr-cod' + (conta.editavel ? '' : ' lt-fixo')} value={conta.codigo} readOnly={!conta.editavel} tabIndex={conta.editavel ? undefined : -1} aria-label={rotulo} autoComplete="off" inputMode="numeric"
        autoFocus={conta.editavel && !conta.codigo}
        onChange={e => mudar(e.target.value)} onKeyDown={e => { if (conta.editavel && (e.key === 'F2' || (e.key === 'Enter' && !conta.codigo))) { e.preventDefault(); abrir(); } }} />
      {conta.editavel
        ? <button type="button" className="lcdpr-lupa" title={'Pesquisar no plano de contas (F2)'} aria-label={'Pesquisar a ' + rotulo.toLowerCase()} onClick={abrir}><Icone nome="search" /></button>
        : <span className="lcdpr-lupa lt-lupa-fixa" title="A conta do banco (Cadastro › Contas bancárias)"><Icone nome="lock" /></span>}
      <span className={'lcdpr-cod-nome lt-cod-nome-' + lado + (conta.nome ? '' : ' vazio')} title={conta.nome}>
        {conta.nome || (conta.codigo ? 'Não está no plano' : 'Pesquise pela lupa (F2)')}
      </span>
    </span>
  );
}

/** verComprovante: abre o comprovante do lote (17/12/2026); sem, a lista só mostra */
export function JanelaDaLinha({ vm, l, verComprovante }: { vm: Vm; l: Linha; verComprovante?: (c: NonNullable<Linha['lote']>[number]) => void }) {
  const j = useJanelaDaLinha(vm, l);
  // o teclado (17/12/2026, só no dev): o Enter vai para o próximo campo; no último, grava (o Ctrl+Enter e o F2 ficam aqui embaixo)
  const teclado = useNovidade('teclado-no-lancamento');
  const podeGravar = !j.problema && !(j.fora && !j.vaiCriarRegra);
  // voltou da lupa (escolheu ou Esc): o foco volta para a conta, para seguir no teclado
  const estavaNaLupa = useRef(false);
  useEffect(() => {
    if (teclado && estavaNaLupa.current && !j.pesquisando) document.querySelector<HTMLInputElement>('#lt-devedora, #lt-credora')?.focus();
    estavaNaLupa.current = j.pesquisando;
  }, [teclado, j.pesquisando]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (j.pesquisando) return;
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); j.gravar(); }
      if (e.key === 'F2') { e.preventDefault(); j.abrirPesquisa(); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  });
  const caminho = j.pesquisando
    ? <><button type="button" className="btn btn-ghost lcdpr-volta" onClick={j.fecharPesquisa}>Lançamentos (Cadastramento)</button><Icone nome="chevronRight" /><b>Plano de contas</b></>
    : <b>Lançamentos (Cadastramento)</b>;
  const rotuloDoGravar = j.vaiCriarRegra ? 'Salvar e criar a regra' : j.confirmaSugerida && !j.mudou ? 'Confirmar' : 'Salvar';
  return (
    <Janela titulo="Lançamentos (Cadastramento)" caminho={caminho} fechar={j.pesquisando ? j.fecharPesquisa : vm.fecharLinha} className={'lt-janela-linha' + (j.pesquisando ? ' lt-janela-plano' : '')}
      selo={<span className={SELO_DA_SITUACAO[l.situacao]}>{ROTULO_SITUACAO[l.situacao]}</span>}
      pe={j.pesquisando ? <><span className="tarefas-barra-espaco" /><button type="button" className="btn btn-outline" onClick={j.fecharPesquisa}>Voltar ao lançamento</button></> : (
        <>
          <MenuSuspenso rotulo="Mais" className="btn btn-ghost" acima largura={260} itens={[
            { rotulo: 'Criar uma regra completa', icone: 'plus', onClick: () => { vm.fecharLinha(); vm.novaRegra(l); } },
            ...(l.contaEscolhida ? [{ rotulo: 'Voltar ao automático', icone: 'repeat' as const, onClick: () => vm.voltarAoAutomatico(l.chave) }] : []),
            // a "No razão" só tem o voltar, se a barra antiga a tirou (18/12/2026)
            ...(l.situacao === 'no-razao' && !l.tiradaNoRazao ? [] : [l.situacao === 'ignorada' || l.tiradaNoRazao
              ? { rotulo: 'Voltar para a exportação', icone: 'upload' as const, onClick: () => vm.ignorar([l.chave], false) }
              : { rotulo: 'Tirar da exportação', icone: 'x' as const, onClick: () => { vm.ignorar([l.chave], true); vm.fecharLinha(); } }]),
          ]} />
          <span className="lt-cad-teclas">F2 abre o plano de contas · Ctrl+Enter salva</span>
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" onClick={vm.fecharLinha}><Icone nome="x" />Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!podeGravar} onClick={j.gravar} title="Salvar (Ctrl+Enter)"><Icone nome="check" />{rotuloDoGravar}</button>
        </>
      )}>
      {j.pesquisando ? <ArvoreDoPlano vm={vm} conta={j.r.conta || null} escolher={j.escolherNaPesquisa} /> : (
        <div className="registro-corpo lt-cad-corpo">
          <div className="lcdpr-form lt-cad" onKeyDown={teclado ? enterAvanca(() => { if (podeGravar) j.gravar(); }, { ctrlEnter: false }) : undefined}>
            <div className="lt-cad-linha lt-cad-topo">
              <Campo rotulo="Data" para="lt-data" className="lt-cad-data">
                <span className="lcdpr-adorno"><Icone nome="calendar" /><input id="lt-data" type="text" className="lt-fixo" value={j.data} readOnly tabIndex={-1} /></span>
              </Campo>
              <span className="lt-cad-banco" title={vm.banco.nome + (vm.banco.conta ? ' ' + vm.banco.conta : '')}>
                <span className="lt-logo"><LogoBanco banco={vm.banco.marca || 'outro'} cor /></span>{j.entrada ? 'Entrou no' : 'Saiu do'} {vm.banco.nome}
              </span>
              {/* sem o Valor (16/12/2026: "remove a parte de valor"): ele já está grande no cartão do Alterdata, ao lado */}
            </div>

            <Campo rotulo="Lançamento automático" para="lt-automatico">
              <select id="lt-automatico" value={j.regra} onChange={e => j.aplicarRegra(e.target.value)} disabled={!j.regras.length}>
                <option value="">{j.regras.length ? '— nenhum (escolher uma regra do banco) —' : '— ' + j.semRegras + ' —'}</option>
                {j.regras.map(x => <option key={x.id} value={x.id}>{x.rotulo}</option>)}
              </select>
            </Campo>
            {/* só a conta de escolher: a do banco (fixa, com o cadeado) não aparece (16/12/2026: "tira conta devedora ou credora
                quando for o banco"); ela continua no "Vai para o Alterdata assim", ao lado */}
            {j.devedora.editavel && (
              <Campo rotulo="Conta devedora" para="lt-devedora">
                <ContaComLupa id="lt-devedora" rotulo="Conta devedora" conta={j.devedora} lado="d" abrir={j.abrirPesquisa} mudar={v => j.mudar('conta', v)} />
              </Campo>
            )}
            {j.credora.editavel && (
              <Campo rotulo="Conta credora" para="lt-credora">
                <ContaComLupa id="lt-credora" rotulo="Conta credora" conta={j.credora} lado="c" abrir={j.abrirPesquisa} mudar={v => j.mudar('conta', v)} />
              </Campo>
            )}
            {/* juros, multa, desconto e tarifa no mesmo pagamento (17/12/2026, "vamos fazer tudo": o Mister separa o principal das
                partidas): a conta acima fica com o principal, cada partida com a sua conta */}
            {!j.fora && (
              <div className="lt-pe-lista">
                {j.partidas.map((x, i) => (
                  <div key={i} className="lt-pe">
                    <MenuSuspenso rotulo={ROTULO_DA_PARTIDA[x.tipo]} className="btn btn-outline btn-sm" compacto
                      itens={lt.TIPOS_DE_PARTIDA.map(t => ({ rotulo: ROTULO_DA_PARTIDA[t], marcado: x.tipo === t, onClick: () => j.mudarPartida(i, { tipo: t }) }))} />
                    <input type="text" className="num" inputMode="numeric" autoComplete="off" placeholder="Conta" aria-label={'Conta: ' + ROTULO_DA_PARTIDA[x.tipo]}
                      value={x.conta} onChange={e => j.mudarPartida(i, { conta: e.target.value })} />
                    <span className="lt-pe-nome" title={j.nomeDaContaDaPartida(x.conta)}>{j.nomeDaContaDaPartida(x.conta) || (x.conta ? 'fora do plano' : '')}</span>
                    <input type="text" className="num lt-pe-valor" inputMode="decimal" autoComplete="off" placeholder="0,00" aria-label="Valor"
                      value={x.valor} onChange={e => j.mudarPartida(i, { valor: e.target.value.replace(/[^\d.,]/g, '') })} />
                    <button type="button" className="icon-btn icon-btn-sm danger" title="Tirar" aria-label="Tirar" onClick={() => j.tirarPartida(i)}><Icone nome="x" /></button>
                  </div>
                ))}
                <span className="lt-pe-rodape">
                  <MenuSuspenso rotulo={<><Icone nome="plus" />Juros, multa, desconto ou tarifa</>} className="link-btn lt-pe-mais" semSeta
                    itens={lt.TIPOS_DE_PARTIDA.map(t => ({ rotulo: ROTULO_DA_PARTIDA[t], onClick: () => j.adicionarPartida(t) }))} />
                  {j.partidas.length > 0 && <span className="hint">principal R$ {j.principal}</span>}
                </span>
              </div>
            )}

            {/* só o histórico (16/12/2026: "remove isso": o histórico padrão, o documento, o botão do plano e as informações
                complementares; o plano de contas continua na lupa, F2) */}
            <Campo rotulo="Histórico" para="lt-historico" className="lt-cad-texto">
              <textarea id="lt-historico" value={j.r.historico} maxLength={250} onChange={e => j.mudar('historico', e.target.value)} placeholder="O histórico do lançamento" />
            </Campo>
            {/* a regra, enxuta, embaixo do histórico (16/12/2026: "joga vira regra para baixo dela"; sempre grava, sem a caixa) */}
            {j.podeCriarRegra && (
              <section className="lt-cad-cartao lt-cad-regra-curta">
                <span className="lcdpr-rotulo"><Icone nome="checkCircle" />Vira regra para os próximos meses</span>
                <input type="text" value={j.expressao} onChange={e => j.setExpressao(e.target.value)} aria-label="O que procurar no histórico do banco"
                  title={'Quando o ' + (j.tipoDaRegra === 'favorecido' ? 'favorecido for' : 'histórico tiver') + ' isto'} />
                <span className="hint">quando o {j.tipoDaRegra === 'favorecido' ? 'favorecido for' : 'histórico tiver'} isto · {j.casam} {j.casam === 1 ? 'linha casa' : 'linhas casam'} neste mês</span>
              </section>
            )}
            {/* a conta que já veio de uma regra: o cartão diz qual (16/12/2026: "cadê o gravar regra?") */}
            {!!j.regraDaLinha && (
              <section className="lt-cad-cartao lt-cad-regra-curta">
                <span className="lcdpr-rotulo"><Icone nome="checkCircle" />Já é regra</span>
                <span className="lt-regra-ja">{j.regraDaLinha}</span>
                <span className="hint">a conta veio desta regra; para mudar, escolha outra no Lançamento automático ou edite em Regras</span>
              </section>
            )}
          </div>

          <aside className="lt-cad-lado">
            <section className="lt-cad-cartao">
              <span className="lcdpr-rotulo">Vai para {vm.noSci ? 'o SCI' : 'o Alterdata'} assim</span>
              <b className={'lt-cad-valor-grande num ' + (j.entrada ? 'lt-entrada' : 'lt-saida')}>R$ {j.valor}</b>
              <span className="hint">{j.data}</span>
              <div className="lt-cad-partidas">
                <div><span className="lt-dc lt-dc-d">D</span><b className="num">{j.devedora.codigo || '—'}</b><span>{j.devedora.nome || (j.devedora.codigo ? 'fora do plano' : 'falta a conta')}</span></div>
                <div><span className="lt-dc lt-dc-c">C</span><b className="num">{j.credora.codigo || '—'}</b><span>{j.credora.nome || (j.credora.codigo ? 'fora do plano' : 'falta a conta')}</span></div>
              </div>
              <p className="lt-cad-hist">{j.r.codHistorico && <span className="lt-codhist num">{j.r.codHistorico}</span>}{j.r.historico.trim() || <i>sem histórico</i>}</p>
              {/* sem o aviso amarelo do "já está no razão" (16/12/2026: "pedi para remover esse aviso amarelo"): o selo no alto e o
                  cartão do razão já dizem */}
              {j.fora ? null
                : j.problema ? <p className="lt-cad-aviso erro"><Icone nome="alert" />{j.problema}.</p>
                // sem o "Falta a conta…" (16/12/2026: "tira essa parte"): o campo vazio e o "falta a conta" do D/C já dizem; o espaço vai para a nota
                : j.faltam.length ? null
                : j.confirmaSugerida ? <p className="lt-cad-aviso lt-cad-info"><Icone nome="ajuda" />Sugerida pelo razão: salvar confirma esta conta.</p>
                : <p className="lt-cad-ok"><Icone nome="checkCircle" />Pronto.</p>}
            </section>

            {/* o lançamento do razão que levou à conciliação (19/11/2026: "quando estiver no razão, quero ver o lançamento do razão
                em que levou a conciliação"): o mesmo dia e o mesmo valor, com a contrapartida e o histórico do Alterdata */}
            {l.doRazao && (
              <section className="lt-cad-cartao lt-cad-razao">
                <span className="lcdpr-rotulo"><Icone nome="checkCircle" />No razão do Alterdata</span>
                <div className="lt-cad-razao-linha">
                  <span className="num">{vm.dataBR(l.doRazao.data)}</span>
                  <b className="num">R$ {vm.valor(l.doRazao.valor)}</b>
                </div>
                {l.doRazao.conta && (
                  <div className="lt-cad-razao-conta">
                    <span className="lt-cad-razao-rotulo">Contrapartida</span>
                    <b className="num">{l.doRazao.conta}</b>
                    <span>{vm.nomeDaConta(l.doRazao.conta) || 'fora do plano'}</span>
                  </div>
                )}
                {l.doRazao.historico && <p className="lt-cad-razao-hist">{l.doRazao.historico}</p>}
                {/* sem o "Casou com esta linha…" (16/12/2026: "por que tá desse tamanho"): o selo No razão já diz */}
              </section>
            )}

            {/* a linha paga em lote (17/12/2026: a folha, o pagamento a fornecedores): um lançamento só, com o valor do banco; os
                comprovantes são a prova, cada um com quem recebeu e o valor */}
            {!!l.lote?.length && (
              <section className="lt-cad-cartao lt-cad-razao">
                <span className="lcdpr-rotulo"><Icone nome="clipe" />Pago em lote</span>
                <span className="hint">{textoDoLote(l)}</span>
                {l.lote.map(c => (
                  <div key={c.id} className="lt-cad-razao-conta">
                    {verComprovante
                      ? <button type="button" className="lt-quem-clipe" title={'Ver o comprovante: ' + c.nome + (c.pagina ? ' · página ' + c.pagina : '')} aria-label="Ver o comprovante" onClick={() => verComprovante(c)}><Icone nome="clipe" /></button>
                      : null}
                    <b className="num">R$ {vm.valor(c.valor)}</b>
                    <span>{c.favorecido || 'sem nome'}</span>
                    {/* o comprovante que não é desta linha (17/12/2026): sai do lote e o automático não o põe mais aqui */}
                    <button type="button" className="link-btn" title="Este comprovante não é desta linha: tirar do lote" onClick={() => vm.tirarDoLote(c.id, l.chave)}>tirar</button>
                  </div>
                ))}
              </section>
            )}

            {/* a nota fiscal ao lado, embaixo do cartão do Alterdata, na frente da regra (16/12/2026: "usa o espaço que sobrou para
                associar uma nota"; "reduz o Vai para o Alterdata e coloca a nota fiscal à frente do Vira regra") */}
            {/* a nota em toda linha, também na que já está no razão (16/12/2026: "cadê a opção da nota") */}
            <AssociarNota vm={vm} l={l} />
          </aside>
        </div>
      )}
    </Janela>
  );
}

// ------------------------------------------------------------------------------------------------- a regra
const SENTIDO_NA_FRASE: Record<'saida' | 'entrada' | 'ambos', string> = { saida: 'sair do', entrada: 'entrar no', ambos: 'entrar ou sair do' };

/**
 * A regra escrita como uma frase (18/11/2026: "achei isso um pouco difícil de entender"): "Quando [sair do] [Sicoob] e o
 * [histórico tiver] [TARIFA], lançar na conta [81012], com o histórico [Tarifa bancária]". Embaixo, as linhas deste mês que ela
 * pega, para ver o efeito antes de gravar.
 */
export function JanelaDaRegra({ vm }: { vm: Vm }) {
  const r = vm.regra!;
  const mudar = (x: Partial<typeof r>) => vm.setRegra({ ...r, ...x });
  const fechar = () => vm.setRegra(null);
  const banco = vm.bancos.find(b => b.id === r.banco);
  const rotuloDoBanco = (b?: Vm['bancos'][number]) => (b ? <><span className="lt-logo"><LogoBanco banco={b.marca || 'outro'} cor /></span>{b.nome}{b.conta ? ' ' + b.conta : ''}</> : 'qualquer banco');
  return (
    <Janela titulo={r.id ? 'Regra' : 'Nova regra'} fechar={fechar} className="lt-janela-regra"
      pe={(
        <>
          {r.id && <button type="button" className="btn btn-ghost lt-perigo" onClick={() => void vm.excluirRegra(r.id as string)}><Icone nome="lixeira" />Excluir</button>}
          {/* a regra oferecida pela conta aprendida (18/12/2026): dá para dispensar a oferta, em todos os bancos */}
          {!r.id && r.daOferta && <button type="button" className="btn btn-ghost" onClick={() => vm.naoOferecer(r.daOferta as string)} title="A oferta deste favorecido não aparece mais (volta se a conta dele mudar)">Não oferecer de novo</button>}
          <span className={'registro-dica' + (vm.problemaDaRegra ? ' registro-dica-erro' : '')}>{vm.problemaDaRegra && <><Icone nome="alert" />{vm.problemaDaRegra}</>}</span>
          <span className="tarefas-barra-espaco" />
          <button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!!vm.problemaDaRegra} onClick={vm.salvarRegra}><Icone nome="check" />{r.id ? 'Salvar' : 'Criar regra'}</button>
        </>
      )}>
      <div className="registro-corpo lt-frase">
        {/* 18/11/2026 ("gostei, só melhora o visual"): a mesma frase em dois blocos, o Quando (o que procurar no extrato) e o Lançar
            (o que vai para o Alterdata), cada parte da frase numa linha, as palavras à esquerda e os campos alinhados */}
        <section className="lt-frase-bloco">
          <header className="lt-frase-cabeca"><span className="lt-frase-icone"><Icone nome="filtro" /></span>Quando</header>
          <div className="lt-frase-linha">
            <span className="lt-frase-palavra">o dinheiro</span>
            <div className="lt-frase-campos">
              <MenuSuspenso rotulo={SENTIDO_NA_FRASE[r.sentido]} className="btn btn-outline lt-frase-escolha" flutuante largura={220} titulo="Quando o dinheiro"
                itens={(['saida', 'entrada', 'ambos'] as const).map(s => ({ rotulo: SENTIDO_NA_FRASE[s], marcado: r.sentido === s, onClick: () => mudar({ sentido: s }) }))} />
              <MenuSuspenso rotulo={rotuloDoBanco(banco)} className="btn btn-outline lt-frase-escolha" flutuante largura={280} titulo="Em qual conta bancária"
                itens={[...vm.bancos.map(b => ({ rotulo: <span className="lt-banco-item">{rotuloDoBanco(b)}</span>, marcado: r.banco === b.id, onClick: () => mudar({ banco: b.id }) })),
                  'separador', { rotulo: 'qualquer banco da empresa', marcado: !r.banco, onClick: () => mudar({ banco: '' }) }]} />
            </div>
          </div>
          <div className="lt-frase-linha">
            <span className="lt-frase-palavra">e o</span>
            <div className="lt-frase-campos">
              <MenuSuspenso rotulo={r.tipo === 'favorecido' ? 'favorecido for' : 'histórico tiver'} className="btn btn-outline lt-frase-escolha" flutuante largura={300} titulo="O que procurar"
                itens={[
                  { rotulo: 'histórico tiver (um texto do extrato)', marcado: r.tipo === 'historico', onClick: () => mudar({ tipo: 'historico' }) },
                  { rotulo: 'favorecido for (o nome ou o CPF/CNPJ)', marcado: r.tipo === 'favorecido', onClick: () => mudar({ tipo: 'favorecido' }) },
                ]} />
              <input type="text" className="lt-frase-texto lt-frase-expressao" autoFocus value={r.expressao} onChange={e => mudar({ expressao: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter' && !vm.problemaDaRegra) vm.salvarRegra(); }}
                placeholder={r.tipo === 'favorecido' ? 'ACME ou 12.345.678/0001-90' : 'TARIFA'} aria-label="O que procurar no histórico do banco" />
            </div>
          </div>
          <p className="lt-frase-dica">
            {r.tipo === 'favorecido' ? 'Todas as palavras do nome, em qualquer ordem, ou o CPF/CNPJ (com ou sem pontos).'
              : <>Maiúsculas e acentos não importam. O <b>*</b> vale qualquer coisa no meio: <b>PIX*RECEB</b> acha PIX RECEBIDO.</>}
          </p>
        </section>

        <section className="lt-frase-bloco">
          <header className="lt-frase-cabeca"><span className="lt-frase-icone lt-frase-icone-lancar"><Icone nome="arrowDown" /></span>Lançar</header>
          <div className="lt-frase-linha">
            <span className="lt-frase-palavra">na conta</span>
            <div className="lt-frase-campos"><BotaoDaConta conta={r.conta || null} nome={vm.nomeDaConta(r.conta)} abrir={vm.abrirPlanoDaRegra} /></div>
          </div>
          <div className="lt-frase-linha">
            <span className="lt-frase-palavra">com o histórico</span>
            <div className="lt-frase-campos">
              <input type="text" className="lt-frase-texto" value={r.historico || ''} maxLength={250} onChange={e => mudar({ historico: e.target.value })} placeholder="o mesmo do extrato" aria-label="O histórico do lançamento" />
              {(r.historico || '').trim() && <label className="lt-check lt-frase-check"><input type="checkbox" checked={r.comHistoricoDoExtrato} onChange={e => mudar({ comHistoricoDoExtrato: e.target.checked })} />e o do extrato depois</label>}
            </div>
          </div>
          <div className="lt-frase-linha">
            <span className="lt-frase-palavra">histórico padrão</span>
            <div className="lt-frase-campos">
              <input type="text" className="lt-frase-texto lt-frase-curto" inputMode="numeric" value={r.codHistorico || ''} onChange={e => mudar({ codHistorico: e.target.value })} placeholder="código" aria-label="O código do histórico padrão no Alterdata" />
              <span className="lt-frase-opcional">opcional</span>
            </div>
          </div>
        </section>

        <div className="lt-frase-linha lt-frase-nome">
          <span className="lt-frase-palavra">nome da regra</span>
          <div className="lt-frase-campos">
            <input type="text" className="lt-frase-texto" value={r.descricao || ''} onChange={e => mudar({ descricao: e.target.value })} placeholder={r.expressao || 'opcional: como ela aparece na lista'} aria-label="O nome da regra na lista" />
          </div>
        </div>

        <section className={'lt-frase-previa' + (vm.exemplosDaRegra.length ? '' : ' vazia')}>
          <span className="lt-frase-previa-titulo">
            <Icone nome={vm.casamDaRegra ? 'checkCircle' : 'search'} />
            {r.expressao.trim() ? (vm.casamDaRegra ? 'Neste mês ela pega ' + vm.casamDaRegra + (vm.casamDaRegra === 1 ? ' linha' : ' linhas') : 'Neste mês ela não pega nenhuma linha') : 'As linhas deste mês que ela pegar aparecem aqui'}
          </span>
          {vm.exemplosDaRegra.length > 0 && (
            <ul>
              {vm.exemplosDaRegra.map(x => (
                <li key={x.chave}><span className="num">{x.data}</span><span className="lt-corta">{x.historico}</span><b className={'num ' + (x.entrada ? 'lt-entrada' : 'lt-saida')}>{x.entrada ? '' : '−'}{x.valor}</b></li>
              ))}
              {vm.casamDaRegra > vm.exemplosDaRegra.length && <li className="lt-frase-mais">e mais {vm.casamDaRegra - vm.exemplosDaRegra.length}</li>}
            </ul>
          )}
        </section>
      </div>
    </Janela>
  );
}
