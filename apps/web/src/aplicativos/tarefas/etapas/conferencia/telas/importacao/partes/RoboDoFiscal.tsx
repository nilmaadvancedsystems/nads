// O andamento do robô do Alterdata (a barra, a fila, o erro e o Cancelar) embaixo do botão que pediu: a Importação da Conferência
// e o balancete ao delegar tarefa (03/12/2026).
import { CancelarComProgresso } from '@nads/ui';
import type { NotasDoRobo } from '../useNotasDoRobo';

/**
 * O andamento do robô do Fiscal embaixo da caixa (Vitor, 17/11/2026: "um feedback visual apenas de barra de progresso enquanto o
 * robo puxa, nao precisa escrever nada, so bloqueia toda a acao da tela e deixe o botao carregando"): só a barra; com o robô no
 * Alterdata, uma camada por cima da tela inteira não deixa clicar em nada. O erro, em vermelho, numa linha. O modo
 * desenvolvedor vê também o que o robô está fazendo. Desde 07/12/2026 a barra é a volta do × de cancelar.
 */
export function RoboDoFiscal({ r }: { r: NotasDoRobo }) {
  if (!r.situacao && !r.falha && !r.lendo && !r.pedindo) return null;
  const barra = r.andando || r.lendo || r.pedindo;
  // parado na fila do PC: o porquê aparece para todos (17/11/2026: o Contábil aberto duas vezes e o botão só esperava)
  const texto = r.falha || r.espera || (r.erro ? r.situacao : r.dev ? (r.lendo ? 'A planilha chegou: importando…' : r.situacao) + (r.clique ? ' · ' + r.clique : '') : '');
  return (
    <div className={'imp-robo-fiscal' + (r.erro || r.falha ? ' ext-neg' : '')} role="status" aria-label={barra ? 'Puxando do Alterdata' : undefined}>
      {barra && <CancelarComProgresso className="imp-robo-cancelar" pct={r.lendo ? 100 : r.pct} conectando={r.conectando && !r.lendo} rotulo="Cancelar o robô"
        onCancelar={r.andando ? () => { void r.cancelar(); } : undefined} titulo={r.andando ? 'Cancelar: o robô para e volta o Alterdata ao ponto de antes' : 'Puxando do Alterdata'} />}
      {texto && <span>{texto}</span>}
      {r.bloqueia && <div className="imp-robo-bloqueio" aria-hidden="true" />}
      {r.diag.length > 0 && (
        <details className="imp-robo-diag">
          <summary>O que o robô viu na tela</summary>
          <pre>{r.diag.join('\n')}</pre>
        </details>
      )}
    </div>
  );
}
