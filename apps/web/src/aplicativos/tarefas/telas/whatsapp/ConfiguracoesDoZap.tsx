// As Configurações do WhatsApp no nads (08/12/2026), no lugar da lista, como no WhatsApp Web. Só o que funciona aqui: a conta, a
// privacidade, a foto e o nome do número são do celular do escritório e se mudam nele.
import { robos } from '@nads/core';
import { Interruptor } from '@nads/ui';
import { useId, useState, type ReactNode } from 'react';
import { FormDoPix } from '../suporte/AnexosDoZap';
import { notificarNoComputador, pedirPermissaoDoAviso, permissaoDoAviso } from '../suporte/avisoDoComputador';
import { tocarAviso } from '../suporte/gravador';
import { BaseDaIa } from './BaseDaIa';
import { BotaoDoZap, FotoDoCliente } from '../suporte/BasicosDoZap';
import { IconeDoZap, type NomeDoIconeDoZap } from '../suporte/IconeDoZap';
import { limparAtalho, MAX_ATALHO, MAX_RESPOSTAS, MAX_TEXTO_DA_RESPOSTA } from '../suporte/respostasRapidas';
import { BALOES, classesDoZap, PAPEIS, type TipoDeToque, type VmDosClientes } from '../suporte/useClientesNoWhatsapp';

export type ParteDaConfig = 'aparencia' | 'conversas' | 'notificacoes' | 'pagamentos' | 'rapidas' | 'saber' | 'atalhos' | 'ajuda';
type Parte = ParteDaConfig;
const PARTES: readonly { parte: Parte; icone: NomeDoIconeDoZap; nome: string; detalhe: string }[] = [
  { parte: 'aparencia', icone: 'pincel', nome: 'Aparência', detalhe: 'Balão, papel de parede, letra' },
  { parte: 'conversas', icone: 'conversa', nome: 'Conversas', detalhe: 'Tecla Enter' },
  { parte: 'notificacoes', icone: 'sino', nome: 'Notificações', detalhe: 'Avisos de mensagem, som' },
  { parte: 'pagamentos', icone: 'pix', nome: 'Pagamentos', detalhe: 'Sua chave Pix' },
  { parte: 'rapidas', icone: 'conversa', nome: 'Respostas rápidas', detalhe: 'Textos prontos, com /' },
  // 21/12/2026: o que a IA pode explicar ao cliente (só o aprovado)
  { parte: 'saber', icone: 'ia', nome: 'Base de conhecimento da IA', detalhe: 'O que a IA pode responder' },
  { parte: 'atalhos', icone: 'teclado', nome: 'Atalhos do teclado', detalhe: 'Ações rápidas' },
  { parte: 'ajuda', icone: 'ajuda', nome: 'Ajuda', detalhe: 'Como funciona no nads' },
];
const LETRAS = [{ valor: 'pequena', rotulo: 'Pequena' }, { valor: 'media', rotulo: 'Média' }, { valor: 'grande', rotulo: 'Grande' }] as const;
const TOQUES: { valor: TipoDeToque; rotulo: string }[] = [{ valor: 'zap', rotulo: 'WhatsApp' }, { valor: 'coruja', rotulo: 'Coruja' }];
const ATALHOS: readonly (readonly [string, string])[] = [
  ['Nova conversa', 'Ctrl Alt N'], ['Pesquisar conversa', 'Ctrl Alt /'], ['Pesquisar na conversa', 'Ctrl Shift F'], ['Próxima conversa', 'Ctrl Alt Shift ]'], ['Conversa anterior', 'Ctrl Alt Shift ['],
  ['Fechar conversa', 'Esc'], ['Marcar como não lida', 'Ctrl Alt Shift U'], ['Silenciar', 'Ctrl Alt Shift M'], ['Arquivar conversa', 'Ctrl Alt Shift E'], ['Fixar conversa', 'Ctrl Alt Shift P'],
  ['Abrir os dados da conversa', 'Alt I'], ['Responder à última do cliente', 'Alt R'], ['Encaminhar a última do cliente', 'Ctrl Alt D'], ['Favoritar a última do cliente', 'Alt 8'],
  ['Painel de emojis', 'Ctrl Alt E'], ['Abrir o menu de anexos', 'Alt A'], ['Editar a última mensagem', 'Ctrl ↑'], ['Pular linha', 'Shift Enter'], ['Respostas rápidas', '/'], ['Configurações', 'Ctrl Alt ,'],
];

function Chave({ nome, detalhe, ligado, mudar }: { nome: string; detalhe?: string; ligado: boolean; mudar: () => void }) {
  return <div className="zap-opcao"><span>{nome}{detalhe && <small>{detalhe}</small>}</span><Interruptor semTexto ligado={ligado} onMudar={mudar} rotulo={nome} /></div>;
}

/** a notificação do Windows (22/12/2026): ativar, testar ou o que fazer quando o navegador bloqueou */
function NoComputador() {
  const [permissao, setPermissao] = useState(permissaoDoAviso);
  const testar = () => { void notificarNoComputador({ conversa: 'teste', titulo: 'Cliente de teste', texto: 'Empresa de Teste · Fiscal\nBom dia! É assim que a mensagem aparece.', foto: '', inicial: 'C' }, false, () => { /* só o teste */ }, false); };
  if (permissao === 'sem-suporte') return null;
  if (permissao === 'denied') return <p className="zap-dica">O navegador bloqueou as notificações do nads. Clique no ícone à esquerda do endereço, libere Notificações e recarregue a página.</p>;
  return <button type="button" className="zap-opcao" onClick={() => { void pedirPermissaoDoAviso().then(p => { setPermissao(p); if (p === 'granted') testar(); }); }}><span>{permissao === 'granted' ? 'Testar a notificação do Windows' : 'Ativar a notificação do Windows'}<small>Aparece com o nads minimizado</small></span><IconeDoZap nome="sino" /></button>;
}

/** as respostas rápidas (18/12/2026): a lista, e o formulário para criar ou editar; ficam guardadas com a pessoa */
function RespostasRapidas({ vm }: { vm: VmDosClientes }) {
  const id = useId();
  // null = a lista; -1 = uma nova; o número = a que está sendo editada
  const [editando, setEditando] = useState<number | null>(null);
  const [d, setD] = useState({ atalho: '', texto: '' });
  const [erro, setErro] = useState('');
  const abrir = (i: number) => { setD(i >= 0 ? vm.rapidas[i] : { atalho: '', texto: '' }); setErro(''); setEditando(i); };
  if (editando !== null) {
    return (
      <form className="zap-pix-form" onSubmit={e => { e.preventDefault(); const motivo = vm.guardarRapida(d, editando); if (motivo) setErro(motivo); else setEditando(null); }}>
        <label htmlFor={id} className="zap-caixinha"><small>Atalho</small><input id={id} type="text" autoFocus autoComplete="off" maxLength={MAX_ATALHO + 1} placeholder="/bomdia" value={d.atalho ? '/' + d.atalho : ''} onChange={e => setD({ ...d, atalho: limparAtalho(e.target.value) })} /></label>
        <label htmlFor={id + 't'} className="zap-caixinha"><small>Texto</small><textarea id={id + 't'} maxLength={MAX_TEXTO_DA_RESPOSTA} placeholder="Bom dia, {nome}! Como posso ajudar?" value={d.texto} onChange={e => setD({ ...d, texto: e.target.value })} /></label>
        <small className="zap-pix-conta">{d.texto.length}/{MAX_TEXTO_DA_RESPOSTA}</small>
        <p className="zap-dica">{'{nome}'} vira o primeiro nome do contato e {'{empresa}'} o nome da empresa.</p>
        {erro && <p className="zap-erro" role="alert">{erro}</p>}
        <footer><button type="button" className="zap-cancelar" onClick={() => setEditando(null)}>Cancelar</button><button type="submit" className="zap-salvar" disabled={!d.atalho || !d.texto.trim()}>Salvar</button></footer>
      </form>
    );
  }
  return (
    <>
      <div className="zap-cartao">
        {vm.rapidas.map((r, i) => (
          <div key={r.atalho} className="zap-opcao"><span><b>/{r.atalho}</b><small>{r.texto}</small></span>
            <BotaoDoZap icone="lapis" rotulo={'Editar /' + r.atalho} onClick={() => abrir(i)} /><BotaoDoZap icone="lixeira" rotulo={'Excluir /' + r.atalho} onClick={() => vm.apagarRapida(i)} /></div>
        ))}
        {vm.rapidas.length < MAX_RESPOSTAS && <button type="button" className="zap-opcao zap-config-item" onClick={() => abrir(-1)}><IconeDoZap nome="mais" /><span>Nova resposta rápida</span></button>}
      </div>
      <p className="zap-dica">{vm.rapidas.length ? 'Na conversa, digite / e escolha a resposta.' : 'Nenhuma resposta rápida ainda. Na conversa, digite / para usar as que você criar.'}</p>
    </>
  );
}

function Conteudo({ parte, vm }: { parte: Parte; vm: VmDosClientes }): ReactNode {
  const { prefs, mudarPrefs } = vm;
  if (parte === 'aparencia') {
    return (
      <>
        <div className={'zap-amostra-conversa' + classesDoZap(prefs)} aria-hidden="true">
          <div className="zap-papel-caixa"><div className="zap-papel">
            <div className="zap-linha primeira"><div className="zap-bolha">Bom dia! Me manda o DAS?<span className="zap-hora">09:30</span></div></div>
            <div className="zap-linha primeira"><div className="zap-bolha minha">Bom dia! Segue o DAS de novembro.<span className="zap-hora">09:31</span></div></div>
          </div></div>
        </div>
        <small className="zap-config-titulo">Balão das suas mensagens</small>
        <div className="zap-cartao"><div className="zap-papeis">{BALOES.map(b => <button key={b.id} type="button" className={'zap-cor zap-cor-balao balao-' + b.id} title={b.nome} aria-label={'Balão ' + b.nome} aria-pressed={prefs.balao === b.id} onClick={() => mudarPrefs({ balao: b.id })}>{prefs.balao === b.id && <IconeDoZap nome="tique" />}</button>)}</div></div>
        <small className="zap-config-titulo">Papel de parede</small>
        <div className="zap-cartao">
          <div className="zap-papeis">{PAPEIS.map(p => <button key={p.id} type="button" className={'zap-cor papel-' + p.id} title={p.nome} aria-label={'Papel de parede ' + p.nome} aria-pressed={prefs.papel === p.id} onClick={() => mudarPrefs({ papel: p.id })}>{prefs.papel === p.id && <IconeDoZap nome="tique" />}</button>)}</div>
          <Chave nome="Desenhos no fundo" ligado={prefs.desenhos} mudar={() => mudarPrefs({ desenhos: !prefs.desenhos })} />
        </div>
        <small className="zap-config-titulo">Tamanho da letra</small>
        <div className="zap-letras">{LETRAS.map(l => <button key={l.valor} type="button" className={'letra-' + l.valor} aria-pressed={prefs.letra === l.valor} onClick={() => mudarPrefs({ letra: l.valor })}>{l.rotulo}</button>)}</div>
      </>
    );
  }
  if (parte === 'conversas') return <div className="zap-cartao"><Chave nome="Enter para enviar" detalhe={prefs.enter ? 'Shift e Enter pulam a linha' : 'Enter pula a linha; envie pelo botão'} ligado={prefs.enter} mudar={() => mudarPrefs({ enter: !prefs.enter })} /></div>;
  if (parte === 'notificacoes') {
    return (
      <div className="zap-cartao">
        <Chave nome="Avisos de mensagem" detalhe="No canto da tela e no Windows, quando um cliente espera você" ligado={prefs.avisos} mudar={() => mudarPrefs({ avisos: !prefs.avisos })} />
        {prefs.avisos && <><Chave nome="Mostrar o texto" detalhe="Desligado, aparece só o nome do cliente" ligado={prefs.previa} mudar={() => mudarPrefs({ previa: !prefs.previa })} />
          <NoComputador />
          <Chave nome="Som" ligado={prefs.som} mudar={() => mudarPrefs({ som: !prefs.som })} />
          {/* 21/12/2026: ouvir o toque da mensagem nova (o "plin plin" parecido com o do WhatsApp); "coloca o barulho de uma
              coruja como opção": escolher entre os dois, e escolher já toca */}
          {prefs.som && <>
            <div className="zap-letras zap-toques">{TOQUES.map(o => <button key={o.valor} type="button" aria-pressed={prefs.toque === o.valor} onClick={() => { mudarPrefs({ toque: o.valor }); tocarAviso(o.valor); }}>{o.rotulo}</button>)}</div>
            <button type="button" className="zap-opcao" onClick={() => tocarAviso(prefs.toque)}><span>Ouvir o som</span><IconeDoZap nome="tocar" /></button>
          </>}</>}
      </div>
    );
  }
  if (parte === 'pagamentos') {
    return vm.pix ? (
      <><div className="zap-pix"><span className="zap-pix-selo"><IconeDoZap nome="pix" cheio /></span><span><b>{vm.pix.nome}</b><small>{robos.FORMAS_DO_PIX[vm.pix.forma]} {vm.pix.chave}</small></span><BotaoDoZap icone="lixeira" rotulo="Tirar a chave Pix" onClick={vm.largarPix} /></div>
        <p className="zap-dica">Para enviar ao cliente, use o clipe da conversa e escolha Pix.</p></>
    ) : <FormDoPix vm={vm} />;
  }
  if (parte === 'rapidas') return <RespostasRapidas vm={vm} />;
  if (parte === 'saber') return <BaseDaIa />;
  if (parte === 'atalhos') return <div className="zap-cartao">{ATALHOS.map(([nome, teclas]) => <div key={nome} className="zap-opcao"><span>{nome}</span><span className="zap-teclas">{teclas.split(' ').map(t => <kbd key={t}>{t}</kbd>)}</span></div>)}</div>;
  return (
    <div className="zap-cartao zap-ajuda">
      <p className="zap-dica">As mensagens saem e chegam pelo número do escritório, o mesmo do celular.</p>
      <p className="zap-dica">Abrir uma conversa marca como lida, e o cliente vê os tiques azuis.</p>
      <p className="zap-dica">Fixar, arquivar, favoritar e silenciar valem só para você. Excluir uma mensagem exclui também no celular do cliente.</p>
      <p className="zap-dica">Os votos da enquete e as respostas do evento aparecem no celular do escritório.</p>
    </div>
  );
}

/** a parte aberta vem do módulo (19/12/2026: o Esc de lá volta um passo) */
export function ConfiguracoesDoZap({ vm, fechar, parte, setParte }: { vm: VmDosClientes; fechar: () => void; parte: Parte | ''; setParte: (p: Parte | '') => void }) {
  const atual = PARTES.find(p => p.parte === parte);
  return (
    <div className="zap-config">
      <header className="zap-lado-topo"><BotaoDoZap icone="voltar" rotulo="Voltar" onClick={() => (parte ? setParte('') : fechar())} /><h2 className="menor">{atual?.nome || 'Configurações'}</h2></header>
      <div key={parte} className="zap-painel-corpo zap-lista-nova">
        {parte ? <Conteudo parte={parte} vm={vm} /> : (
          <>
            <div className="zap-cartao zap-config-eu"><FotoDoCliente foto={vm.minhaFoto} /><span><b>{vm.nome}</b><small>O cliente vê este nome nas suas mensagens</small></span></div>
            {[PARTES.slice(0, 4), PARTES.slice(4)].map((g, i) => (
              <div key={i} className="zap-cartao">{g.map(p => <button key={p.parte} type="button" className="zap-opcao zap-config-item" onClick={() => setParte(p.parte)}><span className="zap-config-icone"><IconeDoZap nome={p.icone} /></span><span>{p.nome}<small>{p.detalhe}</small></span><IconeDoZap nome="avancar" /></button>)}</div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
