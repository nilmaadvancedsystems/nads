// O planilhão da Área do Cliente (30/12/2026: "Depois coloque um planilhao com o check de cada um que foi conferido e aceito, para
// que todos os setores tenham acesso a suas empresas e o contabil pode deixar mostrando todas as empresas"): uma linha por empresa,
// uma coluna por documento, os três setores lado a lado. O check verde é o conferido e aceito; clicar na casa abre o documento. Só
// desenha: o estado vem de useAreaDoSetor.ts.
import { Icone, IconeDeArquivo, Vazio, formatoPeloNome } from '@nads/ui';
import { JanelaPequena, EmpresaDaLinha, Selo } from '../base/Base';
import { OQueChegou } from './OQueChegou';
import type { CasaDoPlanilhao } from './regras';
import type { useAreaDoSetor } from './useAreaDoSetor';

type Vm = ReturnType<typeof useAreaDoSetor>;

const Feito = () => <Icone nome="checkCircle" width={18} height={18} className="plan-feito" />;

function Casa({ c, abrir }: { c: CasaDoPlanilhao | null; abrir: () => void }) {
  if (!c || c.situacao === 'nada') return null;
  return (
    <button type="button" className={'plan-casa plan-' + c.situacao} title={c.dica} aria-label={c.dica} onClick={abrir}>
      {c.situacao === 'conferido' ? <Feito /> : c.situacao === 'conferir' ? 'Conferir' : c.situacao === 'recusado' ? 'Recusado' : c.parte || '–'}
    </button>
  );
}

export function Planilhao({ vm }: { vm: Vm }) {
  const p = vm.planilhao;
  if (!p.linhas.length) {
    return p.vazio
      ? <Vazio icone="pasta" titulo="Nenhuma empresa com a Área do Cliente" texto="Aparecem aqui as empresas que têm o link da Área do Cliente." />
      : <Vazio icone="search" titulo="Nenhuma empresa neste filtro" texto="Troque a busca ou a situação." />;
  }
  const inicio = (g: { colunas: { id: string }[] }, id: string) => (g.colunas[0].id === id ? ' plan-inicio' : '');
  return (
    <div className="table-wrap plan">
      <table className="table-compact">
        <thead>
          <tr className="plan-setores">
            <th rowSpan={2} className="plan-empresa">Empresa</th>
            {p.grupos.map(g => <th key={g.setor} colSpan={g.colunas.length} scope="colgroup" className={'plan-inicio' + (g.meu ? ' plan-meu' : '')}>{g.rotulo}</th>)}
          </tr>
          <tr className="plan-colunas">{p.grupos.flatMap(g => g.colunas.map(c => <th key={c.id} className={'plan-centro' + inicio(g, c.id)}>{c.rotulo}</th>))}</tr>
        </thead>
        <tbody>
          {p.linhas.map(l => (
            <tr key={l.codigo}>
              <td className="plan-empresa">
                <span className="plan-nome" title={l.codigo + ' · ' + l.nome}><EmpresaDaLinha codigo={l.codigo} nome={l.nome} /></span>
                {l.aviso && <button type="button" className="plan-aviso" title="O cliente avisou que terminou de mandar. Clique para responder." aria-label={'Responder ao aviso de ' + l.nome} onClick={() => vm.abrirPedido(l.aviso)}><Icone nome="mensagem" width={16} height={16} /></button>}
              </td>
              {p.grupos.flatMap(g => g.colunas.map(c => {
                const doDp = g.setor === 'dp' ? l.doDp(c.id) : 0;
                const casa = g.setor === 'dp' ? null : l.casa(c.id);
                return (
                  <td key={c.id} className={'plan-centro' + inicio(g, c.id)}>
                    {g.setor !== 'dp' ? <Casa c={casa} abrir={() => casa && p.abrirCasa(l.codigo, casa)} />
                      : p.carregandoDp ? <span className="fraco">…</span>
                      : doDp > 0 && <button type="button" className="plan-casa plan-conferido" title={c.rotulo + ': o cliente já vê no RH da Área dele'} aria-label={c.rotulo + ', ' + l.nome + ': já está com o cliente'} onClick={() => p.abrirDoDp(l.codigo, c.id)}><Feito /></button>}
                  </td>
                );
              }))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SITUACAO = {
  falta: <Selo tom="neutro">Falta</Selo>, recusado: <Selo tom="perigo">Recusado</Selo>,
  enviado: <Selo tom="aviso">Para conferir</Selo>, conferido: <Selo tom="ok">Conferido</Selo>,
} as const;

/** A casa aberta: cada documento com o arquivo que o cliente mandou e o "Conferido e aceito". */
export function JanelaDaCasa({ c }: { c: NonNullable<Vm['casa']> }) {
  return (
    <JanelaPequena titulo={c.titulo + ' ' + c.mes} sub={c.codigo + ' · ' + c.nome} onFechar={c.fechar}
      rodape={<><button type="button" className="btn btn-outline" onClick={c.enviar}><Icone nome="upload" width={16} height={16} />Enviar a esta empresa</button><button type="button" className="btn btn-outline" onClick={c.fechar}>Fechar</button></>}>
      <ul className="plan-itens">
        {c.itens.map(i => (
          <li key={i.item.id}>
            <div className="plan-item-topo"><b>{i.item.rotulo}</b>{SITUACAO[i.situacao]}</div>
            {i.arquivos.map(a => (
              <button key={a.r.id} type="button" className="btn btn-link plan-arquivo" title={a.r.recusa ? 'Recusado: ' + a.r.recusa.motivo : 'Abrir'} onClick={() => c.abrirArquivo(a.r.id)}><OQueChegou nome={a.r.nome} rotulo={a.nome} /></button>
            ))}
            {!i.arquivos.length && i.situacao === 'falta' && <span className="hint">O cliente ainda não mandou por aqui.</span>}
            {c.podeConferir && (i.peloArquivo
              ? <span className="hint">Aprovado no arquivo.</span>
              : <label className="plan-visto"><input type="checkbox" checked={i.situacao === 'conferido'} onChange={e => c.conferir(i.item, e.target.checked)} />Conferido e aceito</label>)}
          </li>
        ))}
        {c.doDp.map(a => <li key={a.id}><span className="plan-arquivo"><IconeDeArquivo formato={formatoPeloNome(a.nome)} tamanho={18} />{a.nome}</span></li>)}
      </ul>
      {!c.podeConferir && c.itens.length > 0 && <p className="hint">Quem confere é o {c.setor}.</p>}
    </JanelaPequena>
  );
}
