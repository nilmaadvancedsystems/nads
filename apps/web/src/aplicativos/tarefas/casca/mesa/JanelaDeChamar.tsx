// A janela do "Chamar na mesa" (Vitor, 10/12/2026: "Ao clicar, vai aparecer uma tela onde ele pode apenas chamar, ou também
// detalhar o problema ou dúvida"): o Só chamar, ou a dúvida escrita e o print colado (Ctrl+V), marcado com círculo, seta e
// comentário. Com uma chamada aberta, a janela mostra como ela está (chamado, vem em X min, atendendo) e o Entendido.
import { tarefas } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { MarcarPrint, type ControleDoPrint } from './MarcarPrint';
import { fecharChamarNaMesa, type VmDaMesa } from './useMesaDoTreino';

const m = tarefas.mesa;

/** O selo do estado da chamada. */
export function SeloDaChamada({ c, agora }: { c: tarefas.mesa.ChamadaNaMesa; agora: Date }) {
  const r = m.rotuloDoEstado(c, agora);
  const classe = r.tom === 'ok' ? 'badge-ok' : r.tom === 'alerta' ? 'badge-warn badge-cheia' : r.tom === 'info' ? 'badge-info' : 'badge-neutral';
  return <span className={'badge mesa-selo ' + classe}>{r.texto}</span>;
}

/** Lê a imagem do arquivo (o print colado ou escolhido). */
function lerImagem(f: File): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => falha(new Error('Não deu para ler a imagem.'));
    r.readAsDataURL(f);
  });
}

/** Os passos da chamada aberta, para o júnior ver onde está. */
function PassosDaChamada({ c, agora }: { c: tarefas.mesa.ChamadaNaMesa; agora: Date }) {
  const passo = c.estado === 'atendendo' ? 2 : c.estado === 'vindo' ? 1 : 0;
  const nomes = ['Chamado', c.estado === 'vindo' ? (m.tempoEsgotado(c, agora) ? 'Tempo esgotado' : 'Vem em ' + m.relogio(m.segundosQueFaltam(c, agora) || 0)) : 'Respondeu', 'Atendendo'];
  return (
    <ol className="mesa-passos" aria-label="Como está a chamada">
      {nomes.map((n, i) => <li key={i} className={i < passo ? 'feito' : i === passo ? 'atual' : ''}><span className="mesa-passo-bola">{i < passo ? <Icone nome="check" width={12} height={12} /> : i + 1}</span>{n}</li>)}
    </ol>
  );
}

export function JanelaDeChamar({ vm }: { vm: VmDaMesa }) {
  const ref = useRef<HTMLDivElement>(null);
  useJanela(ref, fecharChamarNaMesa);
  const [texto, setTexto] = useState('');
  const [print, setPrint] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const controle = useRef<ControleDoPrint>(null);
  const aberta = vm.minha;

  // o Ctrl+V de imagem em qualquer lugar da janela
  useEffect(() => {
    if (aberta) return;
    const colar = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files || []).find(x => x.type.startsWith('image/'));
      if (!f) return;
      e.preventDefault();
      void lerImagem(f).then(setPrint);
    };
    window.addEventListener('paste', colar);
    return () => window.removeEventListener('paste', colar);
  }, [aberta]);

  const enviar = async (soChamar: boolean) => {
    setEnviando(true);
    const imagem = soChamar || !print ? null : controle.current?.exportar() || null;
    const ok = await vm.chamar(soChamar ? '' : texto, imagem);
    setEnviando(false);
    if (ok) { setTexto(''); setPrint(null); }
  };

  const primeiro = vm.supervisor?.curto || '';
  const temDuvida = !!texto.trim() || !!print;
  return (
    <div className="modal-overlay">
      <div ref={ref} className="modal mesa-janela" role="dialog" aria-modal="true" aria-label="Chamar na mesa">
        <header className="mesa-janela-topo">
          <span className="mesa-janela-icone" aria-hidden="true"><Icone nome="mao" /></span>
          <div>
            <h3>Chamar na mesa</h3>
            <p className="hint">{vm.supervisor ? vm.supervisor.nome === vm.supervisor.todos ? <>Seu supervisor: <b>{vm.supervisor.nome}</b></> : <>Chama <b>{vm.supervisor.nome}</b> ({vm.supervisor.todos}); quem responder primeiro vem.</> : 'Não há supervisor para chamar.'}</p>
          </div>
          <BotaoFechar onClick={fecharChamarNaMesa} />
        </header>

        {!vm.supervisor && (
          <div className="mesa-janela-corpo">
            <p>Não há Pleno, Sênior ou Diretor ativo no seu departamento. Peça para quem administra a equipe marcar o seu supervisor em <b>Configurações › Usuários › Cargo</b>.</p>
          </div>
        )}

        {vm.supervisor && aberta && (
          <div className="mesa-janela-corpo">
            <div className="mesa-estado">
              <SeloDaChamada c={aberta} agora={vm.agora} />
              <p className="mesa-estado-frase">{m.fraseParaOJunior(aberta, vm.agora)}</p>
            </div>
            <PassosDaChamada c={aberta} agora={vm.agora} />
            {aberta.texto && <blockquote className="mesa-duvida">{aberta.texto}</blockquote>}
            {aberta.temImagem && <p className="hint"><Icone nome="imagem" width={14} height={14} /> Com o print marcado.</p>}
            <footer className="mesa-janela-pe">
              {aberta.estado === 'chamado' && <button type="button" className="btn btn-ghost" onClick={() => void vm.encerrar(aberta.id, 'cancelada')}>Cancelar a chamada</button>}
              <span className="tarefas-barra-espaco" />
              <button type="button" className="btn btn-primary" onClick={() => void vm.encerrar(aberta.id, 'entendido').then(ok => { if (ok) fecharChamarNaMesa(); })}>
                <Icone nome="checkCircle" />Entendido
              </button>
            </footer>
          </div>
        )}

        {vm.supervisor && !aberta && (
          <div className="mesa-janela-corpo">
            <label className="mesa-rotulo" htmlFor="mesa-duvida">A dúvida <span className="hint">(opcional)</span></label>
            <textarea id="mesa-duvida" className="mesa-texto" value={texto} maxLength={m.MAIOR_DUVIDA} autoFocus rows={3}
              placeholder={'Conte para ' + primeiro + ' o que está travando (ou só chame)'} onChange={e => setTexto(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void enviar(false); } }} />
            {print ? (
              <MarcarPrint ref={controle} src={print} tirar={() => setPrint(null)} />
            ) : (
              <label className={'mesa-colar' + (arrastando ? ' arrastando' : '')}
                onDragOver={e => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)}
                onDrop={e => { e.preventDefault(); setArrastando(false); const f = Array.from(e.dataTransfer.files).find(x => x.type.startsWith('image/')); if (f) void lerImagem(f).then(setPrint); }}>
                <Icone nome="imagem" />
                <span><b>Cole um print (Ctrl+V)</b> ou clique para escolher uma imagem</span>
                <span className="hint">Depois, circule, aponte com a seta e escreva por cima.</span>
                <input type="file" accept="image/*" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void lerImagem(f).then(setPrint); }} />
              </label>
            )}
            <footer className="mesa-janela-pe">
              <button type="button" className="btn btn-outline" disabled={enviando} onClick={() => void enviar(true)} title={'Chama ' + primeiro + ' sem detalhar'}>
                <Icone nome="sino" />Só chamar
              </button>
              <span className="tarefas-barra-espaco" />
              <button type="button" className="btn btn-primary" disabled={enviando || !temDuvida} onClick={() => void enviar(false)} title="Ctrl+Enter">
                <Icone nome="mao" />{enviando ? 'Chamando…' : 'Chamar com a dúvida'}
              </button>
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}
