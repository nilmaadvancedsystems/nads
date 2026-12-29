// Programar férias no celular (29/12/2026: "esse calendario do celular ta horrivel"): quem sai, quando e a conferência, uma tela de cada
// vez, com o calendário na largura toda. No computador continua tudo numa tela só (13/11/2026: "não quero scroll para baixo").
import { Icone } from '@nads/ui';
import { useState } from 'react';
import { contaDasFerias, erroDasFerias, primeiraDataDasFerias, type PedidoDeFerias } from '../dados/regras';
import { Avatar } from './Avatar';
import { CalendarioDasFerias } from './CalendarioDasFerias';
import { gruposDasFerias, SeloDasFerias, type PessoaDasFerias } from './EscolhaDaPessoa';
import { JanelaPorEtapas } from './JanelaPorEtapas';
import { PassoDoResumo } from './PassoDoResumo';
import './janelaDeFerias.css';


export function JanelaDeFerias({ inicial, equipe, hoje, enviar, fechar }: {
  inicial: PedidoDeFerias; equipe: PessoaDasFerias[]; hoje: Date; enviar: (f: PedidoDeFerias) => Promise<string>; fechar: () => void;
}) {
  const [f, setF] = useState(inicial);
  const mudar = (m: Partial<PedidoDeFerias>) => setF(antes => ({ ...antes, ...m }));
  const escolhida = equipe.find(p => p.nome === f.empregado);
  const conta = contaDasFerias(f, hoje, escolhida?.limite, escolhida?.aPartirDe);
  const sugestao = primeiraDataDasFerias(hoje);
  const avisos = conta && conta.avisos.length > 0 && <div className="cli-pf-aviso" role="note"><Icone nome="alert" width={14} height={14} />{conta.avisos.length === 1 ? <span>{conta.avisos[0]}</span> : <ul>{conta.avisos.map(t => <li key={t}>{t}</li>)}</ul>}</div>;
  return (
    <JanelaPorEtapas classe="cli-ferias-etapas" titulo="Programar férias" conferir="Confira antes de enviar" rotuloDoEnvio="Enviar ao escritório" mexeu={f} enviar={() => enviar(f)} fechar={fechar}
      etapas={[
        {
          id: 'quem', nome: 'Quem vai sair', icone: 'usuario', erro: f.empregado ? '' : 'Escolha quem vai sair de férias.', resumo: f.empregado,
          campos: equipe.length ? (
            <ul role="radiogroup" aria-label="Quem vai sair de férias">
              {gruposDasFerias(equipe).map(g => [<li key={g.titulo} role="presentation" className="cli-pf-grupo">{g.titulo}</li>, ...g.pessoas.map(p => (
                <li key={p.nome} className="cli-docs-grupo">
                  <button type="button" role="radio" aria-checked={f.empregado === p.nome} className="cli-rec-linha" onClick={() => mudar({ empregado: p.nome })}>
                    <Avatar nome={p.nome} tamanho={36} />
                    <span className="cli-rec-nome"><b>{p.nome}</b>{p.frase && <small>{p.frase}</small>}</span>
                    <SeloDasFerias pessoa={p} />
                    <span className={'cli-docs-marca' + (f.empregado === p.nome ? ' feita' : '')} aria-hidden="true">{f.empregado === p.nome && <Icone nome="check" width={14} height={14} />}</span>
                  </button>
                </li>
              ))])}
            </ul>
          ) : <p className="hint">Nenhum funcionário ativo no registro.</p>,
        },
        {
          id: 'quando', nome: 'Quando', icone: 'calendar', erro: erroDasFerias({ ...f, empregado: f.empregado || '-' }), resumo: conta ? conta.de + ' a ' + conta.ate + ' · ' + conta.dias + ' dias' : '',
          campos: <>
            <CalendarioDasFerias pedido={f} hoje={hoje} aoMarcar={mudar} />
            {conta ? <p className="cli-ferias-periodo" aria-live="polite"><b>{conta.de} a {conta.ate}</b><span>{conta.dias} dias</span></p>
              : <button type="button" className="cli-pf-sugestao" onClick={() => mudar({ inicio: sugestao })}><Icone nome="lampada" width={14} height={14} /><span>Sugestão: <b>{sugestao.slice(0, 5)}</b>, a primeira segunda com 30 dias de aviso</span></button>}
            {avisos}
          </>,
        },
      ]}
      noFim={conta && <>
        <ul className="cli-pf-resumo">
          <PassoDoResumo icone="dinheiro" rotulo="Pagamento até" valor={conta.pagarAte} />
          <PassoDoResumo icone="checkCircle" rotulo="Volta ao trabalho" valor={conta.volta} />
        </ul>
        {avisos}
        <label className="cli-pf-chave">
          <input type="checkbox" role="switch" checked={f.adiantar13} onChange={e => mudar({ adiantar13: e.target.checked })} />
          <span className="cli-pf-chave-trilho" aria-hidden="true" />
          <span className="cli-pf-chave-txt"><b>Adiantar metade do 13º</b><span className="hint">Paga junto com as férias</span></span>
        </label>
      </>} />
  );
}
