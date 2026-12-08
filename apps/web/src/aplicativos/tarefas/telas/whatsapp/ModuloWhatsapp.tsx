// O módulo WhatsApp (08/12/2026), no desenho do WhatsApp Web: as conversas à esquerda (com a busca e o "Nova conversa") e a
// conversa à direita. No "Nova conversa", os clientes com e sem número. No celular, uma coluna de cada vez.
import { Icone, LogoWhatsApp } from '@nads/ui';
import { ConversaDoZap, FormDoContato, FotoDoCliente, ListaDeConversas } from '../suporte/ClientesNoWhatsapp';
import { useModuloWhatsapp } from './useModuloWhatsapp';

const FILTROS = [{ valor: 'todas', rotulo: 'Todas' }, { valor: 'nao-lidas', rotulo: 'Não lidas' }, { valor: 'grupos', rotulo: 'Grupos' }, { valor: 'arquivadas', rotulo: 'Arquivadas' }] as const;

export function ModuloWhatsapp() {
  const vm = useModuloWhatsapp();
  const { zap } = vm;
  return (
    <section className={'zap zap-modulo' + (zap.aberta || zap.contato ? ' com-conversa' : '')} aria-label="WhatsApp">
      <div className="zap-lado">
        <header className="zap-lado-topo">
          {vm.escolhendo && <button type="button" className="zap-voltar" title="Voltar às conversas" aria-label="Voltar às conversas" onClick={vm.voltar}><Icone nome="chevronLeft" /></button>}
          <h2>{vm.escolhendo ? 'Nova conversa' : 'WhatsApp'}</h2>
          {!vm.escolhendo && <button type="button" className="zap-voltar zap-fica" title="Nova conversa" aria-label="Nova conversa" onClick={vm.novaConversa}><Icone nome="plus" /></button>}
        </header>
        <label className="zap-busca"><Icone nome="search" />
          <input type="text" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} placeholder={vm.escolhendo ? 'Buscar cliente ou código' : 'Buscar conversa'} aria-label={vm.escolhendo ? 'Buscar cliente ou código' : 'Buscar conversa'} />
        </label>
        {!vm.escolhendo && (
          <div className="zap-filtro">
            {FILTROS.map(f => <button key={f.valor} type="button" className="zap-chip" aria-pressed={zap.filtro === f.valor} onClick={() => zap.setFiltro(f.valor)}>{f.rotulo}</button>)}
          </div>
        )}
        {!vm.escolhendo ? <ListaDeConversas vm={zap} busca={vm.busca} /> : (<>
          <div className="zap-filtro">
            <button type="button" className="zap-chip" aria-pressed={vm.filtro === 'com'} onClick={() => vm.setFiltro('com')}>Com número {vm.com}</button>
            <button type="button" className="zap-chip" aria-pressed={vm.filtro === 'sem'} onClick={() => vm.setFiltro('sem')}>Sem número {vm.sem}</button>
          </div>
          <button type="button" className="zap-mais" onClick={zap.novoContato}>Novo contato (outro número)</button>
          {vm.filtro === 'sem' && <p className="zap-dica">Para conversar, ponha o telefone com DDD no cliente, no Entregas.</p>}
          <div className="zap-lista">
            {!vm.clientes.length && <p className="zap-vazio">Nenhum cliente aqui.</p>}
            {vm.clientes.map(c => (
              <button key={c.codigo + c.numero + c.nome} type="button" className="zap-item" disabled={!c.numero} onClick={() => vm.conversarCom(c)}>
                <FotoDoCliente foto="" />
                <span className="zap-item-nome">{c.nome}</span>
                <span className="zap-item-hora">{c.codigo}</span>
                <span className="zap-item-texto">{[c.formatado || 'Sem número no Entregas', c.contato].filter(Boolean).join(' · ')}</span>
              </button>
            ))}
          </div>
        </>)}
      </div>
      <div className="zap-direita">
        {zap.contato ? <FormDoContato vm={zap} /> : zap.aberta ? <ConversaDoZap vm={zap} c={zap.aberta} /> : (
          <div className="zap-inicio"><LogoWhatsApp /><b>WhatsApp dos clientes</b><span>Escolha uma conversa ou comece uma nova.</span></div>
        )}
      </div>
    </section>
  );
}
