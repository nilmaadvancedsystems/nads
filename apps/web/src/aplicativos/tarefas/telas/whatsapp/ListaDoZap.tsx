// As listas de conversas (09/12/2026, o "+" dos filtros do WhatsApp): um nome e as conversas que entram nela. Ficam guardadas com
// a pessoa, como as fixadas e as favoritas.
import { useEffect, useId, useState } from 'react';
import { BotaoDoZap, FotoDoCliente } from '../suporte/BasicosDoZap';
import { IconeDoZap } from '../suporte/IconeDoZap';
import type { VmDosClientes } from '../suporte/useClientesNoWhatsapp';

export function ListaDoZap({ vm, id, fechar }: { vm: VmDosClientes; /** '' = lista nova */ id: string; fechar: () => void }) {
  const atual = vm.listas.find(l => l.id === id);
  const [nome, setNome] = useState(atual?.nome || '');
  const [escolhidas, setEscolhidas] = useState<readonly string[]>(atual?.conversas || []);
  const [busca, setBusca] = useState('');
  const idNome = useId();
  useEffect(() => {
    // com a confirmação do apagar aberta, o Esc é dela
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-overlay')) fechar(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [fechar]);
  const q = busca.trim().toLowerCase();
  const marcar = (c: string) => setEscolhidas(x => (x.includes(c) ? x.filter(y => y !== c) : [...x, c]));
  return (
    <div className="zap-veu" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <form className="zap-criar" role="dialog" aria-label={atual ? 'Editar lista' : 'Nova lista'} onSubmit={e => { e.preventDefault(); if (vm.salvarLista({ id, nome, conversas: [...escolhidas] })) fechar(); }}>
        <header><BotaoDoZap icone="fechar" rotulo="Fechar" onClick={fechar} /><span>{atual ? 'Editar lista' : 'Nova lista'}</span></header>
        <div className="zap-criar-corpo">
          <label htmlFor={idNome} className="zap-campo"><span><small>Nome da lista</small><input id={idNome} type="text" autoFocus maxLength={30} placeholder="Ex.: Clientes do DP" value={nome} onChange={e => setNome(e.target.value)} /></span></label>
          <small className="zap-config-titulo">{escolhidas.length ? escolhidas.length + (escolhidas.length === 1 ? ' conversa' : ' conversas') : 'Escolha as conversas'}</small>
          <label className="zap-busca"><IconeDoZap nome="lupa" /><input type="text" placeholder="Pesquisar" aria-label="Pesquisar conversa" value={busca} onChange={e => setBusca(e.target.value)} /></label>
          {/* 19/12/2026: todas as conversas (com as arquivadas), não só as do filtro da lista */}
          {vm.paraEncaminhar.filter(c => !q || c.procura.includes(q)).slice(0, 80).map(c => (
            <button key={c.id} type="button" className="zap-item" aria-pressed={escolhidas.includes(c.id)} onClick={() => marcar(c.id)}>
              <FotoDoCliente foto={c.foto} grupo={c.grupo} /><span className="zap-item-nome">{c.empresa}</span>
              <span className="zap-item-hora"><span className="zap-marca">{escolhidas.includes(c.id) && <IconeDoZap nome="tique" />}</span></span>
              <span className="zap-item-texto"><span>{c.texto}</span></span>
            </button>
          ))}
        </div>
        <footer>
          {atual && <button type="button" className="zap-cancelar zap-perigo" onClick={() => { void vm.apagarLista(id).then(ok => { if (ok) fechar(); }); }}>Excluir lista</button>}
          <button type="submit" className="zap-salvar" disabled={!nome.trim()}>Salvar</button>
        </footer>
      </form>
    </div>
  );
}
