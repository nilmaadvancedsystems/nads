// A janela da foto de perfil (Vitor, 10/12/2026: "coloca lembrete de foto de perfil, para quem nao possui ainda"; e em
// 16/12/2026 ela passou a ser obrigatória: "Coloca uma popup fixa"): só no modo desenvolvedor (a novidade 'lembrete-da-foto').
// Quem ainda não tem foto vê a janela e não sai dela (sem "Agora não", sem Esc, sem clicar fora) até a foto ser salva.
import { Icone, useJanela, useRetorno } from '@nads/ui';
import { useRef, useState } from 'react';
import { useAcesso } from '../dados/repo';
import { reduzir } from '../telas/pessoal/usePaginaPessoal';
import { useOperador } from './operador';
import { CorujaDoAviso } from '../telas/inicio/partes/CorujaDoAviso';
import { useFaltaFoto } from './faltaFoto';
import { fecharPopupDeTeste, usePopupDeTeste } from './popupsDeTeste';

const iniciais = (nome: string) => {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
};

export function LembreteDaFoto() {
  const acesso = useAcesso();
  const { operador } = useOperador();
  const { toast } = useRetorno();
  const exemplo = usePopupDeTeste() === 'foto-aviso';
  const aberta = useFaltaFoto();
  const [previa, setPrevia] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const fecharExemplo = () => { setPrevia(null); fecharPopupDeTeste(); };
  // o Esc não fecha: é obrigatória
  useJanela(caixa, () => { if (exemplo) fecharExemplo(); }, aberta);
  if (!aberta) return null;
  const nome = operador?.nome || '';
  const escolher = async (f: File) => {
    try { setPrevia(await reduzir(f)); } catch (e) { toast(e instanceof Error ? e.message : String(e)); }
  };
  const salvar = async () => {
    if (!previa) return;
    // no teste do ⚡ Dados de teste, nada vai para o banco
    if (exemplo) { toast('Exemplo: a foto não foi gravada.'); fecharExemplo(); return; }
    setSalvando(true);
    try { await acesso.salvarMinhaFoto(previa); toast('Foto de perfil salva.'); setPrevia(null); }
    catch (e) { toast('Não consegui salvar a foto (' + (e instanceof Error ? e.message : String(e)) + ').'); }
    finally { setSalvando(false); }
  };
  // clean (Vitor, 10/12/2026: "quero algo mais clean"): o rótulo no alto, o título, o avatar com o Escolher ao lado
  return (
    <div className="modal-overlay pc-fundo">
      <div ref={caixa} className="modal pc" role="dialog" aria-modal="true" aria-labelledby="pc-foto-titulo">
        {/* a historinha da corujinha (Vitor, 11/12/2026: "faz animacao da coruja para foto de perfil"); com a foto escolhida, só ela */}
        {!previa && <CorujaDoAviso modelo="foto" />}
        <div className="pc-topo">
          <span className="pc-icone" aria-hidden="true"><Icone nome="usuario" /></span>
          <span className="pc-rotulo">Perfil</span>
        </div>
        <h2 id="pc-foto-titulo" className="pc-titulo">{previa ? 'Ficou boa?' : 'Coloque a sua foto de perfil'}</h2>
        <p className="pc-texto">{previa ? 'Salve para a equipe ver você no lugar das iniciais.' : 'Todo mundo merece ver sua beleza. Ajude-nos colocando sua foto de perfil para melhorar o fluxo do sistema.'}</p>
        <div className="pc-foto">
          <button type="button" className={'pc-foto-avatar' + (previa ? ' com-foto' : '')} onClick={() => arquivo.current?.click()} title="Escolher a foto">
            {previa ? <img src={previa} alt="" /> : iniciais(nome)}
          </button>
          <span className="pc-foto-dica">{previa ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => arquivo.current?.click()}>Escolher outra</button> : 'JPG ou PNG; recortamos no meio.'}</span>
        </div>
        <input ref={arquivo} type="file" accept="image/*" className="sr-only" aria-label="Escolher a foto"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void escolher(f); }} />
        <div className="pc-acoes">
          {exemplo && <button type="button" className="btn btn-ghost" onClick={fecharExemplo}>Fechar o exemplo</button>}
          {previa
            ? <button type="button" className="btn btn-primary" autoFocus disabled={salvando} onClick={() => void salvar()}>{salvando ? <span className="btn-spinner" /> : <Icone nome="check" />}Salvar</button>
            : <button type="button" className="btn btn-primary" autoFocus onClick={() => arquivo.current?.click()}>Escolher foto</button>}
        </div>
      </div>
    </div>
  );
}
