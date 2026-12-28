import { arquivoFisico as af } from '@nads/core';
import { CampoEscolha } from '@nads/ui';

const comOAtual = (lista: readonly number[], atual: number | null) => (atual == null || lista.includes(atual) ? [...lista] : [...lista, atual]).sort((a, b) => a - b);

/** A prateleira e a fileira, em dois campos. `comContagem`: cada fileira diz quantas caixas já tem (quem move quer saber onde cabe). */
export function EscolherLugar({ mapa, prateleira, fileira, mudar, comContagem }: { mapa: af.MapaDoArquivo; prateleira: number | null; fileira: number | null; mudar: (l: Partial<af.Lugar>) => void; comContagem?: boolean }) {
  const contadas = new Map(comContagem && prateleira != null ? af.opcoesDeFileira(mapa, prateleira).map(o => [o.fileira, o.rotulo]) : []);
  return (
    <>
      <div className="field">
        <span className="field-rotulo">Prateleira</span>
        <CampoEscolha rotulo="Prateleira" valor={prateleira == null ? '' : String(prateleira)} onMudar={v => mudar({ prateleira: Number(v) })}
          opcoes={comOAtual(mapa.prateleiras, prateleira).map(n => ({ valor: String(n), rotulo: 'Prateleira ' + n }))} />
      </div>
      <div className="field">
        <span className="field-rotulo">Fileira</span>
        <CampoEscolha rotulo="Fileira" valor={fileira == null ? '' : String(fileira)} onMudar={v => mudar({ fileira: Number(v) })}
          opcoes={comOAtual(mapa.fileiras, fileira).map(n => ({ valor: String(n), rotulo: contadas.get(n) ?? 'Fileira ' + n }))} />
      </div>
    </>
  );
}
