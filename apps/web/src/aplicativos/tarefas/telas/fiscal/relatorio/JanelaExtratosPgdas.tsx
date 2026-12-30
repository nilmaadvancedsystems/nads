// Fiscal › Relatório › Extratos do PGDAS-D (15/12/2026): a janela que lê os extratos do Simples, confere os números e desenha o
// relatório de uma página para o cliente (useExtratosPgdas). Abre, baixa e envia o PDF: o envio entrega os PDFs ao robô, que
// manda ao e-mail do cliente (liberado em 18/12/2026; de 16/12 até então, só ao escritório). Com a regra do IBS/CBS não
// validada, o relatório sai marcado RASCUNHO e nunca vai ao cliente.
import { formatos } from '@nads/core';
import { BotaoAcao, BotaoIcone, CampoArquivos, Icone } from '@nads/ui';
import { useState } from 'react';
import { JanelaLateral } from '../../janela/JanelaLateral';
import { nomeDoRelatorio, useExtratosPgdas, type ExtratoLido } from './useExtratosPgdas';

const STATUS_DO_LOTE: Record<string, string> = { enviando: 'Subindo os PDFs…', disparar: 'Na fila do robô…', disparando: 'O robô está enviando…', disparado: 'Pronto', erro: 'Não deu' };
const NIVEL: Record<string, string> = { erro: 'badge badge-parada', aviso: 'badge badge-warn', info: 'badge badge-neutral' };

function Conferencia({ x }: { x: ExtratoLido }) {
  if (x.erro) return <span className="badge badge-parada" title={x.erro}>{x.erro}</span>;
  const relevantes = x.conferencia.filter(a => a.nivel !== 'info');
  if (!relevantes.length) return <span className="badge badge-neutral" title="Os totais do extrato fecham">Conferido</span>;
  return (
    <span className="dp-guia-vence">
      {relevantes.map(a => <span key={a.codigo} className={NIVEL[a.nivel]} title={a.texto}>{a.nivel === 'erro' ? 'Erro: ' : ''}{a.texto}</span>)}
    </span>
  );
}

export function JanelaExtratosPgdas({ fechar }: { fechar: () => void }) {
  const vm = useExtratosPgdas();
  const [topico, setTopico] = useState<'extratos'>('extratos');
  const comPdf = vm.lista.filter(x => x.pdf).length;
  // sem o cliente no Cadastro (os que já foram enviados não contam)
  const deFora = vm.lista.filter(x => x.pdf && !x.codigo && !vm.enviados.has(x.id)).length;
  return (
    <JanelaLateral rotulo="Extratos do PGDAS-D" topico={topico} mudar={setTopico} fechar={fechar} classe="fgts-janela guias-janela"
      topicos={[{ id: 'extratos', rotulo: 'Extratos', icone: 'relatorio', contador: vm.lista.length }]}
      resumo={<div className="usuario-quem"><b>Fiscal › Simples Nacional</b><span className="fraco">relatório de uma página para o cliente</span></div>}>
      <div className="card">
        <h3>Subir os extratos</h3>
        <div className="dp-lote-subir" onDragOver={ev => ev.preventDefault()} onDrop={ev => { ev.preventDefault(); void vm.subir(Array.from(ev.dataTransfer.files)); }}>
          {vm.lendo
            ? <p className="hint">Lendo {vm.lendo.feitos} de {vm.lendo.total}…</p>
            : <CampoArquivos id="fiscal-extratos-pgdas" aceitar=".pdf" rotulo="Arraste os extratos do PGDAS-D (PDF) para cá ou escolha" onEscolher={fs => void vm.subir(fs)} />}
        </div>
        <p className="hint dp-lote-texto">O sistema lê cada extrato aqui na tela, confere se os totais fecham e monta o relatório de uma página. O extrato com número que não fecha não gera relatório. O envio vai para o e-mail de cada cliente no Cadastro.</p>
      </div>
      {vm.lote && (
        <div className="card">
          <div className="dp-lote-topo">
            <h3>Envio · {STATUS_DO_LOTE[vm.lote.status] || vm.lote.status}</h3>
            <span className="tarefas-barra-espaco" />
            {['disparado', 'erro'].includes(vm.lote.status) && <button type="button" className="btn btn-ghost" onClick={() => void vm.fecharLote()}>Fechar</button>}
          </div>
          {vm.lote.erro && <p className="fgts-pedido-erro dp-lote-texto">{vm.lote.erro}</p>}
          <ul className="dp-lote-lista">
            {vm.lote.resultados.map(r => (
              <li key={r.chave}>
                <b>{r.empresa || r.codigo}</b>{' '}
                {r.status === 'enviado'
                  ? <span className="fraco">enviado para {r.para.join(', ')}{r.teste ? ' (teste: ' + (r.motivoDoTeste || 'só o escritório') + ')' : ''}{r.erroNoDrive ? ' · não gravou no Drive: ' + r.erroNoDrive : ''}</span>
                  : <span className="badge badge-parada">{r.erro}</span>}
              </li>
            ))}
          </ul>
          {vm.modoTeste && <p className="hint dp-lote-texto">Modo teste: nada foi para os clientes. Os relatórios chegam em {vm.emailDoTeste}.</p>}
        </div>
      )}
      {vm.lista.length > 0 && (
        <div className="card">
          <div className="dp-lote-topo">
            <h3>{comPdf} de {vm.lista.length} {vm.lista.length === 1 ? 'relatório pronto' : 'relatórios prontos'}</h3>
            <span className="tarefas-barra-espaco" />
            <button type="button" className="btn btn-ghost" onClick={vm.limpar}>Limpar a lista</button>
            <BotaoAcao carregando={vm.enviando} textoCarregando="Enviando…" disabled={!vm.paraEnviar} onClick={() => void vm.enviar()}>
              <Icone nome="envelope" width={16} height={16} />Enviar aos clientes{vm.paraEnviar ? ' · ' + vm.paraEnviar : ''}
            </BotaoAcao>
          </div>
          {deFora > 0 && (
            <p className="hint dp-lote-texto">
              {deFora === 1 ? '1 relatório fica' : deFora + ' relatórios ficam'} de fora do envio: o cliente não foi achado no Cadastro pelo CNPJ. Confira o CNPJ no Cadastro da empresa.
            </p>
          )}
          <div className="table-wrap">
            <table className="dp-tabela dp-tabela-guias">
              <thead>
                <tr><th>Cliente</th><th>Apuração</th><th className="num">RBT12</th><th className="num">DAS</th><th className="dp-tabela-acao" aria-label="Ações" /></tr>
              </thead>
              <tbody>
                {vm.lista.map(x => (
                  <tr key={x.id}>
                    <td className="dp-cliente">
                      <span className="dp-cliente-nome" title={x.empresa || x.nome}>{x.empresa || x.nome}</span>
                      <span className="fraco">{x.codigo ? x.codigo + ' · cadastro: ' + x.clienteNome : x.cnpj ? x.cnpj + ' · não achei no Cadastro pelo CNPJ' : x.nome}</span>
                      {x.codigo > 0 && !x.email && <span className="fraco">sem e-mail no cadastro</span>}
                      <Conferencia x={x} />
                    </td>
                    <td>{x.periodo || '—'}{x.rascunho && x.pdf ? <span className="badge badge-warn" title={'A regra do IBS/CBS de ' + x.periodo.slice(-4) + ' ainda não foi validada: vai só para o escritório'}>Rascunho</span> : null}{vm.enviados.has(x.id) && <span className="badge badge-ok">Enviado</span>}
                      {vm.repetidos.has(x.id) && <span className="badge badge-neutral" title="O mesmo extrato já está na lista: só um é enviado">Repetido</span>}
                      {vm.emConflito.has(x.id) && <span className="badge badge-warn" title="Há outro extrato deste cliente e mês, com outra apuração. Tire um da lista para enviar o outro.">Dois do mesmo mês: tire um</span>}</td>
                    <td className="num">{x.pdf || !x.erro ? formatos.reais(x.rbt12) : ''}</td>
                    <td className="num">{x.das != null ? formatos.reais(x.das) + (x.vencimento ? ' · ' + x.vencimento : '') : ''}</td>
                    <td className="dp-tabela-acao">
                      {x.pdf && <BotaoIcone icone="search" titulo={'Abrir ' + nomeDoRelatorio(x)} onClick={() => vm.abrir(x)} />}
                      {x.pdf && <BotaoIcone icone="fileDown" titulo="Baixar o PDF" onClick={() => vm.baixar(x)} />}
                      <BotaoIcone icone="x" titulo="Tirar da lista" onClick={() => vm.tirar(x.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </JanelaLateral>
  );
}
