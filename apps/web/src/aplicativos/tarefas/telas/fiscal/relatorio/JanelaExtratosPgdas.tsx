// Fiscal › Relatório › Extratos do PGDAS-D (15/12/2026): a janela que lê os extratos do Simples, confere os números e desenha o
// relatório de uma página para o cliente (useExtratosPgdas). Por enquanto só mostra, abre e baixa o PDF: o envio ao cliente
// (robô, Drive e Relatório) é a etapa seguinte, em modo teste (só o e-mail do escritório). Enquanto a regra do IBS/CBS não for
// validada pelo Fiscal, todo relatório sai marcado RASCUNHO.
import { formatos } from '@nads/core';
import { BotaoIcone, CampoArquivos } from '@nads/ui';
import { useState } from 'react';
import { JanelaLateral } from '../../janela/JanelaLateral';
import { nomeDoRelatorio, useExtratosPgdas, type ExtratoLido } from './useExtratosPgdas';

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
        <p className="hint dp-lote-texto">O sistema lê cada extrato aqui na tela, confere se os totais fecham e monta o relatório de uma página. O extrato com número que não fecha não gera relatório. Nada é enviado ao cliente por esta janela.</p>
      </div>
      {vm.lista.length > 0 && (
        <div className="card">
          <div className="dp-lote-topo">
            <h3>{comPdf} de {vm.lista.length} {vm.lista.length === 1 ? 'relatório pronto' : 'relatórios prontos'}</h3>
            <span className="tarefas-barra-espaco" />
            <button type="button" className="btn btn-ghost" onClick={vm.limpar}>Limpar a lista</button>
          </div>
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
                    <td>{x.periodo || '—'}{x.rascunho && x.pdf ? <span className="badge badge-warn" title="A regra do IBS/CBS de 2026 ainda não foi validada pelo Fiscal">Rascunho</span> : null}</td>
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
