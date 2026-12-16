// O "Dar F7 nos zerados" (09/12/2026, Vitor: "para essas contas, ao fazer o lançamento e finalizar a conta, voltar dando F7 nos
// zerados, ensina o robô isso"). Com o razão da conta na tela (o do Replicar, o do Ver o razão), o core (tarefas/regras/
// f7NosZerados.ts) acha os grupos de uma competência que somam exatamente zero e a pesquisa que deixa só as linhas de cada um na
// consulta. O botão mostra a prévia e, com o ok, manda um "conciliar" por grupo ao robô do PC. O que está em aberto fica sem F7.
import { tarefas as t } from '@nads/core';
import { Icone, useRetorno } from '@nads/ui';
import { useEffect, useMemo, useState } from 'react';
import { useGuardado } from '../../../../../comum/guardado';
import { ouvirRazoesDaConta, pedirF7, roboDePcDoUsuario, type PedidoDoRazaoDaConta } from '../../../dados/notasDoFiscal.firestore';

const ANDANDO = ['pendente', 'pendentePc', 'trabalhando'];
const MAXIMO = 30;
const brl = (n: number) => Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBR = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
const mesBR = (am: string) => am.slice(5, 7) + '/' + am.slice(0, 4);
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Mandado { id: string; competencia: string; pesquisa: string }

export function DarF7NosZerados({ codigo, empresa, conta, razao }: { codigo: number | null; empresa: string; conta: string; razao: t.RazaoDaConta | null }) {
  const { modal } = useRetorno();
  const doPc = roboDePcDoUsuario();
  const disponivel = !!doPc && !!codigo && !!empresa && /^[0-9]{1,10}$/.test(conta);
  const f = useMemo(() => (razao ? t.f7NosZerados(razao) : null), [razao]);
  const [mandados, setMandados] = useGuardado<Mandado[]>(codigo && conta ? 'f7-zerados|' + codigo + '|' + conta : null, []);
  const [doBanco, setDoBanco] = useState<PedidoDoRazaoDaConta[]>([]);
  const [falha, setFalha] = useState('');
  const [pedindo, setPedindo] = useState(false);
  useEffect(() => {
    if (!disponivel || !codigo || !mandados.length) return;
    return ouvirRazoesDaConta(codigo, setDoBanco, e => setFalha(e.message));
  }, [disponivel, codigo, mandados.length]);
  if (!disponivel || !f) return null;
  const situacao = mandados.map(m => ({ ...m, p: doBanco.find(x => x.id === m.id) || null }));
  const andando = situacao.some(s => !s.p || ANDANDO.includes(s.p.status));
  const grupos = f.grupos.slice(0, MAXIMO);

  async function dar() {
    if (!f || !grupos.length || !codigo) return;
    const linha = (g: t.GrupoZerado) => '<b>' + mesBR(g.competencia) + '</b> · ' + g.linhas.length + ' lançamentos · ' + (g.linhaALinha ? 'linha a linha (cada valor pesquisado), em ' : g.pesquisa ? 'pesquisa "' + esc(g.pesquisa) + '" de ' : 'o mês inteiro, sem pesquisa: ') + mesBR(g.de)
      + (g.ate !== g.de ? ' a ' + mesBR(g.ate) : '') + '<br><span class="hint">' + g.linhas.map(l => dataBR(l.data) + ' ' + (l.valor < 0 ? 'D' : 'C') + ' ' + brl(l.valor)).join(' · ') + '</span>';
    const ok = await modal<boolean>({
      icone: 'robo', titulo: 'Dar F7 em ' + grupos.length + ' grupo' + (grupos.length === 1 ? '' : 's') + ' que zera' + (grupos.length === 1 ? '' : 'm') + '?',
      html: ['Conta <b>' + esc(conta) + '</b>: cada grupo soma exatamente zero. O robô consulta os meses do grupo com a pesquisa, que deixa só as linhas dele (ou o mês inteiro, quando ele todo zera), marca todas e dá F7; sem uma pesquisa assim, dá F7 linha a linha, pesquisando cada valor.', '',
        ...grupos.map(linha), '',
        ...(f.fora.length ? [esc(f.fora.length + ' grupo(s) ficam de fora: ' + f.fora.map(x => mesBR(x.competencia) + ' (' + x.motivo + ')').join('; ')), ''] : []),
        esc(f.abertos + ' lançamento(s) em aberto ficam sem F7.')].join('<br>'),
      botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Dar F7', valor: true, variante: 'btn-primary' }],
    });
    if (!ok) return;
    setFalha(''); setPedindo(true);
    const novos: Mandado[] = [];
    try {
      for (const g of grupos) {
        const id = await pedirF7({ codigo, empresa, conta, de: g.de, ate: g.ate, pesquisa: g.pesquisa, ...(g.linhaALinha ? { itens: t.itensDoF7(g.linhas, razao as t.RazaoDaConta, g.de, g.ate) || [], ...(g.conciliadas?.length ? { conciliadas: t.conciliadasDoF7(g.conciliadas) } : {}) } : { todas: t.resumoDoF7(t.linhasDaConsulta(razao as t.RazaoDaConta, g.de, g.ate, g.pesquisa)) || [] }) });
        novos.push({ id, competencia: g.competencia, pesquisa: g.linhaALinha ? 'linha a linha' : g.pesquisa });
      }
    } catch (e) { setFalha(e instanceof Error ? e.message : String(e)); } finally { setMandados(novos); setPedindo(false); }
  }

  return (
    <div className="imp-mov" style={{ marginTop: 8, display: 'grid', gap: 6 }}>
      <div className="btn-row" style={{ marginTop: 0, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-start' }}>
        <button type="button" className="btn btn-outline btn-sm" disabled={!grupos.length || pedindo || andando} onClick={() => { void dar(); }}
          title={andando ? 'Espere os F7 que estão no robô' : !grupos.length ? 'Nenhum grupo que zera para conciliar' : 'Mostra os grupos que zeram e pede o ok'}>
          {pedindo ? <span className="btn-spinner" /> : <Icone nome="robo" />}Dar F7 nos zerados
        </button>
        <span className="hint">
          Conta {conta}: {f.grupos.length} grupo{f.grupos.length === 1 ? '' : 's'} que zera{f.grupos.length === 1 ? '' : 'm'}
          {f.grupos.length > MAXIMO ? ' (os ' + MAXIMO + ' primeiros por vez)' : ''}{f.fora.length ? ', ' + f.fora.length + ' de fora' : ''}, {f.abertos} em aberto
        </span>
      </div>
      {situacao.length > 0 && (
        <p className="hint">
          {situacao.map(s => mesBR(s.competencia) + ': ' + (!s.p || ANDANDO.includes(s.p.status) ? 'no robô…' : s.p.status === 'pronto' ? 'F7 dado' : s.p.status === 'erro' ? 'erro (' + s.p.erro.replace(/\s*\(tela \d+x\d+;[\s\S]*$/, '').slice(0, 120) + ')' : s.p.status)).join(' · ')}
          {!andando && ' · puxe o razão de novo para conferir'}
        </p>
      )}
      {falha && <p className="ext-neg">{falha}</p>}
    </div>
  );
}
