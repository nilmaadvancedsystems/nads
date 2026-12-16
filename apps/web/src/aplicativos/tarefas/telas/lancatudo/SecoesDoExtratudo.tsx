// As seções do Extratudo numa barra lateral, como o menu do Mister Contador (16/12/2026: "não tem side bar, não tem nada";
// "não tem a parte de extrato, comprovante e afins"): o Registro contábil, o Painel do mês, o Extrato, os Comprovantes, o
// Plano de contas, as Regras e as Contas bancárias (o Painel saiu, 16/12/2026: "painel é inútil, remove"), cada uma uma página aqui dentro (antes eram janelas atrás de botões).
// As Notas fiscais e os Cartões ainda não têm tela no Extratudo: aparecem e dizem onde estão hoje.
import { LogoInfinitus } from './LogoInfinitus';
import { Janela } from './Janelas';
import { LogoDaConta, SeloDaBandeira } from './LogoDaConta';
import { Icone, LOGOS_BANDEIRAS, LogoBanco, MenuSuspenso, Segmentado, Vazio, type NomeIcone } from '@nads/ui';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { notaDoXml, notasImportadas } from './notasDoXml';
import type { useRegistroDoLancatudo } from './useRegistroDoLancatudo';

type Vm = ReturnType<typeof useRegistroDoLancatudo>;

export type SecaoDoExtratudo = 'registro' | 'extrato' | 'comprovantes' | 'notas' | 'cartoes' | 'plano' | 'regras' | 'contas';

const GRUPOS: { titulo: string; itens: { id: SecaoDoExtratudo; rotulo: string; icone: NomeIcone }[] }[] = [
  { titulo: 'Mês', itens: [{ id: 'registro', rotulo: 'Registro contábil', icone: 'checklist' }] },
  { titulo: 'Entradas', itens: [
    { id: 'extrato', rotulo: 'Extrato bancário', icone: 'landmark' }, { id: 'comprovantes', rotulo: 'Comprovantes', icone: 'clipe' },
    { id: 'notas', rotulo: 'Notas fiscais', icone: 'recibo' }, { id: 'cartoes', rotulo: 'Cartões', icone: 'cartao' },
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
      {/* o nome e a logo do módulo no alto (16/12/2026: "o nome do módulo vai ser Infinitus") */}
      <LogoInfinitus className="lt-lateral-logo" />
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
  // os grupos (sintéticas) recolhem as contas de baixo (16/12/2026: "tem que ter como recolher uma conta"): pela classificação,
  // a que começa com a do grupo é dele; na busca, tudo aberto
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set());
  const debaixo = (filho: string, pai: string) => filho.length > pai.length && filho.startsWith(pai);
  const linhas = useMemo(() => (q ? vm.linhasDoPlano.filter(l => (l.codigo + ' ' + l.classificacao + ' ' + l.nome).toLowerCase().includes(q))
    : vm.linhasDoPlano.filter(l => ![...recolhidos].some(c => debaixo(l.classificacao, c)))), [vm.linhasDoPlano, q, recolhidos]);
  const temFilhos = (c: string) => vm.linhasDoPlano.some(l => debaixo(l.classificacao, c));
  const alternar = (c: string) => setRecolhidos(r => { const n = new Set(r); if (n.has(c)) n.delete(c); else n.add(c); return n; });
  const grupos = vm.linhasDoPlano.filter(l => l.sintetica && temFilhos(l.classificacao)).map(l => l.classificacao);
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
          <Icone nome={recolhidos.size ? 'caretDown' : 'chevronRight'} />{recolhidos.size ? 'Abrir tudo' : 'Recolher tudo'}</button>}
      </div>
      <div className="table-wrap" style={{ maxHeight: 'none' }}>
        <table className="table-compact">
          <thead><tr><th style={{ width: 90 }}>Conta</th><th style={{ width: 160 }}>Classificação</th><th style={{ width: 60 }}>Tipo</th><th>Descrição</th></tr></thead>
          <tbody>
            {linhas.slice(0, 400).map(l => (
              <tr key={l.codigo + l.classificacao} className={l.sintetica ? 'lt-plano-sintetica' + (!q && temFilhos(l.classificacao) ? ' lt-plano-grupo' : '') : undefined}
                onClick={l.sintetica && !q && temFilhos(l.classificacao) ? () => alternar(l.classificacao) : undefined}
                title={l.sintetica && !q && temFilhos(l.classificacao) ? (recolhidos.has(l.classificacao) ? 'Abrir o grupo' : 'Recolher o grupo') : undefined}>
                <td className="num">{l.codigo}</td>
                <td className="num">{l.classificacao}</td>
                <td>{l.sintetica ? 'S' : 'A'}</td>
                <td className="lt-plano-nome-pagina">
                  {l.sintetica && !q && temFilhos(l.classificacao) ? <Icone nome={recolhidos.has(l.classificacao) ? 'chevronRight' : 'caretDown'} className="lt-plano-seta" /> : <LogoDaConta nome={l.sintetica ? "" : l.nome} vaga />}{l.nome}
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
              <dt>Código contábil</dt><dd className="num">{atual ? (vm.contaDoBanco || <span className="lt-problema">falta</span>) : 'abra para ver'}</dd>
              {atual && vm.contaDoBanco && <><dt>Nome no plano</dt><dd>{vm.nomeDaConta(vm.contaDoBanco) || 'fora do plano'}</dd></>}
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


/**
 * O extrato do mês no jeito limpo (16/12/2026, a imagem dos "Lançamentos do mês"): o resumo da conta (o logo, o que entrou e o
 * que saiu) e os lançamentos numa lista simples — o dia, o histórico do banco, o logo e o valor com + ou −, em verde ou vermelho —,
 * com Todos/Entradas/Saídas e o Mostrar mais. A importação e a conferência com o razão ficam atrás do Importar e conferir.
 */
export function ExtratoLimpo({ vm, importar, marcada }: { vm: Vm; importar: ReactNode; /** a linha que veio marcada (dos comprovantes) */ marcada?: string | null }) {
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
  const qNum = q.replace(/[^\d]/g, '');
  const linhas = vm.linhas.filter(l => (filtro === 'todos' ? true : filtro === 'entradas' ? l.valor > 0 : l.valor < 0))
    .filter(l => !q || l.historicoDoBanco.toLowerCase().includes(q) || (!!qNum && String(Math.abs(l.valor)).includes(qNum)));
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
export interface NotaDeTeste { numero: string; tipo: 'Venda' | 'Compra' | 'Serviço tomado'; modelo: 'NF-e 55' | 'NFC-e 65' | 'NFS-e'; empresa: string; cnpj: string; emissao: string; total: number; parcelas: ParcelaDeTeste[] }

/** o dia somado a n meses ('aaaa-mm-dd') */
const maisMeses = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

/**
 * As notas fiscais de teste do mês, sempre as mesmas para o mesmo extrato (a tela das Notas e o "Associar nota" da janela do
 * lançamento usam a mesma lista): uma nota por linha do extrato (menos tarifas, rendimentos e folha) e uma solta, sem pagamento.
 */
export function notasDeTeste(vm: Vm): NotaDeTeste[] {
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
  // sozinhas (16/12/2026: "era para puxar sozinho"): as de teste do extrato e as importadas do XML, sem botão de gerar
  useSyncExternalStore(notasImportadas.assinar, notasImportadas.versao);
  const notas = [...notasImportadas.de(vm.empresa.codigo, vm.competencia), ...notasDeTeste(vm)];
  const inputXml = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState('');
  const importarXml = async (fs: readonly File[]) => {
    const lidas: NotaDeTeste[] = []; let erros = 0;
    for (const f of fs) {
      try { const n = notaDoXml(await f.text(), vm.empresa.nome); if (n) lidas.push(n); else erros++; } catch { erros++; }
    }
    const entraram = notasImportadas.juntar(vm.empresa.codigo, vm.competencia, lidas);
    setAviso(entraram + (entraram === 1 ? ' nota importada' : ' notas importadas') + (lidas.length - entraram ? ' · ' + (lidas.length - entraram) + ' já estava' + (lidas.length - entraram === 1 ? '' : 'm') + ' aqui' : '') + (erros ? ' · ' + erros + ' arquivo' + (erros === 1 ? '' : 's') + ' sem nota' : ''));
  };
  // ver em parcelas ou em notas inteiras (16/12/2026: "coloca a opção para ver em parcelas ou integral")
  const [jeito, setJeito] = useState<'parcelas' | 'integral'>('parcelas');
  // ver a NF (16/12/2026: "opção de ver a NF também"): as fictícias não têm XML; a janela mostra os dados e as parcelas
  const [vendo, setVendo] = useState<NotaDeTeste | null>(null);
  // as parcelas que vencem no mês, ou as notas inteiras
  const parcelasDoMes = notas.flatMap(n => n.parcelas.filter(p => p.vencimento.startsWith(vm.competencia)).map(p => ({ nota: n, p })));
  const linhas = jeito === 'parcelas' ? parcelasDoMes : notas.map(n => ({ nota: n, p: null as ParcelaDeTeste | null }));
  return (
    <div className="lt-pagina">
      <section className="card lt-extrato-limpo">
        {/* só o cabeçalho e a lista (16/12/2026: "remove parcelas do mês, casadas com o extrato, sem pagamento e afins") */}
        <div className="lt-ext-topo">
          <h3>Notas fiscais · {vm.rotuloDoMes}</h3>
          <span className="hint">as de teste vêm do extrato; as do XML, do Importar</span>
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
            <li key={n.numero + '|' + (p?.n ?? 0)}>
              <span className="lt-ext-dia num">{vm.dataBR(p ? p.vencimento : n.emissao)}</span>
              <span className="lt-nota-quem">
                <span className="lt-ext-hist">{n.empresa}</span>
                <small>NF {n.numero}{p ? ' · parcela ' + p.n + '/' + n.parcelas.length : ''} · {vm.mascaraDocumento(n.cnpj)}</small>
              </span>
              {/* entrada (compra, serviço tomado) ou saída (venda), e o modelo (16/12/2026) */}
              <span className={'lt-nota-es ' + (n.tipo === 'Venda' ? 'saida' : 'entrada')}>{n.tipo === 'Venda' ? 'Saída' : 'Entrada'}</span>
              <span className="lt-nota-modelo">{n.modelo}</span>
              <b className="num lt-ext-valor">R$ {vm.valor(p ? p.valor : n.total)}</b>
              {p
                ? (p.casa ? <span className="lt-status lt-status-conciliada">pago em {p.casa}</span> : <span className="lt-status lt-status-pendente">sem pagamento</span>)
                : <span className="lt-nota-modelo">{n.parcelas.length === 1 ? 'à vista (1/1)' : n.parcelas.length + ' parcelas'}</span>}
              <button type="button" className="icon-btn icon-btn-sm" title="Ver a NF" aria-label={'Ver a NF ' + n.numero} onClick={() => setVendo(n)}><Icone nome="olho" /></button>
            </li>
          ))}
        </ul>
      </section>
      {vendo && (
        <Janela titulo="Nota fiscal" caminho={<b>NF {vendo.numero} · {vendo.modelo}</b>} fechar={() => setVendo(null)} className="lt-janela-comp">
          <div className="registro-corpo lt-comp-ver">
            <p className="hint">Nota fictícia (dados de teste): sem o XML nem o PDF de verdade.</p>
            <dl>
              <dt>Número</dt><dd className="num">{vendo.numero}</dd>
              <dt>Modelo</dt><dd>{vendo.modelo}</dd>
              <dt>Entrada ou saída</dt><dd>{vendo.tipo === 'Venda' ? 'Saída (venda)' : 'Entrada (' + vendo.tipo.toLowerCase() + ')'}</dd>
              <dt>{vendo.tipo === 'Venda' ? 'Destinatário' : 'Emitente'}</dt><dd>{vendo.empresa}</dd>
              <dt>CNPJ</dt><dd className="num">{vm.mascaraDocumento(vendo.cnpj)}</dd>
              <dt>Emissão</dt><dd className="num">{vm.dataBR(vendo.emissao)}</dd>
              <dt>Total</dt><dd className="num">R$ {vm.valor(vendo.total)}</dd>
            </dl>
            <table className="table-compact lt-nota-parcelas">
              <thead><tr><th>Parcela</th><th>Vencimento</th><th className="num">Valor</th><th>No extrato</th></tr></thead>
              <tbody>{vendo.parcelas.map(p => <tr key={p.n}><td className="num">{p.n}/{vendo.parcelas.length}</td><td className="num">{vm.dataBR(p.vencimento)}</td><td className="num">{vm.valor(p.valor)}</td><td>{p.casa ? 'pago em ' + p.casa : '—'}</td></tr>)}</tbody>
            </table>
          </div>
        </Janela>
      )}
    </div>
  );
}

/** Os cartões de teste: o mês de uma operadora, como o relatório do Mister (vendas, tarifas, taxa efetiva, por bandeira). */
export function CartoesDeTeste({ vm }: { vm: Vm }) {
  const [ver, setVer] = useState(false);
  if (!ver) return <Vazio icone="cartao" titulo="Cartões do mês" texto="Ainda sem recebíveis de cartão no Extratudo. Para testar, gere um mês fictício da Cielo: as vendas por bandeira, as tarifas e a taxa efetiva."><button type="button" className="btn btn-primary" onClick={() => setVer(true)}><Icone nome="zap" />Gerar cartões de teste</button></Vazio>;
  const linhas = [
    ['Visa', 'Débito', 307, 2207601, 18987], ['Elo', 'Débito', 244, 1520992, 13085], ['Visa', 'Crédito', 97, 654889, 10214],
    ['Pix', 'Venda Pix', 705, 4062353, 17561], ['Mastercard', 'Débito', 276, 1619663, 13930], ['Elo', 'Crédito', 42, 237881, 8803],
  ] as const;
  const vendas = linhas.reduce((s, l) => s + l[3], 0), tarifas = linhas.reduce((s, l) => s + l[4], 0), aluguel = 6000;
  const pct = (a: number, b: number) => (b ? ((a / b) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + '%' : '—');
  return (
    <div className="lt-pagina">
      <section className="card lt-extrato-limpo">
        <div className="lt-ext-conta">
          <span className="lt-operadora" role="img" aria-label="Cielo" dangerouslySetInnerHTML={{ __html: LOGOS_BANDEIRAS.cielo }} /><span className="hint">{vm.rotuloDoMes} · fictício, só nesta tela</span>
          <span className="tarefas-barra-espaco" />
          <span className="lt-ext-num"><small>Vendas</small><b className="num lt-entrada">R$ {vm.valor(vendas)}</b></span>
          <span className="lt-ext-num"><small>Tarifas · {pct(tarifas, vendas)}</small><b className="num">R$ {vm.valor(tarifas)}</b></span>
          <span className="lt-ext-num"><small>Aluguel</small><b className="num">R$ {vm.valor(aluguel)}</b></span>
          <span className="lt-ext-num"><small>Taxa geral</small><b className="num">{pct(tarifas + aluguel, vendas)}</b></span>
        </div>
        <ul className="lt-ext-lista lt-cartoes-lista">
          {linhas.map(l => (
            <li key={l[0] + l[1]}>
              <span className="lt-cartao-quem">
                <SeloDaBandeira nome={l[0]} />
                <span className="lt-nota-quem"><span className="lt-ext-hist">{l[0]}</span><small>{l[1]} · {l[2]} vendas</small></span>
              </span>
              {/* o meio da linha aproveitado (16/12/2026: "consegue aproveitar mais a tela"): a fatia da bandeira no total vendido */}
              <span className="lt-cartao-fatia" title={pct(l[3], vendas) + ' do vendido no mês'}>
                <span className="lt-cartao-barra"><i style={{ width: (l[3] / Math.max(...linhas.map(x => x[3]))) * 100 + '%' }} /></span>
                <span className="num">{pct(l[3], vendas)}</span>
              </span>
              <span className="num lt-cartao-col"><small>Tarifa</small>{vm.valor(l[4])}</span>
              <span className="num lt-cartao-col"><small>Taxa</small><b>{pct(l[4], l[3])}</b></span>
              <b className="num lt-ext-valor">R$ {vm.valor(l[3])}</b>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
