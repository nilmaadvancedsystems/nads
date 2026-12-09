// O "Conferir papéis" do LCDPR (09/12/2026): o PDF digitalizado das notas, boletos e recibos do produtor confrontado com
// as notas do SIEG. À esquerda, os documentos achados no papel, pelo que falta fazer; no meio, as páginas do escolhido (a
// nota e o boleto dela: o "PG Sicoob 05/10" escrito à mão está num ou no outro); à direita, o banco e o dia para marcar
// (o mesmo formulário do "Bipar notas"), ou o "Lançar à mão" do que só está no papel.
import { lcdpr } from '@nads/core';
import { BotaoFechar, CampoArquivos, Icone, useJanela } from '@nads/ui';
import { useRef, useState } from 'react';
import { BancoEDia } from './BancoEDia';
import { NotaParaPagar } from './BiparNotas';
import { JanelaDoLancamento } from './JanelaDoLancamento';
import { ACEITA_PAPEIS, useConferirPapeis, type VmDosPapeis } from './useConferirPapeis';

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

/** A conta de consumo (a luz da Cemig): o banco anotado nela e o dia (o último do mês de referência), e Lançar. */
function LancarConta({ vm, d }: { vm: VmDosPapeis; d: NonNullable<VmDosPapeis['escolhido']> }) {
  const [conta, setConta] = useState('');
  const [texto, setTexto] = useState(lcdpr.dataBr(d.diaDaConta));
  const [erro, setErro] = useState('');
  const data = lcdpr.dataDaCelula(texto);
  const p = { conta, setConta, texto, setTexto, dica: data ? 'Lança em ' + lcdpr.dataBr(data) + (d.referencia ? ' (referente a ' + d.referencia + ')' : '') : 'A data inteira: 31/10/2026.', atencao: !data };
  return (
    <form className="lcdpr-bipar-nota" onSubmit={e => { e.preventDefault(); if (data && conta) setErro(vm.lancarConta(conta, data)); }}>
      <BancoEDia contas={vm.bipar.contas} p={p} />
      {erro && <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{erro}</p>}
      <div className="lcdpr-bipar-acoes">
        <button type="submit" className="btn btn-primary" disabled={!data || !conta}><Icone nome="check" />Lançar</button>
        <button type="button" className="btn btn-outline" onClick={vm.lancarAMao}>Abrir o lançamento</button>
      </div>
    </form>
  );
}

function Acao({ vm }: { vm: VmDosPapeis }) {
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
  if (nota) return <NotaParaPagar key={nota.id} vm={vm.bipar} nota={nota} diaSugerido={d.vencimento} />;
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
  useJanela(janela, vm.manual ? () => undefined : fechar);
  const d = vm.escolhido;
  return (
    <div className="modal-overlay">
      {vm.manual && <JanelaDoLancamento id="novo" inicial={vm.manual} fechar={vm.fecharManual} />}
      <div ref={janela} className="modal registro-novo lcdpr-papeis" role="dialog" aria-modal="true" aria-label="Conferir papéis">
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="fileSearch" />LCDPR<Icone nome="chevronRight" /><b>Conferir papéis</b></span>
          {vm.temPaginas && <span className="hint lcdpr-papeis-resumo">{vm.resumo.paginas} páginas · {vm.resumo.documentos} documentos · faltam {vm.resumo.faltam} para marcar</span>}
          <BotaoFechar onClick={fechar} />
        </header>
        {vm.erro && <p className="registro-dica registro-dica-erro lcdpr-papeis-aviso" role="alert"><Icone nome="alert" />{vm.erro}</p>}
        {!vm.temPaginas ? (
          <div className="registro-corpo">
            <div className="gh-blank">
              <Icone nome="fileUp" />
              <h4>O PDF digitalizado dos papéis</h4>
              <p>As notas, os boletos e os recibos que o produtor mandou, com o dia e o banco escritos à mão. O nads lê cada página aqui no computador (nada sai daqui) e confronta com as notas do SIEG dos meses do LCDPR.</p>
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
