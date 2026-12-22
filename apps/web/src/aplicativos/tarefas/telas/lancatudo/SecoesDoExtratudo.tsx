// As seções do Extratudo numa barra lateral, como o menu do Mister Contador (16/12/2026: "não tem side bar, não tem nada";
// "não tem a parte de extrato, comprovante e afins"): o Registro contábil, o Painel do mês, o Extrato, os Comprovantes, o
// Plano de contas, as Regras e as Contas bancárias (o Painel saiu, 16/12/2026: "painel é inútil, remove"), cada uma uma página aqui dentro (antes eram janelas atrás de botões).
// As Notas fiscais e os Cartões ainda não têm tela no Extratudo: aparecem e dizem onde estão hoje.
import { Janela } from './Janelas';
import { LogoDaConta } from './LogoDaConta';
import { Icone, InfinitoAnimado, LogoBanco, MenuSuspenso, Segmentado, Vazio, type NomeIcone } from '@nads/ui';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { modoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';
import { liquido, useNotasDoMes } from './useNotasDoMes';
import { lerNotaDoXml, notasImportadas } from './notasDoXml';
import { valorCasaComABusca } from './registroDaTela';
import { nomeDoMes } from './saidaDoLancatudo';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';
import { EscFecha } from '../../../../comum/EscFecha';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;

export type SecaoDoExtratudo = 'registro' | 'extrato' | 'comprovantes' | 'notas' | 'plano' | 'regras' | 'contas';

const GRUPOS: { titulo: string; itens: { id: SecaoDoExtratudo; rotulo: string; icone: NomeIcone }[] }[] = [
  { titulo: 'Mês', itens: [{ id: 'registro', rotulo: 'Registro contábil', icone: 'checklist' }] },
  { titulo: 'Entradas', itens: [
    { id: 'extrato', rotulo: 'Extrato bancário', icone: 'landmark' }, { id: 'comprovantes', rotulo: 'Comprovantes', icone: 'clipe' },
    // sem os Cartões (16/12/2026: "remove o módulo de cartão")
    { id: 'notas', rotulo: 'Notas fiscais', icone: 'recibo' },
  ] },
  { titulo: 'Cadastros', itens: [
    { id: 'plano', rotulo: 'Plano de contas', icone: 'list' }, { id: 'regras', rotulo: 'Regras', icone: 'settings' }, { id: 'contas', rotulo: 'Contas bancárias', icone: 'predio' },
  ] },
];

export function LateralDoExtratudo({ vm, secao, setSecao }: { vm: Vm; secao: SecaoDoExtratudo; setSecao: (s: SecaoDoExtratudo) => void }) {
  const t = vm.totais;
  const contador: Partial<Record<SecaoDoExtratudo, string>> = {
    registro: t.pendentes + t.sugeridas ? String(t.pendentes + t.sugeridas) : '',
    comprovantes: vm.comprovantes.length ? String(vm.comprovantes.length) : '',
    regras: vm.regras.length ? String(vm.regras.length) : '',
    contas: vm.bancos.length ? String(vm.bancos.length) : '',
  };
  return (
    <nav className="lt-lateral" aria-label="Seções do Infinitus" data-tut="lt-lateral">
      {GRUPOS.map(g => (
        <div key={g.titulo} className="lt-lateral-grupo">
          <p className="subnav-titulo">{g.titulo}</p>
          {g.itens.map(i => (
            <button key={i.id} type="button" className={'subnav-item' + (secao === i.id ? ' active' : '')} aria-current={secao === i.id ? 'page' : undefined} onClick={() => setSecao(i.id)}
              data-tut={'lt-sec-' + i.id}>
              <Icone nome={i.icone} />{i.rotulo}
              {contador[i.id] && <span className={'subnav-count' + (i.id === 'registro' ? ' lt-conta-pendente' : '')}>{contador[i.id]}</span>}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}

/** O plano de contas da empresa, com busca (a lupa das linhas continua abrindo o plano em árvore). */
export function PlanoDeContas({ vm }: { vm: Vm }) {
  const [busca, setBusca] = useState('');
  const q = busca.trim().toLowerCase();
  // os grupos (sintéticas) recolhem as contas de baixo (16/12/2026: "tem que ter como recolher uma conta"; "botão de esconder, por
  // exemplo esconder esses clientes"): pelos grupos de cima de cada conta (os pais do plano, com ou sem classificação); na busca,
  // tudo aberto
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const linhas = useMemo(() => (q ? vm.linhasDoPlano.filter(l => (l.codigo + ' ' + l.classificacao + ' ' + l.nome).toLowerCase().includes(q))
    : vm.linhasDoPlano.filter(l => !l.pais.some(p => recolhidos.has(p)))), [vm.linhasDoPlano, q, recolhidos]);
  const temFilhos = (codigo: string) => !!vm.linhasDoPlano.find(l => l.codigo === codigo)?.temFilhos;
  const alternar = (c: string) => setRecolhidos(r => { const n = new Set(r); if (n.has(c)) n.delete(c); else n.add(c); return n; });
  const grupos = vm.linhasDoPlano.filter(l => l.sintetica && l.temFilhos).map(l => l.codigo);
  if (!vm.linhasDoPlano.length) return <Vazio icone="list" titulo="Sem plano de contas" texto="A empresa ainda não tem plano de contas no Cadastro. Importe no Cadastro da empresa." />;
  return (
    <div className="lt-pagina">
      <div className="tarefas-barra-topo">
        <label className="busca-curta lt-busca">
          <Icone nome="search" />
          <input type="text" placeholder="Código, classificação ou nome" aria-label="Buscar no plano de contas" value={busca} onChange={e => setBusca(e.target.value)} />
        </label>
        <span className="tarefas-barra-espaco" />
        <span className="hint">{linhas.length} de {vm.linhasDoPlano.length} contas</span>
        {!q && <button type="button" className="btn btn-outline" onClick={() => setRecolhidos(r => (r.size ? new Set() : new Set(grupos)))}>
          <Icone nome={recolhidos.size ? 'caretDown' : 'chevronRight'} />{recolhidos.size ? 'Mostrar tudo' : 'Esconder as contas'}</button>}
      </div>
      <div className="table-wrap" style={{ maxHeight: 'none' }}>
        <table className="table-compact">
          <thead><tr><th style={{ width: 90 }}>Conta</th><th style={{ width: 160 }}>Classificação</th><th style={{ width: 60 }}>Tipo</th><th>Descrição</th></tr></thead>
          <tbody>
            {linhas.slice(0, 400).map(l => (
              <tr key={l.codigo + l.classificacao} className={l.sintetica ? 'lt-plano-sintetica' + (!q && temFilhos(l.codigo) ? ' lt-plano-grupo' : '') : undefined}
                onClick={l.sintetica && !q && temFilhos(l.codigo) ? () => alternar(l.codigo) : undefined}
                title={l.sintetica && !q && temFilhos(l.codigo) ? (recolhidos.has(l.codigo) ? 'Mostrar as contas do grupo' : 'Esconder as contas do grupo') : undefined}>
                <td className="num">{l.codigo}</td>
                <td className="num">{l.classificacao}</td>
                <td>{l.sintetica ? 'S' : 'A'}</td>
                <td className="lt-plano-nome-pagina">
                  {l.sintetica && !q && temFilhos(l.codigo) ? <Icone nome={recolhidos.has(l.codigo) ? 'chevronRight' : 'caretDown'} className="lt-plano-seta" /> : <LogoDaConta nome={l.sintetica ? "" : l.nome} vaga />}{l.nome}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {linhas.length > 400 && <p className="hint">Mostrando as 400 primeiras: refine a busca.</p>}
    </div>
  );
}

/** As contas bancárias da empresa (do Cadastro), com o código contábil de cada uma. */
export function ContasBancarias({ vm, trocarBanco, irPara }: { vm: Vm; trocarBanco: (b: string) => void; irPara: (s: SecaoDoExtratudo) => void }) {
  return (
    <div className="lt-pagina lt-contas">
      {vm.bancos.map(b => {
        const atual = b.id === vm.banco.id;
        return (
          <div key={b.id} className={'card lt-conta-cartao' + (atual ? ' atual' : '')}>
            <div className="lt-conta-topo">
              <span className="lt-logo"><LogoBanco banco={b.marca || 'outro'} cor /></span>
              <b>{b.nome}</b>
              {atual && <span className="badge badge-neutral">aberta</span>}
            </div>
            <dl className="lt-conta-dados">
              <dt>Conta</dt><dd className="num">{b.conta || '—'}</dd>
              {/* TELA-11 (18/12/2026): o código de cada conta, não só o da aberta (a que trava a exportação aparece sem abrir uma a uma) */}
              <dt>Código contábil</dt><dd className="num">{(atual ? vm.contaDoBanco : vm.contasDosBancos[b.id]) || <span className="lt-problema">falta</span>}</dd>
              {atual && vm.contaDoBanco && <><dt>Nome no plano</dt><dd>{vm.nomeDaConta(vm.contaDoBanco) || 'fora do plano'}</dd></>}
              {/* a conta da aplicação automática (17/12/2026, como o Mister) */}
              {atual && <><dt>Aplicação</dt><dd><ContaDaAplicacao vm={vm} /></dd></>}
            </dl>
            <div className="lt-conta-botoes">
              {atual
                ? <><button type="button" className="btn btn-outline" onClick={vm.abrirPlanoDoBanco}><Icone nome="list" />Trocar o código</button>
                  <button type="button" className="btn btn-outline" onClick={() => irPara('extrato')}><Icone nome="upload" />Extrato</button></>
                : <button type="button" className="btn btn-outline" onClick={() => trocarBanco(b.id)}>Abrir esta conta</button>}
            </div>
          </div>
        );
      })}
      <p className="hint lt-contas-nota">As contas bancárias vêm do Cadastro da empresa; uma conta nova se cadastra lá.</p>
    </div>
  );
}


/** O campo da conta da aplicação: grava ao sair do campo ou com Enter; vazio tira as regras. */
function ContaDaAplicacao({ vm }: { vm: Vm }) {
  const [valor, setValor] = useState(vm.contaDaAplicacao);
  useEffect(() => { setValor(vm.contaDaAplicacao); }, [vm.contaDaAplicacao]);
  // cancelou a retirada: o campo volta para a conta
  const sair = async () => { if (!(await vm.definirAplicacao(valor))) setValor(vm.contaDaAplicacao); };
  return (
    <span className="lt-aplicacao">
      <input type="text" inputMode="numeric" className="num" placeholder="código" value={valor} aria-label="Conta da aplicação automática"
        onChange={e => setValor(e.target.value.replace(/\D/g, ''))} onBlur={() => { void sair(); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <span className="hint">{vm.contaDaAplicacao ? vm.nomeDaConta(vm.contaDaAplicacao) || 'fora do plano' : 'aplicações e resgates vão sozinhos para esta conta'}</span>
    </span>
  );
}

/**
 * O extrato do mês no jeito limpo (16/12/2026, a imagem dos "Lançamentos do mês"): o resumo da conta (o logo, o que entrou e o
 * que saiu) e os lançamentos numa lista simples — o dia, o histórico do banco, o logo e o valor com + ou −, em verde ou vermelho —,
 * com Todos/Entradas/Saídas e o Mostrar mais. A importação e a conferência com o razão ficam atrás do Importar e conferir.
 */
export function ExtratoLimpo({ vm, importar, marcada, irParaOMes }: { vm: Vm; importar: ReactNode; /** a linha que veio marcada (dos comprovantes) */ marcada?: string | null;
  /** abre outro mês (o botão da dica do saldo entre os meses, 18/12/2026) */ irParaOMes?: (competencia: string) => void }) {
  const [filtro, setFiltro] = useState<'todos' | 'entradas' | 'saidas'>('todos');
  // com a linha marcada, a lista mostra até ela e rola até lá
  const [quantos, setQuantos] = useState(() => (marcada ? Math.max(12, vm.linhas.findIndex(l => l.chave === marcada) + 6) : 12));
  const lista = useRef<HTMLUListElement>(null);
  useEffect(() => { if (marcada) lista.current?.querySelector('.lt-ext-marcada')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [marcada]);
  const [abrirImportar, setAbrirImportar] = useState(false);

  // a busca no extrato, na linha do filtro (16/12/2026): pelo histórico do banco ou pelo valor ("8500", "8.500,00")
  const [busca, setBusca] = useState('');
  const t = vm.totais;
  const q = busca.trim().toLowerCase();
  // o valor casa inteiro, não um pedaço (18/12/2026: "8500" achava também R$ 85,00 e R$ 850,00)
  const linhas = vm.linhas.filter(l => (filtro === 'todos' ? true : filtro === 'entradas' ? l.valor > 0 : l.valor < 0))
    .filter(l => !q || l.historicoDoBanco.toLowerCase().includes(q) || valorCasaComABusca(l.valor, q));
  const logo = <span className="lt-logo"><LogoBanco banco={vm.banco.marca || 'outro'} cor /></span>;
  return (
    <div className="lt-pagina">
      <section className="card lt-extrato-limpo">
        <div className="lt-ext-contas">
          <div className="lt-ext-conta">
            {logo}<b>{vm.banco.nome}</b>{vm.banco.conta && <span className="hint">{vm.banco.conta}</span>}
            <span className="tarefas-barra-espaco" />
            <span className="lt-ext-num"><small>Entrou</small><b className="num lt-entrada">R$ {vm.valor(t.entradas)}</b></span>
            <span className="lt-ext-num"><small>Saiu</small><b className="num lt-saida">R$ {vm.valor(t.saidas)}</b></span>
          </div>
          {/* 18/12/2026: o saldo entre os meses só avisa, aqui na conta; o Está certo cala a mesma diferença (uma gravação no mês) e tem o Desfazer */}
          {vm.pronto && vm.avisoDoSaldo && (
            <p className="registro-dica" title={vm.arquivosDoSaldo}>
              <Icone nome="alert" /><span>{vm.avisoDoSaldo}</span>
              {irParaOMes && vm.mesDoSaldoAnterior && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => irParaOMes(vm.mesDoSaldoAnterior)}>Abrir {nomeDoMes(vm.mesDoSaldoAnterior)}</button>
              )}
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => vm.marcarSaldoCerto(true)} title="A diferença está certa neste mês: a dica some até a diferença mudar">Está certo</button>
            </p>
          )}
          {vm.pronto && vm.saldoCerto && (
            <p className="registro-dica">
              <Icone nome="check" /><span>{vm.saldoCerto}</span>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => vm.marcarSaldoCerto(false)}>Desfazer</button>
            </p>
          )}
        </div>
        <div className="lt-ext-topo">
          <h3>Lançamentos do mês</h3>
          <span className="tarefas-barra-espaco" />
          <label className="busca-curta lt-busca">
            <Icone nome="search" />
            <input type="text" placeholder="Histórico ou valor" aria-label="Buscar no extrato" value={busca}
              onChange={e => { setBusca(e.target.value); setQuantos(12); }} onKeyDown={e => { if (e.key === 'Escape') setBusca(''); }} />
          </label>
          <Segmentado valor={filtro} onMudar={v => { setFiltro(v); setQuantos(12); }} opcoes={[
            { valor: 'todos', rotulo: 'Todos' }, { valor: 'entradas', rotulo: 'Entradas' }, { valor: 'saidas', rotulo: 'Saídas' },
          ]} />
          {/* o Importar no alto, à vista (16/12/2026: "não tem um botão de importar o extrato aqui") */}
          {/* o importar num balão flutuante, só o ícone (16/12/2026: "remove esse bagulho de baixo e coloca um balão flutuante no
              botão de importar, só com o ícone de subir, sem o texto") */}
          <span className="lt-importar-ancora">
            <button type="button" className={'icon-btn lt-importar-btn' + (abrirImportar ? ' ativo' : '')} aria-expanded={abrirImportar} onClick={() => setAbrirImportar(a => !a)}
              title="Importar extrato" aria-label="Importar extrato"><Icone nome="upload" /></button>
            {abrirImportar && (
              <div className="lt-importar-balao" role="dialog" aria-label="Importar o extrato">
                <button type="button" className="lt-comp-resumo-x lt-importar-fechar" onClick={() => setAbrirImportar(false)} aria-label="Fechar"><Icone nome="x" /></button>
                <EscFecha fechar={() => setAbrirImportar(false)} />
                {importar}
              </div>
            )}
          </span>
        </div>
        {linhas.length ? (
          <ul className="lt-ext-lista" ref={lista}>
            {linhas.slice(0, quantos).map(l => (
              <li key={l.chave} className={l.chave === marcada ? 'lt-ext-marcada' : undefined}>
                <span className="lt-ext-dia num">{vm.dataBR(l.data).slice(0, 5)}</span>
                <span className="lt-ext-hist" title={l.historicoDoBanco}>{l.historicoDoBanco}</span>
                <b className={'num lt-ext-valor ' + (l.valor > 0 ? 'lt-entrada' : 'lt-saida')}>{l.valor > 0 ? '+' : '−'}R$ {vm.valor(l.valor)}</b>
              </li>
            ))}
          </ul>
        ) : <Vazio compacto icone="landmark" titulo={vm.linhas.length ? (q ? 'Nada com "' + busca.trim() + '"' : 'Nada neste filtro') : 'Sem extrato neste mês'} texto={vm.linhas.length ? undefined : 'Traga o extrato do computador, do Drive ou do e-mail: cada linha vira um lançamento.'}>
          {!vm.linhas.length && <button type="button" className="btn btn-primary" onClick={() => setAbrirImportar(true)}><Icone nome="upload" />Importar extrato</button>}
        </Vazio>}
        {linhas.length > quantos && (
          <div className="lt-ext-pe">
            <button type="button" className="btn btn-outline" onClick={() => setQuantos(q => q + 40)}>Mostrar mais ({linhas.length - quantos})</button>
          </div>
        )}
      </section>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- dados de teste (16/12/2026)
// "coloca pra ter como puxar os comprovantes e notas fictícias … e cartão": tudo montado a partir das linhas do extrato do mês,
// para o Extratudo ser testado de ponta a ponta sem arquivo de verdade. Os comprovantes entram no mês (o casamento de sempre os
// liga às linhas); as notas e os cartões ainda não têm onde ficar: só aparecem na tela, enquanto ela estiver aberta.

/** o nome de quem aparece no histórico do banco ("PIX RECEBIDO CLIENTE ALFA LTDA" → "ALFA LTDA") */
function nomeNoHistorico(h: string): string {
  const s = h.replace(/^(PIX|TED|DOC|PAGTO|PAG|PAGAMENTO|RECEBIDO|ENVIADO|CREDITO|DEBITO|TRANSF\w*|CRED\.LIQ\.COBRANCA)\b/gi, ' ')
    .replace(/\b(PIX|RECEBIDO|ENVIADO|CLIENTE|FORNECEDOR|DE|DA|DO)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  return s || 'FAVORECIDO DE TESTE';
}
/** um CNPJ de mentira, sempre o mesmo para o mesmo nome */
function cnpjDeTeste(nome: string): string {
  let h = 7;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) % 1e9;
  return String(10000000 + (h % 89999999)).padStart(8, '0') + '0001' + String(10 + (h % 89));
}

export function comprovantesDeTeste(vm: Vm): number {
  // só no modo desenvolvedor (17/12/2026): fora dele, nada fictício entra no mês
  if (!modoDesenvolvedor()) return 0;
  const agora = new Date().toISOString();
  const novos = vm.linhas.filter(l => !/TARIFA|IOF|RENDE|APLIC/i.test(l.historicoDoBanco)).slice(0, 8).map((l, i) => {
    const favorecido = nomeNoHistorico(l.historicoDoBanco);
    return {
      id: 'teste-' + l.chave, nome: 'comprovante-teste-' + (i + 1) + '.pdf', data: l.data, valor: Math.abs(l.valor), favorecido,
      documento: cnpjDeTeste(favorecido), tipo: (/PIX/i.test(l.historicoDoBanco) ? 'pix' : /BOLETO|COBRANCA/i.test(l.historicoDoBanco) ? 'boleto' : 'transferencia') as 'pix' | 'boleto' | 'transferencia',
      ...(l.valor > 0 ? { recebido: true } : {}), em: agora, por: vm.quem,
      // uns com juros, multa ou desconto, para as colunas aparecerem
      ...(i % 4 === 1 ? { juros: 1450 } : i % 4 === 2 ? { multa: 820, juros: 310 } : i % 4 === 3 ? { desconto: 2500 } : {}),
    };
  });
  return vm.guardarComprovantes(novos);
}

/** Uma parcela da nota, como na cobrança do XML (as duplicatas: o número, o vencimento e o valor). */
export interface ParcelaDeTeste { n: number; vencimento: string; valor: number; casa: string | null }
/**
 * A nota de teste com as parcelas do XML (16/12/2026: "precisa puxar do XML as parcelas"); sem parcelas no XML, uma só, no valor
 * inteiro ("quando a nota não tiver parcelas, mesmo assim mostrar em parcelas, em valor integral").
 */
export interface NotaDeTeste {
  numero: string; tipo: 'Venda' | 'Compra' | 'Serviço tomado' | 'Serviço prestado'; modelo: 'NF-e 55' | 'NFC-e 65' | 'NFS-e' | 'CT-e'; empresa: string; cnpj: string; emissao: string; total: number; parcelas: ParcelaDeTeste[];
  /** a chave de acesso (as notas do SIEG e do XML); as de teste não têm */
  chave?: string;
  /** as retenções da NFS-e, em centavos */
  retencoes?: { imposto: string; valor: number }[];
}

/** o dia somado a n meses ('aaaa-mm-dd') */
const maisMeses = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

/**
 * As notas fiscais de teste do mês, sempre as mesmas para o mesmo extrato (a tela das Notas e o "Associar nota" da janela do
 * lançamento usam a mesma lista): uma nota por linha do extrato (menos tarifas, rendimentos e folha) e uma solta, sem pagamento.
 */
export function notasDeTeste(vm: Vm): NotaDeTeste[] {
  // só no modo desenvolvedor (17/12/2026): fora dele, a tela das Notas e o "Associar nota" ficam só com as importadas do XML
  if (!modoDesenvolvedor()) return [];
  const daLinha = vm.linhas.filter(l => !/TARIFA|IOF|RENDE|APLIC|SALARIO|FOLHA|LABORE/i.test(l.historicoDoBanco)).map((l, i): NotaDeTeste => {
    const empresa = nomeNoHistorico(l.historicoDoBanco);
    const juros = i % 4 === 3 ? 1450 : 0; // uma em cada quatro foi paga com juros: a parcela é um pouco menor que o banco
    const tipo: NotaDeTeste['tipo'] = l.valor > 0 ? 'Venda' : i % 3 === 0 ? 'Serviço tomado' : 'Compra';
    const valor = Math.abs(l.valor) - juros;
    const emPartes = i % 3 === 2 ? 3 : i % 3 === 1 && tipo !== 'Serviço tomado' ? 2 : 1;
    const parcelas: ParcelaDeTeste[] = Array.from({ length: emPartes }, (_, k) => ({
      n: k + 1, vencimento: maisMeses(l.data, k), valor, casa: k === 0 && !juros ? vm.dataBR(l.data).slice(0, 5) : null,
    }));
    return { numero: String(7780 + i * 3), tipo, modelo: tipo === 'Serviço tomado' ? 'NFS-e' : tipo === 'Venda' && i % 5 === 4 ? 'NFC-e 65' : 'NF-e 55', empresa, cnpj: cnpjDeTeste(empresa),
      emissao: maisMeses(l.data, 0), total: valor * emPartes, parcelas };
  });
  const solta: NotaDeTeste = { numero: '8104', tipo: 'Venda', modelo: 'NF-e 55', empresa: 'MERCADO BOA VISTA LTDA', cnpj: cnpjDeTeste('MERCADO BOA VISTA'), emissao: vm.competencia + '-05', total: 1293870,
    parcelas: [0, 1, 2].map(k => ({ n: k + 1, vencimento: maisMeses(vm.competencia + '-28', k), valor: 431290, casa: null })) };
  return [...daLinha, solta];
}

/** As notas fiscais de teste, a partir do extrato: algumas em parcelas (uma delas paga no mês), outras à vista. */
export function NotasDeTeste({ vm }: { vm: Vm }) {
  // sozinhas (16/12/2026: "era para puxar sozinho"; 17/12/2026: as de verdade): as do SIEG do mês e dos dois anteriores e as do
  // XML; as fictícias só no modo de exemplo
  const doMes = useNotasDoMes(vm);
  const notas = doMes.notas;
  const exemplo = doMes.origem === 'exemplo';
  const chaveDaNota = (n: NotaDeTeste) => n.chave || n.numero + '|' + n.cnpj;
  /**
   * onde a parcela foi paga, já no texto ("pago em 05/08"; nos exemplos, a casada de mentira). Desde 17/12/2026 (NB-02): também
   * a paga em outro mês ou em outra conta ("pago em 07/2026 · Sicoob", antes "sem pagamento") e a paga a menos ("pago em parte")
   */
  const pagoEm = (n: NotaDeTeste, p: ParcelaDeTeste): string | null => {
    if (exemplo) return p.casa ? 'pago em ' + p.casa : null;
    const onde = vm.parcelasPagas.achar(n, p.n)[0];
    if (!onde) return null;
    const outroBanco = onde.banco !== vm.banco.id ? ' · ' + (vm.bancos.find(b => b.id === onde.banco)?.nome || 'outra conta') : '';
    if (onde.competencia !== vm.competencia) return 'pago em ' + onde.competencia.slice(5) + '/' + onde.competencia.slice(0, 4) + outroBanco;
    if (outroBanco) return 'pago em ' + vm.rotuloDoMes.toLowerCase() + outroBanco;
    const l = vm.linhas.find(x => x.chave === onde.linha);
    if (!l) return 'pago neste mês';
    return (Math.abs(l.valor) < liquido(n, p) ? 'pago em parte em ' : 'pago em ') + vm.dataBR(l.data).slice(0, 5);
  };
  const saida = (n: NotaDeTeste) => n.tipo === 'Venda' || n.tipo === 'Serviço prestado';
  const inputXml = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState('');
  const importarXml = async (fs: readonly File[]) => {
    // pelo CNPJ da empresa (17/12/2026, NB-05): a nota de outra empresa é contada à parte, não como "sem nota"
    const lidas: NotaDeTeste[] = []; let erros = 0, deOutra = 0;
    for (const f of fs) {
      try {
        const r = lerNotaDoXml(await f.text(), vm.empresa.nome, vm.cnpjDaEmpresa);
        if ('nota' in r) lidas.push(r.nota); else if (r.erro === 'outra-empresa') deOutra++; else erros++;
      } catch { erros++; }
    }
    const entraram = notasImportadas.juntar(vm.empresa.codigo, vm.competencia, lidas);
    setAviso(entraram + (entraram === 1 ? ' nota importada' : ' notas importadas') + (lidas.length - entraram ? ' · ' + (lidas.length - entraram) + ' já estava' + (lidas.length - entraram === 1 ? '' : 'm') + ' aqui' : '')
      + (deOutra ? ' · ' + deOutra + ' de outra empresa' : '') + (erros ? ' · ' + erros + ' arquivo' + (erros === 1 ? '' : 's') + ' sem nota' : ''));
  };
  // ver em parcelas ou em notas inteiras (16/12/2026: "coloca a opção para ver em parcelas ou integral")
  const [jeito, setJeito] = useState<'parcelas' | 'integral'>('parcelas');
  // ver a NF (16/12/2026: "opção de ver a NF também"): as fictícias não têm XML; a janela mostra os dados e as parcelas
  const [vendo, setVendo] = useState<NotaDeTeste | null>(null);
  // as parcelas que vencem no mês, ou as notas inteiras
  // nos exemplos, as que vencem no mês; nas de verdade, todas da janela de três meses (o pagamento cai depois da emissão)
  const parcelasDoMes = notas.flatMap(n => n.parcelas.filter(p => !exemplo || p.vencimento.startsWith(vm.competencia)).map(p => ({ nota: n, p })))
    .sort((a, b) => b.p.vencimento.localeCompare(a.p.vencimento));
  const linhas = jeito === 'parcelas' ? parcelasDoMes : notas.map(n => ({ nota: n, p: null as ParcelaDeTeste | null }));
  return (
    <div className="lt-pagina">
      <section className="card lt-extrato-limpo">
        {/* só o cabeçalho e a lista (16/12/2026: "remove parcelas do mês, casadas com o extrato, sem pagamento e afins") */}
        <div className="lt-ext-topo">
          <h3>Notas fiscais · {vm.rotuloDoMes}</h3>
          <span className="hint">{exemplo ? 'de teste (o modo de exemplo)' : doMes.carregando ? 'procurando no SIEG…' : 'do SIEG e do XML · este mês e os dois anteriores'}</span>
          {!exemplo && doMes.semResumo.length > 0 && (
            <button type="button" className="btn btn-outline btn-sm" disabled={doMes.pedindo} onClick={doMes.pedirAoSieg} title={'Pede ao robô do SIEG os XMLs de ' + doMes.semResumo.join(', ')}>
              {doMes.pedindo ? <><InfinitoAnimado />Baixando do SIEG…</> : <><Icone nome="download" />Puxar do SIEG</>}
            </button>
          )}
          <span className="tarefas-barra-espaco" />
          <Segmentado valor={jeito} onMudar={setJeito} opcoes={[{ valor: 'parcelas', rotulo: 'Parcelas' }, { valor: 'integral', rotulo: 'Integral' }]} />
          {/* subir notas além das que vêm sozinhas (16/12/2026: "as notas tinham que ter opção de upar") */}
          <MenuSuspenso rotulo={<><Icone nome="upload" />Importar</>} className="btn btn-primary" direita titulo="Importar notas"
            itens={[{ rotulo: 'XML do computador (NF-e, NFC-e)', icone: 'upload', onClick: () => inputXml.current?.click() }]} />
          <input ref={inputXml} type="file" hidden multiple accept=".xml" onChange={e => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) void importarXml(fs); }} />
        </div>
        {aviso && <p className="lt-comp-resumo"><span><Icone nome="checkCircle" />{aviso}</span><button type="button" className="lt-comp-resumo-x" onClick={() => setAviso('')} aria-label="Fechar o aviso"><Icone nome="x" /></button></p>}
        <div className="lt-notas-cabeca" aria-hidden="true">
          <span>{jeito === 'parcelas' ? 'Vencimento' : 'Emissão'}</span><span>Empresa</span><span>E/S</span><span>Modelo</span><span className="num">{jeito === 'parcelas' ? 'Parcela' : 'Total'}</span><span>{jeito === 'parcelas' ? 'No extrato' : 'Parcelas'}</span><span />
        </div>
        <ul className="lt-ext-lista lt-notas-lista">
          {linhas.map(({ nota: n, p }) => (
            <li key={chaveDaNota(n) + '|' + (p?.n ?? 0)}>
              <span className="lt-ext-dia num">{vm.dataBR(p ? p.vencimento : n.emissao)}</span>
              <span className="lt-nota-quem">
                <span className="lt-ext-hist" title={n.empresa}>{n.empresa}</span>
                <small>NF {n.numero}{p ? ' · parcela ' + p.n + '/' + n.parcelas.length : ''} · {vm.mascaraDocumento(n.cnpj)}</small>
              </span>
              {/* entrada (compra, serviço tomado) ou saída (venda), e o modelo (16/12/2026) */}
              <span className={'lt-nota-es ' + (saida(n) ? 'saida' : 'entrada')}>{saida(n) ? 'Saída' : 'Entrada'}</span>
              <span className="lt-nota-modelo">{n.modelo}</span>
              <b className="num lt-ext-valor">R$ {vm.valor(p ? p.valor : n.total)}</b>
              {p
                ? (pagoEm(n, p) ? <span className="lt-status lt-status-conciliada">{pagoEm(n, p)}</span> : <span className="lt-status lt-status-pendente">sem pagamento</span>)
                : <span className="lt-nota-modelo">{n.parcelas.length === 1 ? 'à vista (1/1)' : n.parcelas.length + ' parcelas'}</span>}
              <button type="button" className="icon-btn icon-btn-sm" title="Ver a NF" aria-label={'Ver a NF ' + n.numero} onClick={() => setVendo(n)}><Icone nome="olho" /></button>
            </li>
          ))}
        </ul>
      </section>
      {vendo && (
        <Janela titulo="Nota fiscal" caminho={<b>NF {vendo.numero} · {vendo.modelo}</b>} fechar={() => setVendo(null)} className="lt-janela-comp">
          <div className="registro-corpo lt-comp-ver">
            {exemplo && <p className="hint">Nota fictícia (dados de teste): sem o XML nem o PDF de verdade.</p>}
            <dl>
              <dt>Número</dt><dd className="num">{vendo.numero}</dd>
              <dt>Modelo</dt><dd>{vendo.modelo}</dd>
              <dt>Entrada ou saída</dt><dd>{saida(vendo) ? 'Saída (' + vendo.tipo.toLowerCase() + ')' : 'Entrada (' + vendo.tipo.toLowerCase() + ')'}</dd>
              <dt>{saida(vendo) ? 'Destinatário' : 'Emitente'}</dt><dd>{vendo.empresa}</dd>
              <dt>CNPJ</dt><dd className="num">{vm.mascaraDocumento(vendo.cnpj)}</dd>
              <dt>Emissão</dt><dd className="num">{vm.dataBR(vendo.emissao)}</dd>
              <dt>Total</dt><dd className="num">R$ {vm.valor(vendo.total)}</dd>
              {/* as retenções da NFS-e (17/12/2026, como o Mister): o banco paga o líquido */}
              {vendo.retencoes?.map(r => <Fragment key={r.imposto}><dt>{r.imposto} retido</dt><dd className="num">R$ {vm.valor(r.valor)}</dd></Fragment>)}
              {!!vendo.retencoes?.length && <><dt>Líquido</dt><dd className="num">R$ {vm.valor(vendo.total - vendo.retencoes.reduce((t, r) => t + r.valor, 0))}</dd></>}
              {vendo.chave && <><dt>Chave</dt><dd className="num lt-nota-chave">{vendo.chave}</dd></>}
            </dl>
            <table className="table-compact lt-nota-parcelas">
              <thead><tr><th>Parcela</th><th>Vencimento</th><th className="num">Valor</th><th>No extrato</th></tr></thead>
              <tbody>{vendo.parcelas.map(p => <tr key={p.n}><td className="num">{p.n}/{vendo.parcelas.length}</td><td className="num">{vm.dataBR(p.vencimento)}</td><td className="num">{vm.valor(p.valor)}</td><td>{pagoEm(vendo, p) || '—'}</td></tr>)}</tbody>
            </table>
          </div>
        </Janela>
      )}
    </div>
  );
}

