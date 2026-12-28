// O "Conferir papéis" do LCDPR (09/12/2026): o PDF digitalizado das notas, boletos e recibos do produtor confrontado com
// as notas do SIEG. À esquerda, os documentos achados no papel, pelo que falta fazer; no meio, as páginas do escolhido (a
// nota e o boleto dela: o "PG Sicoob 05/10" escrito à mão está num ou no outro); à direita, o banco e o dia para marcar
// (o mesmo formulário do "Bipar notas"), ou o "Lançar à mão" do que só está no papel. O banco e o dia escritos à mão vêm
// do Claude do PC do escritório (10/12/2026) e já preenchem o formulário.
import { lcdpr } from '@nads/core';
import { BotaoFechar, CampoArquivos, Icone, useJanela, useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { BancoEDia } from './BancoEDia';
import { NotaParaPagar } from './BiparNotas';
import { JanelaDoLancamento } from './JanelaDoLancamento';
import { ACEITA_PAPEIS, useConferirPapeis, type VmDosPapeis } from './useConferirPapeis';
import { hojeIso } from './useFolhaDoLcdpr';

/** A página que o OCR não reconheceu: o número (ou a chave) digitado acha a nota do SIEG, como no "Bipar notas". */
function AcharPeloNumero({ vm }: { vm: VmDosPapeis }) {
  const b = vm.bipar;
  return (
    <>
      <form className="lcdpr-bipar-numero" onSubmit={e => { e.preventDefault(); b.procurarDigitado(); }}>
        <input type="text" inputMode="numeric" autoComplete="off" aria-label="Número da nota" placeholder="Número da nota que está na folha" value={b.digitado} onChange={e => b.setDigitado(e.target.value)} />
        <button type="submit" className="btn btn-outline" disabled={!b.digitado.trim()}>Achar</button>
      </form>
      {b.naoAchou && <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{b.naoAchou}</p>}
      {b.procurando && <p className="hint" role="status">Procurando a nota…</p>}
      {b.escolher.length > 0 && (
        <div className="lcdpr-bipar-lista">
          <span className="lcdpr-rotulo">Mais de uma nota com esse número. Qual é?</span>
          {b.escolher.map(l => (
            <button key={l.id} type="button" className="popover-item" onClick={() => b.abrir(l.id)}>
              <span className="lcdpr-fornecedor"><span className="lcdpr-corta">{l.fornecedor}</span><span className="lcdpr-itens">Nota {l.documento} · {l.daNota}</span></span>
              <span className="num">{l.valor}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** O que o Claude do PC leu escrito à mão na página (ou que ainda está lendo). */
function LinhaAMao({ vm, d }: { vm: VmDosPapeis; d: NonNullable<VmDosPapeis['escolhido']> }) {
  const m = d.aMao;
  if (m.anotacao) {
    const nome = vm.bipar.contas.find((c: { codigo: string; nome: string }) => c.codigo === m.conta)?.nome;
    // na conta de consumo o dia é o do mês de referência (o dono, 09/12/2026): do escrito, só o banco
    const marcou = [nome, d.ehConta ? '' : m.data && lcdpr.dataBr(m.data)].filter(Boolean).join(' e ');
    return (
      <p className="registro-dica lcdpr-papeis-amao" role="status">
        <Icone nome="lapis" />
        <span>
          <span>Escrito à mão: <b>{m.anotacao.texto || [m.anotacao.banco, m.anotacao.dia].filter(Boolean).join(' ')}</b></span>
          {!m.anotacao.certa && <span className="hint">O Claude não tem certeza desta leitura: olhe no papel e marque.</span>}
          {m.anotacao.certa && !d.ehConta && m.anotacao.dia && !m.data && <span className="hint">O dia "{m.anotacao.dia}" não é uma data que já passou: olhe no papel.</span>}
          {m.antesDaNota && !d.ehConta && <span className="hint">O dia escrito é antes da emissão da nota: confira.</span>}
          {m.anotacao.certa && !d.ehConta && m.anotacao.banco && !m.anotacao.dia && <span className="hint">O papel não diz o dia: confira.</span>}
          {m.anotacao.certa && m.anotacao.banco && !m.conta && <span className="hint">"{m.anotacao.banco}" não bate com uma conta só: escolha o banco.</span>}
          {marcou && <span className="hint">{d.situacao === 'soNoPapel' && !d.ehConta ? 'Vai no lançamento: ' : 'Já marquei '}{marcou}.</span>}
        </span>
      </p>
    );
  }
  if (m.lendo) return <p className="hint lcdpr-papeis-amao" role="status">Lendo o banco e o dia escritos à mão…</p>;
  if (m.erro) return <p className="hint lcdpr-papeis-amao">Não li o que está escrito à mão: {m.erro}</p>;
  return <p className="hint lcdpr-papeis-amao">Nada escrito à mão nesta página: confira o banco e o dia.</p>;
}

/** A conta de consumo (a luz da Cemig): o banco anotado nela e o dia (o último do mês de referência), e Lançar. */
function LancarConta({ vm, d }: { vm: VmDosPapeis; d: NonNullable<VmDosPapeis['escolhido']> }) {
  // o banco escrito na conta (o Claude do PC); o dia é sempre o último do mês de referência (o dono, 09/12/2026)
  const [conta, setConta] = useState(d.aMao.conta);
  const [texto, setTexto] = useState(lcdpr.dataBr(d.diaDaConta));
  const [erro, setErro] = useState('');
  useEffect(() => { if (d.aMao.conta) setConta(c => c || d.aMao.conta); }, [d.aMao.conta]);
  const data = lcdpr.dataDaCelula(texto);
  const p = { conta, setConta, texto, setTexto, dica: data ? 'Lança em ' + lcdpr.dataBr(data) + (d.referencia ? ' (referente a ' + d.referencia + ')' : '') : 'A data inteira: 31/10/2026.', atencao: !data };
  return (
    <form className="lcdpr-bipar-nota" onSubmit={e => { e.preventDefault(); if (data && conta) setErro(vm.lancarConta(conta, data)); }}>
      <LinhaAMao vm={vm} d={d} />
      <BancoEDia contas={vm.bipar.contas} p={p} />
      {erro && <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{erro}</p>}
      <div className="lcdpr-bipar-acoes">
        <button type="submit" className="btn btn-primary" disabled={!data || !conta}><Icone nome="check" />Lançar</button>
        <button type="button" className="btn btn-outline" onClick={vm.lancarAMao}>Abrir o lançamento</button>
      </div>
    </form>
  );
}

/**
 * A nota paga em parcelas: uma linha por boleto (o valor, o dia, que já vem com o vencimento, e o banco), e Gravar. O
 * banco escolhido na primeira vai para as que ainda estão sem.
 */
function ParcelasParaPagar({ vm, d, umaSo }: { vm: VmDosPapeis; d: NonNullable<VmDosPapeis['escolhido']>; umaSo: () => void }) {
  // o dia e o banco de cada boleto: o escrito à mão nele (o Claude do PC); sem, o vencimento
  const [linhas, setLinhas] = useState(() => d.parcelas.map(p => ({ valor: p.valor > 0 ? p.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '', dia: lcdpr.dataBr(p.aMao.data || p.vencimento), conta: p.aMao.conta, mexeu: false })));
  const [erro, setErro] = useState('');
  const { modal } = useRetorno();
  const mudar = (i: number, campo: 'valor' | 'dia' | 'conta', v: string) => setLinhas(x => x.map((l, j) => (j === i ? { ...l, [campo]: v, mexeu: true } : campo === 'conta' && !l.conta ? { ...l, conta: v } : l)));
  // o escrito à mão chega uns segundos depois: preenche as linhas que a pessoa ainda não mexeu
  const chegou = d.parcelas.map(p => p.aMao.conta + '|' + p.aMao.data).join(',');
  useEffect(() => {
    setLinhas(x => x.map((l, i) => {
      const a = d.parcelas[i]?.aMao;
      if (!a || l.mexeu) return l;
      return { ...l, dia: a.data ? lcdpr.dataBr(a.data) : l.dia, conta: a.conta || l.conta };
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chegou]);
  const lidas = linhas.map(l => ({ valor: lcdpr.valorDigitado(l.valor), data: lcdpr.dataDaCelula(l.dia), conta: l.conta }));
  const soma = lidas.reduce((t, l) => t + l.valor, 0);
  // o vencimento que ainda não chegou vem preenchido, mas não grava como pago (28/12/2026)
  const hoje = hojeIso();
  const noFuturo = lidas.some(l => l.data > hoje);
  const pronto = !noFuturo && lidas.every(l => l.valor > 0 && l.data && l.conta);
  const total = d.lancamento?.valor || 0;
  const passou = !!total && soma - total > 0.005;
  // juros podem passar do valor da nota: pergunta, não trava (28/12/2026)
  const salvar = async () => {
    if (!pronto) return;
    if (passou && !(await modal<boolean>({
      icone: 'alert', titulo: 'As parcelas passam do valor da nota', texto: 'A soma é ' + soma.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) + ' e a nota é de ' + total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) + '. Confira se os boletos são todos desta nota.',
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Salvar assim mesmo', valor: true, variante: 'btn-primary' }],
    }))) return;
    setErro(vm.gravarParcelas(lidas));
  };
  return (
    <form className="lcdpr-bipar-nota" onSubmit={e => { e.preventDefault(); void salvar(); }}>
      <div className="lcdpr-bipar-quem">
        <b>{d.nome}</b>
        <span className="lcdpr-bipar-valor num">{d.valor}</span>
        <span className="hint">Paga em {linhas.length} boletos: cada um entra no dia em que foi pago. Olhe o "PG" de cada boleto ao lado.</span>
      </div>
      <LinhaAMao vm={vm} d={d} />
      {linhas.map((l, i) => (
        <fieldset key={i} className="lcdpr-parcela">
          <legend>Parcela {i + 1} de {linhas.length}</legend>
          <div className="lcdpr-parcela-campos">
            <input type="text" inputMode="decimal" aria-label={'Valor da parcela ' + (i + 1)} value={l.valor} onChange={e => mudar(i, 'valor', e.target.value)} />
            <input type="text" inputMode="numeric" aria-label={'Dia do pagamento da parcela ' + (i + 1)} placeholder="dd/mm/aaaa" value={l.dia} onChange={e => mudar(i, 'dia', e.target.value)} />
            <select className="select-compact" aria-label={'Banco da parcela ' + (i + 1)} value={l.conta} onChange={e => mudar(i, 'conta', e.target.value)}>
              <option value="">Banco…</option>
              {vm.bipar.contas.map(c => <option key={c.codigo} value={c.codigo}>{c.nome}</option>)}
            </select>
          </div>
        </fieldset>
      ))}
      <p className={'hint' + (total && Math.abs(soma - total) > 0.005 ? ' lcdpr-bipar-atencao' : '')} role="status">
        Soma das parcelas: {soma.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}{total ? ' · nota: ' + total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : ''}
      </p>
      {noFuturo && <p className="hint lcdpr-bipar-atencao">Há um dia que ainda não chegou: grave depois de pagar.</p>}
      {erro && <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{erro}</p>}
      <div className="lcdpr-bipar-acoes">
        <button type="submit" className="btn btn-primary" disabled={!pronto}><Icone nome="check" />Salvar as parcelas</button>
        <button type="button" className="btn btn-outline" onClick={umaSo}>Pagou de uma vez</button>
      </div>
    </form>
  );
}

function Acao({ vm }: { vm: VmDosPapeis }) {
  /** a nota com vários boletos que foi paga de uma vez (o id dela): mostra o pagamento único */
  const [umaSo, setUmaSo] = useState<string | null>(null);
  const d = vm.escolhido;
  if (!d) return <p className="hint">Escolha um documento na lista.</p>;
  const nota = vm.bipar.nota;
  const cabeca = (
    <div className="lcdpr-bipar-quem">
      <span className="badge">{d.rotulo}</span>
      <b>{d.nome}</b>
      {d.valor && <span className="lcdpr-bipar-valor num">{d.valor}</span>}
      <span className="hint">{d.tipo}{d.numero ? ' ' + d.numero : ''}{d.data ? ' de ' + d.data : ''}{d.temBoleto ? ' · com o boleto' : ''}</span>
    </div>
  );
  if (nota && d.parcelas.length >= 2 && umaSo !== d.id && !nota.pago) return <ParcelasParaPagar key={d.id} vm={vm} d={d} umaSo={() => setUmaSo(d.id)} />;
  if (nota) return (
    <NotaParaPagar key={nota.id} vm={vm.bipar} nota={nota} diaSugerido={d.vencimento} aMao={d.aMao}>
      <LinhaAMao vm={vm} d={d} />
    </NotaParaPagar>
  );
  if (d.situacao === 'bate') return (
    <div className="lcdpr-bipar-nota">
      {cabeca}
      <p className="hint">{vm.bipar.status || (vm.carregando ? 'Carregando os meses…' : 'Pulou esta nota.')}</p>
      <div className="lcdpr-bipar-acoes">
        <button type="button" className="btn btn-primary" onClick={() => vm.escolher(d.id)}>Marcar o pagamento</button>
        <button type="button" className="btn btn-outline" onClick={vm.proxima}>Próximo</button>
      </div>
    </div>
  );
  if (d.situacao === 'marcada') return (
    <div className="lcdpr-bipar-nota">
      {cabeca}
      {d.lancamento && <p className="registro-dica"><Icone nome="check" />{d.lancamento.origem === 'Manual' ? 'Lançado à mão' : 'Pago'} em {d.pago}.</p>}
      <div className="lcdpr-bipar-acoes">
        {d.lancamento?.origem !== 'Manual' && <button type="button" className="btn btn-outline" onClick={vm.corrigir}>Corrigir o pagamento</button>}
        <button type="button" className="btn btn-primary" onClick={vm.proxima}>Próximo</button>
      </div>
    </div>
  );
  return (
    <div className="lcdpr-bipar-nota">
      {cabeca}
      {d.situacao === 'foraDoSieg' && (d.mesDaNota
        ? <p className="registro-dica"><Icone nome="alert" />A nota é de {d.mesDaNota}, que ainda não foi puxado do SIEG. Feche, abra {d.mesDaNota} no botão Meses, toque em Puxar do SIEG e leia o PDF de novo.</p>
        : <p className="registro-dica"><Icone nome="alert" />O nads não achou esta nota nos meses puxados do SIEG. Confira o mês dela no papel, puxe o mês do SIEG e leia o PDF de novo, ou digite o número abaixo.</p>)}
      {d.situacao === 'foraDoSieg' && !d.mesDaNota && <AcharPeloNumero vm={vm} />}
      {d.situacao === 'soNoPapel' && d.ehConta && <LancarConta key={d.id} vm={vm} d={d} />}
      {d.situacao === 'soNoPapel' && !d.ehConta && <LinhaAMao vm={vm} d={d} />}
      {d.situacao === 'soNoPapel' && !d.ehConta && <p className="hint">Não está no SIEG (o SIEG traz NF-e e CT-e). Confira o valor, o dia e o banco escritos no papel e lance à mão.</p>}
      {d.situacao === 'semLeitura' && <p className="hint">O nads não reconheceu esta página. Se for uma nota, digite o número dela; se saiu em branco, passe a folha de novo pelo vidro da impressora.</p>}
      {d.situacao !== 'foraDoSieg' && !d.ehConta && <AcharPeloNumero vm={vm} />}
      <div className="lcdpr-bipar-acoes">
        {d.situacao !== 'semLeitura' && !d.ehConta && <button type="button" className="btn btn-primary" onClick={vm.lancarAMao}><Icone nome="plus" />Lançar à mão</button>}
        <button type="button" className="btn btn-outline" onClick={vm.proxima}>Próximo</button>
      </div>
      {vm.foraDaLista
        ? <button type="button" className="btn btn-ghost" onClick={() => vm.voltarParaALista(d.id)}>Pôr de volta na lista</button>
        : <button type="button" className="btn btn-ghost" onClick={vm.naoEDoLcdpr} title="O aluguel, a conta de casa: sai da lista (só nesta janela)"><Icone nome="x" />Não é do LCDPR</button>}
    </div>
  );
}

export function ConferirPapeis({ fechar }: { fechar: () => void }) {
  const vm = useConferirPapeis();
  const janela = useRef<HTMLDivElement>(null);
  const { modal } = useRetorno();
  // fechar joga fora a leitura do PDF (minutos): com página lida ainda por marcar, ou lendo, pergunta antes
  const pedirParaFechar = async () => {
    const perde = !!vm.lendo || vm.naEspera > 0 || vm.lendoNoClaude > 0 || (vm.temPaginas && vm.grupos.some(g => g.situacao !== 'marcada'));
    if (perde) {
      const ok = await modal<boolean>({
        icone: 'alert', titulo: 'Fechar o Conferir papéis?', texto: 'As páginas já lidas se perdem: para continuar depois, será preciso ler o PDF de novo. Os pagamentos já marcados ficam salvos.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Fechar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return;
    }
    fechar();
  };
  useJanela(janela, vm.manual ? () => undefined : () => void pedirParaFechar());
  const d = vm.escolhido;
  return (
    <div className="modal-overlay">
      {vm.manual && <JanelaDoLancamento id="novo" inicial={vm.manual} fechar={vm.fecharManual} />}
      <div ref={janela} className="modal registro-novo lcdpr-papeis" role="dialog" aria-modal="true" aria-label="Conferir papéis">
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="fileSearch" />LCDPR<Icone nome="chevronRight" /><b>Conferir papéis</b></span>
          {vm.temPaginas && <span className="hint lcdpr-papeis-resumo">{vm.resumo.paginas} páginas · {vm.resumo.documentos} documentos · faltam {vm.resumo.faltam} para marcar</span>}
          <BotaoFechar onClick={() => void pedirParaFechar()} />
        </header>
        {vm.erro && <p className="registro-dica registro-dica-erro lcdpr-papeis-aviso" role="alert"><Icone nome="alert" />{vm.erro}</p>}
        {!vm.temPaginas ? (
          <div className="registro-corpo">
            <div className="gh-blank">
              <Icone nome="fileUp" />
              <h4>O PDF digitalizado dos papéis</h4>
              <p>As notas, os boletos e os recibos que o produtor enviou, com o dia e o banco escritos à mão. O nads lê cada página aqui no computador e confronta com as notas do SIEG dos meses do LCDPR; quem lê de verdade, o impresso e o escrito à mão, é o Claude do PC do escritório (a imagem da página vai para ele).</p>
              <p className="cad-botoes">
                <CampoArquivos id="lcdpr-papeis" aceitar={ACEITA_PAPEIS} desabilitado={!!vm.lendo} onEscolher={fs => void vm.ler(fs)} rotulo={vm.lendo?.texto || 'Escolher o PDF (ou as fotos)'} />
              </p>
            </div>
          </div>
        ) : (
          <div className="lcdpr-papeis-corpo">
            <nav className="lcdpr-papeis-lista" aria-label="Documentos do papel">
              {vm.lendo ? <p className="hint" role="status">{vm.lendo.texto}</p> : (
                <CampoArquivos id="lcdpr-papeis-mais" aceitar={ACEITA_PAPEIS} compacto onEscolher={fs => void vm.ler(fs)} rotulo="Ler mais um PDF" />
              )}
              {vm.naEspera > 0 && <p className="hint" role="status"><span className="btn-spinner" aria-hidden="true" /> Lendo {vm.naEspera === 1 ? '1 página' : vm.naEspera + ' páginas'}: cada uma entra aqui embaixo quando fica pronta.</p>}
              {vm.lendoNoClaude > 0 && vm.naEspera === 0 && <p className="hint" role="status">O Claude está lendo {vm.lendoNoClaude === 1 ? '1 página' : vm.lendoNoClaude + ' páginas'}. O nome, o valor e o banco ainda podem mudar.</p>}
              {vm.avisoAMao && (
                <p className="registro-dica registro-dica-erro" role="alert">
                  <Icone nome="alert" />{vm.avisoAMao} <button type="button" className="btn btn-ghost" onClick={vm.tentarAMaoDeNovo}>Tentar de novo</button>
                </p>
              )}
              {vm.mesesParaPuxar.length > 0 && <p className="registro-dica"><Icone nome="alert" />Puxe do SIEG: {vm.mesesParaPuxar.join(', ')}.</p>}
              {vm.grupos.map(g => (
                <div key={g.situacao} className="lcdpr-bipar-lista">
                  <span className="lcdpr-rotulo">{g.titulo} · {g.itens.length}</span>
                  {g.itens.map(i => (
                    <button key={i.id} type="button" className={'popover-item' + (d?.id === i.id ? ' ativo' : '')} aria-current={d?.id === i.id ? 'true' : undefined} onClick={() => vm.escolher(i.id)}>
                      <span className="lcdpr-fornecedor">
                        <span className="lcdpr-corta">{i.nome}</span>
                        <span className="lcdpr-itens">{i.tipo}{i.numero ? ' ' + i.numero : ''}{i.pago ? ' · pago ' + i.pago : i.data ? ' · ' + i.data : ''} · pág. {i.paginas}</span>
                      </span>
                      <span className="num">{i.valor}</span>
                    </button>
                  ))}
                </div>
              ))}
              {vm.deFora.length > 0 && (
                <div className="lcdpr-bipar-lista">
                  <span className="lcdpr-rotulo">Não são do LCDPR · {vm.deFora.length}</span>
                  {vm.deFora.map(i => (
                    <button key={i.id} type="button" className={'popover-item' + (d?.id === i.id ? ' ativo' : '')} onClick={() => vm.escolher(i.id)}>
                      <span className="lcdpr-fornecedor"><span className="lcdpr-corta">{i.nome}</span><span className="lcdpr-itens">{i.tipo} · pág. {i.paginas}</span></span>
                      <span className="num">{i.valor}</span>
                    </button>
                  ))}
                </div>
              )}
              {vm.soNoSieg.length > 0 && (
                <div className="lcdpr-bipar-lista">
                  <span className="lcdpr-rotulo">No SIEG, sem papel ainda · {vm.soNoSieg.length}</span>
                  {vm.soNoSieg.map(l => (
                    <span key={l.id} className="popover-item lcdpr-papeis-sieg">
                      <span className="lcdpr-fornecedor"><span className="lcdpr-corta">{l.fornecedor}</span><span className="lcdpr-itens">Nota {l.documento} · {l.data}</span></span>
                      <span className="num">{l.valor}</span>
                    </span>
                  ))}
                </div>
              )}
            </nav>
            <div className="lcdpr-papeis-paginas">
              {d ? d.imagens.map(img => (
                <figure key={img.src}>
                  <figcaption className="hint">{img.titulo}</figcaption>
                  <img src={img.src} alt={img.titulo} />
                </figure>
              )) : <p className="hint">As páginas do documento escolhido aparecem aqui.</p>}
            </div>
            <aside className="lcdpr-papeis-acao lcdpr-bipar">
              <Acao vm={vm} />
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
