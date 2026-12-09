// A Mídia de todas as conversas, como a do WhatsApp Web (09/12/2026): as fotos e vídeos, os documentos e os links das conversas
// carregadas, com a busca. Clicar leva à conversa (a foto abre em tela cheia; o documento e o link, na mensagem).
import { useEffect, useState } from 'react';
import { IconeDoArquivo } from '../suporte/AnexosDoZap';
import { BotaoDoZap } from '../suporte/BasicosDoZap';
import { IconeDoZap } from '../suporte/IconeDoZap';
import type { VmDosClientes } from '../suporte/useClientesNoWhatsapp';

type Aba = 'midias' | 'documentos' | 'links';
const ABAS: readonly { valor: Aba; rotulo: string }[] = [{ valor: 'midias', rotulo: 'Mídias' }, { valor: 'documentos', rotulo: 'Documentos' }, { valor: 'links', rotulo: 'Links' }];

export function MidiaDoZap({ vm, fechar }: { vm: VmDosClientes; fechar: () => void }) {
  const [aba, setAba] = useState<Aba>('midias');
  const [busca, setBusca] = useState('');
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [fechar]);
  const q = busca.trim().toLowerCase();
  const itens = vm.midiaGeral().filter(x => x.aba === aba && (!q || (x.nome + ' ' + x.empresa + ' ' + x.texto).toLowerCase().includes(q)));
  const ir = (x: (typeof itens)[number]) => { fechar(); vm.irPara(x.conversa, x.ancora, x.aba === 'midias'); };
  return (
    <div className="zap-veu" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="zap-criar zap-galeria" role="dialog" aria-label="Mídia de todas as conversas">
        <header className="zap-galeria-topo">
          <span><b>Mídia</b><small>De todas as conversas</small></span>
          <nav className="zap-galeria-abas">{ABAS.map(a => <button key={a.valor} type="button" aria-pressed={aba === a.valor} onClick={() => setAba(a.valor)}>{a.rotulo}</button>)}</nav>
          <BotaoDoZap icone="fechar" rotulo="Fechar" onClick={fechar} />
        </header>
        <label className="zap-busca"><IconeDoZap nome="lupa" /><input type="text" placeholder="Pesquisar" aria-label="Pesquisar na mídia" value={busca} onChange={e => setBusca(e.target.value)} /></label>
        <div className={'zap-galeria-corpo ' + aba}>
          {!itens.length && <p className="zap-vazio">{q ? 'Nada encontrado.' : 'Nada por aqui ainda.'}</p>}
          {itens.map(x => aba === 'links' ? (
            <a key={x.chave} className="zap-opcao" href={x.url} target="_blank" rel="noopener noreferrer"><IconeDoZap nome="encaminhar" /><span>{x.nome}<small>{x.empresa} · {x.dia}</small></span></a>
          ) : (
            <button key={x.chave} type="button" className={aba === 'midias' ? 'zap-galeria-foto' : 'zap-opcao'} title={x.nome} onClick={() => ir(x)}>
              {aba === 'midias' ? (x.url || x.miniatura ? <img src={x.tipo !== 'video' && x.url ? x.url : x.miniatura} alt={x.nome} /> : <IconeDoZap nome={x.tipo === 'video' ? 'tocar' : 'midia'} />) : <IconeDoArquivo nome={x.nome} />}
              {aba === 'midias' ? <small>{x.empresa}</small> : <span>{x.nome}<small>{x.empresa} · {x.dia}</small></span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
