// A foto e o vídeo em tela cheia, como no WhatsApp Web (09/12/2026: "quando eu clico nao abre um vizualizacao"): quem mandou e
// quando em cima, os botões, as setas para as outras da conversa, as miniaturas embaixo e a legenda. Esc fecha; as setas do
// teclado passam. O arquivo é buscado no robô só quando aparece.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BotaoDoZap, FotoDoCliente } from './BasicosDoZap';
import { ComEmojis } from './EmojiDoZap';
import { IconeDoZap } from './IconeDoZap';
import { REACOES, type VmDosClientes } from './useClientesNoWhatsapp';

type Aberta = NonNullable<VmDosClientes['aberta']>;

export function VisorDoZap({ vm, c }: { vm: VmDosClientes; c: Aberta }) {
  const lista = c.mensagens.filter(m => m.arquivo && ['image', 'video', 'sticker'].includes(m.arquivo.tipo));
  // 19/12/2026: a foto que saiu da conversa (apagada pelo cliente) fecha o visor, em vez de cair na primeira da conversa
  const i = lista.findIndex(m => m.ancora === vm.visor);
  const m = lista[i], a = m?.arquivo;
  const sumiu = !m || !a;
  useEffect(() => { if (sumiu) vm.fecharVisor(); }, [sumiu]); // eslint-disable-line react-hooks/exhaustive-deps
  const [perto, setPerto] = useState(false);
  const [reagindo, setReagindo] = useState(false);
  const ir = (k: number) => { const x = lista[k]; if (x) { setPerto(false); setReagindo(false); vm.abrirVisor(x.ancora); } };
  // busca o arquivo da que está na tela (uma vez: buscando, ou com erro, não pede de novo)
  const buscar = a && !a.url && !a.buscando && !a.erro ? a : null;
  useEffect(() => { if (buscar) vm.ver(buscar); }, [buscar?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (sumiu) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') ir(i - 1);
      else if (e.key === 'ArrowRight') ir(i + 1);
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  });
  // 19/12/2026 ("quando eu apertar esc com tela cheia de foto retorna pra parte normal do whatsapp"): o Esc só fecha a foto
  // (ou as reações abertas nela); é pego na captura e parado ali, sem chegar à conversa, à janela nem à tela de trás
  useEffect(() => {
    if (sumiu) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (reagindo) setReagindo(false); else vm.fecharVisor();
    };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  });
  if (!m || !a) return null;
  const fazer = (f: () => void) => () => { vm.fecharVisor(); f(); };
  return createPortal(
    <div className="zap zap-visor" role="dialog" aria-label={'Foto de ' + (m.quem || c.empresa)}>
      <header className="zap-visor-topo">
        <span className="zap-visor-quem"><FotoDoCliente foto={m.minha ? '' : c.foto} /><span><b>{m.minha ? 'Você' + (m.quem ? ' (' + m.quem + ')' : '') : m.quem || c.empresa}</b><small>{m.diaInteiro} às {m.hora}</small></span></span>
        <span className="zap-visor-botoes">
          <BotaoDoZap icone={perto ? 'lupaMenos' : 'lupaMais'} rotulo={perto ? 'Diminuir' : 'Aumentar'} onClick={() => setPerto(x => !x)} />
          {m.wid && <>
            <BotaoDoZap icone="responder" rotulo="Responder" onClick={fazer(() => vm.citar(m.wid))} />
            <BotaoDoZap icone="estrela" rotulo={m.estrela ? 'Desfavoritar' : 'Favoritar'} classe={m.estrela ? 'ligado' : ''} onClick={() => vm.estrelar(m.wid)} />
            <span className="zap-visor-reagir"><BotaoDoZap icone="sorriso" rotulo="Reagir" onClick={() => setReagindo(x => !x)} />
              {reagindo && <span className="zap-reagir">{REACOES.map(e => <button key={e} type="button" aria-label={'Reagir com ' + e} onClick={() => { setReagindo(false); vm.reagir(m.wid, e); }}><ComEmojis texto={e} /></button>)}</span>}</span>
            <BotaoDoZap icone="encaminhar" rotulo="Encaminhar" onClick={fazer(() => vm.encaminhar(m.wid))} />
          </>}
          <BotaoDoZap icone="baixar" rotulo="Baixar" onClick={() => vm.baixar(a)} />
          <BotaoDoZap icone="fechar" rotulo="Fechar" onClick={vm.fecharVisor} />
        </span>
      </header>
      <div className="zap-visor-meio">
        {i > 0 && <BotaoDoZap icone="voltar" rotulo="Anterior" classe="zap-visor-seta antes" onClick={() => ir(i - 1)} />}
        <div key={m.ancora} className={'zap-visor-foto' + (perto ? ' perto' : '')}>
          {a.url ? (a.tipo === 'video' ? <video src={a.url} controls autoPlay /> : <img src={a.url} alt={a.nome} onClick={() => setPerto(x => !x)} />)
            : <>
              {a.miniatura && <img className="zap-visor-borrada" src={a.miniatura} alt={a.nome} />}
              {/* 19/12/2026: o erro (ou o Buscando…) aparece também com a miniatura; antes ela ficava borrada sem aviso */}
              <span className="zap-visor-espera" role="status">{a.erro || 'Buscando…'}
                {a.erro && <> <button type="button" className="zap-cancelar" onClick={() => vm.abrirVisor(m.ancora)}>Tentar de novo</button></>}</span>
            </>}
        </div>
        {i < lista.length - 1 && <BotaoDoZap icone="avancar" rotulo="Próxima" classe="zap-visor-seta depois" onClick={() => ir(i + 1)} />}
      </div>
      {m.texto && <p className="zap-visor-legenda">{m.texto}</p>}
      <footer className="zap-visor-tira">
        {lista.map((x, k) => (
          <button key={x.ancora} type="button" className="zap-visor-mini" aria-current={k === i ? 'true' : undefined} aria-label={'Ver a de ' + x.hora} onClick={() => ir(k)}>
            {(x.arquivo?.url && x.arquivo.tipo !== 'video') || x.arquivo?.miniatura ? <img src={x.arquivo.url && x.arquivo.tipo !== 'video' ? x.arquivo.url : x.arquivo.miniatura} alt="" /> : <IconeDoZap nome={x.arquivo?.tipo === 'video' ? 'tocar' : 'midia'} />}
          </button>
        ))}
      </footer>
    </div>,
    document.body,
  );
}
