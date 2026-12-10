// O lembrete da foto de perfil (Vitor, 10/12/2026: "remove essa funcao [o e-mail pessoal obrigatório], ao inves dela, coloca
// lembrete de foto de perfil, para quem nao possui ainda, ja que o email vai ser obrigatorio no cadastro"): só no modo
// desenvolvedor (a novidade 'lembrete-da-foto'). Quem ainda não tem foto vê a janela ao entrar; "Colocar foto" abre a Minha
// conta (onde a foto se troca) e "Agora não" lembra de novo no dia seguinte (neste navegador).
import { Icone, useJanela } from '@nads/ui';
import { useRef, useState } from 'react';
import { useNovidade } from '../../../comum/novidades';
import { useAcesso } from '../dados/repo';
import { usePessoal } from '../telas/pessoal/contexto';
import { fecharPopupDeTeste, usePopupDeTeste } from './popupsDeTeste';

const CHAVE = 'nads.lembreteDaFoto';
const hoje = () => new Date().toISOString().slice(0, 10);
const adiadoHoje = () => { try { return localStorage.getItem(CHAVE) === hoje(); } catch { return false; } };

export function LembreteDaFoto() {
  const ligado = useNovidade('lembrete-da-foto');
  const acesso = useAcesso();
  const pessoal = usePessoal();
  const teste = usePopupDeTeste() === 'foto';
  const [adiado, setAdiado] = useState(adiadoHoje);
  const semFoto = ligado && !acesso.minhaFoto();
  const aberta = teste || (semFoto && !adiado && !pessoal.topico);
  const caixa = useRef<HTMLDivElement>(null);
  const agoraNao = () => {
    if (teste) { fecharPopupDeTeste(); return; }
    try { localStorage.setItem(CHAVE, hoje()); } catch { /* sem o navegador, lembra só nesta aba */ }
    setAdiado(true);
  };
  useJanela(caixa, agoraNao, aberta);
  if (!aberta) return null;
  return (
    <div className="modal-overlay lembrete-foto-fundo" onPointerDown={e => { if (e.target === e.currentTarget) agoraNao(); }}>
      <div ref={caixa} className="modal lembrete-foto" role="dialog" aria-modal="true" aria-labelledby="lembrete-foto-titulo">
        <div className="lembrete-foto-avatar" aria-hidden="true"><Icone nome="camera" /></div>
        <h2 id="lembrete-foto-titulo">Coloque a sua foto de perfil</h2>
        <p>Com a foto, a equipe reconhece você nas tarefas, nas notificações e no Chamar na mesa. Leva só um minuto.</p>
        <div className="lembrete-foto-acoes">
          <button type="button" className="btn btn-ghost" onClick={agoraNao}>Agora não</button>
          <button type="button" className="btn btn-primary" autoFocus onClick={() => { if (teste) fecharPopupDeTeste(); else setAdiado(true); pessoal.abrir('conta'); }}>
            <Icone nome="camera" />Colocar foto
          </button>
        </div>
      </div>
    </div>
  );
}
