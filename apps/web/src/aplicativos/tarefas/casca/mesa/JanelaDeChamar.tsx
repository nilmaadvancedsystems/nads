// A janela do "Chamar na mesa" (Vitor, 10/12/2026: "Ao clicar, vai aparecer uma tela onde ele pode apenas chamar, ou também
// detalhar o problema ou dúvida"): o Só chamar, ou a dúvida escrita e o print colado (Ctrl+V), marcado com círculo, seta e
// comentário. Com uma chamada aberta, a janela mostra como ela está (chamado, vem em X min, atendendo) e o Entendido.
import { tarefas } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { AnexoDoPrint, ComentarPrint, comentariosDoPrint, exportarPrint, type MarcaDoPrint } from './MarcarPrint';
import { fecharChamarNaMesa, type VmDaMesa } from './useMesaDoTreino';

const m = tarefas.mesa;
/** no Mac o colar é ⌘V (Vitor, 10/12/2026: "quero printar e usar o cmd v e colar no mac") */
const COLAR = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘V' : 'Ctrl+V';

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
  const [print, setPrintBruto] = useState<string | null>(null);
  const [marcas, setMarcas] = useState<MarcaDoPrint[]>([]);
  const [comentando, setComentando] = useState(false);
  // com o print, a dúvida some e fica o "Adicionar descrição" (Vitor, 10/12/2026: "ao colar imagem, tira o input de duvida,
  // depois algo para adicionar descricao")
  const [comDescricao, setComDescricao] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const setPrint = (p: string | null) => { setPrintBruto(p); setMarcas([]); if (!p) setComentando(false); };
  const aberta = vm.minha;

  // o Ctrl+V de imagem em qualquer lugar da janela
  useEffect(() => {
    if (aberta) return;
    const colar = (e: ClipboardEvent) => {
      // o print do Mac vem nos itens da área de transferência (nem sempre nos arquivos)
      const f = Array.from(e.clipboardData?.files || []).find(x => x.type.startsWith('image/'))
        || Array.from(e.clipboardData?.items || []).find(x => x.kind === 'file' && x.type.startsWith('image/'))?.getAsFile();
      if (!f) return;
      e.preventDefault();
      void lerImagem(f).then(setPrint);
    };
    window.addEventListener('paste', colar);
    return () => window.removeEventListener('paste', colar);
  }, [aberta]);

  const enviar = async (soChamar: boolean) => {
    setEnviando(true);
    const imagem = soChamar || !print ? null : (await exportarPrint(print, marcas)) || null;
    // os comentários do print vão também no texto ("No print: 1. ..."), para ler sem abrir a imagem
    const completo = [texto.trim(), print ? comentariosDoPrint(marcas) : ''].filter(Boolean).join('\n\n');
    const ok = await vm.chamar(soChamar ? '' : completo, imagem);
    setEnviando(false);
    if (ok) { setTexto(''); setPrint(null); setComDescricao(false); }
    // com a dúvida, a janela fecha na hora e fica o aviso de enviado (Vitor, 10/12/2026: "clicou em chamar com duvida, ja fecha a
    // popup com um feedback de enviado para quem pediu a duvida"); a chamada continua no botão da mão
    if (ok && !soChamar) fecharChamarNaMesa();
  };

  const primeiro = vm.supervisor?.curto || '';
  const temDuvida = !!texto.trim() || !!print;
  return (
    <div className="modal-overlay">
      <div ref={ref} className="modal mesa-janela" role="dialog" aria-modal="true" aria-label="Chamar na mesa">
        <header className="mesa-janela-topo">
          <div>
            <h3>Chamar na mesa</h3>
            <p className="hint">{!vm.candidatos.length ? 'Não há supervisor para chamar.' : aberta ? 'Chamada de ' + (aberta.supervisorNome || 'os supervisores') + '.' : vm.supervisor && vm.supervisor.nome === vm.supervisor.todos ? 'Avisamos na hora, e você vê quando vem.' : 'Avisamos todos; quem responder primeiro vem.'}</p>
          </div>
          <BotaoFechar onClick={fecharChamarNaMesa} />
        </header>
        {/* quem chamar, com a última escolha marcada (10/12/2026) */}
        {!aberta && vm.candidatos.length > 1 && (
          <div className="mesa-quem" role="radiogroup" aria-label="Quem chamar">
            <span className="mesa-quem-rotulo">Chamar</span>
            <button type="button" role="radio" aria-checked={vm.escolha === 'todos'} className={'mesa-quem-opcao' + (vm.escolha === 'todos' ? ' ativa' : '')} onClick={() => vm.escolher('todos')}
              title={vm.candidatos.map(c => c.nome).join(', ')}>
              {vm.rotuloDeTodos}
            </button>
            {vm.candidatos.map(c => (
              <button key={c.uid} type="button" role="radio" aria-checked={vm.escolha === c.uid} className={'mesa-quem-opcao' + (vm.escolha === c.uid ? ' ativa' : '')} onClick={() => vm.escolher(c.uid)} title={c.nome}>
                {c.nome.split(' ')[0]}
              </button>
            ))}
          </div>
        )}
        {!aberta && vm.candidatos.length === 1 && vm.supervisor && (
          <div className="mesa-quem"><span className="mesa-quem-rotulo">Chamar</span><span className="mesa-quem-opcao ativa">{vm.supervisor.nome}</span></div>
        )}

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
            {print && <AnexoDoPrint src={print} marcas={marcas} comentar={() => setComentando(true)} tirar={() => setPrint(null)} />}
            {print && comentando && <ComentarPrint src={print} marcas={marcas} mudar={setMarcas} fechar={() => setComentando(false)} />}
            {(!print || comDescricao || texto) ? (<>
              <label className="mesa-rotulo" htmlFor="mesa-duvida">{print ? 'A descrição' : 'A dúvida'} <span className="hint">(opcional)</span></label>
              {/* o print cola direto na dúvida (Vitor, 10/12/2026: "o print ele ja vai poder colar em detalhes, deixa no place holder
                  essa opcao"): Ctrl+V em qualquer lugar da janela, ou arrastar a imagem para cá */}
              <textarea id="mesa-duvida" className={'mesa-texto' + (arrastando ? ' arrastando' : '')} value={texto} maxLength={m.MAIOR_DUVIDA} autoFocus rows={print ? 2 : 4}
                placeholder={print ? 'Conte o que está acontecendo (opcional)' : 'Conte para ' + primeiro + ' o que está travando (ou só chame).\nPode colar um print aqui (' + COLAR + '): depois é só clicar no que está errado e comentar.'}
                onChange={e => setTexto(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void enviar(false); } }}
                onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setArrastando(true); } }} onDragLeave={() => setArrastando(false)}
                onDrop={e => { const f = Array.from(e.dataTransfer.files).find(x => x.type.startsWith('image/')); setArrastando(false); if (f) { e.preventDefault(); void lerImagem(f).then(setPrint); } }} />
            </>) : (
              <button type="button" className="btn btn-sm btn-ghost mesa-mais-descricao" onClick={() => setComDescricao(true)}><Icone nome="plus" />Adicionar descrição</button>
            )}
            {/* os dois juntos, à direita (Vitor, 10/12/2026: "deixa os botoes um do lado do outro") */}
            <footer className="mesa-janela-pe mesa-janela-pe-juntos">
              <button type="button" className="btn btn-outline" disabled={enviando} onClick={() => void enviar(true)} title={'Chama ' + primeiro + ' sem detalhar'}>
                <Icone nome="mao" />Só chamar
              </button>
              <button type="button" className="btn btn-primary" disabled={enviando || !temDuvida} onClick={() => void enviar(false)} title="Ctrl+Enter">
                <Icone nome="mensagem" />{enviando ? 'Chamando…' : 'Chamar com a dúvida'}
              </button>
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}
