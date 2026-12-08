// O módulo WhatsApp (08/12/2026), no desenho do WhatsApp Web: a lista à esquerda (a busca, os filtros e a nova conversa), a
// conversa no meio e, quando aberto, o painel da direita (os dados do contato e a pesquisa). No celular, uma coluna de cada vez.
import { LogoWhatsApp } from '@nads/ui';
import { BotaoDoZap, FotoDoCliente, ItemDoMenu, MenuDoZap } from '../suporte/BasicosDoZap';
import { ConversaDoZap, ListaDeConversas, PainelDoZap } from '../suporte/ClientesNoWhatsapp';
import { IconeDoZap } from '../suporte/IconeDoZap';
import { useModuloWhatsapp } from './useModuloWhatsapp';

const FILTROS = [{ valor: 'todas', rotulo: 'Tudo' }, { valor: 'nao-lidas', rotulo: 'Não lidas' }, { valor: 'favoritas', rotulo: 'Favoritas' }, { valor: 'grupos', rotulo: 'Grupos' }] as const;

export function ModuloWhatsapp() {
  const vm = useModuloWhatsapp();
  const { zap } = vm;
  const comPainel = !!zap.contato || (!!zap.aberta && !!zap.painel);
  return (
    <section className={'zap zap-modulo' + (zap.aberta ? ' com-conversa' : '') + (comPainel ? ' com-painel' : '')} aria-label="WhatsApp">
      <div className="zap-lado">
        <header className="zap-lado-topo">
          {vm.escolhendo && <BotaoDoZap icone="voltar" rotulo="Voltar às conversas" onClick={vm.voltar} />}
          <h2 className={vm.escolhendo ? 'menor' : ''}>{vm.escolhendo ? 'Nova conversa' : 'WhatsApp'}</h2>
          {!vm.escolhendo && <>
            <MenuDoZap classe="zap-botao" rotulo="Mais opções" icone="pontos" direita>{fazer => (<>
              <ItemDoMenu icone="novoContato" onClick={fazer(zap.novoContato)}>Novo contato</ItemDoMenu>
              <ItemDoMenu icone="arquivar" onClick={fazer(() => zap.setFiltro('arquivadas'))}>Arquivadas</ItemDoMenu>
            </>)}</MenuDoZap>
            <BotaoDoZap icone="novaConversa" rotulo="Nova conversa" classe="verde" onClick={vm.novaConversa} />
          </>}
        </header>
        <label className="zap-busca"><IconeDoZap nome="lupa" />
          <input type="text" value={vm.busca} onChange={e => vm.setBusca(e.target.value)} placeholder={vm.escolhendo ? 'Pesquisar nome ou código' : 'Pesquisar conversa'} aria-label={vm.escolhendo ? 'Pesquisar nome ou código' : 'Pesquisar conversa'} />
          {vm.busca && <BotaoDoZap icone="fechar" rotulo="Limpar" onClick={() => vm.setBusca('')} />}
        </label>
        {!vm.escolhendo ? (<>
          <div className="zap-filtro">
            {FILTROS.map(f => <button key={f.valor} type="button" className="zap-chip" aria-pressed={zap.filtro === f.valor} onClick={() => zap.setFiltro(f.valor)}>{f.rotulo}{f.valor === 'nao-lidas' && zap.quantasNaoLidas > 0 && ' ' + zap.quantasNaoLidas}</button>)}
          </div>
          <ListaDeConversas vm={zap} busca={vm.busca} />
        </>) : (<>
          <div className="zap-filtro">
            <button type="button" className="zap-chip" aria-pressed={vm.filtro === 'com'} onClick={() => vm.setFiltro('com')}>Com número {vm.com}</button>
            <button type="button" className="zap-chip" aria-pressed={vm.filtro === 'sem'} onClick={() => vm.setFiltro('sem')}>Sem número {vm.sem}</button>
          </div>
          <div className="zap-lista zap-lista-nova">
            <button type="button" className="zap-arquivadas zap-novo-contato" onClick={zap.novoContato}><span className="zap-foto"><IconeDoZap nome="novoContato" /></span><span>Novo contato</span></button>
            {vm.filtro === 'sem' && <p className="zap-dica">Para conversar, ponha o telefone com DDD no cliente, no Entregas, ou registre um contato.</p>}
            {!vm.clientes.length && <p className="zap-vazio">Nenhum cliente aqui.</p>}
            {vm.clientes.map(c => (
              <button key={c.codigo + c.numero + c.nome} type="button" className="zap-item" disabled={!c.numero} onClick={() => vm.conversarCom(c)}>
                <FotoDoCliente foto="" />
                <span className="zap-item-nome">{c.nome}</span>
                <span className="zap-item-hora">{c.codigo}</span>
                <span className="zap-item-texto"><span>{[c.formatado || 'Sem número no Entregas', c.contato].filter(Boolean).join(' · ')}</span></span>
              </button>
            ))}
          </div>
        </>)}
      </div>
      <div className="zap-direita">
        {zap.aberta ? <ConversaDoZap vm={zap} c={zap.aberta} /> : (
          <div className="zap-inicio"><LogoWhatsApp /><b>WhatsApp dos clientes</b><span>Escolha uma conversa ou comece uma nova.</span></div>
        )}
      </div>
      <div className="zap-gaveta">{comPainel && <PainelDoZap vm={zap} />}</div>
    </section>
  );
}
