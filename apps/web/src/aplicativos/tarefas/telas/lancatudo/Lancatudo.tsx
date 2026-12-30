// O Lançatudo (17/11/2026: "desenvolver um Mister dentro do nads"): o extrato do banco que o Extrator já leu vira
// lançamentos prontos para importar no Alterdata. Os Lançamentos são a tela do LCDPR no jeito do Alterdata normal (17/11/2026:
// "essa tela de lançamento pode ser a mesma do lcdpr, só que no estilo do alterdata normal"): o resumo com a barra e a planilha,
// a barra (Todos, Só REVISAR, Fora; a seleção; a busca) e a lista com os selos, a conta devedora e a credora (a contrapartida
// trocada na própria linha; o banco fixo), a data, o histórico e o valor; clicar na linha abre o "Lançamentos (Cadastramento)".
// A conta também sai do plano de contas em árvore, como o eContador. Nas Regras, as regras e as contas aprendidas.
// Só desenha: tudo vem dos ViewModels.
import { lancatudo as lt, empresas as empresasCore, type empresas, type sci } from '@nads/core';
import { LogoDaConta } from './LogoDaConta';
import { BotaoIcone, Icone, LogoBanco, MenuSuspenso, Segmentado, SeletorMes, useCarregando, useRetorno, Vazio } from '@nads/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BotaoImportarNoAlterdata } from '../../../../comum/BotaoImportarNoAlterdata';
import { rotuloDoConfirmarSugeridas } from './registroDaTela';
import { passaNoFiltro, type FiltroDoFechamento } from './fechamentoDaTela';
import { useModoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';
import { useBaixarParaOSci } from '../../../../comum/useBaixarParaOSci';
import { TituloDoTopo } from '../../../../comum/topo';
import { SEM_CONEXAO } from '../../dados/lcdpr';
import { CarregandoInfinito, LogoInfinitus } from './LogoInfinitus';
import { usePainelDoInfinitus } from './usePainelDoInfinitus';
import { ComprovantesDoMes } from './ComprovantesDoMes';
import { ExtratoDoMes } from './ExtratoDoMes';
import { comprovantesDeTeste, ContasBancarias, ExtratoLimpo, NotasDeTeste, LateralDoExtratudo, PlanoDeContas, type SecaoDoExtratudo } from './SecoesDoExtratudo';
import { useComprovantesDoLancatudo } from './useComprovantesDoLancatudo';
import { JanelaDaLinha, JanelaDaRegra, JanelaDoPlano } from './Janelas';
import { useLancatudo, type EmpresaDoLancatudo } from './useLancatudo';
import { textoDoLote, useRegistroDoLancatudo } from './useRegistroDoLancatudo';
import { useRazaoDoServidor } from './useRazaoDoServidor';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;
type Entrada = ReturnType<typeof useLancatudo>;
type Linha = Vm['linhas'][number];


/**
 * Aberto como o Extratudo, dentro do minimum (25/11/2026: "Entrando nesses apps, ja vai estar logado com a empresa"; "tudo que
 * puder deixar integrado entre o tarefas e o minimum"): a empresa vem de lá (o mesmo ?e= do endereço) e a barra não tem a
 * escolha dela; as contas saem do plano do SCI da empresa; e as linhas conciliadas vão para os Lançamentos do SCI.
 */
export interface LigacaoComOMinimum {
  /** o plano do SCI da empresa, no lugar do plano do Cadastro */
  plano: readonly empresas.cadastro.ContaDoPlano[];
  /**
   * o plano do SCI da empresa já montado (opcional, 17/12/2026): o participante vai no lado certo da planilha do SCI; sem ele,
   * vale o plano do SCI do Cadastro
   */
  planoSci?: sci.PlanoSci;
  /** manda as linhas para os Lançamentos (só as dentro da norma do SCI); devolve quantas foram, quantas ficaram de fora e por quê */
  enviar: (banco: string, linhas: readonly sci.LinhaDoExtratoConciliada[]) => { enviadas: number; fora: number; motivo: string };
}

/**
 * O extrato é lido pela mesma importação do Extrator do fluxo de tarefas do Contábil (a TelaDaEtapa "importacao" em
 * ExtratoDoMes), aqui e no minimum: um leitor de PDF dos bancos só, o que se corrige num vale no outro.
 */
export function Lancatudo({ pagina, minimum }: { pagina: string; minimum?: LigacaoComOMinimum }) {
  const entrada = useLancatudo();
  // a seção escolhida mora aqui, fora da EmpresaAberta (17/12/2026): ela remonta a cada troca de mês (a key abaixo) e a seção
  // voltava sozinha para o Registro contábil — quem trocava o mês e clicava em Comprovantes via a tela pular de volta. Vale
  // para a empresa aberta: trocar de mês ou de conta bancária mantém; outra empresa começa no Registro
  const [secaoDe, setSecaoDe] = useState<{ codigo: number; secao: SecaoDoExtratudo } | null>(null);
  // sem empresa: a lista das empresas para escolher (16/12/2026: "coloca como uma lista de empresas")
  // 18/12/2026, o fechamento do mês: o clique no que falta abre a empresa já na seção (e no banco) onde se resolve
  if (!entrada.empresa) return <ListaDeEmpresas entrada={entrada} abrir={(e, falta) => {
    if (e.codigo != null) setSecaoDe({ codigo: e.codigo, secao: falta?.secao || 'registro' });
    entrada.escolher(e, falta?.banco);
  }} />;
  const codigo = entrada.empresa.codigo;
  // o link antigo das Regras abre nelas
  const secao: SecaoDoExtratudo = secaoDe?.codigo === codigo ? secaoDe.secao : pagina === 'regras' ? 'regras' : 'registro';
  return <EmpresaAberta key={codigo + '|' + entrada.competencia} empresa={entrada.empresa} entrada={entrada} minimum={minimum}
    secao={secao} setSecao={s => setSecaoDe({ codigo, secao: s })} />;
}

/** A entrada do Infinitus: a lista das empresas, com a busca pelo código ou pelo nome; um clique abre a empresa. */
function ListaDeEmpresas({ entrada, abrir }: { entrada: Entrada; abrir: (e: Entrada['lista'][number], falta?: lt.FaltaNoFechamento) => void }) {
  const q = entrada.busca.trim();
  // o painel do mês (17/12/2026, como o Mister): o % conciliado, o que falta, a última exportação e quem cuida; cada um vê as
  // empresas dele (a regra do Cadastro)
  const painel = usePainelDoInfinitus(entrada.competencia);
  // 18/12/2026, o fechamento do mês: o filtro pelo que falta, junto com a busca
  const [filtro, setFiltro] = useState<FiltroDoFechamento>('todas');
  const daPessoa = entrada.lista.filter(e => painel.pode(e));
  const buscadas = q ? empresasCore.buscarEmpresas(daPessoa, q) : daPessoa;
  const n = painel.contagem(buscadas);
  const mostradas = filtro === 'todas' ? buscadas : buscadas.filter(e => passaNoFiltro(filtro, painel.resumoDe(e.codigo, e.nome).situacao));
  // a "no SCI" abre como antes; as outras, no lugar da primeira falta (o clique e o Enter da busca, 18/12/2026)
  const abrirNaFalta = (e: Entrada['lista'][number], r = painel.resumoDe(e.codigo, e.nome)) => abrir(e, r.situacao === 'no-sci' ? undefined : r.faltas[0]);
  return (
    <section className="lt lt-no-minimum lt-entrada">
      <div className="lt-entrada-topo">
        <LogoInfinitus className="lt-entrada-logo" />
        <label className="busca-curta lt-entrada-busca">
          <Icone nome="search" />
          <input type="text" autoFocus value={entrada.busca} onChange={e => entrada.setBusca(e.target.value)} placeholder="Empresa: código ou nome" aria-label="Buscar a empresa"
            onKeyDown={e => { if (e.key === 'Enter' && mostradas[0]) abrirNaFalta(mostradas[0]); if (e.key === 'Escape') entrada.setBusca(''); }} />
        </label>
        <SeletorMes valor={entrada.competencia} onMudar={entrada.setCompetencia} rotulo="Competência" />
        <Segmentado valor={filtro} onMudar={setFiltro} opcoes={[
          { valor: 'todas', rotulo: 'Todas' }, { valor: 'falta', rotulo: 'Falta · ' + n.falta },
          { valor: 'exportar', rotulo: 'Exportar · ' + n.exportar }, { valor: 'prontas', rotulo: 'Prontas · ' + n.prontas },
        ]} />
        <span className="hint">{mostradas.length} {mostradas.length === 1 ? 'empresa' : 'empresas'}{painel.soAsMinhas ? ' · as suas' : ''}</span>
      </div>
      <div className="card lt-entrada-lista">
        <div className="lt-entrada-cabeca" aria-hidden="true"><span>Código</span><span>Empresa</span><span>Conciliado</span><span>O que falta</span><span>Última exportação</span><span>Quem cuida</span><span /></div>
        {mostradas.slice(0, 300).map(e => {
          const r = painel.resumoDe(e.codigo, e.nome);
          return (
            <button type="button" key={e.codigo} className="lt-entrada-item" onClick={() => abrirNaFalta(e, r)}>
              <b className="num">{e.codigo}</b>
              <span className="lt-corta">{e.nome}</span>
              {r.situacao !== 'nao-aberta' && r.situacao !== 'no-sci' ? (
                <span className={'lt-painel-barra ' + (r.pct >= 100 ? 'cheia' : r.pct === 0 ? 'zero' : 'meio')} title={r.linhas + ' lançamentos · ' + r.pct + '% conciliado'}>
                  <span className="lt-painel-trilho"><span style={{ width: r.pct + '%' }} /></span><b className="num">{r.pct}%</b>
                </span>
              ) : <span className="hint lt-painel-nada">—</span>}
              <span className={'lt-corta ' + (r.faltas.length ? 'lt-painel-faltam' : 'hint')} title={r.titulo}>{r.texto}</span>
              <span className="hint num lt-corta">{r.exportadoEm ? new Date(r.exportadoEm).toLocaleDateString('pt-BR') + (r.exportadoPor ? ' · ' + r.exportadoPor : '') : ''}</span>
              <span className="hint lt-corta">{painel.quemCuida(e)}</span>
              <Icone nome="chevronRight" />
            </button>
          );
        })}
        {mostradas.length > 300 && <p className="hint">Mostrando as 300 primeiras de {mostradas.length}. Busque pelo código ou pelo nome para ver as demais.</p>}
        {!mostradas.length && <Vazio compacto icone="search" titulo={filtro !== 'todas' && buscadas.length ? 'Nenhuma empresa neste filtro' : 'Nenhuma empresa com essa busca'} />}
      </div>
    </section>
  );
}

function EmpresaAberta({ empresa, entrada, minimum, secao, setSecao }: { empresa: EmpresaDoLancatudo; entrada: Entrada; minimum?: LigacaoComOMinimum; secao: SecaoDoExtratudo; setSecao: (s: SecaoDoExtratudo) => void }) {
  // o razão do mês que o robô do Alterdata do servidor já trouxe (19/11/2026); o botão Atualizar saiu da barra em 17/12/2026
  // (pedido do dono), mas o razão do último pedido pronto continua entrando no Registro
  const servidor = useRazaoDoServidor(empresa.codigo, empresa.nome, entrada.competencia);
  const vm = useRegistroDoLancatudo(empresa, entrada.competencia, entrada.banco, servidor.lancamentos, minimum?.plano ?? null, minimum?.planoSci ?? null, servidor.resolvido);
  const { aviso } = useRetorno();
  // os dados de teste só no modo desenvolvedor (17/12/2026)
  const [dev] = useModoDesenvolvedor();
  const enviarAosLancamentos = () => {
    if (!minimum) return;
    // só com o mês inteiro conciliado (17/12/2026, a mesma trava do .xls e do SCI) e só as linhas que ainda não foram ao SCI
    if (vm.motivoSemSci) { aviso({ tom: 'erro', titulo: 'Nada para enviar', texto: vm.motivoSemSci }); return; }
    const linhas = vm.linhasParaEnviar;
    const { enviadas: n, fora, motivo } = minimum.enviar(vm.banco.id, linhas);
    // o envio fica registrado no mês, como as outras saídas (17/12/2026); as chaves só quando todas foram (com alguma de fora,
    // não dá para saber qual: os Lançamentos já barram a repetida)
    vm.registrarSaida('lancamentos', n, fora ? undefined : linhas.map(l => l.chave));
    const deFora = fora ? (fora === 1 ? '1 linha ficou' : fora + ' linhas ficaram') + ' de fora, fora da norma do SCI (por exemplo: ' + motivo + '). Acerte na linha, com o histórico padrão do SCI, e envie de novo.' : '';
    aviso(n
      ? { tom: 'ok', titulo: n === 1 ? '1 lançamento nos Lançamentos' : n + ' lançamentos nos Lançamentos', texto: deFora || 'Todos dentro da norma do SCI.' }
      : fora ? { tom: 'info', titulo: 'Nada foi enviado', texto: deFora }
      : { tom: 'info', titulo: 'Nada novo para enviar', texto: 'As linhas conciliadas deste banco já estão nos Lançamentos.' });
  };
  useCarregando(!vm.pronto);
  // as seções numa barra lateral, como o Mister (16/12/2026: "não tem side bar"); a escolhida vem de fora (não zera na troca de mês)
  // a linha do extrato marcada, vinda dos comprovantes
  const [linhaMarcada, setLinhaMarcada] = useState<string | null>(null);
  const irParaALinha = (chave: string) => { setLinhaMarcada(chave); setSecao('extrato'); };
  const rotuloDoBanco = (b: Vm['banco']) => b.nome + (b.conta ? ' ' + b.conta : '');
  // sem tutorial (16/12/2026: "remove esse tutorial")
  // o extrato, o razão e os comprovantes do mês aqui mesmo, numa janela só (18/11/2026: "tem que ter como adicionar o extrato
  // aqui ou puxar do drive"; "quero a opção de adicionar comprovantes"; "comprovantes e extratos na mesma tela")
  const comp = useComprovantesDoLancatudo(vm);
  return (
    <section className="lt lt-no-minimum">
      {vm.linhaAberta && <JanelaDaLinha key={vm.linhaAberta.chave} vm={vm} l={vm.linhaAberta} verComprovante={comp.ver} />}
      {vm.regra && <JanelaDaRegra vm={vm} />}
      {vm.escolhendo && <JanelaDoPlano vm={vm} />}
      <div className="tarefas-barra-topo">
        <span className="lt-topo-escolhas" data-tut="lt-topo">
        {/* no módulo próprio, a empresa fica no cabeçalho, ao lado do N, como no minimum (16/12/2026) */}
        {!minimum && <TituloDoTopo titulo={empresa.codigo + ' · ' + empresa.nome} aoTrocar={entrada.trocarEmpresa} dicaDoTrocar={empresa.nome + ' · trocar de empresa'} />}
        <SeletorMes valor={entrada.competencia} onMudar={entrada.setCompetencia} rotulo="Competência" />
        <MenuSuspenso className="btn btn-outline lt-banco" titulo="A conta bancária" largura={280}
          rotulo={<><span className="lt-logo"><LogoBanco banco={vm.banco.marca || 'outro'} cor /></span>{rotuloDoBanco(vm.banco)}</>}
          itens={vm.bancos.map(b => ({ rotulo: <span className="lt-banco-item"><span className="lt-logo"><LogoBanco banco={b.marca || 'outro'} cor /></span>{rotuloDoBanco(b)}</span>, marcado: b.id === vm.banco.id, onClick: () => entrada.setBanco(b.id) }))} />
        </span>
        <span className="tarefas-barra-espaco" />
        {/* no minimum, o conciliado vai para os Lançamentos do SCI (25/11/2026): a mesma linha não entra duas vezes */}
        {minimum && (
          <button type="button" className="btn btn-primary" disabled={!!vm.motivoSemSci || !vm.linhasParaEnviar.length} onClick={enviarAosLancamentos}
            title={vm.motivoSemSci || (vm.avisoDoSci ? 'Só as novas: ' + vm.avisoDoSci : 'As linhas conciliadas viram lançamentos do SCI, na aba Lançamentos')}>
            <Icone nome="list" />Enviar aos Lançamentos{vm.linhasParaEnviar.length > 0 && <span className="menu-contador">{vm.linhasParaEnviar.length}</span>}
          </button>
        )}
      </div>
      {vm.erro && <p className="registro-dica registro-dica-erro lt-dica"><Icone nome="alert" />{vm.erro === SEM_CONEXAO ? vm.erro : 'O banco recusou: ' + vm.erro}</p>}
      {/* sem o código, ou com ele fora do plano ou sintético (17/12/2026, F1: o Alterdata recusava o mês inteiro) */}
      {vm.pronto && (!vm.contaDoBanco || vm.problemaDoBanco) && <ContaDoBanco key={vm.banco.id} vm={vm} rotulo={rotuloDoBanco(vm.banco)} />}
      {/* o que falta no Cadastro saiu do topo (17/12/2026: o dono não quer faixa amarela fixa, pedido de 16/12): vai como dica na conferência da aba Regras */}
      {/* o mês que é só a ponta do PDF de outro mês (17/12/2026): falta o extrato do mês; a exportação fica travada */}
      {vm.pronto && vm.ponta && (
        <div className="lt-conta-banco">
          <span className="lt-conta-banco-texto"><Icone nome="alert" /><span>{vm.avisoDaPonta}</span></span>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setSecao('extrato')}><Icone nome="upload" />Importar o extrato</button>
        </div>
      )}
      {/* 279-S4 (17/12/2026): o extrato cobre só parte do mês e há comprovantes fora da faixa; só avisa */}
      {vm.pronto && !vm.ponta && vm.avisoDaFaixa && (
        <div className="lt-conta-banco">
          <span className="lt-conta-banco-texto"><Icone nome="alert" /><span>{vm.avisoDaFaixa}</span></span>
          <button type="button" className="btn btn-sm btn-outline" onClick={() => setSecao('extrato')}><Icone nome="upload" />Importar o extrato</button>
        </div>
      )}
      {/* sem o aviso de "a empresa ainda não tem plano" (16/12/2026: "remove isso"): a seção Plano de contas já diz */}
      <div className="lt-com-lateral">
        <LateralDoExtratudo vm={vm} secao={secao} setSecao={setSecao} />
        <div className="lt-miolo">
          {/* o carregando do Infinitus é o infinito (16/12/2026: "todas as telas de loading desse módulo vão carregar no símbolo do infinito") */}
          {!vm.pronto && <CarregandoInfinito />}
          {secao === 'registro' && <Lancamentos vm={vm} irParaOMes={entrada.setCompetencia} abrirExtrato={() => setSecao('extrato')} verComprovante={comp.ver} soSci={!!minimum} />}
          {secao === 'extrato' && <ExtratoLimpo vm={vm} marcada={linhaMarcada} irParaOMes={entrada.setCompetencia} importar={<><h4 className="lt-importar-titulo">Importar e conferir · {vm.rotuloDoMes.toLowerCase()}</h4><ExtratoDoMes empresa={empresa} competencia={vm.competencia} /></>} />}
          {secao === 'comprovantes' && <div className="card lt-pagina-cartao"><div className="card-head" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><h3 style={{ marginRight: 'auto' }}>Comprovantes de {vm.rotuloDoMes.toLowerCase()} · {vm.banco.nome}{vm.banco.conta ? ' ' + vm.banco.conta : ''}</h3>
            {dev && <button type="button" className="btn btn-outline" disabled={!vm.linhas.length} title={vm.linhas.length ? 'Comprovantes fictícios, um para cada linha do extrato' : 'Sem extrato neste mês'}
              onClick={() => { const n = comprovantesDeTeste(vm); aviso({ tom: n ? 'ok' : 'info', titulo: n ? n + ' comprovantes de teste' : 'Nada novo', texto: n ? 'Cada um casa com uma linha do extrato: o favorecido e o CNPJ aparecem no Registro.' : 'Os comprovantes de teste já estão no mês.' }); }}>
              <Icone nome="zap" />Dados de teste</button>}</div><ComprovantesDoMes vm={vm} c={comp} irParaALinha={irParaALinha} /></div>}
          {secao === 'notas' && <NotasDeTeste vm={vm} />}
          {secao === 'plano' && <PlanoDeContas vm={vm} />}
          {secao === 'regras' && <div className="card lt-pagina-cartao"><Regras vm={vm} trocarBanco={entrada.setBanco} /></div>}
          {secao === 'contas' && <ContasBancarias vm={vm} trocarBanco={entrada.setBanco} irPara={setSecao} />}
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------------------------------------- os lançamentos
/**
 * Sem o código contábil da conta bancária no Cadastro (18/11/2026: "tem que ter como configurar por aqui as contas"): o código
 * aqui mesmo, digitado ou escolhido no plano de contas; fica guardado no Lançatudo da empresa, para esta conta bancária, e no
 * Cadastro, quando a conta bancária está lá (25/11/2026: "Linka as contas do banco").
 */
function ContaDoBanco({ vm, rotulo }: { vm: Vm; rotulo: string }) {
  const [codigo, setCodigo] = useState('');
  const gravar = () => { if (codigo.trim()) vm.gravarContaDoBanco(codigo); };
  return (
    <div className="lt-conta-banco">
      <span className="lt-conta-banco-texto"><Icone nome="alert" />{vm.contaDoBanco
        ? <span>O código contábil <b>{vm.contaDoBanco}</b> da conta <b>{rotulo}</b> não serve: {(vm.problemaDoBanco || '').replace(/\.$/, '')}. Sem trocar não dá para exportar. Digite outro código ou escolha no plano{vm.contaDoBancoNoCadastro ? ' (troca também no Cadastro)' : ''}.</span>
        : <span>Falta o código contábil da conta <b>{rotulo}</b>: sem ele não dá para exportar. Digite o código ou escolha no plano.</span>}</span>
      <input type="text" inputMode="numeric" className="lt-conta-banco-campo" value={codigo} placeholder="Código" aria-label={'O código contábil da conta ' + rotulo}
        onChange={e => setCodigo(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter') gravar(); }} />
      <button type="button" className="btn btn-sm btn-outline" onClick={vm.abrirPlanoDoBanco}><Icone nome="search" />No plano</button>
      <button type="button" className="btn btn-sm btn-primary" disabled={!codigo.trim()} onClick={gravar}><Icone nome="check" />Salvar</button>
    </div>
  );
}

/**
 * soSci: o Extratudo dentro do minimum (25/11/2026: "atualiza alterdata numa aplicacao so pro sci?"; "remove alterdata e coloca so
 * sci"): sem o Atualizar do Alterdata, sem a planilha e o .xls do Alterdata; a saída é só a planilha do SCI.
 */
function Lancamentos({ vm, irParaOMes, abrirExtrato, verComprovante, soSci }: { vm: Vm; irParaOMes: (competencia: string) => void; abrirExtrato: () => void; verComprovante: (c: NonNullable<Linha['comprovante']>) => void; soSci: boolean }) {
  const t = vm.totais;
  // só as linhas que ainda não foram ao SCI, com o participante de cada lançamento e o plano do SCI (17/12/2026, F2 e F3)
  const paraOSci = useBaixarParaOSci(vm.empresa.nome, 'extratudo', vm.planilhaParaOSci, (n, prontos) => vm.registrarSaida('sci', n, undefined, prontos), vm.planoSci);
  if (vm.semExtrato) {
    const temOutros = vm.mesesComExtrato.length > 0;
    return (
      <div className="gh-blank">
        <Icone nome="landmark" />
        <h4>{'Sem extrato de ' + vm.banco.nome + ' em ' + vm.rotuloDoMes}</h4>
        <p>Envie o extrato do computador ou puxe do Drive; o razão do mês ajuda a achar as contas.</p>
        <p className="cad-botoes"><button type="button" className="btn btn-primary" onClick={abrirExtrato}><Icone nome="upload" />Adicionar o extrato</button></p>
        {temOutros && (
          <>
            <p className="hint">Ou abra um mês que já tem extrato desta conta:</p>
            <p className="cad-botoes">
              {vm.mesesComExtrato.slice(0, 6).map(m => (
                <button key={m.valor} type="button" className="btn btn-outline" onClick={() => irParaOMes(m.valor)}><Icone nome="calendar" />{m.rotulo}</button>
              ))}
            </p>
          </>
        )}
      </div>
    );
  }
  const revisar = t.pendentes + t.sugeridas;
  const marcadas = vm.selecionadas.size;
  return (
    <>
      {/* só os botões (16/12/2026: "nao irei querer esses dados, apenas os dois botoes para limpar a interface"): os totais
          seguem no rodapé da tabela e as contagens nos filtros */}
      <div className="lt-acoes">
          <div className="lt-acoes-botoes" data-tut="lt-exportar">
            {/* sem o Atualizar do Alterdata e o texto do robô (17/12/2026, pedido do dono); a planilha do Alterdata só com o ícone do Excel */}
            {soSci ? (
              <button type="button" className="btn btn-secondary" disabled={!!vm.motivoSemSci || paraOSci.ocupado} onClick={paraOSci.baixar}
                title={vm.motivoSemSci || (vm.avisoDoSci ? 'Só as novas: ' + vm.avisoDoSci : 'A planilha que o SCI importa (Lançamentos contábeis via planilha)')}>
                <Icone nome="download" width={16} height={16} />Baixar para o SCI
              </button>
            ) : (
              <BotaoImportarNoAlterdata codigo={vm.empresa.codigo} empresa={vm.empresa.nome} lote={vm.lote} origem="lancatudo" planilha={vm.planilhaParaOAlterdata}
                disabled={!!vm.motivoSemAlterdata} motivo={vm.motivoSemAlterdata} quem={vm.quem} baixar={vm.baixarArquivo} aoConcluir={vm.registrarSaida}
                planilhaDoSci={vm.planilhaParaOSci} planoSci={vm.planoSci} motivoSci={vm.motivoSemSci} soIcone
                lugar={'lancatudo|' + vm.empresa.codigo + '|' + vm.competencia + '|' + vm.banco.id} />
            )}
            <MenuSuspenso rotulo="Ações" className="btn btn-primary" titulo="Ações" direita flutuante largura={340} itens={[
              // o .xls de 10 colunas é o do Alterdata: no minimum, não
              // só as linhas que ainda não foram ao Alterdata (17/12/2026, F2): o rótulo já diz quantas foram e quando
              ...(soSci ? [] : [{ rotulo: comExplicacao('Baixar lançamentos contábeis (.xls) · ' + (vm.avisoDoAlterdata || vm.paraExportar), vm.motivoSemAlterdata || undefined), icone: 'download' as const,
                desabilitado: !!vm.motivoSemAlterdata, onClick: vm.baixarArquivo }]),
              { rotulo: 'Baixar Simples Conferência (Excel)', icone: 'fileText', desabilitado: !!vm.motivoSemConferir, onClick: vm.baixarConferencia },
              // as baixas das notas pagas (17/12/2026, como o Mister): NF-e de entrada e de saída, NFS-e tomada e prestada
              { rotulo: 'Baixar as baixas das notas (Excel)' + (vm.baixas ? ' · ' + vm.baixas : ''), icone: 'recibo', desabilitado: !!vm.motivoSemExportar || !vm.baixas, onClick: vm.baixarBaixas },
              ...(vm.contaDoBanco && !vm.contaDoBancoNoCadastro ? [{ rotulo: 'Código contábil do banco: ' + vm.contaDoBanco + ' (trocar)', icone: 'landmark' as const, onClick: vm.abrirPlanoDoBanco }] : []),
              // gravar direto numa pasta do computador (17/12/2026: "pra eu não precisar ficar apertando em salvar"): só Chrome/Edge
              ...(vm.pastaDeSaida.suportado ? [
                vm.pastaDeSaida.nome
                  ? { rotulo: comExplicacao('Pasta: ' + vm.pastaDeSaida.nome + ' (trocar)', 'Os arquivos exportados vão direto para esta pasta'), icone: 'pastaAberta' as const, onClick: vm.pastaDeSaida.escolher }
                  : { rotulo: comExplicacao('Salvar direto numa pasta…', 'Escolha uma vez e os arquivos exportados vão direto para ela, sem perguntar onde salvar'), icone: 'pasta' as const, onClick: vm.pastaDeSaida.escolher },
                ...(vm.pastaDeSaida.nome ? [{ rotulo: 'Voltar a perguntar onde salvar', icone: 'x' as const, onClick: vm.pastaDeSaida.esquecer }] : []),
              ] : []),
              'separador',
              // TELA-3 (18/12/2026): com linhas marcadas, o rótulo diz quantas das marcadas são sugeridas (confirma só elas)
              { rotulo: rotuloDoConfirmarSugeridas(t.sugeridas, marcadas, vm.sugeridasMarcadas), icone: 'check', desabilitado: marcadas ? !vm.sugeridasMarcadas : !t.sugeridas, onClick: vm.confirmarSugeridas },
              'separador',
              { rotulo: 'Selecionar os não conciliados', icone: 'alert', onClick: vm.marcarRevisar },
            ]} />
          </div>
          {/* a última exportação deste banco no mês (17/12/2026): quem, quando, quantos e para onde */}
          {vm.ultimaExportacao && <small className="lt-acoes-nota">{vm.ultimaExportacao}</small>}
          {/* o que a próxima exportação leva (17/12/2026, F2): só as novas, ou nada quando tudo já foi */}
          {(soSci ? vm.avisoDoSci : vm.avisoDoAlterdata) && <small className="lt-acoes-nota">{soSci ? vm.avisoDoSci : vm.avisoDoAlterdata}</small>}
          {!vm.motivoSemExportar && (soSci ? vm.motivoSemSci : vm.motivoSemAlterdata) && <small className="lt-acoes-nota">{soSci ? vm.motivoSemSci : vm.motivoSemAlterdata}</small>}
      </div>

      <div className="tarefas-barra-topo lt-barra-registro">
        {marcadas > 0 ? (
          <>
            <span className="tarefas-contador"><Icone nome="check" /><b>{marcadas}</b> selecionado(s)</span>
            <button type="button" className="btn btn-primary" onClick={() => vm.abrirPlano([...vm.selecionadas])}><Icone nome="list" />Associar conta contábil</button>
            {/* TELA-6 (18/12/2026): tirar só as que vão e devolver as tiradas, em lote; cada botão conforme a seleção */}
            {vm.divisaoDasMarcadas.tirar.length > 0 && <button type="button" className="btn btn-outline" onClick={() => vm.ignorar([...vm.selecionadas], true, true)}>Tirar da exportação{vm.divisaoDasMarcadas.tirar.length < marcadas ? ' (' + vm.divisaoDasMarcadas.tirar.length + ')' : ''}</button>}
            {vm.divisaoDasMarcadas.voltar.length > 0 && <button type="button" className="btn btn-outline" onClick={() => vm.ignorar([...vm.selecionadas], false, true)}>Voltar para a exportação{vm.divisaoDasMarcadas.voltar.length < marcadas ? ' (' + vm.divisaoDasMarcadas.voltar.length + ')' : ''}</button>}
            <button type="button" className="btn btn-ghost" onClick={vm.limparSelecao}>Limpar seleção</button>
          </>
        ) : (
          <span data-tut="lt-filtros"><Segmentado valor={vm.filtro} onMudar={vm.setFiltro} opcoes={[
            { valor: 'todas', rotulo: 'Todos · ' + t.linhas },
            { valor: 'revisar', rotulo: 'Não conciliados · ' + revisar },
            { valor: 'conciliadas', rotulo: 'Conciliados · ' + t.conciliadas },
            { valor: 'fora', rotulo: 'Fora · ' + (t.ignoradas + t.noRazao) },
          ]} /></span>
        )}
        <span className="tarefas-barra-espaco" />
        <label className="busca-curta lt-busca">
          <Icone nome="search" />
          <input type="text" placeholder="Histórico, conta, valor ou CNPJ" aria-label="Buscar por histórico, conta, valor ou CNPJ" value={vm.busca}
            onChange={e => vm.setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
        </label>
      </div>

      <div className="table-wrap lt-registro-wrap">
        <table className="lt-registro">
          <colgroup>
            <col className="c-marca" /><col className="c-data" /><col className="c-conta" /><col className="c-valor" /><col className="c-valor" /><col /><col className="c-extra" />
          </colgroup>
          <thead>
            <tr>
              <th><input type="checkbox" checked={vm.todasMarcadas} onChange={e => vm.marcarVisiveis(e.target.checked)} aria-label="Selecionar os visíveis" /></th>
              <th>Data</th><th>Conta</th><th className="num">Débito</th><th className="num">Crédito</th><th>Histórico</th><th>Situação</th>
            </tr>
          </thead>
          {vm.visiveis.map(l => <Partidas key={l.chave} vm={vm} l={l} verComprovante={verComprovante} />)}
          {!vm.visiveis.length && <tbody><tr><td colSpan={7}><Vazio compacto texto="Nenhum lançamento com isso." /></td></tr></tbody>}
          {vm.visiveis.length > 0 && (
            <tfoot>
              <tr>
                <td />
                <td colSpan={2}>{vm.visiveis.length} {vm.visiveis.length === 1 ? 'lançamento' : 'lançamentos'}</td>
                <td className="num lt-entrada">{vm.valor(vm.visiveis.filter(l => l.valor > 0).reduce((s, l) => s + l.valor, 0))}</td>
                <td className="num lt-saida">{vm.valor(vm.visiveis.filter(l => l.valor < 0).reduce((s, l) => s - l.valor, 0))}</td>
                <td colSpan={2} className="fraco">entrou no banco · saiu do banco</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
}

/** A palavra de onde veio a contrapartida (18/11/2026: "o que significa esses ícones?": a palavra no lugar do ícone). */
/**
 * O item do menu com a explicação embaixo do nome (17/12/2026): a `dica` do MenuSuspenso é a nota curta da direita (um número),
 * e uma frase inteira nela espremia o nome numa coluna e ficava por cima dele ("Salvar direto numa pasta…").
 */
const comExplicacao = (texto: string, explicacao?: string): ReactNode => (explicacao ? <span className="lt-menu-rotulo">{texto}<small>{explicacao}</small></span> : texto);

const ROTULO_DA_ORIGEM: Record<NonNullable<Linha['origem']>, string> = { regra: 'regra', lembrada: 'aprendida', pessoa: 'manual', razao: 'razão', lancada: 'no razão' };

/** A explicação de onde veio a contrapartida (a dica no mouse). */
const ICONE_DA_ORIGEM: Record<NonNullable<Linha['origem']>, { icone: 'settings' | 'lampada' | 'usuario' | 'repeat'; dica: string }> = {
  regra: { icone: 'settings', dica: 'Associado por regra' },
  lembrada: { icone: 'lampada', dica: 'Aprendido do favorecido' },
  pessoa: { icone: 'usuario', dica: 'Escolhido na linha' },
  razao: { icone: 'repeat', dica: 'Sugerido pelo razão' },
  lancada: { icone: 'checkCircle' as 'repeat', dica: 'Já está no razão do mês: o mesmo valor no mesmo dia, com esta contrapartida' },
};

/** A conta como etiqueta: o código em destaque e o nome ao lado (clicar troca a conta pelo plano de contas, quando dá). */
function EtiquetaDaConta({ codigo, nome, logo, dica, trocar, selo }: { codigo: string; nome?: string; logo?: string; dica?: string; trocar?: () => void; selo?: ReactNode }) {
  // o logo só quando a conta é de um banco, pelo nome dela no plano (16/12/2026: "santander não tem logo e cartão de crédito tem?")

  // o selo de onde a conta veio (regra, aprendida...) logo depois do nome (18/11/2026: "o regra tá muito longe")
  const conteudo = <>
    <b className="lt-etiqueta-cod">{codigo}</b>
    {logo ? <span className="lt-logo lt-etiqueta-logo"><LogoBanco banco={logo} cor /></span> : nome ? <LogoDaConta nome={nome} /> : null}
    {nome && <span className="lt-etiqueta-nome">{nome}</span>}
    {selo}
  </>;
  if (!trocar) return <span className="lt-etiqueta" title={dica}>{conteudo}</span>;
  return (
    <button type="button" className="lt-etiqueta lt-etiqueta-troca" title={(dica ? dica + ' · ' : '') + 'clique para trocar a conta'} onClick={e => { e.stopPropagation(); trocar(); }}>
      {conteudo}<Icone nome="lapis" />
    </button>
  );
}

/**
 * O lançamento como no Registro contábil do Mister Contador (16/12/2026: "deixe coerente com o mister e mais bonito"): cada
 * partida numa linha — a conta, e o valor na coluna Débito ou Crédito —, o histórico e a situação valendo para todas. Com
 * juros, multa, desconto ou tarifa, cada um vira mais uma linha. Sem conta ainda, uma linha só: o campo da conta no lugar da
 * contrapartida e o Classificar. A faixa à esquerda diz a situação.
 */
function Partidas({ vm, l, verComprovante }: { vm: Vm; l: Linha; verComprovante: (c: NonNullable<Linha['comprovante']>) => void }) {
  const entrada = l.valor > 0;
  const fora = l.situacao === 'ignorada' || l.situacao === 'no-razao';
  const origem = l.origem ? ICONE_DA_ORIGEM[l.origem] : null;
  const quem = vm.quemDaLinha(l);
  const marcada = vm.selecionadas.has(l.chave);
  const abrir = () => vm.abrirLinha(l.chave);
  const precisaDeConta = !fora && (l.situacao === 'pendente' || !l.conta);
  const selo = l.origem && (!fora || l.origem === 'lancada') ? <span className={'lt-origem lt-origem-' + l.origem} title={ICONE_DA_ORIGEM[l.origem].dica}>{ROTULO_DA_ORIGEM[l.origem]}</span> : null;
  const banco = <EtiquetaDaConta codigo={l.contaDoBanco || '—'} nome={vm.nomeDoBanco} dica={[vm.banco.nome + (vm.banco.conta ? ' ' + vm.banco.conta : ''), vm.classificacao(l.contaDoBanco)].filter(Boolean).join(' · ')} />;
  const contra = l.conta
    ? <EtiquetaDaConta codigo={l.conta} nome={l.nomeDaConta} dica={vm.classificacao(l.conta)} trocar={fora ? undefined : () => vm.abrirPlano([l.chave])} />
    : <span className="lt-sem-conta">sem conta</span>;
  // as partidas: o banco com o valor do extrato; a contrapartida com o principal; juros, multa, desconto e tarifa do lado de cada um
  type Linha_ = { dc: 'D' | 'C'; conta: ReactNode; valor: number; rotulo?: string };
  const partidas: Linha_[] = [];
  const principal = lt.valorDoPrincipal(l.valor, l.partidas);
  partidas.push({ dc: entrada ? 'D' : 'C', conta: banco, valor: Math.abs(l.valor) });
  partidas.push({ dc: entrada ? 'C' : 'D', conta: contra, valor: principal });
  for (const x of l.partidas || []) {
    const ladoDoPrincipal = lt.sinalDaPartida(x.tipo, entrada) > 0;
    partidas.push({ dc: (ladoDoPrincipal ? !entrada : entrada) ? 'D' : 'C', valor: x.valor, rotulo: x.tipo,
      conta: <EtiquetaDaConta codigo={x.conta || '—'} nome={vm.nomeDaConta(x.conta) || 'fora do plano'} dica={vm.classificacao(x.conta)} /> });
  }
  partidas.sort((a, b) => (a.dc === b.dc ? 0 : a.dc === 'D' ? -1 : 1));

  const historico = (
    <>
      <span className="lt-hist-texto">{l.codHistorico && <span className="lt-codhist num">{l.codHistorico}</span>}{l.historico}</span>
      {/* a linha paga em lote (17/12/2026): um lançamento só, com os comprovantes como prova; o clipe abre a linha, que lista todos */}
      {!!l.lote?.length && (
        <span className="lt-hist-quem">
          <button type="button" className="lt-quem-clipe" title="Ver os comprovantes do lote" aria-label="Ver os comprovantes do lote" onClick={e => { e.stopPropagation(); abrir(); }}>
            <Icone nome="clipe" />
          </button>
          {textoDoLote(l)}
        </span>
      )}
      {(quem.nome || quem.documento || l.comprovante) && (
        <span className="lt-hist-quem">
          {l.comprovante && (
            <button type="button" className="lt-quem-clipe" title={'Ver o comprovante: ' + l.comprovante.nome} aria-label="Ver o comprovante" onClick={e => { e.stopPropagation(); verComprovante(l.comprovante!); }}>
              <Icone nome="clipe" />
            </button>
          )}
          {[quem.nome, quem.documento].filter(Boolean).join(' · ') || 'comprovante sem nome'}
        </span>
      )}
    </>
  );
  const situacao = l.situacao === 'sugerida'
    ? <button type="button" className="badge badge-warn lt-selo-confirmar" title="Sugerido pelo razão: clique para confirmar a conta" onClick={e => { e.stopPropagation(); vm.confirmar(l); }}><Icone nome="check" />Confirmar</button>
    : <span className={SELO[l.situacao].classe} title={origem && !fora ? origem.dica : undefined}>{SELO[l.situacao].rotulo}</span>;
  const marca = (n: number) => (
    <td rowSpan={n} className="lt-marca" onClick={e => e.stopPropagation()}>
      <input type="checkbox" checked={marcada} onChange={() => vm.marcar(l.chave)} aria-label={'Selecionar ' + l.historicoDoBanco} />
    </td>
  );

  if (precisaDeConta) {
    return (
      <tbody className={'lt-par lt-um lt-' + l.situacao + (marcada ? ' marcada' : '')} onClick={abrir} title={l.problema || 'Classificar o lançamento'}>
        <tr>
          {marca(1)}
          <td className="lt-tab lt-data">{vm.dataBR(l.data)}</td>
          <td>
            <span className="lt-contra">
              <button type="button" className="lt-escolher" onClick={e => { e.stopPropagation(); vm.abrirPlano([l.chave]); }} title="Escolher a conta no plano (F2)">
                <Icone nome="plus" />{l.conta ? l.conta + (l.nomeDaConta ? ' · ' + l.nomeDaConta : '') : 'Escolher conta'}
              </button>
            </span>
          </td>
          <td className={'num lt-valor' + (entrada ? '' : ' lt-saida')}>{entrada ? '' : vm.valor(l.valor)}</td>
          <td className={'num lt-valor' + (entrada ? ' lt-entrada' : '')}>{entrada ? vm.valor(l.valor) : ''}</td>
          <td className="lt-hist">{historico}</td>
          <td className="lt-extra">
            <span className="lt-status lt-status-pendente">{l.problema ? 'Conta inválida' : 'Pendente'}</span>
          </td>
        </tr>
      </tbody>
    );
  }
  const n = partidas.length;
  return (
    <tbody className={'lt-par lt-' + l.situacao + (marcada ? ' marcada' : '')} onClick={abrir} title="Abrir o lançamento">
      {partidas.map((p, i) => (
        <tr key={i} className={i === 0 ? 'lt-primeira' : i === n - 1 ? 'lt-ultima' : undefined}>
          {i === 0 && marca(n)}
          {i === 0 && <td rowSpan={n} className="lt-tab lt-data">{vm.dataBR(l.data)}</td>}
          <td>
            <span className="lt-partida">
              <span className={'lt-dc lt-dc-' + p.dc.toLowerCase()}>{p.dc}</span>{p.conta}
              {p.rotulo && <span className="lt-tipo-partida">{p.rotulo}</span>}
            </span>
          </td>
          <td className="num lt-valor lt-valor-d">{p.dc === 'D' ? vm.valor(p.valor) : ''}</td>
          <td className="num lt-valor lt-valor-c">{p.dc === 'C' ? vm.valor(p.valor) : ''}</td>
          {i === 0 && <td rowSpan={n} className="lt-hist">{historico}</td>}
          {i === 0 && (
            <td rowSpan={n} className="lt-extra">
              {l.situacao === 'sugerida' ? situacao : <span className={'lt-status lt-status-' + l.situacao}>{SELO[l.situacao].rotulo}</span>}
              {selo}
            </td>
          )}
        </tr>
      ))}
    </tbody>
  );
}

const SELO: Record<Linha['situacao'], { classe: string; rotulo: string }> = {
  pendente: { classe: 'badge badge-warn', rotulo: 'Não conciliado' },
  sugerida: { classe: 'badge badge-warn', rotulo: 'Sugerido' },
  conciliada: { classe: 'badge badge-ok', rotulo: 'Conciliado' },
  ignorada: { classe: 'badge badge-neutral', rotulo: 'Fora' },
  'no-razao': { classe: 'badge badge-neutral', rotulo: 'No razão' },
};

// ------------------------------------------------------------------------------------------------- as regras
/**
 * A conferência das regras (17/12/2026): uma linha discreta com quantos avisos de cada tipo e, aberta, a lista com as regras de
 * cada aviso (o clique abre a regra para alterar). Só avisa: nenhuma regra muda sozinha. A conta 10101 (Caixa) não é aviso.
 */
function ConferenciaDasRegras({ vm }: { vm: Vm }) {
  const [aberta, setAberta] = useState(false);
  const { conferirRegras } = vm;
  const avisos = useMemo(() => conferirRegras(), [conferirRegras]);
  const contagem = useMemo(() => lt.contagemDosAvisos(avisos), [avisos]);
  // o que dá para apagar em lote (18/12/2026): só com os avisos abertos (a conta pesa nas empresas com centenas de regras)
  const { limpaveis } = vm;
  const limpa = useMemo(() => (aberta ? limpaveis(avisos) : null), [aberta, limpaveis, avisos]);
  const seguras = useMemo(() => new Set(limpa?.repetidas), [limpa]);
  const falta = vm.faltaNoCadastro.texto;
  const ultima = vm.ultimaLimpeza && Date.now() - Date.parse(vm.ultimaLimpeza.em) < lt.DIAS_PARA_DESFAZER * 86_400_000 ? vm.ultimaLimpeza : null;
  if (!avisos.length && !falta && !ultima) return null;
  const porId = new Map(vm.regras.map(r => [r.id, r]));
  const rotulo = new Map(lt.TIPOS_DO_AVISO_DA_REGRA.map(t => [t.tipo, t.rotulo]));
  return (
    <>
      {falta && <p className="hint">{falta}</p>}
      {ultima && (
        <p className="registro-dica"><Icone nome="check" /><span>{'Última limpeza das regras: ' + ultima.texto + ', ' + vm.dataBR(ultima.em.slice(0, 10)).slice(0, 5) + (ultima.por ? ' por ' + ultima.por : '') + '.'}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => void vm.desfazerLimpeza()}>Desfazer</button></p>
      )}
      {!!avisos.length && <div className="lt-regras-banco">
        <span>Conferência das regras: {contagem.map(c => c.quantos + ' ' + c.rotulo).join(' · ')}</span>
        <span className="tarefas-barra-espaco" />
        {!!limpa?.repetidas.length && <button type="button" className="btn btn-sm btn-outline" title="Outra regra já faz o mesmo lançamento e nenhuma linha deste mês muda"
          onClick={() => void vm.apagarEmLote('repetidas', limpa.repetidas.length)}>Excluir {limpa.repetidas.length === 1 ? 'a repetida' : 'as ' + limpa.repetidas.length + ' repetidas'}</button>}
        {!!limpa?.semLinha.length && <button type="button" className="btn btn-sm btn-outline" title="As de número que não se repete e não pegaram nenhuma linha deste mês"
          onClick={() => void vm.apagarEmLote('nao-se-repete', limpa.semLinha.length)}>Excluir {limpa.semLinha.length === 1 ? 'a com número sem linha' : 'as ' + limpa.semLinha.length + ' com número sem linha'}</button>}
        <button type="button" className="btn btn-sm btn-outline" onClick={() => setAberta(!aberta)}>{aberta ? 'Esconder' : 'Ver os avisos'}</button>
      </div>}
      {aberta && (
        <div className="lt-regras-rola">
          <table className="lt-tabela-regras">
            <colgroup><col /><col className="c-conta" /></colgroup>
            <thead><tr><th>Aviso</th><th>Regras</th></tr></thead>
            <tbody>
              {avisos.slice(0, 300).map((a, i) => (
                <tr key={a.tipo + i} onClick={() => vm.editarRegra(a.regras[0])}
                  title={a.tipo === 'repetida' && !seguras.has(a.regras[0]) ? 'Não dá para garantir que nenhum lançamento muda: confira e exclua pela regra' : 'Alterar a regra'}>
                  <td>
                    <span className="lt-regra-procura">{rotulo.get(a.tipo)}</span>
                    <p className="lt-cad-hist">{a.texto}</p>
                  </td>
                  <td onClick={e => e.stopPropagation()}>
                    {a.regras.map(id => {
                      const r = porId.get(id);
                      return r ? (
                        <button type="button" key={id} className="lt-comp-ir" onClick={() => vm.editarRegra(id)} title="Alterar a regra">
                          <span className="lt-corta">{(r.descricao || r.expressao) + ' · ' + r.conta}</span>
                        </button>
                      ) : null;
                    })}
                    {a.tipo === 'mesma-expressao' && <button type="button" className="btn btn-sm btn-outline" onClick={() => void vm.juntar(a)}>Juntar</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {avisos.length > 300 && <p className="hint">Mostrando os 300 primeiros de {avisos.length}.</p>}
        </div>
      )}
    </>
  );
}

/**
 * As Regras numa janela, no jeito da tela de Regras do Mister (18/11/2026: "refaça completamente essa tela"): uma tabela de cada
 * vez (Regras · Contas aprendidas), a busca, e em cada regra o D/C da contrapartida, o que ela procura, a conta na cor do lado,
 * o histórico, a conta bancária (o logo, ou Todas), quantas linhas ela pegou no mês e os botões de alterar e excluir.
 */
function Regras({ vm, trocarBanco }: { vm: Vm; trocarBanco: (banco: string) => void }) {
  const [aba, setAba] = useState<'regras' | 'aprendidas'>('regras');
  const [busca, setBusca] = useState('');
  const q = busca.trim().toLowerCase();
  const regras = vm.regras.filter(r => !q || (r.descricao || '').toLowerCase().includes(q) || r.expressao.toLowerCase().includes(q) || r.conta.includes(q) || vm.nomeDaConta(r.conta).toLowerCase().includes(q));
  // as que podem virar regra primeiro (18/12/2026), só na hora de mostrar
  const lembradas = vm.lembradas.filter(l => !q || l.exemplo.toLowerCase().includes(q) || l.conta.includes(q) || l.nome.toLowerCase().includes(q))
    .sort((a, b) => Number(!a.oferta) - Number(!b.oferta));
  const banco = (id?: string) => vm.bancos.find(b => b.id === id);
  // o Desfazer da regra da oferta some ao fechar as Regras (18/12/2026): depois, ela sai pela lixeira de sempre
  const { esquecerDesfazer } = vm;
  useEffect(() => esquecerDesfazer, [esquecerDesfazer]);
  const nOfertas = vm.ofertas.length;
  return (
    <div className="lt-regras">
      <div className="lt-regras-banco">
        <span>As regras de</span>
        {/* trocar a conta bancária aqui mesmo (18/11/2026: "tem que ter a opção de trocar lá em cima"): a tela troca junto */}
        <MenuSuspenso className="btn btn-outline lt-banco" titulo="Trocar a conta bancária" largura={280} flutuante
          rotulo={<><span className="lt-logo"><LogoBanco banco={vm.banco.marca || 'outro'} cor /></span>{vm.banco.nome}{vm.banco.conta ? ' ' + vm.banco.conta : ''}</>}
          itens={vm.bancos.map(b => ({ rotulo: <span className="lt-banco-item"><span className="lt-logo"><LogoBanco banco={b.marca || 'outro'} cor /></span>{b.nome}{b.conta ? ' ' + b.conta : ''}</span>, marcado: b.id === vm.banco.id, onClick: () => trocarBanco(b.id) }))} />
        <span>· cada conta bancária tem as suas.</span>
        <span className="tarefas-barra-espaco" />
        {/* o ajuste da conciliação (17/12/2026, como o Questor): a folga para a nota casar com o pagamento com juros */}
        <label className="lt-folga" title="Até quanto o pagamento pode ser maior que a nota (os juros) para ela aparecer nas sugeridas">
          Folga da nota
          <input type="number" min={0} max={50} step={1} className="num" defaultValue={vm.folgaDaNota} key={vm.folgaDaNota}
            onBlur={e => vm.mudarFolgaDaNota(Number(e.target.value))} onKeyDown={e => { if (e.key === 'Enter') vm.mudarFolgaDaNota(Number((e.target as HTMLInputElement).value)); }} />%
        </label>
      </div>
      {vm.desfazivel && (
        <p className="registro-dica"><Icone nome="check" /><span>{vm.desfazivel.tipo === 'regra' ? 'Regra "' + vm.desfazivel.rotulo + '" criada.' : '"' + vm.desfazivel.rotulo + '" não oferece mais regra.'}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={vm.desfazerRegra}>Desfazer</button></p>
      )}
      {aba === 'regras' && <ConferenciaDasRegras vm={vm} />}
      {aba === 'regras' && nOfertas > 0 && (
        <p className="registro-dica"><Icone nome="lampada" /><span>{nOfertas === 1 ? '1 conta aprendida já se repetiu e pode virar regra.' : nOfertas + ' contas aprendidas já se repetiram e podem virar regra.'}</span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAba('aprendidas')}>Ver</button></p>
      )}
      <div className="lt-regras-topo">
        <Segmentado valor={aba} onMudar={setAba} opcoes={[
          { valor: 'regras', rotulo: 'Regras · ' + vm.regras.length },
          { valor: 'aprendidas', rotulo: 'Contas aprendidas · ' + vm.lembradas.length },
        ]} />
        <span className="tarefas-barra-espaco" />
        <label className="busca-curta">
          <Icone nome="search" />
          <input type="text" placeholder={aba === 'regras' ? 'Texto, conta ou descrição' : 'Favorecido ou conta'} aria-label="Buscar" value={busca} onChange={e => setBusca(e.target.value)} />
        </label>
        {aba === 'regras' && <button type="button" className="btn btn-primary" onClick={() => vm.novaRegra()}><Icone nome="plus" />Nova regra</button>}
      </div>

      {aba === 'regras' ? (
        regras.length ? (
          // em janela estreita a tabela rola de lado em vez de espremer (17/12/2026: a coluna Regra sumia e o título dela ficava
          // por cima de "Contrapartida")
          <div className="lt-regras-rola">
          <table className="lt-tabela-regras lt-tabela-larga">
            <colgroup><col className="c-dc" /><col /><col className="c-conta" /><col className="c-hist" /><col className="c-banco" /><col className="c-por" /><col className="c-mes" /><col className="c-acoes" /></colgroup>
            <thead><tr><th>Quando</th><th>Regra</th><th>Contrapartida</th><th>Histórico</th><th>Conta bancária</th><th>Criada por</th><th className="num">No mês</th><th aria-label="Ações" /></tr></thead>
            <tbody>
              {regras.map(r => {
                const dc = r.sentido === 'saida' ? 'd' : r.sentido === 'entrada' ? 'c' : 'dc';
                const b = banco(r.banco);
                const n = vm.linhasDaRegra[r.id] || 0;
                return (
                  <tr key={r.id} onClick={() => vm.editarRegra(r.id)} title="Alterar a regra">
                    <td><span className={'lt-quando lt-quando-' + dc}>{dc === 'd' ? 'Saiu' : dc === 'c' ? 'Entrou' : 'Os dois'}</span></td>
                    <td>
                      <span className="lt-regra-nome">{r.descricao || r.expressao}</span>
                      <span className="lt-regra-procura">{r.tipo === 'favorecido' ? 'favorecido é' : 'histórico tem'} <b>{r.expressao}</b></span>
                    </td>
                    <td>
                      <span className={'lt-etiqueta lt-etiqueta-' + (dc === 'c' ? 'c' : 'd')}><b className="lt-etiqueta-cod">{r.conta}</b><span className="lt-etiqueta-nome">{vm.nomeDaConta(r.conta) || 'fora do plano'}</span></span>
                    </td>
                    <td>
                      <span className="lt-regra-hist">{r.codHistorico && <span className="lt-codhist num">{r.codHistorico}</span>}{r.historico || <i>o do extrato</i>}</span>
                      {r.historico && r.comHistoricoDoExtrato && <span className="lt-regra-procura">+ o histórico do extrato</span>}
                    </td>
                    <td>{b ? <span className="lt-regra-banco"><span className="lt-logo"><LogoBanco banco={b.marca || 'outro'} cor /></span>{b.conta || b.nome}</span> : <span className="lt-regra-todas">Todas</span>}</td>
                    <td title={r.alteradaPor ? 'Alterada por ' + r.alteradaPor + (r.alteradaEm ? ' em ' + vm.dataBR(r.alteradaEm) : '') : undefined}>
                      <span className="lt-regra-por">{r.por || '—'}</span>
                      {r.criadaEm && <span className="lt-regra-procura">{vm.dataBR(r.criadaEm)}</span>}
                    </td>
                    <td className="num"><span className={'lt-regra-qtd' + (n ? '' : ' zero')}>{n}</span></td>
                    <td className="lt-regra-acoes" onClick={e => e.stopPropagation()}>
                      <BotaoIcone pequeno icone="lapis" titulo="Alterar a regra" onClick={() => vm.editarRegra(r.id)} />
                      <BotaoIcone pequeno icone="lixeira" titulo="Excluir a regra (as linhas dela voltam a ficar sem conta)" onClick={() => void vm.excluirRegra(r.id)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        ) : <Vazio compacto icone="settings" titulo={q ? 'Nenhuma regra com essa busca' : 'Nenhuma regra ainda'} texto={q ? undefined : 'Crie pela Nova regra, ou abra um lançamento e use o "Criar regra com este lançamento" (ela já vem preenchida).'} />
      ) : (
        lembradas.length ? (
          <table className="lt-tabela-regras">
            <colgroup><col className="c-dc" /><col /><col className="c-conta" /><col className="c-banco" /><col className="c-acoes" /></colgroup>
            <thead><tr><th>Quando</th><th>Favorecido</th><th>Conta</th><th>Quem ensinou</th><th aria-label="Esquecer" /></tr></thead>
            <tbody>
              {lembradas.map(l => {
                const dc = l.sentido === 'Entrou' ? 'c' : 'd';
                return (
                  <tr key={l.chave}>
                    <td><span className={'lt-quando lt-quando-' + dc}>{l.sentido}</span></td>
                    <td>
                      <span className="lt-regra-nome">{l.exemplo}</span>
                      <span className="lt-regra-procura">{l.chave.includes(':doc:') ? 'reconhecido pelo CPF/CNPJ' : 'reconhecido pelo nome'} <b>{l.chave.slice(2).replace(/^doc:/, '').replace(/^nome:/, '')}</b></span>
                      {/* a dispensada aparece e volta daqui (18/12/2026) */}
                      {l.semRegra && <span className="lt-regra-procura">não oferece regra · <button type="button" className="btn btn-sm btn-ghost" onClick={() => vm.oferecerDeNovo(l.chave)}>Oferecer de novo</button></span>}
                    </td>
                    <td><span className={'lt-etiqueta lt-etiqueta-' + dc}><b className="lt-etiqueta-cod">{l.conta}</b><span className="lt-etiqueta-nome">{l.nome || 'fora do plano'}</span></span></td>
                    <td className="lt-regra-todas">{l.por || '—'}</td>
                    <td className="lt-regra-acoes">
                      {l.oferta && <BotaoIcone pequeno icone="plus" titulo={'Virar regra: foi para a conta ' + l.conta + ' em ' + l.oferta.vezes + ' lançamentos'} onClick={() => vm.oferecerRegra(l.chave)} />}
                      <BotaoIcone pequeno icone="x" titulo="Esquecer: nos outros meses, o favorecido volta a ficar sem conta" onClick={() => void vm.esquecer(l.chave)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <Vazio compacto icone="lampada" titulo={q ? 'Nada com essa busca' : 'Nenhuma conta aprendida ainda'} texto={q ? undefined : 'Quando alguém escolhe a conta de um lançamento, o nads lembra o favorecido (o CPF/CNPJ ou o nome) e usa a mesma conta nos outros meses.'} />
      )}
    </div>
  );
}
