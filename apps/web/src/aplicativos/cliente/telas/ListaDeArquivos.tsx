// A lista de arquivos por mês: a busca, o mês, marcar vários, ver e baixar. É a de Documentos e a de Guias › Todas (28/12/2026).
import { CampoEscolha, Icone, MenuSuspenso } from '@nads/ui';
import { Fragment } from 'react';
import { BotaoVivo } from '../partes/BotaoVivo';
import { IconeDoArquivo } from '../partes/IconeDoArquivo';
import { JanelaDoArquivo } from '../partes/JanelaDoArquivo';
import { Laco } from '../partes/Laco';
import { Vazio } from '../partes/Vazio';
import type { useDocumentos } from './useDocumentos';
import './documentos.css';

export function ListaDeArquivos({ vm, vazio, onWhatsapp }: { vm: ReturnType<typeof useDocumentos>; vazio: { titulo: string; texto: string }; onWhatsapp?: (mensagem: string) => void }) {
  return (
    <>
      <section className={'cli-biblioteca-lista cli-doc-lista' + (vm.marcadosN ? ' marcando' : '')}>
        <div className="cli-biblioteca-filtros">
          <label className="cli-busca">
            <Icone nome="search" width={16} height={16} />
            <input type="text" value={vm.busca} onChange={e => vm.mudarBusca(e.target.value)} placeholder="Buscar pelo nome" aria-label="Buscar documento" />
          </label>
          <span className="cli-biblioteca-mes-campo">
            <CampoEscolha rotulo="Mês de referência" valor={vm.mes} opcoes={[{ valor: '', rotulo: 'Todos os meses' }, ...vm.meses]} onMudar={vm.mudarMes} />
          </span>
        </div>

        {vm.grupos.length ? <div className={vm.abre ? 'cli-doc-quadro' : 'cli-doc-soltos'}>{vm.grupos.map(g => (
          <div key={g.mes} className={'card cli-biblioteca-mes cli-doc-mes' + (vm.abre ? ' dobra' : '') + (g.aberto ? '' : ' fechado')}>
            <div className="cli-biblioteca-mes-topo">
              {vm.abre
                ? <h2 className="cli-biblioteca-mes-titulo"><button type="button" className="cli-doc-dobra" aria-expanded={g.aberto} onClick={g.abrir}>{g.titulo}{!g.aberto && g.novo && <span className="badge badge-warn cli-biblioteca-novo">Novo</span>}</button></h2>
                : <p className="cli-biblioteca-mes-titulo">{g.titulo}</p>}
              {/* só com o mês aberto (29/12/2026: "deixa aparecendo quando abrir o dropdown, e deixa o nome Baixar todos") */}
              {g.aberto && g.abrem > 1 && <button type="button" className="cli-baixar-tudo" disabled={!!vm.juntando} onClick={g.baixarMes} title={vm.separados ? 'Baixar os documentos do mês, um por um' : 'Baixar os documentos do mês num .zip'} aria-label={'Baixar todos de ' + g.titulo}><Icone nome="download" width={15} height={15} />Baixar todos</button>}
              {vm.abre && <button type="button" className="cli-doc-seta" tabIndex={-1} aria-hidden="true" onClick={g.abrir}><Icone nome="chevronDown" width={17} height={17} /></button>}
            </div>
            {g.aberto && g.blocos.map(b => (
            <div key={b.pasta} className={'cli-doc-bloco' + (vm.comPasta ? ' t-' + b.tom : ' so-lista')}>
              {vm.comPasta && (
                <div className={'cli-doc-tipo t-' + b.tom + (b.aberto ? ' aberto' : '')}>
                  <h3><button type="button" className="cli-doc-dobra" aria-expanded={b.aberto} onClick={b.abrir}><span className="cli-doc-ico"><Icone nome={b.icone} width={18} height={18} /></span><span className="cli-doc-nome">{b.rotulo}{!b.aberto && b.novo && <span className="badge badge-warn cli-biblioteca-novo">Novo</span>}</span><span className="cli-doc-n">{b.n === 1 ? '1 arquivo' : b.n + ' arquivos'}</span></button></h3>
                  {b.abrem > 1 && <button type="button" className="cli-doc-baixar" disabled={!!vm.juntando} onClick={b.baixarBloco} data-menu={'Baixar ' + b.rotulo + ' (' + b.abrem + ')'} title={'Baixar ' + b.rotulo + ' de ' + g.titulo} aria-label={'Baixar ' + b.rotulo + ' de ' + g.titulo}>Baixar todos</button>}
                  <button type="button" className="cli-doc-seta" tabIndex={-1} aria-hidden="true" onClick={b.abrir}><Icone nome="chevronDown" width={17} height={17} /></button>
                </div>
              )}
            {(b.aberto || !vm.comPasta) && <ul>
              {b.partes.map(p => (
                <Fragment key={p.grupo?.chave ?? p.itens[0].chave}>
                {p.grupo && (
                  <li data-laco={p.grupo.aberto ? undefined : p.grupo.chaves.join('\n')} className={'cli-biblioteca-item cli-doc-iguais' + (p.grupo.marcado ? ' marcado' : '')}>
                    <input type="checkbox" className="cli-biblioteca-marca" checked={p.grupo.marcado} onChange={p.grupo.marcar} aria-label={'Marcar os ' + p.grupo.n + ' de ' + p.grupo.nome} />
                    <IconeDoArquivo formato={p.grupo.formato} tamanho={30} />
                    <button type="button" className="cli-biblioteca-txt cli-biblioteca-abrir" onClick={p.grupo.abrir} aria-expanded={p.grupo.aberto} aria-label={(p.grupo.aberto ? 'Recolher' : 'Mostrar os ' + p.grupo.n) + ': ' + p.grupo.nome}>
                      <b>{p.grupo.nome}{p.grupo.novo && <span className="badge badge-warn cli-biblioteca-novo">Novo</span>}</b>
                      <span className="hint">{p.grupo.n} arquivos<Icone nome="chevronDown" width={15} height={15} /></span>
                    </button>
                    <span className="cli-doc-valor" />
                    <span className="cli-biblioteca-data cli-so-largo" />
                    <span className="cli-biblioteca-acoes"><button type="button" className={vm.abre ? 'cli-doc-baixar' : 'icon-btn'} title={'Baixar os ' + p.grupo.n} aria-label={'Baixar os ' + p.grupo.n + ' de ' + p.grupo.nome} disabled={!!vm.juntando} onClick={p.grupo.baixar}>{vm.abre ? 'Baixar todos' : <Icone nome="download" width={16} height={16} />}</button></span>
                  </li>
                )}
                {p.itens.map(i => (
                <li key={i.chave} data-laco={i.abre ? i.chave : undefined} className={'cli-biblioteca-item' + (p.grupo ? ' de-grupo' : '') + (i.marcado ? ' marcado' : '') + (i.novo ? ' novo' : '')}>
                  {i.abre
                    ? <input type="checkbox" className="cli-biblioteca-marca" checked={i.marcado} onChange={() => vm.marcar(i.chave)} aria-label={'Marcar ' + i.nome} />
                    : <span className="cli-biblioteca-marca" aria-hidden="true" />}
                  <IconeDoArquivo formato={i.formato} tamanho={30} />
                  {i.abre ? (
                    <button type="button" className="cli-biblioteca-txt cli-biblioteca-abrir" disabled={vm.vista.abrindo === i.chave} onClick={() => vm.ver(i)} title={'Ver ' + i.nome}>
                      <b>{i.nome}{i.paga && <span className="cli-ini-status paga">Paga</span>}{i.novo && <span className="badge badge-warn cli-biblioteca-novo">Novo</span>}</b>
                      {i.linha && <span className="hint">{i.linha}</span>}
                    </button>
                  ) : (
                    <span className="cli-biblioteca-txt">
                      <b>{i.nome}{i.paga && <span className="cli-ini-status paga">Paga</span>}</b>
                      {i.linha && <span className="hint">{i.linha}</span>}
                    </span>
                  )}
                  <span className="cli-doc-valor">{i.valorNaTela}</span>
                  <span className="cli-biblioteca-data cli-so-largo">{i.quando}</span>
                  <span className="cli-biblioteca-acoes">
                    {i.abre ? (
                      <>
                        <BotaoVivo className={vm.abre ? 'cli-doc-baixar' : 'icon-btn'} title="Baixar" aria-label={'Baixar ' + i.nome} disabled={vm.baixando === i.chave} fazer={() => vm.baixar(i)} rotulo={vm.abre ? 'Baixar' : ''} icone={vm.abre ? undefined : 'download'} feito="Baixado" />
                        <MenuSuspenso rotulo="" icone="mais" className="icon-btn" semSeta direita flutuante compacto dica="Mais ações" titulo={'Mais ações: ' + i.nome}
                          itens={[{ rotulo: 'Ver', icone: 'olho', desabilitado: vm.vista.abrindo === i.chave, onClick: () => vm.ver(i) }]} />
                      </>
                    ) : !i.paga && <span className="cli-biblioteca-recebido"><Icone nome="check" width={14} height={14} />Recebido</span>}
                  </span>
                </li>
                ))}
                </Fragment>
              ))}
            </ul>}
            </div>
            ))}
          </div>
        ))}</div> : <div className="card">{vm.total ? (
          <Vazio icone="search" titulo="Nada com esse filtro" acao={{ rotulo: 'Limpar os filtros', onClick: vm.limpar }} />
        ) : (
          <Vazio icone="pastaAberta" titulo={vazio.titulo} texto={vazio.texto} />
        )}</div>}
      </section>

      <Laco marcados={vm.marcados} onMarcar={vm.marcarSo} />

      {/* a barra dos marcados: baixar todos num .zip */}
      {(vm.marcadosN > 0 || vm.juntando) && (
        <div className="cli-barra-marcados" role="region" aria-label="Documentos marcados">
          <b>{vm.juntando || (vm.marcadosN === 1 ? '1 marcado' : vm.marcadosN + ' marcados')}</b>
          {!vm.juntando && <button type="button" className="btn btn-ghost btn-sm" onClick={vm.desmarcar}>Desmarcar</button>}
          <button type="button" className="btn btn-primary btn-sm" disabled={!!vm.juntando} onClick={vm.baixarMarcados}><Icone nome="download" width={16} height={16} />{vm.separados ? 'Baixar' : 'Baixar .zip'}</button>
        </div>
      )}

      {vm.vista.aberto && <JanelaDoArquivo arquivo={vm.vista.aberto} onBaixar={vm.vista.baixar} onFechar={vm.vista.fechar} onCompartilhar={vm.vista.compartilhar} onCopiarPix={vm.copiarPixDaAberta}
        onAnterior={vm.anterior} onProximo={vm.proximo} posicao={vm.posicao} abrindo={!!vm.vista.abrindo}
        falar={onWhatsapp && vm.mensagemDaAberta ? { rotulo: 'Falar com a Sona sobre ' + (vm.guiaAberta ? 'esta guia' : 'este documento'), abrir: () => onWhatsapp(vm.mensagemDaAberta) } : undefined} />}
    </>
  );
}
