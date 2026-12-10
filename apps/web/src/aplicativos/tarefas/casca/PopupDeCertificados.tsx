// O certificado digital vencendo na janela (Vitor, 10/12/2026: "muda essas notificacoes do certificado. principalmente para quem
// esta sendo o responsavel daquela empresa, use o sistema de popup"): só no modo desenvolvedor (a novidade
// 'certificado-em-popup'), no lugar da faixa do admin. Quem é responsável (Fiscal ou Contábil) de uma empresa com o certificado
// vencido ou vencendo em até 30 dias vê só as dele; o admin vê todas. "Lembrar amanhã" guarda o dia neste navegador.
import { cofre } from '@nads/core';
import { Icone, useJanela } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useEmpresasPorResponsavel } from '../telas/cadastro/responsaveis/useEmpresasPorResponsavel';
import { certificadosParaOAviso } from '../dados/fonte';
import { caminhoDaPagina } from './navegacao';
import { useOperador } from './operador';
import { fecharPopupDeTeste, usePopupDeTeste } from './popupsDeTeste';

const CHAVE = 'nads-popup-certificados';
const hoje = () => new Date().toISOString().slice(0, 10);
const fechadoHoje = () => { try { return localStorage.getItem(CHAVE) === hoje(); } catch { return false; } };
const plural = (n: number, um: string, varios: string) => n + (n === 1 ? um : varios);
const dia = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const EXEMPLO = [{ empresa: 'EMPRESA EXEMPLO VENCIDA LTDA', codigo: 901, validade: dia(-4) }, { empresa: 'EMPRESA EXEMPLO VENCENDO LTDA', codigo: 902, validade: dia(12) }];

export function PopupDeCertificados() {
  const ir = useNavigate();
  const op = useOperador().operador;
  const resp = useEmpresasPorResponsavel();
  const teste = usePopupDeTeste() === 'certificados';
  const [fechado, setFechado] = useState(fechadoHoje);
  const [lista, setLista] = useState<{ empresa: string; codigo: number | null; validade: string }[]>([]);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (fechado) return;
    let vivo = true;
    void certificadosParaOAviso().then(l => { if (vivo) setLista(l); }, () => undefined);
    return () => { vivo = false; };
  }, [fechado]);
  // as empresas de que a pessoa cuida (pelo cadastro por responsável); o admin vê todas
  const minhas = new Set(op ? resp.empresasDe(op.nome).map(x => x.linha.codigo) : []);
  const agora = new Date();
  const itens = (teste ? EXEMPLO : lista.filter(c => op?.admin || (c.codigo != null && minhas.has(c.codigo))))
    .map(c => ({ ...c, dias: cofre.situacaoDoCertificado(c.validade, agora).dias ?? 0, minha: c.codigo != null && minhas.has(c.codigo) }))
    .sort((a, b) => Number(b.minha) - Number(a.minha) || a.dias - b.dias);
  const aberta = teste || (!fechado && !resp.carregando && itens.length > 0);
  const lembrarAmanha = () => {
    if (teste) { fecharPopupDeTeste(); return; }
    try { localStorage.setItem(CHAVE, hoje()); } catch { /* só agora */ }
    setFechado(true);
  };
  useJanela(caixa, lembrarAmanha, aberta);
  if (!aberta) return null;
  const vencidos = itens.filter(c => c.dias < 0).length;
  const titulo = itens.length === 1 ? (vencidos ? 'O certificado venceu' : 'O certificado está vencendo') : plural(itens.length, ' certificado precisa', ' certificados precisam') + ' de atenção';
  // clean (Vitor, 10/12/2026: "quero algo mais clean"): o rótulo no alto, o título, a lista em linhas finas e as ações à direita
  return (
    <div className="modal-overlay pc-fundo" onPointerDown={e => { if (e.target === e.currentTarget) lembrarAmanha(); }}>
      <div ref={caixa} className="modal pc" role="alertdialog" aria-modal="true" aria-labelledby="pc-cert-titulo">
        <div className="pc-topo">
          <span className="pc-icone atencao" aria-hidden="true"><Icone nome="escudo" /></span>
          <span className="pc-rotulo">Certificado digital</span>
          <span className="pc-meta">{itens.some(c => c.minha) ? 'das empresas que você cuida' : 'do escritório'}</span>
        </div>
        <h2 id="pc-cert-titulo" className="pc-titulo">{titulo}</h2>
        <p className="pc-texto">Sem o certificado em dia, a empresa não emite nota nem entra nos sites do governo.</p>
        <ul className="pc-lista">
          {itens.slice(0, 5).map(c => (
            <li key={(c.codigo ?? '') + c.empresa} className={c.dias < 0 ? 'vencido' : ''}>
              <span className="pc-lista-nome">{c.codigo != null && <b>{c.codigo}</b>}{c.empresa}</span>
              <span className="pc-lista-lado">{c.dias < 0 ? 'venceu há ' + plural(-c.dias, ' dia', ' dias') : c.dias === 0 ? 'vence hoje' : 'vence em ' + plural(c.dias, ' dia', ' dias')}</span>
            </li>
          ))}
          {itens.length > 5 && <li className="mais">e mais {itens.length - 5}</li>}
        </ul>
        <div className="pc-acoes">
          <button type="button" className="btn btn-ghost" onClick={lembrarAmanha}>Lembrar amanhã</button>
          <button type="button" className="btn btn-primary" autoFocus onClick={() => { lembrarAmanha(); ir(caminhoDaPagina('senhas', 'certificados')); }}>Ver os certificados</button>
        </div>
      </div>
    </div>
  );
}
