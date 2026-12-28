// A Central de documentos como biblioteca (12/11/2026: "retrabalhe completamente a central de documentos"; a escolhida:
// "biblioteca com pastas"; 13/11/2026: "preciso de mais melhoras", "tudo isso"). No alto, as pastas em cartões com o
// ícone e a contagem; embaixo a busca e o mês e a lista por mês de referência: marcar, o ícone do arquivo, o nome (clicar
// abre a visualização, com as setas para o anterior e o próximo), a pasta num selo colorido, a data e as ações (ver e
// baixar, que aparecem ao passar o mouse). Marcar vários (ou "Baixar o mês") junta tudo num .zip. O que o cliente enviou
// aparece como "Recebido": o arquivo fica com o escritório. Só desenha: o estado e as ações vêm de useDocumentos.ts.
// 16/11/2026 (o dono apresentou a área e ouviu "muita informação"): a mesma estrutura, menos texto. A linha de baixo
// sem o que já está na linha (o vencimento, o "recebido pelo escritório em", o mês), e o selo da pasta só no "Tudo";
// numa pasta escolhida a coluna do selo some (documentos.css). Na revisão de consistência (16/11/2026, "muita
// informação"): a linha tem uma ação, o Baixar; o Ver (o mesmo do clique no nome) foi para o "⋯", como nas Guias e no Registro.
// 28/12/2026 ("mais bem separado", "visualmente mais agradável"): cada mês num cartão, com os documentos em blocos por tipo (o nome
// do tipo ao lado da lista); o valor numa coluna; a caixinha de marcar aparece ao passar o mouse.
import { CampoEscolha, Icone, MenuSuspenso } from '@nads/ui';
import { Fragment } from 'react';
import { IconeDoArquivo } from '../partes/IconeDoArquivo';
import { JanelaDoArquivo } from '../partes/JanelaDoArquivo';
import { Laco } from '../partes/Laco';
import { Vazio } from '../partes/Vazio';
import { useJanelaDeEnvio } from './JanelaDeEnvio';
import { useDocumentos } from './useDocumentos';
import type { DaCasca } from './useAreaCliente';
import { AjudaDaTela } from '../partes/AjudaDaTela';
import { MarcaDaTela } from '../partes/MarcaDaTela';
import './documentos.css';

export function Documentos(props: DaCasca & { onWhatsapp?: (mensagem: string) => void }) {
  const vm = useDocumentos(props);
  const enviar = useJanelaDeEnvio(props);
  return (
    <>
      <div className="cli-titulo">
        <div>
          <MarcaDaTela /><h1 className="page-title">Central de documentos</h1><AjudaDaTela />
        </div>
        <div className="cli-acoes">
          <button type="button" className="btn btn-primary" onClick={enviar}><Icone nome="upload" width={16} height={16} />Enviar documento</button>
        </div>
      </div>

      {/* as pastas em cartões */}
      <nav className="cli-pastas-cartoes" aria-label="Pastas">
        {vm.pastas.map(p => (
          <button key={p.id || 'tudo'} type="button" className={'cli-pasta-cartao t-' + p.tom + (p.ativa ? ' ativa' : '') + (!p.n && !p.ativa && p.id ? ' vazia' : '')} aria-pressed={p.ativa} title={p.id ? undefined : 'Mostrar todas as pastas'} onClick={() => vm.escolherPasta(p.id)}>
            <span className="cli-pasta-cartao-ico" aria-hidden="true"><Icone nome={p.icone} width={17} height={17} /></span>
            <span className="cli-pasta-cartao-txt"><b>{p.n}</b><span>{p.rotulo}</span></span>
          </button>
        ))}
      </nav>

      <section className={'cli-biblioteca-lista cli-doc-lista' + (vm.marcadosN ? ' marcando' : '')}>
        <div className="cli-biblioteca-filtros">
          <label className="cli-busca">
            <Icone nome="search" width={16} height={16} />
            <input type="text" value={vm.busca} onChange={e => vm.mudarBusca(e.target.value)} placeholder="Buscar pelo nome" aria-label="Buscar documento" />
          </label>
          <span className="cli-biblioteca-mes-campo">
            <CampoEscolha rotulo="Mês de referência" valor={vm.mes} opcoes={[{ valor: '', rotulo: 'Todos os meses' }, ...vm.meses]} onMudar={vm.mudarMes} />
          </span>
          <label className="cli-marcar-todos" title="Para marcar alguns, arraste o mouse por cima deles">
            <input type="checkbox" checked={vm.todosMarcados} onChange={vm.marcarTodos} />Marcar todos
          </label>
        </div>

        {vm.grupos.length ? vm.grupos.map(g => (
          <div key={g.mes} className="card cli-biblioteca-mes cli-doc-mes">
            <div className="cli-biblioteca-mes-topo">
              <p className="cli-biblioteca-mes-titulo">{g.titulo}</p>
              {g.abrem > 1 && <button type="button" className="cli-baixar-tudo" disabled={!!vm.juntando} onClick={g.baixarMes} title={vm.separados ? 'Baixar os documentos do mês, um por um' : 'Baixar os documentos do mês num .zip'}><Icone nome="download" width={15} height={15} />Baixar o mês<span className="cli-baixar-n">{g.abrem}</span></button>}
            </div>
            {g.blocos.map(b => (
            <div key={b.pasta} className={'cli-doc-bloco' + (vm.comPasta ? '' : ' so-lista')}>
              {vm.comPasta && (
                <div className={'cli-doc-tipo t-' + b.tom}>
                  <Icone nome={b.icone} width={16} height={16} />
                  <h3>{b.rotulo}</h3>
                  {b.abrem > 1 && <button type="button" className="cli-doc-baixar" disabled={!!vm.juntando} onClick={b.baixarBloco} data-menu={'Baixar ' + b.rotulo + ' (' + b.abrem + ')'} title={'Baixar ' + b.rotulo + ' de ' + g.titulo} aria-label={'Baixar ' + b.rotulo + ' de ' + g.titulo}><Icone nome="download" width={14} height={14} />{b.abrem}</button>}
                </div>
              )}
            <ul>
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
                    <span className="cli-biblioteca-acoes"><button type="button" className="icon-btn" title={'Baixar os ' + p.grupo.n} aria-label={'Baixar os ' + p.grupo.n + ' de ' + p.grupo.nome} disabled={!!vm.juntando} onClick={p.grupo.baixar}><Icone nome="download" width={16} height={16} /></button></span>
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
                      <b>{i.nome}{i.novo && <span className="badge badge-warn cli-biblioteca-novo">Novo</span>}</b>
                      {i.linha && <span className="hint">{i.linha}</span>}
                    </button>
                  ) : (
                    <span className="cli-biblioteca-txt">
                      <b>{i.nome}</b>
                      {i.linha && <span className="hint">{i.linha}</span>}
                    </span>
                  )}
                  <span className="cli-doc-valor">{i.valorNaTela}</span>
                  <span className="cli-biblioteca-data cli-so-largo">{i.quando}</span>
                  <span className="cli-biblioteca-acoes">
                    {i.abre ? (
                      <>
                        <button type="button" className="icon-btn" title="Baixar" aria-label={'Baixar ' + i.nome} disabled={vm.baixando === i.chave} onClick={() => vm.baixar(i)}><Icone nome="download" width={16} height={16} /></button>
                        <MenuSuspenso rotulo="" icone="mais" className="icon-btn" semSeta direita flutuante compacto dica="Mais ações" titulo={'Mais ações: ' + i.nome}
                          itens={[{ rotulo: 'Ver', icone: 'olho', desabilitado: vm.vista.abrindo === i.chave, onClick: () => vm.ver(i) }]} />
                      </>
                    ) : <span className="cli-biblioteca-recebido"><Icone nome="check" width={14} height={14} />Recebido</span>}
                  </span>
                </li>
                ))}
                </Fragment>
              ))}
            </ul>
            </div>
            ))}
          </div>
        )) : <div className="card">{vm.total ? (
          <Vazio icone="search" titulo="Nada com esse filtro" acao={{ rotulo: 'Limpar os filtros', onClick: vm.limpar }} />
        ) : (
          <Vazio icone="pastaAberta" titulo="Nenhum documento ainda" texto="As guias, a folha e o que você enviar ao escritório aparecem aqui." />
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
        falar={props.onWhatsapp && vm.mensagemDaAberta ? { rotulo: 'Falar com a Sona sobre ' + (vm.guiaAberta ? 'esta guia' : 'este documento'), abrir: () => props.onWhatsapp!(vm.mensagemDaAberta) } : undefined} />}
    </>
  );
}
