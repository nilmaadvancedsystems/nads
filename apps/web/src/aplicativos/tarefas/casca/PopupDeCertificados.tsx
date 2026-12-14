// O certificado digital na janela (Vitor, 10/12/2026: "use o sistema de popup… 7 dias para baixo, vc avisa todo dia…
// venceu, e obrigatorio anexar um novo no sistema em ate 4 dias, se nao toda hora vai aparecer uma popup pedindo"): só no
// modo desenvolvedor (a novidade 'certificado-em-popup'). Para quem é responsável pela empresa (o admin vê todas):
// - de 7 dias para baixo, e vencido: aparece até a pessoa escolher Lembrar depois (1 hora, 1, 2 ou 3 dias);
// - fechar sem escolher: amanhã; vencido há mais de 4 dias sem o novo, em 1 hora.
// Com 8 a 30 dias, só nas Notificações. A simulação do ⚡ Dados de teste vale aqui também.
import { Icone, MenuSuspenso, useJanela } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { usePopupSozinho } from '../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../comum/novidades';
import { DIAS_PARA_ANEXAR, useCertificadoDeTeste, useCertificadosDoResponsavel } from './certificadosDoResponsavel';
import { caminhoDaPagina } from './navegacao';

const CHAVE = 'nads-popup-certificados';
const UMA_HORA = 60 * 60 * 1000;
const lido = (): { ate?: number } => { try { return JSON.parse(localStorage.getItem(CHAVE) || '{}'); } catch { return {}; } };
const plural = (n: number, um: string, varios: string) => n + (n === 1 ? um : varios);

export function PopupDeCertificados() {
  const ir = useNavigate();
  const ligado = useNovidade('certificado-em-popup');
  const sozinho = usePopupSozinho();
  const { carregando, itens: todos, deTeste } = useCertificadosDoResponsavel(ligado);
  const [guardado, setGuardado] = useState(lido);
  // no teste, fechar só esconde a janela daquela simulação (as notificações continuam)
  const simulado = useCertificadoDeTeste();
  const [fechouTeste, setFechouTeste] = useState<number | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  // a cada minuto confere de novo: o atrasado volta sozinho depois da hora
  const [, setTique] = useState(0);
  useEffect(() => { const t = setInterval(() => setTique(x => x + 1), 60_000); return () => clearInterval(t); }, []);
  const itens = todos.filter(c => c.dias <= 7);
  const atrasados = itens.filter(c => c.dias < -DIAS_PARA_ANEXAR);
  const agora = Date.now();
  const adiado = deTeste ? fechouTeste === simulado : (guardado.ate || 0) > agora;
  const aberta = ligado && (sozinho || deTeste) && !carregando && itens.length > 0 && !adiado;
  // lembrar depois de 1 hora, 1, 2 ou 3 dias (Vitor, 10/12/2026: "da a opcao de 1 hora, 2 dias 3 dias… 1 dia"); fechar
  // a janela sem escolher = 1 hora no atrasado, amanhã nos outros
  const adiar = (ms?: number) => {
    if (deTeste) { setFechouTeste(simulado); return; }
    const folgaDias = Math.min(...itens.map(c => c.dias + DIAS_PARA_ANEXAR));
    const novo = { ate: Date.now() + (ms ?? (atrasados.length || folgaDias <= 1 ? UMA_HORA : 24 * UMA_HORA)) };
    try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch { /* só agora */ }
    setGuardado(novo);
  };
  useJanela(caixa, () => adiar(), aberta);
  if (!aberta) return null;
  const vencidos = itens.filter(c => c.dias < 0);
  // o adiamento anda com os dias (Vitor, 10/12/2026: "vai andando de acordo com os dias, o certificado nao pode ficar 4 dias
  // vencidos"): só os prazos que voltam antes de acabar os 4 dias depois do vencimento do mais apertado; atrasado, só 1 hora
  const folga = Math.min(...itens.map(c => c.dias + DIAS_PARA_ANEXAR));
  const opcoes = [{ rotulo: 'Em 1 hora', ms: UMA_HORA }, ...[1, 2, 3].filter(n => n < folga).map(n => ({ rotulo: n === 1 ? 'Em 1 dia' : 'Em ' + n + ' dias', ms: n * 24 * UMA_HORA }))];
  // o último dia e o atrasado em vermelho (Vitor, 10/12/2026: "O sistema nao aceita 4 dias de certificado vencido. Nesse ultimo
  // aviso e um aviso vermelho, popup vermelha, do ultimo dia")
  const ultimoDia = itens.some(c => c.dias === -DIAS_PARA_ANEXAR);
  const urgente = atrasados.length > 0 || ultimoDia;
  const titulo = atrasados.length ? (atrasados.length === 1 ? 'Anexe o certificado novo' : 'Anexe os certificados novos')
    : vencidos.length ? (itens.length === 1 ? 'O certificado venceu' : plural(vencidos.length, ' certificado venceu', ' certificados venceram'))
    : itens.length === 1 ? (itens[0].dias === 0 ? 'O certificado vence hoje' : (itens[0].dias === 1 ? 'Falta ' : 'Faltam ') + plural(itens[0].dias, ' dia', ' dias') + ' para o certificado vencer')
    : plural(itens.length, ' certificado vence', ' certificados vencem') + ' esta semana';
  const texto = atrasados.length ? 'O sistema não aceita certificado vencido há mais de ' + DIAS_PARA_ANEXAR + ' dias. Anexe o novo agora.'
    : ultimoDia ? 'Hoje é o último dia: o sistema não aceita certificado vencido há mais de ' + DIAS_PARA_ANEXAR + ' dias. Anexe o novo hoje.'
    : vencidos.length ? 'Anexe o certificado novo no sistema em até ' + DIAS_PARA_ANEXAR + ' dias depois do vencimento.'
    : 'Sem o certificado em dia, a empresa não emite nota nem entra nos sites do governo. Já peça o novo ao cliente.';
  const lado = (dias: number) => dias < -DIAS_PARA_ANEXAR ? 'venceu há ' + plural(-dias, ' dia', ' dias')
    : dias === -DIAS_PARA_ANEXAR ? 'venceu há ' + plural(-dias, ' dia', ' dias') + ' · último dia'
    : dias < 0 ? 'venceu há ' + plural(-dias, ' dia', ' dias') + ' · anexe em ' + plural(DIAS_PARA_ANEXAR + dias, ' dia', ' dias')
    : dias === 0 ? 'vence hoje' : 'vence em ' + plural(dias, ' dia', ' dias');
  // clean (Vitor, 10/12/2026: "quero algo mais clean"): o rótulo no alto, o título, a lista em linhas finas e as ações à direita
  return (
    <div className="modal-overlay pc-fundo" onPointerDown={e => { if (e.target === e.currentTarget) adiar(); }}>
      <div ref={caixa} className={'modal pc' + (urgente ? ' urgente' : '')} role="alertdialog" aria-modal="true" aria-labelledby="pc-cert-titulo">
        <div className="pc-topo">
          <span className={'pc-icone ' + (urgente ? 'perigo' : 'atencao')} aria-hidden="true"><Icone nome={urgente ? 'alert' : 'escudo'} /></span>
          <span className="pc-rotulo">{urgente ? (atrasados.length ? 'Certificado vencido' : 'Último dia') : 'Certificado digital'}</span>
        </div>
        <h2 id="pc-cert-titulo" className="pc-titulo">{titulo}</h2>
        <p className="pc-texto">{texto}</p>
        <ul className="pc-lista">
          {itens.slice(0, 5).map(c => (
            <li key={(c.codigo ?? '') + c.empresa} className={c.dias < -DIAS_PARA_ANEXAR ? 'vencido atrasado' : c.dias < 0 ? 'vencido' : ''}>
              <span className="pc-lista-nome">{c.codigo != null && <b>{c.codigo}</b>}{c.empresa}</span>
              <span className="pc-lista-lado">{lado(c.dias)}</span>
            </li>
          ))}
          {itens.length > 5 && <li className="mais">e mais {itens.length - 5}</li>}
        </ul>
        <div className="pc-acoes">
          {opcoes.length > 1
            ? <MenuSuspenso rotulo="Lembrar depois" icone="clock" className="btn btn-ghost" largura={180} flutuante itens={opcoes.map(o => ({ rotulo: o.rotulo, icone: o.ms === UMA_HORA ? 'clock' as const : 'calendar' as const, onClick: () => adiar(o.ms) }))} />
            : <button type="button" className="btn btn-ghost" onClick={() => adiar(UMA_HORA)}><Icone nome="clock" />Lembrar em 1 hora</button>}
          <button type="button" className="btn btn-primary" autoFocus onClick={() => { adiar(); ir(caminhoDaPagina('senhas', 'certificados')); }}>
            {vencidos.length ? 'Anexar o novo' : 'Ver os certificados'}
          </button>
        </div>
      </div>
    </div>
  );
}
