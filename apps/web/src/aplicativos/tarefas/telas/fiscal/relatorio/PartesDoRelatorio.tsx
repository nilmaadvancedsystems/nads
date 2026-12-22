// As peças do Relatório (Fiscal › Relatório e Particularidades), vindas do Controle de tributos (27/10/2026: a folha do
// Protocolo de Entrega de Tributos; 28/10/2026: "remove a tela de controle de tributos, e pegue os dados de lá e coloque
// na tela nova"): o campo de valor, a conferência (a peça do catálogo) e a entrega. As Observações e a Retificação saíram
// por enquanto (28/10/2026: "remove isso por enquanto, irei pensar melhor como podemos implementar").
import { tarefas as t } from '@nads/core';
import { Icone, LogoEcontador, LogoGmail, LogoSciReport, LogoWhatsApp, MenuSuspenso } from '@nads/ui';

/** O campo de valor da tabela: escreve à vontade e guarda ao sair (Enter também sai) */
/** estreito: o campo ocupa a célula da tabela do relatório, sem caixa em volta (29/10/2026: a tabela cabe na tela) */
/** molde: o formato ("dd/mm/aaaa") que aparece só ao escrever, para a coluna não ficar cheia dele (29/10/2026) */
/** zeroComoTraco: o zero aparece como "-" (09/11/2026: "fica mais clean"); o valor guardado segue 0 e volta ao clicar para editar */
export function Valor({ valor, sugestao, molde, rotulo, pode, aoSalvar, largo, estreito, zeroComoTraco }: { zeroComoTraco?: boolean; valor: string; sugestao?: string; molde?: string; rotulo: string; pode: boolean; /** false = não valeu, o campo volta ao que estava */ aoSalvar: (v: string) => void | boolean; largo?: boolean; estreito?: boolean }) {
  const mostrar = zeroComoTraco && /^\s*0+([.,]0+)?\s*$/.test(valor) ? '-' : valor;
  return (
    <input key={valor} type="text" className={'fin-valor-edita' + (largo ? '' : ' num') + (estreito ? ' fr-campo' : '') + (!sugestao && molde ? ' fr-molde' : '')}
      defaultValue={mostrar} placeholder={sugestao || molde || ''} aria-label={rotulo}
      title={sugestao && !valor ? 'Do Entregas: ' + sugestao : undefined} readOnly={!pode}
      onFocus={e => { if (pode && e.target.value !== valor && mostrar !== valor) e.target.value = valor; }}
      onBlur={e => { if (e.target.value === valor || aoSalvar(e.target.value) === false) e.target.value = mostrar; }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = valor; e.currentTarget.blur(); } }} />
  );
}

/** A conferência da tabela: a bolinha pequena (vazia a fazer, ✓ feita, – não se aplica); clicável quando pode. */
export function Bolinha({ estado, dica, pode, clicar }: { estado: 'nao-tem' | 'a-fazer' | 'feita'; dica: string; pode: boolean; clicar?: () => void }) {
  const conteudo = estado === 'feita' ? <Icone nome="check" width={11} height={11} /> : estado === 'nao-tem' ? '–' : null;
  if (!pode || !clicar) return <span className={'fr-marca ' + estado} title={dica} aria-label={dica}>{conteudo}</span>;
  return <button type="button" className={'fr-marca ' + estado} onClick={clicar} title={dica} aria-label={dica} aria-pressed={estado === 'feita'}>{conteudo}</button>;
}

/** A conferência: em branco, OK ou não se aplica (—); clicar passa para a próxima */
export function MarcaDoControle({ marca, rotulo, pode, aoVirar }: { marca: t.MarcaDoControle | undefined; rotulo: string; pode: boolean; aoVirar: () => void }) {
  const m = marca || '';
  return (
    <button type="button" className={'ctrl-marca' + (m ? ' ctrl-marca-' + m : '')} disabled={!pode} onClick={aoVirar}
      aria-label={rotulo + ': ' + (m === 'ok' ? 'conferido' : m === 'na' ? 'não se aplica' : 'falta')} title={rotulo}>
      {m === 'ok' ? <Icone nome="check" width={14} height={14} /> : m === 'na' ? '—' : ''}
    </button>
  );
}

/** O sinal da entrega no lugar do nome (30/10/2026: "coloque o símbolo do Gmail, WhatsApp ao invés dos nomes") */
function SinalDaEntrega({ valor }: { valor: t.EntregaDoControle }) {
  if (valor === 'zap') return <span className="ctrl-entrega-sinal"><LogoWhatsApp /></span>;
  if (valor === 'email') return <span className="ctrl-entrega-sinal"><LogoGmail /></span>;
  if (valor === 'impresso') return <span className="ctrl-entrega-sinal"><Icone nome="printer" width={16} height={16} /></span>;
  // o eContador do Alterdata: as guias postadas no portal do cliente
  if (valor === 'econtador') return <span className="ctrl-entrega-sinal"><LogoEcontador /></span>;
  // o SCI Report (06/11/2026)
  if (valor === 'scireport') return <span className="ctrl-entrega-sinal"><LogoSciReport /></span>;
  return <span className="ctrl-entrega-texto">{valor === 'nao' ? '—' : 'Falta'}</span>;
}

/**
 * A entrega: a etiqueta da tabela (30/10/2026, o relatório refeito): "Falta" tracejada, entregue com o logo em verde,
 * "não se aplica" apagada; o Menu suspenso do catálogo (o select não mostra os logos), flutuante porque a tabela rola.
 */
export function Entrega({ valor, pode, rotulo, aoMudar }: { valor: t.EntregaDoControle; pode: boolean; rotulo: string; aoMudar: (e: t.EntregaDoControle) => void }) {
  const nome = t.ENTREGAS_DO_CONTROLE.find(o => o.valor === valor)?.rotulo || 'Falta';
  const classe = 'fr-entrega ' + (valor === 'nao' ? 'fr-entrega-nao' : valor ? 'fr-entrega-feita' : 'fr-entrega-falta');
  if (!pode) return <span className={classe + ' leitura'}title={rotulo + ': ' + nome} aria-label={rotulo + ': ' + nome}><SinalDaEntrega valor={valor} /></span>;
  return (
    <MenuSuspenso className={classe} flutuante compacto titulo={rotulo} dica={rotulo + ': ' + nome}
      rotulo={<><SinalDaEntrega valor={valor} /><span className="sr-only">{rotulo + ': ' + nome}</span></>}
      itens={t.ENTREGAS_DO_CONTROLE.map(o => ({
        rotulo: <span className="ctrl-entrega-item"><SinalDaEntrega valor={o.valor} />{o.rotulo}</span>,
        marcado: o.valor === valor, onClick: () => { if (o.valor !== valor) aoMudar(o.valor); },
      }))} />
  );
}
