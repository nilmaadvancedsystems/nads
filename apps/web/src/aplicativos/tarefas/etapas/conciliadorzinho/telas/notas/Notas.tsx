// Etapa Notas fiscais (conciliadorZINHO.html #step-2 ~L592).
import { Alerta, CampoArquivo, Icone } from '@nads/ui';
import { MarcaAlterdata } from '../../../conferencia/telas/importacao/partes/MarcaAlterdata';
import { BarraDoRobo } from '../../../extrator/telas/tarefa/BotaoVitorDoRazao';
import { useSessao } from '../../casca/sessao';
import { useNotas } from './useNotas';
import { useVendasPeloRobo } from './useVendasPeloRobo';
import { VendasPorSegmento } from './VendasPorSegmento';

/** Com os segmentos do Cadastro (21/12/2026), a grade dos meses por segmento; sem, a planilha única de antes. */
export function Notas() {
  const s = useSessao();
  return s.estado.segmentos.length ? <VendasPorSegmento /> : <PlanilhaUnica />;
}

function PlanilhaUnica() {
  const vm = useNotas();
  const escolhido = vm.arquivoNome ? new File([], vm.arquivoNome) : null;
  const vitor = useVendasPeloRobo(f => vm.escolher(f));
  return (
    <section>
      <div className="card">
        <h3><span className="import-card-ico"><Icone nome="fileText" /></span>Planilha de vendas</h3>
        <div className="import-box-row">
          <CampoArquivo id="fVendas" arquivo={escolhido} aceitar={vm.aceitar} onEscolher={f => { void vm.escolher(f); }} />
          {vm.lendo ? <span className="hint" role="status"><span className="btn-spinner" /> Lendo…</span> : vm.info && <span className="hint">{vm.info}</span>}
        </div>
        <p className="hint">A planilha de vendas do mesmo período · .xls ou .xlsx · coluna C = Data, G = Valor Bruto, I = Histórico.</p>
        {/* o botão Vitor: o robô puxa do Alterdata o razão da conta de vendas, que é essa planilha (16/12/2026) */}
        {vitor.mostrar && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 12 }}>
            <label className="field" style={{ margin: 0 }}>
              <span>Conta contábil de vendas</span>
              <input className="input" inputMode="numeric" autoComplete="off" placeholder="ex: 40101" value={vitor.conta} disabled={vitor.robo.andando}
                onChange={e => vitor.setConta(e.target.value)} />
            </label>
            {vitor.robo.andando ? <BarraDoRobo robo={vitor.robo} titulo="a planilha de vendas" /> : (
              <button type="button" className="btn btn-outline" disabled={!vitor.podePedir} onClick={vitor.pedir}
                title={vitor.conta.trim() ? 'Puxar o razão da conta ' + vitor.conta.trim() + ' do Alterdata, no período da Tarefa' : 'Digite a conta contábil de vendas'}>
                <MarcaAlterdata />Importar · {vitor.robo.rotulo}
              </button>
            )}
            {vitor.robo.erro && <span className="ext-neg" role="alert">{vitor.robo.erro}</span>}
          </div>
        )}
      </div>

      {vm.aviso && (
        <Alerta titulo={vm.aviso.titulo} texto={vm.aviso.texto} onFechar={vm.fecharAviso}>
          {vm.aviso.outroArquivo && (
            <div style={{ marginTop: 8 }}>
              <label className="btn btn-outline" htmlFor="fVendas">Escolher outro arquivo</label>
            </div>
          )}
        </Alerta>
      )}

      {/* sem o Voltar (Vitor, 05/10/2026: tudo é navegável pela barra de cima) */}
      <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
        {vm.podeContinuar && <button className="btn btn-primary" type="button" onClick={vm.continuar}>Continuar</button>}
      </div>
    </section>
  );
}
