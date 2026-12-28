// Financeiro › Boletos (10/11/2026): o lote de boletos de honorários do mês. Os PDFs prontos sobem aqui; cada linha mostra o
// cliente, o valor e o vencimento do PDF, para quem vai e a situação (com o motivo, quando trava ou deu erro). Só um Diretor dispara.
// Em 19/11/2026: o Emitir pelo Efí (o boleto com Pix dos clientes do mês; o robô emite e põe aqui) e a faixa dos pedidos —
// só no modo desenvolvedor por enquanto ("deixa só no dev pro enquanto"), até o teste na homologação do Efí.
import { financeiro, formatos, robos } from '@nads/core';
import { BotaoAcao, BotaoIcone, CampoArquivos, Icone, LogoWhatsApp, MenuSuspenso, Segmentado, SeletorMes, useCarregando, Vazio } from '@nads/ui';
import { useState } from 'react';
import { useModoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';
import { dataBr } from './formatosDaNota';
import { JanelaDosContratos } from './JanelaDosContratos';
import { JanelaDoBoleto } from './JanelaDoBoleto';
import { useBoletosDoEfi } from './useBoletosDoEfi';
import { CLASSE_DA_SITUACAO, FILTROS_DO_LOTE, useLoteDeBoletos, type LinhaDoLote } from './useLoteDeBoletos';

/** o motivo embaixo do nome: o erro do envio, o que trava, o aviso e, sem nada disso, o nome do arquivo */
function Motivo({ l }: { l: LinhaDoLote }) {
  const erro = l.boleto.envio?.status === 'erro' ? l.boleto.envio.erro : '';
  // o e-mail saiu e o WhatsApp não (17/12/2026): o porquê, para corrigir o número no Contato da empresa
  const semZap = l.boleto.envio?.status === 'enviado' && l.boleto.envio.whatsapp?.semEnvio ? 'WhatsApp: ' + l.boleto.envio.whatsapp.semEnvio : '';
  const trava = erro || semZap || l.conferencia.pendencias[0];
  const mais = l.conferencia.pendencias.length + l.conferencia.avisos.length - 1;
  if (trava) return <span className="fgts-pedido-erro fin-corta" title={[erro, ...l.conferencia.pendencias].filter(Boolean).join('\n')}>{trava}</span>;
  if (l.conferencia.avisos[0]) return <span className="fraco fin-corta" title={l.conferencia.avisos.join('\n')}>{l.conferencia.avisos[0]}{mais > 0 ? ` (+${mais})` : ''}</span>;
  return <span className="fraco fin-corta" title={l.boleto.arquivo}>{l.boleto.arquivo}</span>;
}

/** para quem foi: os e-mails e, pedido pelo WhatsApp (17/12/2026), a logo e o número que entrou na fila */
function ParaQuem({ b }: { b: financeiro.BoletoDoLote }) {
  const via = b.envio?.via;
  const w = b.envio?.whatsapp;
  const numero = w?.para ? robos.numeroFormatado(w.para) + (w.teste ? ' (teste)' : '') : 'WhatsApp do cadastro';
  const emails = b.destinatarios.join(', ');
  if (via === 'whatsapp') return <span className="fin-corta fin-via-zap" title={numero}><LogoWhatsApp />{numero}</span>;
  return (
    <span className="fin-corta" title={emails + (via === 'ambos' ? ' · ' + numero : '')}>
      {via === 'ambos' && <span className="fin-via-zap"><LogoWhatsApp /></span>}
      {b.destinatarios[0] || '—'}{b.destinatarios.length > 1 ? ` +${b.destinatarios.length - 1}` : ''}
    </span>
  );
}

export function Boletos() {
  const vm = useLoteDeBoletos();
  const efi = useBoletosDoEfi(vm.competencia, vm.contratosNoLote);
  const [dev] = useModoDesenvolvedor();
  // a janela Clientes dos honorários (o valor de cada um): Honorários saiu do menu em 30/10/2026
  const [gerenciando, setGerenciando] = useState(false);
  useCarregando(vm.carregando);
  const r = vm.resumo;
  const numeros = [
    { rotulo: 'No lote', valor: String(r.total), tom: 'neutro', icone: 'briefcase' },
    { rotulo: 'Prontos', valor: String(r.prontos), tom: 'ok', icone: 'check' },
    { rotulo: 'Pendentes', valor: String(r.pendentes), tom: 'aviso', icone: 'alert' },
    { rotulo: 'A disparar', valor: formatos.reais(r.aDisparar), tom: 'info', icone: 'dinheiro' },
  ] as const;
  const quantos = vm.algumaMarcada ? vm.quantasMarcadas : vm.quantasProntas;
  const dicaDoDisparo = !vm.podeDisparar ? 'Só um Diretor pode disparar' : vm.algumaMarcada ? (vm.quantasMarcadas ? 'Dispara os prontos entre os marcados' : 'Nenhum dos marcados está pronto') : 'Dispara todos os boletos prontos';
  return (
    <section>
      {vm.aberta && <JanelaDoBoleto vm={vm} linha={vm.aberta} />}
      {gerenciando && <JanelaDosContratos fechar={() => setGerenciando(false)} />}

      <div className="tarefas-barra-topo fin-barra">
        <SeletorMes valor={vm.competencia} onMudar={vm.setCompetencia} rotulo="Competência" />
        <Segmentado valor={vm.filtro} opcoes={FILTROS_DO_LOTE} onMudar={vm.setFiltro} />
        <label className="busca-curta">
          <Icone nome="search" />
          <input type="text" placeholder="Buscar cliente" aria-label="Buscar cliente, arquivo ou e-mail" value={vm.busca}
            onChange={e => vm.setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') vm.setBusca(''); }} />
        </label>
        <span className="tarefas-barra-espaco" />
        {vm.exemplos && <span className="badge badge-neutral">Exemplos</span>}
        {vm.lendo && <span className="fraco">{vm.lendo.gravando ? 'Salvando' : 'Lendo'} {vm.lendo.feitos} de {vm.lendo.total}…</span>}
        {/* os que subiram sem cliente: lê o PDF de novo e acha pelo CNPJ, pelo código no nome do arquivo ou pelo sacado (10/11/2026) */}
        {vm.quantosSemCliente > 0 && (
          <BotaoAcao className="btn btn-outline" carregando={!!vm.achando} textoCarregando={vm.achando ? `Achando ${vm.achando.feitos} de ${vm.achando.total}…` : 'Achando…'}
            disabled={!!vm.lendo} onClick={() => void vm.acharClientes()} title="Lê de novo os boletos sem cliente e acha o cliente pelo CNPJ, pelo código no nome do arquivo ou pelo nome do sacado">
            <Icone nome="search" />Achar clientes · {vm.quantosSemCliente}
          </BotaoAcao>
        )}
        <MenuSuspenso rotulo="Mais" titulo="O valor e o dia de vencimento de cada cliente" direita largura={240}
          itens={[{ rotulo: 'Gerenciar clientes', icone: 'briefcase', onClick: () => setGerenciando(true) }]} />
        {/* o boleto com Pix pelo Efí (19/11/2026): os clientes do mês ainda sem boleto; o robô emite e o boleto entra na lista */}
        {dev && <span title={efi.podem ? 'Emite pelo Efí o boleto com Pix de cada cliente do mês ainda sem boleto' : 'Nenhum cliente do mês sem boleto (ativo, com valor e CNPJ, em aberto)'}>
          <BotaoAcao className="btn btn-outline" carregando={efi.pedindo} textoCarregando="Pedindo…" disabled={!efi.podem} onClick={efi.emitir}>
            <Icone nome="dinheiro" />Emitir pelo Efí{efi.podem ? ' · ' + efi.podem : ''}
          </BotaoAcao>
        </span>}
        {vm.temLinhas && <CampoArquivos id="boletos-subir" compacto aceitar=".pdf" rotulo="Subir mais boletos (PDF)" desabilitado={!!vm.lendo} onEscolher={fs => void vm.subir(fs)} />}
        {/* a exclusão em lote (10/11/2026): os marcados que ainda não saíram, com a confirmação */}
        {vm.quantasParaExcluir > 0 && (
          <button type="button" className="btn btn-outline btn-danger" onClick={() => void vm.excluirMarcados()} title="Exclui os boletos marcados, os já enviados também">
            <Icone nome="lixeira" width={16} height={16} />Excluir · {vm.quantasParaExcluir}
          </button>
        )}
        <span title={dicaDoDisparo}>
          <BotaoAcao carregando={vm.disparando} textoCarregando="Pedindo…" disabled={!vm.podeDisparar || !quantos} onClick={() => void vm.disparar()}>
            <Icone nome="aviao" />Disparar{quantos ? ' · ' + quantos : ''}
          </BotaoAcao>
        </span>
      </div>
      {vm.erro && <p className="registro-dica registro-dica-erro"><Icone nome="alert" />{vm.erro}</p>}
      {efi.emDobro.map(x => (
        <p key={x.nome} className="registro-dica registro-dica-erro"><Icone nome="alert" />{x.nome}: {x.aviso}</p>
      ))}
      {dev && efi.situacao && (
        <p className={'registro-dica' + (efi.situacao.erros.length ? ' registro-dica-erro' : '')} title={efi.situacao.erros.map(e => e.nome + ': ' + e.erro).join('\n')}>
          <Icone nome={efi.situacao.erros.length ? 'alert' : 'clock'} />
          {[
            efi.situacao.andando ? efi.situacao.andando + (efi.situacao.andando === 1 ? ' boleto sendo emitido' : ' boletos sendo emitidos') + ' no Efí' : '',
            efi.situacao.erros.length ? (efi.situacao.erros.length === 1 ? efi.situacao.erros[0].nome + ': ' + efi.situacao.erros[0].erro : efi.situacao.erros.length + ' com erro no Efí (passe o mouse)') : '',
            efi.situacao.testes ? efi.situacao.testes + (efi.situacao.testes === 1 ? ' boleto de teste' : ' boletos de teste') + ' (homologação do Efí: não entram na lista)' : '',
          ].filter(Boolean).join(' · ')}
        </p>
      )}

      <div className="stat-grid dp-numeros fin-numeros">
        {numeros.map(n => (
          <div key={n.rotulo} className={'stat painel-numero painel-' + n.tom}>
            <span className="painel-numero-icone" aria-hidden="true"><Icone nome={n.icone} /></span>
            <p className="stat-label">{n.rotulo}</p>
            <p className="stat-value num">{n.valor}</p>
          </div>
        ))}
      </div>

      {!vm.carregando && !vm.temLinhas ? (
        <div className="card">
          <Vazio icone="recibo" titulo={'Nenhum boleto de ' + financeiro.competenciaBr(vm.competencia)}>
            <CampoArquivos id="boletos-subir" aceitar=".pdf" rotulo={vm.lendo ? `${vm.lendo.gravando ? 'Salvando' : 'Lendo'} ${vm.lendo.feitos} de ${vm.lendo.total}…` : 'Escolher os boletos (PDF)'} desabilitado={!!vm.lendo} onEscolher={fs => void vm.subir(fs)} />
          </Vazio>
        </div>
      ) : !vm.carregando && !vm.linhas.length ? (
        <Vazio icone="recibo" titulo="Nenhum boleto com isso">
          <button type="button" className="btn btn-outline" onClick={vm.limparFiltros}>Limpar a busca e o filtro</button>
        </Vazio>
      ) : (
        <div className="table-wrap">
          <table className="dp-tabela fgts-tabela">
            <thead>
              <tr>
                <th className="fgts-marca"><input type="checkbox" checked={vm.todasMarcadas} onChange={e => vm.marcarTodas(e.target.checked)} aria-label="Marcar todos da tela" title="Marcar todos da tela (menos os que o robô está enviando)" /></th>
                <th>Cód.</th><th>Cliente</th><th className="fin-direita">Valor</th><th>Vencimento</th><th>Para</th><th>Situação</th><th />
              </tr>
            </thead>
            <tbody>
              {!vm.carregando && vm.linhas.map(l => {
                const b = l.boleto, c = l.conferencia;
                return (
                  <tr key={b.id} className={'dp-linha' + (c.situacao === 'enviado' ? ' feita' : '')}>
                    <td className="fgts-marca"><input type="checkbox" checked={vm.marcada(b.id)} disabled={!vm.podeExcluir(l)} onChange={() => vm.alternar(b.id)} aria-label={'Marcar ' + (l.contrato?.nome || b.arquivo)} /></td>
                    <td><span className="emp-cod">{l.contrato?.codigo || '—'}</span></td>
                    <td className="dp-cliente">
                      <span className="dp-cliente-nome" title={l.contrato?.nome}>{l.contrato?.nome || 'Sem cliente'}</span>
                      <Motivo l={l} />
                    </td>
                    <td className="fin-direita num">{b.valor == null ? '—' : formatos.reais(b.valor)}</td>
                    <td className="num">{b.vencimento ? dataBr(b.vencimento) : '—'}</td>
                    <td><ParaQuem b={b} /></td>
                    <td><span className={CLASSE_DA_SITUACAO[c.situacao]}>{financeiro.ROTULO_DA_SITUACAO_DO_BOLETO[c.situacao]}</span></td>
                    <td className="fin-direita">
                      <span className="fin-acoes-da-linha">
                        {/* mandar de novo o que já saiu, quantas vezes precisar (10/11/2026) */}
                        {vm.podeReenviar(l) && <BotaoIcone icone="repeat" titulo={'Enviar de novo para ' + b.destinatarios.join(', ')} disabled={vm.disparando} onClick={() => void vm.reenviar(l)} />}
                        <button type="button" className="btn btn-outline" onClick={() => vm.abrir(b.id)}>Revisar</button>
                        {/* excluir direto da linha (10/11/2026: "precisa de um botao para excluir o documento"); pergunta antes */}
                        {vm.podeExcluir(l) && <BotaoIcone icone="lixeira" titulo={'Excluir ' + b.arquivo} onClick={() => void vm.excluir(l)} />}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
