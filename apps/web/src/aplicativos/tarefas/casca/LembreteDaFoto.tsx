// O lembrete da foto de perfil (Vitor, 10/12/2026: "remove essa funcao [o e-mail pessoal obrigatório], ao inves dela, coloca
// lembrete de foto de perfil, para quem nao possui ainda, ja que o email vai ser obrigatorio no cadastro"; e "melhora isso po,
// deixa mais arrumado"): só no modo desenvolvedor (a novidade 'lembrete-da-foto'). Quem ainda não tem foto vê a janela ao
// entrar: a faixa no alto, o avatar com as iniciais e a foto escolhida ali mesmo (reduzida e gravada como na Minha conta).
// "Agora não" lembra de novo no dia seguinte (neste navegador).
import { Icone, useJanela, useRetorno } from '@nads/ui';
import { useRef, useState } from 'react';
import { useNovidade } from '../../../comum/novidades';
import { useAcesso } from '../dados/repo';
import { usePessoal } from '../telas/pessoal/contexto';
import { reduzir } from '../telas/pessoal/usePaginaPessoal';
import { useOperador } from './operador';
import { fecharPopupDeTeste, usePopupDeTeste } from './popupsDeTeste';

const CHAVE = 'nads.lembreteDaFoto';
const hoje = () => new Date().toISOString().slice(0, 10);
const adiadoHoje = () => { try { return localStorage.getItem(CHAVE) === hoje(); } catch { return false; } };
const iniciais = (nome: string) => {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
};

export function LembreteDaFoto() {
  const ligado = useNovidade('lembrete-da-foto');
  const acesso = useAcesso();
  const pessoal = usePessoal();
  const { operador } = useOperador();
  const { toast } = useRetorno();
  const teste = usePopupDeTeste() === 'foto';
  const [adiado, setAdiado] = useState(adiadoHoje);
  const [previa, setPrevia] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const semFoto = ligado && !acesso.minhaFoto();
  const aberta = teste || (semFoto && !adiado && !pessoal.topico);
  const fechar = () => { setPrevia(null); if (teste) fecharPopupDeTeste(); else setAdiado(true); };
  const agoraNao = () => {
    if (!teste) { try { localStorage.setItem(CHAVE, hoje()); } catch { /* sem o navegador, lembra só nesta aba */ } }
    fechar();
  };
  useJanela(caixa, agoraNao, aberta);
  if (!aberta) return null;
  const nome = operador?.nome || '';
  const escolher = async (f: File) => {
    try { setPrevia(await reduzir(f)); } catch (e) { toast(e instanceof Error ? e.message : String(e)); }
  };
  const salvar = async () => {
    if (!previa) return;
    // no teste do ⚡ Dados de teste, nada vai para o banco
    if (teste) { toast('Exemplo: a foto não foi gravada.'); fechar(); return; }
    setSalvando(true);
    try { await acesso.salvarMinhaFoto(previa); toast('Foto de perfil salva.'); fechar(); }
    catch (e) { toast('Não consegui salvar a foto (' + (e instanceof Error ? e.message : String(e)) + ').'); }
    finally { setSalvando(false); }
  };
  return (
    <div className="modal-overlay lembrete-foto-fundo" onPointerDown={e => { if (e.target === e.currentTarget) agoraNao(); }}>
      <div ref={caixa} className="modal lembrete-foto" role="dialog" aria-modal="true" aria-labelledby="lembrete-foto-titulo">
        <div className="lembrete-foto-faixa" aria-hidden="true" />
        <button type="button" className={'lembrete-foto-avatar' + (previa ? ' com-foto' : '')} onClick={() => arquivo.current?.click()} title="Escolher a foto">
          {previa ? <img src={previa} alt="" /> : <span className="lembrete-foto-iniciais">{iniciais(nome)}</span>}
          <span className="lembrete-foto-camera" aria-hidden="true"><Icone nome="camera" /></span>
        </button>
        <input ref={arquivo} type="file" accept="image/*" className="sr-only" aria-label="Escolher a foto"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void escolher(f); }} />
        <div className="lembrete-foto-corpo">
          <h2 id="lembrete-foto-titulo">{previa ? 'Ficou ótima!' : 'Coloque a sua foto de perfil' + (nome ? ', ' + nome.split(' ')[0] : '')}</h2>
          <p>{previa ? 'Confira e salve: ela aparece para a equipe no lugar das iniciais.' : 'A equipe reconhece você mais rápido nas tarefas, nas notificações e no Chamar na mesa.'}</p>
          <div className="lembrete-foto-acoes">
            {previa ? <>
              <button type="button" className="btn btn-primary" autoFocus disabled={salvando} onClick={() => void salvar()}>
                {salvando ? <span className="btn-spinner" /> : <Icone nome="check" />}Salvar a foto
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => arquivo.current?.click()}>Escolher outra</button>
            </> : <>
              <button type="button" className="btn btn-primary" autoFocus onClick={() => arquivo.current?.click()}><Icone nome="upload" />Escolher foto</button>
              <button type="button" className="btn btn-ghost" onClick={agoraNao}>Agora não</button>
            </>}
          </div>
          {!previa && <button type="button" className="lembrete-foto-icones" onClick={() => { fechar(); pessoal.abrir('conta'); }}>Prefere um ícone? Escolha na Minha conta</button>}
        </div>
      </div>
    </div>
  );
}
