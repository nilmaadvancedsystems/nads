// A Nova entrega no app (02/12/2026): em seções, como o resto do app — "Preparar rota | Pelo link" (quando o cliente tem link),
// Para quem (a região em pílulas, a busca do cliente com a lista grande logo abaixo, Avulso e Banco), Quando (o mês com ‹ › e o
// vencimento no calendário do Android), Documentos (cada tipo numa pílula: um toque põe; o valor, repetir, tirar, o funcionário
// e o "Outro"; Puxar guias da pasta; repetir o mês passado), o honorário com o Pix e, no link, o PDF da guia. O botão
// "Adicionar à rota" (ou "Publicar no link do cliente") fica preso embaixo, acima das abas.
import { BotaoAcao, Esqueleto, Icone, useCarregando } from '@nads/ui';
import { useEffect, useRef } from 'react';
import { useQr } from '../../tarefas/telas/entregas/useQr';
import { MesComSetas } from './pecas';
import { useNovaNoCelular } from './useNovaNoCelular';

type Vm = ReturnType<typeof useNovaNoCelular>;

export function NovaNoCelular() {
  const vm = useNovaNoCelular();
  useCarregando(vm.carregando);
  const raiz = useRef<HTMLFormElement>(null);
  const qrPix = useQr(vm.pixCodigo, 180);
  // depois de pôr um documento, o valor dele (ou o nome do "Outro") ganha o foco
  useEffect(() => {
    if (!vm.focar || vm.focar === '__nova') return;
    raiz.current?.querySelector<HTMLElement>('[data-foco="' + vm.focar + '"]')?.focus();
    vm.limparFoco();
  });
  if (vm.carregando) return <div className="appx-pagina"><Esqueleto linhas={6} /></div>;
  return (
    <form ref={raiz} className="appx-pagina appx-com-acao" noValidate onSubmit={e => { e.preventDefault(); vm.gravar(); }}>
      {vm.temLink && (
        <div className="appx-segmentos" role="tablist" aria-label="Como entregar">
          <button type="button" role="tab" aria-selected={vm.modo === 'rota'} className={vm.modo === 'rota' ? 'ativa' : ''} onClick={() => vm.setModo('rota')}><Icone nome="caminhao" />Preparar rota</button>
          <button type="button" role="tab" aria-selected={vm.modo === 'link'} className={vm.modo === 'link' ? 'ativa' : ''} onClick={() => vm.setModo('link')}><Icone nome="link" />Pelo link</button>
        </div>
      )}

      <section className="appx-secao">
        <h3>Para quem</h3>
        <div className="appx-chips" role="group" aria-label="Quem recebe">
          <button type="button" className={'appx-chip' + (!vm.avulso && !vm.banco ? ' ativa' : '')} aria-pressed={!vm.avulso && !vm.banco} onClick={() => { vm.alternarAvulso(false); vm.alternarBanco(false); }}>Cliente</button>
          <button type="button" className={'appx-chip' + (vm.avulso ? ' ativa' : '')} aria-pressed={vm.avulso} onClick={() => vm.alternarAvulso(!vm.avulso)}>Avulso</button>
          <button type="button" className={'appx-chip' + (vm.banco ? ' ativa' : '')} aria-pressed={vm.banco} onClick={() => vm.alternarBanco(!vm.banco)}>Banco</button>
        </div>
        {vm.banco ? (
          <>
            <input className="appx-campo" type="text" list="appx-bancos" value={vm.bancoNome} onChange={e => vm.setBancoNome(e.target.value)} placeholder="Qual banco? Ex.: Caixa, Sicoob" autoComplete="off" aria-label="Banco" />
            <datalist id="appx-bancos">{vm.bancos.map(b => <option key={b} value={b} />)}</datalist>
            <div className="appx-chips">{vm.bancos.slice(0, 6).map(b => <button key={b} type="button" className={'appx-chip' + (vm.bancoNome === b ? ' ativa' : '')} onClick={() => vm.setBancoNome(b)}>{b}</button>)}</div>
          </>
        ) : vm.avulso ? (
          <input className="appx-campo" type="text" value={vm.avulsoNome} onChange={e => vm.setAvulsoNome(e.target.value)} placeholder="Nome do cliente" autoComplete="off" aria-label="Nome do cliente avulso" />
        ) : <BuscaDoCliente vm={vm} />}
        {vm.erros.cliente && <p className="appx-erro"><Icone nome="alert" />{vm.erros.cliente}</p>}
        {vm.modo === 'rota' && (
          <>
            <span className="appx-rotulo">Região da rota</span>
            <div className="appx-chips" role="group" aria-label="Região da rota">
              {vm.zonas.map(z => <button key={z.valor} type="button" aria-pressed={vm.zona === z.valor} className={'appx-chip' + (vm.zona === z.valor ? ' ativa' : '')} onClick={() => vm.setZona(vm.zona === z.valor ? '' : z.valor)}>{z.rotulo}</button>)}
            </div>
          </>
        )}
      </section>

      <section className="appx-secao">
        <h3>Quando</h3>
        <span className="appx-rotulo">Competência</span>
        <MesComSetas mes={vm.mes} anterior={vm.mesAnterior} proximo={vm.mesSeguinte} />
        {vm.erros.competencia && <p className="appx-erro"><Icone nome="alert" />{vm.erros.competencia}</p>}
        <label className="appx-rotulo" htmlFor="appx-venc">Vencimento (opcional)</label>
        <input id="appx-venc" className="appx-campo" type="date" value={vm.vencimentoIso} onChange={e => vm.mudarVencimentoIso(e.target.value)} />
      </section>

      <section className="appx-secao">
        <h3>Documentos{vm.total > 0 && <span className="appx-total">{vm.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>}</h3>
        {vm.repetir && (
          <div className="appx-faixa-repetir">
            <span>{vm.repetir}</span>
            <button type="button" className="appx-botao-pequeno" onClick={vm.repetirMesPassado}><Icone nome="repeat" />Repetir</button>
          </div>
        )}
        {vm.linhas.length > 0 && (
          <ul className="appx-docs">
            {vm.linhas.map(l => (
              <li key={l.chave}>
                <div className="appx-doc">
                  {l.outro
                    ? <input className="appx-campo appx-doc-nome" type="text" data-foco="outro-nome" placeholder="Nome do documento" aria-label="Nome do outro documento" value={vm.outroTexto} onChange={e => vm.mudarOutro(e.target.value)} />
                    : <b className="appx-doc-nome">{l.rotulo}</b>}
                  {l.semValor ? <span className="appx-suave appx-doc-valor">sem valor</span> : (
                    <input className="appx-campo appx-doc-valor" type="text" inputMode="decimal" data-foco={l.chave} placeholder="R$ 0,00" aria-label={'Valor de ' + l.rotulo} value={l.valor}
                      onChange={e => vm.mudarValor(l, e.target.value)} onBlur={() => vm.conferirValor(l)} />
                  )}
                  {!l.semValor && !l.outro && <button type="button" className="appx-botao-redondo" aria-label={'Repetir ' + l.rotulo + ' (outro valor)'} onClick={() => vm.repetirDocumento(l)}><Icone nome="copiar" /></button>}
                  <button type="button" className="appx-botao-redondo perigo" aria-label={'Tirar ' + l.rotulo} onClick={() => vm.tirarDocumento(l)}><Icone nome="x" /></button>
                </div>
                {l.pedeFuncionario && <input className="appx-campo" type="text" placeholder="Nome do funcionário" aria-label={'Nome do funcionário para ' + l.rotulo} value={l.funcionario} onChange={e => vm.mudarFuncionario(l, e.target.value)} />}
                {vm.divergentes[l.chave] && <p className="appx-atencao appx-doc-aviso"><Icone nome="alert" />{vm.divergentes[l.chave]}</p>}
              </li>
            ))}
          </ul>
        )}
        <span className="appx-rotulo">{vm.linhas.length ? 'Pôr mais um' : 'Toque nos documentos que vão'}</span>
        <div className="appx-chips">
          {vm.livres.map(t => <button key={t.chave} type="button" className="appx-chip" onClick={() => vm.pegarDocumento(t.chave)}><Icone nome="plus" />{t.rotulo}</button>)}
          {vm.podeOutro && <button type="button" className="appx-chip" onClick={() => vm.pegarDocumento('__outro')}><Icone nome="plus" />Outro documento</button>}
        </div>
        {vm.podePuxarGuias && (
          <button type="button" className="appx-botao-claro" disabled={vm.puxandoGuias} onClick={() => void vm.puxarGuiasDaPasta()}>
            <Icone nome="pastaAberta" />{vm.puxandoGuias ? 'Puxando as guias…' : 'Puxar guias da pasta'}
          </button>
        )}
        {vm.guiasStatus && <p className="appx-suave">{vm.guiasStatus}</p>}
        {vm.erros.itens && <p className="appx-erro"><Icone nome="alert" />{vm.erros.itens}</p>}
      </section>

      {(vm.dicaDoHonorario || vm.apenasHonorario) && (
        <section className="appx-secao">
          <h3>Honorário</h3>
          {vm.dicaDoHonorario && <p className="appx-suave">{vm.dicaDoHonorario}</p>}
          {vm.apenasHonorario && (
            <label className="appx-interruptor"><span><b>Pagamento via Pix</b><small>o QR do escritório para o cliente pagar</small></span>
              <input type="checkbox" role="switch" checked={vm.pix} onChange={e => vm.setPix(e.target.checked)} /></label>
          )}
          {vm.pix && (
            <div className="appx-pix">
              <input className="appx-campo" type="text" inputMode="decimal" placeholder="Valor (R$ 0,00)" aria-label="Valor do honorário" autoComplete="off" value={vm.pixValor} onChange={e => vm.setPixValor(e.target.value)} />
              {vm.pixSemChave ? <p className="appx-suave">Sem chave Pix cadastrada em Escritório.</p> : qrPix && (
                <div className="appx-pix-qr">
                  <img src={qrPix} alt="QR do Pix do escritório" width={180} height={180} />
                  <p className="appx-suave">{vm.pixSub}</p>
                  <button type="button" className="appx-botao-claro" onClick={() => void vm.copiarPix()}><Icone nome="copiar" />Copiar código Pix</button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {vm.modo === 'link' && (
        <section className="appx-secao">
          <h3>PDF da guia (opcional)</h3>
          {vm.foto ? (
            <div className="appx-anexo">
              <img src={vm.foto} alt="A primeira página da guia" width={64} height={64} />
              <span className="appx-linha-texto"><b>Guia (PDF)</b><small>o cliente vê no link</small></span>
              <button type="button" className="appx-botao-redondo perigo" aria-label="Tirar o PDF" onClick={vm.tirarFoto}><Icone nome="x" /></button>
            </div>
          ) : (
            <label className="appx-foto-vazia pequena" htmlFor="appx-pdf">
              <Icone nome="fileUp" /><b>Anexar o PDF</b><span>o app lê o cliente, o valor e o vencimento</span>
              <input id="appx-pdf" type="file" accept="application/pdf" onChange={e => { const l = Array.from(e.target.files || []); e.target.value = ''; if (l.length) void vm.anexarPdf(l); }} />
            </label>
          )}
          {vm.pdfStatus && <p className="appx-suave">{vm.pdfStatus}</p>}
        </section>
      )}

      <div className="appx-acao-fixa">
        <BotaoAcao type="submit" className="appx-botao-grande" carregando={vm.salvando} textoCarregando="Salvando…">
          <Icone nome={vm.modo === 'link' ? 'link' : 'caminhao'} />{vm.rotuloDoBotao}
        </BotaoAcao>
      </div>
    </form>
  );
}

/** O cliente: a busca e, logo abaixo, a lista grande (o toque escolhe; "Adicionar novo cliente" no fim). */
function BuscaDoCliente({ vm }: { vm: Vm }) {
  return (
    <div className="appx-combo">
      <label className="appx-busca"><Icone nome="search" />
        <input ref={vm.campoCliente} type="search" value={vm.busca} placeholder="Nome, código ou CNPJ" autoComplete="off" enterKeyHint="search" aria-label="Cliente"
          role="combobox" aria-expanded={vm.listaAberta} aria-controls="appx-clientes" aria-autocomplete="list"
          onChange={e => vm.digitarCliente(e.target.value)} onFocus={vm.abrirLista}
          onKeyDown={e => { if (e.key === 'Escape') { vm.fecharLista(); return; } if (vm.teclaNaLista(e.key)) e.preventDefault(); }} />
        {vm.busca && <button type="button" aria-label="Limpar" onClick={() => vm.digitarCliente('')}><Icone nome="x" /></button>}
      </label>
      {vm.listaAberta && (vm.achados.length > 0 || vm.oferecerNovo) && (
        <ul className="appx-cartao appx-lista-cartao appx-achados" id="appx-clientes" role="listbox" aria-label="Clientes encontrados">
          {vm.achados.map((c, i) => (
            <li key={c.id}><button type="button" role="option" aria-selected={i === vm.ativo} onClick={() => vm.escolher(c)}>
              <span className="appx-avatar" aria-hidden="true">{c.codigoOrigem || '—'}</span>
              <span className="appx-linha-texto"><b>{c.nome}</b>{c.documento && <small>{c.documento}</small>}</span>
            </button></li>
          ))}
          {vm.oferecerNovo && (
            <li><button type="button" role="option" aria-selected={vm.ativo === vm.achados.length} disabled={vm.adicionando} onClick={() => void vm.adicionarCliente()}>
              <span className="appx-feita-icone neutro"><Icone nome="plus" /></span>
              <span className="appx-linha-texto"><b>Adicionar novo cliente</b><small>"{vm.busca.trim()}"</small></span>
            </button></li>
          )}
        </ul>
      )}
    </div>
  );
}
