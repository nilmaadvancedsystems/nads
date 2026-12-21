// Os Extratos das maquininhas: um bloco por bandeira (a logo e o nome) com a grade dos meses embaixo, como os bancos na
// Importação (GradeDeMeses).
import type { conciliadorzinho as cz } from '@nads/core';
import { Alerta, LOGOS_BANDEIRAS } from '@nads/ui';
import { AcoesDoTopo } from '../../../../../../comum/topo';
import { GradeDeMeses } from './GradeDeMeses';
import { useExtratosDasBandeiras } from './useExtratosDasBandeiras';

export function ExtratosDasBandeiras() {
  const vm = useExtratosDasBandeiras();
  return (
    <section>
      <AcoesDoTopo>
        <button className="btn btn-primary" type="button" disabled={!vm.podeContinuar} onClick={vm.continuar}>Continuar para notas fiscais</button>
      </AcoesDoTopo>

      {vm.falhas.length > 0 && (
        <Alerta titulo={vm.falhas.length === 1 ? 'Não foi possível ler um dos arquivos' : 'Não foi possível ler ' + vm.falhas.length + ' dos arquivos'} onFechar={vm.fecharFalhas}>
          {vm.falhas.map((f, i) => <p key={i} className="alert-text"><b>{f.nome}</b>: {f.motivo}</p>)}
        </Alerta>
      )}

      {vm.linhas.map(l => (
        <div key={l.id} className="imp-bloco">
          <div className="imp-linha">
            <span className="imp-ico imp-logo bandeira-logo-linha" aria-hidden="true" dangerouslySetInnerHTML={{ __html: LOGOS_BANDEIRAS[l.id as cz.IdBandeira] }} />
            <div className="imp-txt">
              <span><b>{l.rotulo}</b></span>
              <span className="hint">{vm.dicaDoArquivo(l.rotulo)}{l.lancamentos > 0 ? ' · ' + l.lancamentos.toLocaleString('pt-BR') + ' lançamentos' : ''}</span>
            </div>
          </div>
          <GradeDeMeses grade="bandeiras" linha="Extrato" titulo={m => 'Extrato da ' + l.rotulo + ' de ' + m} celulas={l.meses} aceitar={vm.aceitar} formatos="PDF ou Excel"
            onArquivos={(mes, fs) => vm.subir(l.id, mes, fs)} onExcluir={mes => vm.excluir(l.id, mes)} />
        </div>
      ))}
    </section>
  );
}
