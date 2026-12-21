// As Notas fiscais com os segmentos do Cadastro: um bloco por segmento (Comércio, Indústria, Serviço) com a grade dos meses, como
// os extratos. Só o retorno na tela (a planilha de vendas não vai para o Drive). O botão Vitor puxa o razão da conta de vendas do
// segmento (a do Cadastro) do período todo.
import { Alerta, BotaoAcao, Icone } from '@nads/ui';
import { AcoesDoTopo } from '../../../../../../comum/topo';
import { roboDePcDoUsuario } from '../../../../dados/notasDoFiscal.firestore';
import { MarcaAlterdata } from '../../../conferencia/telas/importacao/partes/MarcaAlterdata';
import { BarraDoRobo } from '../../../extrator/telas/tarefa/BotaoVitorDoRazao';
import { useRazaoDaContaPeloRobo } from '../../../extrator/telas/tarefa/useRazaoDaContaPeloRobo';
import { useSessao } from '../../casca/sessao';
import { GradeDeMeses } from '../extratos/GradeDeMeses';
import { useVendasPorSegmento } from './useVendasPorSegmento';

function RoboDoSegmento({ conta, rotulo, importar }: { conta: string; rotulo: string; importar: (f: File) => void }) {
  const s = useSessao();
  const r = useRazaoDaContaPeloRobo({ codigo: s.empresa.codigo, empresa: s.empresa.nome, conta, meses: s.meses, importar });
  if (!roboDePcDoUsuario() || !s.empresa.codigo || !s.meses.length) return null;
  return (
    <div className="imp-acoes">
      {r.andando ? <BarraDoRobo robo={r} titulo={'as vendas do ' + rotulo.toLowerCase()} /> : (
        <button type="button" className="btn btn-outline btn-sm" disabled={!r.disponivel} onClick={() => { void r.pedir(); }}
          title={'Puxar o razão da conta ' + conta + ' do Alterdata, no período da Tarefa'}>
          <MarcaAlterdata />Importar · {r.rotulo}
        </button>
      )}
      {r.erro && <span className="ext-neg" role="alert">{r.erro}</span>}
    </div>
  );
}

export function VendasPorSegmento() {
  const vm = useVendasPorSegmento();
  return (
    <section>
      <AcoesDoTopo>
        {vm.concluiAqui
          ? <BotaoAcao className="btn btn-success" carregando={vm.conciliando} textoCarregando="Conciliando…" disabled={!vm.podeContinuar} onClick={vm.continuar}>Concluir conciliação</BotaoAcao>
          : <button className="btn btn-primary" type="button" disabled={!vm.podeContinuar} onClick={vm.continuar}>Continuar</button>}
      </AcoesDoTopo>

      {vm.falhas.length > 0 && (
        <Alerta titulo={vm.falhas.length === 1 ? 'Não foi possível ler a planilha' : 'Não foi possível ler ' + vm.falhas.length + ' planilhas'} onFechar={vm.fecharFalhas}>
          {vm.falhas.map((f, i) => <p key={i} className="alert-text"><b>{f.nome}</b>: {f.motivo}</p>)}
        </Alerta>
      )}

      {vm.linhas.map(l => (
        <div key={l.id} className="imp-bloco">
          <div className="imp-linha">
            <span className="imp-ico" aria-hidden="true"><Icone nome="fileText" /></span>
            <div className="imp-txt">
              <span><b>Vendas · {l.rotulo}</b></span>
              <span className="hint">Conta {l.conta} · .xls ou .xlsx{l.notas > 0 ? ' · ' + l.notas.toLocaleString('pt-BR') + ' notas' : ''}</span>
            </div>
            <RoboDoSegmento conta={l.conta} rotulo={l.rotulo} importar={f => vm.subir(l.id, null, [f])} />
          </div>
          <GradeDeMeses grade="segmentos" linha="Planilha" titulo={m => 'Planilha de vendas do ' + l.rotulo.toLowerCase() + ' de ' + m} celulas={l.celulas}
            aceitar={vm.aceitar} formatos=".xls ou .xlsx" onArquivos={(mes, fs) => vm.subir(l.id, mes, fs)} onExcluir={mes => vm.excluir(l.id, mes)} />
        </div>
      ))}
    </section>
  );
}
