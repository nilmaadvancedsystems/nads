// A Área do Cliente por setor (30/12/2026: "redesenha isso do zero… Area do cliente para quem trabalha no dp e do
// fiscal/contabil, sao diferentes, separe por setor isso / Nao quero nada inutil, tudo usual"). A primeira coisa na tela é o
// que espera a equipe, numa fila só, o mais antigo primeiro. Sem cartão de número, sem painel ao lado: as abas com o fio, a
// busca, o Enviar ao cliente e a lista. Com as peças do nads (a barra, o menu sublinhado, a tabela padrão, os grupos que
// abrem, a janela da empresa e o modal). Só desenha: o estado vem de useAreaDoSetor.ts.
import './setor.css';
import { areaCliente as ac } from '@nads/core';
import { Alerta, Esqueleto, Icone, IconeDeArquivo, MenuSuspenso, Segmentado, SeletorMes, Vazio, formatoPeloNome, useCarregando } from '@nads/ui';
import { MenuDeFiltro } from '../../dp/MenuDeFiltro';
import { AcoesDoTopo } from '../../../../../comum/topo';
import { AvisosDaArea, EmpresaDaLinha, Selo } from '../base/Base';
import { Grupos } from './Grupos';
import { OQueChegou } from './OQueChegou';
import { JanelaDeEnviar, JanelaDoArquivoRecebido, JanelaDoPedido } from './Janelas';
import { JanelaDaCasa, Planilhao } from './Planilhao';
import { useAreaDoSetor } from './useAreaDoSetor';
import type { FiltroDoMes } from './regras';

type Vm = ReturnType<typeof useAreaDoSetor>;

const NOME_DO_SETOR = { dp: 'o DP', fiscal: 'o Fiscal e Contábil' } as const;
const NOME_DOS_TRES = { dp: 'o DP', fiscal: 'o Fiscal', contabil: 'o Contábil' } as const;

export function AreaDoSetor() {
  const vm = useAreaDoSetor();
  useCarregando(vm.carregando);
  if (vm.tres) return <TresSetores vm={vm} />;
  return (
    <section className="setor">
      {vm.teste
        ? <div className="alerta-linha"><Alerta naLinha icone="zap" titulo="Dados de teste" texto="Empresas e pessoas inventadas. Nada vai para o banco, para o Drive nem para o cliente." /></div>
        : <AvisosDaArea exemplos={vm.exemplos} erro={vm.erro} oQue="a Área do Cliente" />}

      <div className="tarefas-barra-topo">
        {vm.trocaDeSetor && <Segmentado valor={vm.setor} onMudar={vm.trocarSetor} opcoes={vm.setores.map(s => ({ valor: s.valor, rotulo: s.rotulo }))} />}
        <span className="tarefas-barra-espaco" />
        <label className="busca-curta">
          <Icone nome="search" width={16} height={16} />
          <input type="text" placeholder="Buscar empresa ou pedido" aria-label="Buscar empresa ou pedido" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} />
        </label>
        <button type="button" className="btn btn-primary" onClick={() => vm.enviar.abrir()}><Icone nome="upload" width={16} height={16} />Enviar ao cliente</button>
        {vm.dev && (
          <MenuSuspenso rotulo="Dados de teste" icone="zap" className="btn btn-outline" direita largura={300} titulo="Modo desenvolvedor · nada vai para o banco"
            itens={[
              ...vm.cenarios.map(c => ({ rotulo: c.rotulo, marcado: vm.cenario === c.valor, onClick: () => vm.ligarTeste(c.valor) })),
              ...(vm.teste ? [{ rotulo: 'Voltar aos dados de verdade', icone: 'x' as const, onClick: vm.desligarTeste }] : []),
            ]} />
        )}
      </div>

      <nav className="menu area-menu setor-abas" aria-label="Área do Cliente">
        {vm.abas.map(a => (
          <button key={a.id} type="button" className={'menu-item' + (vm.aba === a.id ? ' active' : '')} aria-current={vm.aba === a.id ? 'page' : undefined} onClick={() => vm.setAba(a.id)}>
            <Icone nome={a.icone} width={16} height={16} /><span>{a.rotulo}</span>
            {a.conta > 0 && <span className={'menu-contador' + (a.id === 'fazer' && vm.atrasados ? ' ent-urgente' : '')} title={a.id === 'fazer' && vm.atrasados ? vm.atrasados + ' com mais de 3 dias' : undefined}>{a.conta}</span>}
          </button>
        ))}
      </nav>

      {vm.carregando ? <Esqueleto linhas={6} />
        : vm.aba === 'fazer' ? <AFazer vm={vm} />
        : vm.aba === 'cliente' ? <ComOCliente vm={vm} />
        : vm.aba === 'mes' ? (vm.setor === 'dp' ? <DocumentosDoDp vm={vm} /> : <DocumentosDoMes vm={vm} />)
        : vm.aba === 'enviados' ? <Enviados vm={vm} />
        : <Concluidos vm={vm} />}

      {vm.pedido.aberto && <JanelaDoPedido vm={vm.pedido} />}
      {vm.arquivo.aberto && <JanelaDoArquivoRecebido vm={vm.arquivo} />}
      {vm.enviar.aberta && <JanelaDeEnviar vm={vm.enviar} />}
    </section>
  );
}

/** Os três setores (30/12/2026: "da uma melhorada nessa ui tbm, ta muito poluida, em aproveitamento de tela"): o setor e o Enviar na linha do título, as abas e a busca numa linha só, e a lista usa o resto da tela. */
function TresSetores({ vm }: { vm: Vm }) {
  const noMes = vm.aba === 'mes';
  return (
    <section className="setor setor-tres">
      <AcoesDoTopo><span className="setor-acoes">
        {vm.trocaDeSetor && <Segmentado valor={vm.setor} onMudar={vm.trocarSetor} opcoes={vm.setores.map(s => ({ valor: s.valor, rotulo: s.rotulo }))} />}
        {vm.dev && (
          <MenuSuspenso rotulo="Teste" dica="Dados de teste" icone="zap" className={'btn btn-outline' + (vm.teste ? ' ativo' : '')} direita largura={300} titulo="Modo desenvolvedor · nada vai para o banco"
            itens={[
              ...vm.cenarios.map(c => ({ rotulo: c.rotulo, marcado: vm.cenario === c.valor, onClick: () => vm.ligarTeste(c.valor) })),
              ...(vm.teste ? [{ rotulo: 'Voltar aos dados de verdade', icone: 'x' as const, onClick: vm.desligarTeste }] : []),
            ]} />
        )}
        <button type="button" className="btn btn-primary" onClick={() => vm.enviar.abrir()}><Icone nome="upload" width={16} height={16} />Enviar ao cliente</button>
      </span></AcoesDoTopo>
      {vm.erro && <AvisosDaArea erro={vm.erro} oQue="a Área do Cliente" />}

      <div className="setor-linha-abas">
        <nav className="menu area-menu setor-abas" aria-label="Área do Cliente">
          {vm.abas.map(a => (
            <button key={a.id} type="button" className={'menu-item' + (vm.aba === a.id ? ' active' : '')} aria-current={vm.aba === a.id ? 'page' : undefined} onClick={() => vm.setAba(a.id)}>
              <span>{a.rotulo}</span>
              {a.conta > 0 && <span className={'menu-contador' + (a.id === 'fazer' && vm.atrasados ? ' ent-urgente' : '')} title={a.id === 'fazer' && vm.atrasados ? vm.atrasados + ' com mais de 3 dias' : undefined}>{a.conta}</span>}
            </button>
          ))}
        </nav>
        <div className="setor-filtros">
          {noMes && <SeletorMes rotulo="Mês" valor={vm.mes} onMudar={vm.setMes} />}
          {noMes && <MenuDeFiltro rotulo="Situação" todos="Todas as empresas" valor={vm.filtroDoMes === 'todas' ? '' : vm.filtroDoMes} mudar={v => vm.setFiltroDoMes((v || 'todas') as FiltroDoMes)} opcoes={vm.planilhao.filtros} />}
          <label className="busca-curta">
            <Icone nome="search" width={16} height={16} />
            <input type="text" placeholder={noMes ? 'Buscar empresa' : 'Buscar'} aria-label="Buscar empresa ou pedido" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} />
          </label>
        </div>
      </div>

      {vm.carregando ? <Esqueleto linhas={6} />
        : vm.aba === 'fazer' ? <AFazer vm={vm} />
        : vm.aba === 'cliente' ? <ComOCliente vm={vm} />
        : noMes ? <Planilhao vm={vm} />
        : vm.aba === 'enviados' ? <Enviados vm={vm} />
        : <Concluidos vm={vm} />}

      {vm.casa && <JanelaDaCasa c={vm.casa} />}
      {vm.pedido.aberto && <JanelaDoPedido vm={vm.pedido} />}
      {vm.arquivo.aberto && <JanelaDoArquivoRecebido vm={vm.arquivo} soVer={vm.soVer} />}
      {vm.enviar.aberta && <JanelaDeEnviar vm={vm.enviar} />}
    </section>
  );
}

const Espera = ({ tom, texto, title }: { tom: string; texto: string; title?: string }) => <span className={'hoje-espera hoje-espera-' + tom} title={title}>{texto}</span>;

/** O que espera a equipe: pedidos, meses com documento para conferir e arquivos soltos, o mais antigo primeiro. */
function AFazer({ vm }: { vm: Vm }) {
  if (!vm.fazer.length) {
    return vm.fazerSemBusca
      ? <Vazio icone="search" titulo="Nada nesta busca" texto="Troque a busca para ver o que está esperando." />
      : <Vazio icone="checkCircle" titulo={'Nada esperando ' + (vm.tres ? NOME_DOS_TRES[vm.setor] : NOME_DO_SETOR[vm.setor === 'dp' ? 'dp' : 'fiscal'])} texto="O que o cliente pedir ou mandar pela Área do Cliente aparece aqui na hora." />;
  }
  return (
    <div className="table-wrap">
      <table className="table-compact setor-fila">
        <thead><tr><th>Empresa</th><th>O que chegou</th><th className="setor-so-pc">Próximo passo</th>{vm.mostraResponsavel && <th className="setor-so-pc">Responsável</th>}<th>Esperando</th></tr></thead>
        <tbody>
          {vm.fazer.map(l => (
            <tr key={l.chave} className="linha-abre" tabIndex={0} onClick={l.abrir} onKeyDown={e => { if (e.key === 'Enter') l.abrir(); }}>
              <td className="wrap"><EmpresaDaLinha codigo={l.codigo} nome={l.empresa} /></td>
              <td className="wrap">
                <span className="setor-oque">{l.oQue}</span> <b>{l.titulo}</b>
                {l.noCliente && <> <Selo tom={l.noCliente === 'Enviada' ? 'aviso' : 'neutro'} title="Como o cliente está vendo este pedido na Área dele">{l.noCliente}</Selo></>}
                {l.detalhe && <span className="hint setor-linha2">{l.detalhe}</span>}
                <span className="hint setor-linha2 setor-so-celular">{l.proximo}</span>
              </td>
              <td className="wrap setor-so-pc">{l.cancelado ? <Selo tom="perigo">{l.proximo}</Selo> : l.proximo}</td>
              {vm.mostraResponsavel && <td className="fraco setor-so-pc">{l.responsavel}</td>}
              <td><Espera tom={l.tom} texto={l.espera} title={'Desde ' + l.desdeCompleto} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** O que a equipe respondeu e o cliente ainda não. */
function ComOCliente({ vm }: { vm: Vm }) {
  if (!vm.comOCliente.length) {
    return vm.totalComOCliente
      ? <Vazio icone="search" titulo="Nada nesta busca" texto="Troque a busca." />
      : <Vazio icone="clock" titulo="Nenhum pedido esperando o cliente" texto="Quando a equipe responde e fica esperando a resposta do cliente, o pedido vem para cá." />;
  }
  return (
    <div className="table-wrap">
      <table className="table-compact setor-fila">
        <thead><tr><th>Empresa</th><th>Pedido</th>{vm.mostraResponsavel && <th className="setor-so-pc">Responsável</th>}<th>Sem resposta</th></tr></thead>
        <tbody>
          {vm.comOCliente.map(l => (
            <tr key={l.chave} className="linha-abre" tabIndex={0} onClick={() => vm.abrirPedido(l.id)} onKeyDown={e => { if (e.key === 'Enter') vm.abrirPedido(l.id); }}>
              <td className="wrap"><EmpresaDaLinha codigo={l.codigo} nome={l.empresa} /></td>
              <td className="wrap"><span className="setor-oque">{l.oQue}</span> <b>{l.titulo}</b>{l.detalhe && <span className="hint setor-linha2">{l.detalhe}</span>}</td>
              {vm.mostraResponsavel && <td className="fraco setor-so-pc">{l.responsavel}</td>}
              <td><Espera tom={l.tom} texto={l.espera} title={'Respondido em ' + l.desdeCompleto} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Concluidos({ vm }: { vm: Vm }) {
  if (!vm.concluidos.length) {
    return vm.totalConcluidos
      ? <Vazio icone="search" titulo="Nada nesta busca" texto="Troque a busca." />
      : <Vazio icone="checkCircle" titulo="Nenhum pedido concluído ainda" texto="Os pedidos atendidos ficam guardados aqui." />;
  }
  return (
    <>
      <div className="table-wrap">
        <table className="table-compact setor-fila">
          <thead><tr><th>Empresa</th><th>Pedido</th><th>Concluído</th></tr></thead>
          <tbody>
            {vm.concluidos.map(l => (
              <tr key={l.chave} className="linha-abre" tabIndex={0} onClick={() => vm.abrirPedido(l.id)} onKeyDown={e => { if (e.key === 'Enter') vm.abrirPedido(l.id); }}>
                <td className="wrap"><EmpresaDaLinha codigo={l.codigo} nome={l.empresa} /></td>
                <td className="wrap"><span className="setor-oque">{l.oQue}</span> <b>{l.titulo}</b>{l.detalhe && <span className="hint setor-linha2">{l.detalhe}</span>}</td>
                <td className="fraco" title={l.quandoCompleto}>{l.quando}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {vm.concluidosEscondidos > 0 && <p className="hint" style={{ marginTop: 8 }}>Os {vm.concluidos.length} mais novos. Para achar um mais antigo, use a busca.</p>}
    </>
  );
}

const SITUACAO_NO_MES = {
  falta: <Selo tom="neutro">Falta</Selo>, recusado: <Selo tom="perigo">Recusado</Selo>,
  enviado: <Selo tom="aviso">Para conferir</Selo>, conferido: <Selo tom="ok">Conferido</Selo>,
} as const;

/** Fiscal e Contábil: o que cada empresa mandou no mês, o que falta e o visto da equipe. */
function DocumentosDoMes({ vm }: { vm: Vm }) {
  return (
    <>
      <div className="tarefas-barra-topo setor-barra-do-mes">
        <SeletorMes rotulo="Mês" valor={vm.mes} onMudar={vm.setMes} />
        <MenuDeFiltro rotulo="Situação" todos="Todas as empresas" valor={vm.filtroDoMes === 'todas' ? '' : vm.filtroDoMes} mudar={v => vm.setFiltroDoMes((v || 'todas') as FiltroDoMes)} opcoes={vm.filtrosDoMes} />
      </div>
      {!vm.relacaoDoMes.length ? (
        <Vazio icone="pasta" titulo={vm.busca || vm.filtroDoMes !== 'todas' ? 'Nenhuma empresa neste filtro' : 'Nenhuma empresa com a Área do Cliente'}
          texto={vm.busca || vm.filtroDoMes !== 'todas' ? 'Troque a busca ou a situação.' : 'Os documentos do mês aparecem para as empresas que têm o link da Área do Cliente.'} />
      ) : (
        <Grupos grupos={vm.relacaoDoMes.map(m => ({ chave: String(m.codigo), codigo: m.codigo, nome: m.nome, resumo: m.resumo, fim: m.conferidos + ' de ' + m.itens.length + ' conferidos', m }))}
          conteudo={({ m }) => {
            const aviso = vm.avisoDoMes(m.codigo);
            return (
              <>
                <div className="table-wrap fat-grupo-notas">
                  <table className="table-compact">
                    <thead><tr><th>Documento</th><th>Arquivo</th><th style={{ width: 1, whiteSpace: 'nowrap' }}>Situação</th><th style={{ width: 1, whiteSpace: 'nowrap' }}>Conferido</th></tr></thead>
                    <tbody>
                      {m.itens.map(l => (
                        <tr key={l.item.id}>
                          <td className="wrap">{l.item.rotulo}</td>
                          <td className="wrap">
                            {l.arquivos.map(a => (
                              <button key={a.r.id} type="button" className="btn btn-link" title={a.r.recusa ? 'Recusado: ' + a.r.recusa.motivo : undefined}
                                onClick={() => vm.arquivo.abrir(a.r.id, m.itens.flatMap(i => i.arquivos.map(x => x.r.id)))}>
                                <OQueChegou nome={a.r.nome} rotulo={a.nome} />
                              </button>
                            ))}
                          </td>
                          <td>{SITUACAO_NO_MES[l.situacao]}</td>
                          <td style={{ textAlign: 'center' }}>
                            <input type="checkbox" aria-label={'Conferido: ' + l.item.rotulo + ', ' + m.nome} checked={l.situacao === 'conferido'} disabled={l.peloArquivo}
                              title={l.peloArquivo ? 'Aprovado no arquivo' : undefined} onChange={e => vm.conferir(m, l.item, e.target.checked)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="setor-grupo-pe">
                  {aviso && <button type="button" className="btn" onClick={() => vm.abrirPedido(aviso)}><Icone nome="mensagem" width={16} height={16} />Responder ao aviso do cliente</button>}
                  <button type="button" className="btn btn-outline" onClick={() => vm.enviar.abrir({ codigo: m.codigo, nome: m.nome })}><Icone nome="upload" width={16} height={16} />Enviar a esta empresa</button>
                </div>
              </>
            );
          }} />
      )}
    </>
  );
}

/** DP: o que o cliente recebe do DP no mês (a pasta DEPARTAMENTO PESSOAL de cada empresa vai para o RH da Área do Cliente). */
function DocumentosDoDp({ vm }: { vm: Vm }) {
  return (
    <>
      <div className="tarefas-barra-topo setor-barra-do-mes">
        <SeletorMes rotulo="Mês" valor={vm.mes} onMudar={vm.setMes} />
        <MenuDeFiltro rotulo="Situação" todos="Todas as empresas" valor={vm.filtroDoDp === 'todas' ? '' : vm.filtroDoDp} mudar={v => vm.setFiltroDoDp((v || 'todas') as typeof vm.filtroDoDp)} opcoes={vm.filtrosDoDp} />
        <span className="hint setor-dica">O que está na pasta do DP do mês aparece para o cliente no RH da Área dele.</span>
      </div>
      {vm.carregandoMes ? <Esqueleto linhas={6} /> : !vm.dpDoMes.length ? (
        <Vazio icone="pasta" titulo={vm.busca || vm.filtroDoDp !== 'todas' ? 'Nenhuma empresa neste filtro' : 'Nenhuma empresa com a Área do Cliente'}
          texto={vm.busca || vm.filtroDoDp !== 'todas' ? 'Troque a busca ou a situação.' : 'Os documentos do DP aparecem para as empresas que têm o link da Área do Cliente.'} />
      ) : (
        <Grupos grupos={vm.dpDoMes.map(d => ({ chave: String(d.codigo), codigo: d.codigo, nome: d.nome, resumo: d.resumo || 'Nada do DP neste mês', fim: d.total ? (d.total === 1 ? '1 arquivo' : d.total + ' arquivos') : '', d }))}
          conteudo={({ d }) => (
            <>
              {d.grupos.length > 0 && (
                <div className="table-wrap fat-grupo-notas">
                  <table className="table-compact">
                    <thead><tr><th style={{ width: 1, whiteSpace: 'nowrap' }}>O que é</th><th>Arquivo</th><th className="num" style={{ width: 1, whiteSpace: 'nowrap' }}>Tamanho</th></tr></thead>
                    <tbody>
                      {d.grupos.flatMap(g => g.arquivos.map((a, i) => (
                        <tr key={a.id}>
                          <td style={{ whiteSpace: 'nowrap' }}>{i === 0 ? g.rotulo : ''}</td>
                          <td className="wrap"><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><IconeDeArquivo formato={formatoPeloNome(a.nome)} tamanho={18} />{a.nome}</span></td>
                          <td className="num">{vm.tamanho(a.tamanho)}</td>
                        </tr>
                      )))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="setor-grupo-pe">
                {!d.total && <span className="hint">Nenhum arquivo do DP na pasta desta empresa neste mês.</span>}
                <button type="button" className="btn btn-outline" onClick={() => vm.enviar.abrir({ codigo: d.codigo, nome: d.nome }, 'dp')}><Icone nome="upload" width={16} height={16} />Enviar a esta empresa</button>
              </div>
            </>
          )} />
      )}
    </>
  );
}

/** O que eu mandei ao cliente por aqui, com o que aconteceu com cada arquivo. */
function Enviados({ vm }: { vm: Vm }) {
  if (!vm.enviados.length) {
    return vm.totalEnviados
      ? <Vazio icone="search" titulo="Nada nesta busca" texto="Troque a busca." />
      : <Vazio icone="upload" titulo="Você ainda não enviou nada ao cliente por aqui" texto="O arquivo vai para a pasta ÁREA DO CLIENTE › DO ESCRITÓRIO da empresa, e o cliente vê em Documentos, em até 30 minutos.">
          <button type="button" className="btn btn-primary" onClick={() => vm.enviar.abrir()}><Icone nome="upload" width={16} height={16} />Enviar ao cliente</button>
        </Vazio>;
  }
  return (
    <div className="table-wrap">
      <table className="table-compact setor-fila">
        <thead><tr><th>Empresa</th><th>Arquivo</th><th className="setor-so-pc">Área</th><th>Situação</th><th>Quando</th></tr></thead>
        <tbody>
          {vm.enviados.map(x => (
            <tr key={x.id}>
              <td className="wrap"><EmpresaDaLinha codigo={x.codigo} nome={x.empresa} /></td>
              <td className="wrap"><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><IconeDeArquivo formato={formatoPeloNome(x.nome)} tamanho={18} />{x.nome}</span></td>
              <td className="setor-so-pc">{x.comoGuia ? <span className="badge badge-conferido" title="Lida como guia: está em Minhas guias, na Área do Cliente">Guia {x.comoGuia}</span> : x.imposto ? 'Imposto' : x.areaRotulo}</td>
              <td>{x.situacao === 'pronto' && x.soNoDrive ? <Selo tom="aviso" title={ac.porQueSoNoDrive(x.soNoDrive)}>Só no Drive</Selo>
                : x.situacao === 'pronto' && x.avisoDaGuia ? <Selo tom="aviso" title={'Esta guia ' + x.avisoDaGuia + '.'}>Confira</Selo>
                : x.situacao === 'pronto' ? <Selo tom="ok" title="Está na Área do Cliente">Enviado</Selo>
                : x.situacao === 'erro' ? <Selo tom="perigo" title={x.erro}>Não foi</Selo> : <Selo tom="aviso">Na fila do robô</Selo>}</td>
              <td className="fraco" title={x.quandoCompleto}>{x.quando}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
