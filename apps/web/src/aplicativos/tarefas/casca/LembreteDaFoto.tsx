// O lembrete da foto de perfil (Vitor, 10/12/2026: "remove essa funcao [o e-mail pessoal obrigatório], ao inves dela, coloca
// lembrete de foto de perfil, para quem nao possui ainda, ja que o email vai ser obrigatorio no cadastro"; e "melhora isso po,
// deixa mais arrumado"): só no modo desenvolvedor (a novidade 'lembrete-da-foto'). Quem ainda não tem foto vê a janela ao
// entrar: a faixa no alto, o avatar com as iniciais e a foto escolhida ali mesmo (reduzida e gravada como na Minha conta).
// "Agora não" lembra de novo no dia seguinte (neste navegador); a faixa no alto fica até a foto entrar (obrigatória, 16/12/2026).
import { Alerta, Icone, useJanela, useRetorno } from '@nads/ui';
import { useRef, useState } from 'react';
import { usePopupSozinho } from '../../../comum/modoDesenvolvedor';
import { useNovidade } from '../../../comum/novidades';
import { useAcesso } from '../dados/repo';
import { usePessoal } from '../telas/pessoal/contexto';
import { reduzir } from '../telas/pessoal/usePaginaPessoal';
import { useOperador } from './operador';
import { CorujaDoAviso } from '../telas/inicio/partes/CorujaDoAviso';
import { abrirLembreteDaFoto, fecharLembreteDaFoto, useFaltaFoto, useLembreteDaFotoPedido } from './faltaFoto';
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
  const sozinho = usePopupSozinho();
  const acesso = useAcesso();
  const pessoal = usePessoal();
  const { operador } = useOperador();
  const { toast } = useRetorno();
  const popupDeTeste = usePopupDeTeste();
  const teste = popupDeTeste === 'foto' || popupDeTeste === 'foto-aviso';
  const falta = useFaltaFoto();
  const pedida = useLembreteDaFotoPedido();
  const [adiado, setAdiado] = useState(adiadoHoje);
  const [previa, setPrevia] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const semFoto = ligado && acesso.equipe().carregada && !acesso.minhaFoto();
  const aberta = popupDeTeste === 'foto' || pedida || (sozinho && semFoto && !adiado && !pessoal.topico);
  const fechar = () => { setPrevia(null); fecharLembreteDaFoto(); if (popupDeTeste === 'foto') fecharPopupDeTeste(); else if (!teste) setAdiado(true); };
  const agoraNao = () => {
    if (!teste) { try { localStorage.setItem(CHAVE, hoje()); } catch { /* sem o navegador, lembra só nesta aba */ } }
    fechar();
  };
  useJanela(caixa, agoraNao, aberta);
  // a faixa fixa: sem × ("pergunta"), só sai quando a foto entra
  if (!aberta) {
    return falta ? (
      <Alerta titulo="Falta a sua foto de perfil" texto="Este aviso só sai depois que você colocar a foto." pergunta>
        <button type="button" className="btn btn-outline" onClick={abrirLembreteDaFoto}>Colocar foto</button>
        {popupDeTeste === 'foto-aviso' && <button type="button" className="btn btn-ghost" onClick={fecharPopupDeTeste}>Fechar o exemplo</button>}
      </Alerta>
    ) : null;
  }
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
  // clean (Vitor, 10/12/2026: "quero algo mais clean"): o rótulo no alto, o título, o avatar com o Escolher ao lado
  return (
    <div className="modal-overlay pc-fundo" onPointerDown={e => { if (e.target === e.currentTarget) agoraNao(); }}>
      <div ref={caixa} className="modal pc" role="dialog" aria-modal="true" aria-labelledby="pc-foto-titulo">
        {/* a historinha da corujinha (Vitor, 11/12/2026: "faz animacao da coruja para foto de perfil"); com a foto escolhida, só ela */}
        {!previa && <CorujaDoAviso modelo="foto" />}
        <div className="pc-topo">
          <span className="pc-icone" aria-hidden="true"><Icone nome="usuario" /></span>
          <span className="pc-rotulo">Perfil</span>
        </div>
        <h2 id="pc-foto-titulo" className="pc-titulo">{previa ? 'Ficou boa?' : 'Coloque a sua foto de perfil'}</h2>
        <p className="pc-texto">{previa ? 'Salve para a equipe ver você no lugar das iniciais.' : 'A equipe reconhece você nas tarefas, nas notificações e quando você chama alguém.'}</p>
        <div className="pc-foto">
          <button type="button" className={'pc-foto-avatar' + (previa ? ' com-foto' : '')} onClick={() => arquivo.current?.click()} title="Escolher a foto">
            {previa ? <img src={previa} alt="" /> : iniciais(nome)}
          </button>
          <span className="pc-foto-dica">{previa ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => arquivo.current?.click()}>Escolher outra</button> : 'JPG ou PNG; recortamos no meio.'}</span>
        </div>
        <input ref={arquivo} type="file" accept="image/*" className="sr-only" aria-label="Escolher a foto"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void escolher(f); }} />
        <div className="pc-acoes">
          <button type="button" className="btn btn-ghost" onClick={agoraNao}>Agora não</button>
          {previa
            ? <button type="button" className="btn btn-primary" autoFocus disabled={salvando} onClick={() => void salvar()}>{salvando ? <span className="btn-spinner" /> : <Icone nome="check" />}Salvar</button>
            : <button type="button" className="btn btn-primary" autoFocus onClick={() => arquivo.current?.click()}>Escolher foto</button>}
        </div>
      </div>
    </div>
  );
}
