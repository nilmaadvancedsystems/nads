// O Enviar documento numa caixa em destaque, na aba Documentos (29/12/2026: "uma box mais destacada pq e uma feature importante",
// "enviar documento deixa na outra aba"). Com a relação da empresa, a barra mostra quanto do mês já foi e o que falta
// (29/12/2026: "deixa uma barra de progresso, avisando o que falta"; a barra inteiriça com a frase embaixo ele achou feia):
// um pedaço por documento e o que falta em cápsulas.
import './caixaDeEnvio.css';
import { Icone } from '@nads/ui';

export interface AndamentoNaCaixa { /** '11/2026' */ mes: string; total: number; feitos: number; faltam: string[]; /** dos que faltam, os que o escritório exige */ obrigatorios?: string[] }

/** A barra do mês: um pedaço por documento, verde o que já foi. */
export function PassosDoEnvio({ total, feitos }: { total: number; feitos: number }) {
  return <span className="cli-envio-passos" aria-hidden="true">{Array.from({ length: total }, (_, k) => <i key={k} className={k < feitos ? 'feito' : undefined} />)}</span>;
}

/** quantos documentos que faltam aparecem pelo nome; o resto vira "+N" */
const A_MOSTRA = 4;

export function CaixaDeEnvio({ onClick, andamento }: { onClick: () => void; andamento?: AndamentoNaCaixa }) {
  const botao = <span className="btn btn-primary cli-envio-caixa-botao" aria-hidden="true">Enviar</span>;
  if (!andamento) return (
    <button type="button" className="cli-envio-caixa cli-ini-enviar" onClick={onClick}>
      <Icone nome="upload" width={24} height={24} />
      <span className="cli-envio-caixa-txt"><b>Enviar documento</b><small>Notas, extratos e comprovantes, direto para o escritório</small></span>
      {botao}
    </button>
  );
  const { mes, total, feitos, faltam, obrigatorios = [] } = andamento;
  // com obrigatório faltando, só ele aparece: é o que segura o envio
  const mostra = obrigatorios.length ? obrigatorios : faltam;
  return (
    <button type="button" className={'cli-envio-caixa cli-ini-enviar com-andamento' + (faltam.length ? '' : ' completo')} onClick={onClick}>
      <span className="cli-envio-topo">
        <span className="cli-envio-caixa-txt">
          <b>Enviar documento</b>
          <small>{faltam.length ? mes + ' · ' + feitos + ' de ' + total + ' enviados' : 'Tudo de ' + mes + ' enviado'}</small>
        </span>
        {botao}
      </span>
      <PassosDoEnvio total={total} feitos={feitos} />
      {faltam.length > 0 && (
        <span className="cli-envio-faltam">
          <em>{!obrigatorios.length ? 'Se tiver' : obrigatorios.length === 1 ? 'Obrigatório' : 'Obrigatórios'}</em>
          {mostra.slice(0, A_MOSTRA).map(r => <span key={r}>{r}</span>)}
          {mostra.length > A_MOSTRA && <span>+{mostra.length - A_MOSTRA}</span>}
        </span>
      )}
    </button>
  );
}
