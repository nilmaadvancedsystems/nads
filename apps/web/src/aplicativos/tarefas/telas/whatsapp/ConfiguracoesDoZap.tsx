// As Configurações do WhatsApp no nads (08/12/2026), no lugar da lista, como no WhatsApp Web. Só o que funciona aqui: a conta, a
// privacidade, a foto e o nome do número são do celular do escritório e se mudam nele.
import { robos } from '@nads/core';
import { Interruptor } from '@nads/ui';
import { useState, type ReactNode } from 'react';
import { FormDoPix } from '../suporte/AnexosDoZap';
import { BotaoDoZap, FotoDoCliente } from '../suporte/BasicosDoZap';
import { IconeDoZap, type NomeDoIconeDoZap } from '../suporte/IconeDoZap';
import { BALOES, classesDoZap, PAPEIS, type VmDosClientes } from '../suporte/useClientesNoWhatsapp';

type Parte = 'aparencia' | 'conversas' | 'notificacoes' | 'pagamentos' | 'atalhos' | 'ajuda';
const PARTES: readonly { parte: Parte; icone: NomeDoIconeDoZap; nome: string; detalhe: string }[] = [
  { parte: 'aparencia', icone: 'pincel', nome: 'Aparência', detalhe: 'Balão, papel de parede, letra' },
  { parte: 'conversas', icone: 'conversa', nome: 'Conversas', detalhe: 'Tecla Enter' },
  { parte: 'notificacoes', icone: 'sino', nome: 'Notificações', detalhe: 'Avisos de mensagem, som' },
  { parte: 'pagamentos', icone: 'pix', nome: 'Pagamentos', detalhe: 'Sua chave Pix' },
  { parte: 'atalhos', icone: 'teclado', nome: 'Atalhos do teclado', detalhe: 'Ações rápidas' },
  { parte: 'ajuda', icone: 'ajuda', nome: 'Ajuda', detalhe: 'Como funciona no nads' },
];
const LETRAS = [{ valor: 'pequena', rotulo: 'Pequena' }, { valor: 'media', rotulo: 'Média' }, { valor: 'grande', rotulo: 'Grande' }] as const;
const ATALHOS: readonly (readonly [string, string])[] = [
  ['Nova conversa', 'Ctrl Alt N'], ['Pesquisar conversa', 'Ctrl Alt /'], ['Pesquisar na conversa', 'Ctrl Shift F'], ['Próxima conversa', 'Ctrl Alt Shift ]'], ['Conversa anterior', 'Ctrl Alt Shift ['],
  ['Fechar conversa', 'Esc'], ['Marcar como não lida', 'Ctrl Alt Shift U'], ['Silenciar', 'Ctrl Alt Shift M'], ['Arquivar conversa', 'Ctrl Alt Shift E'], ['Fixar conversa', 'Ctrl Alt Shift P'],
  ['Abrir os dados da conversa', 'Alt I'], ['Responder à última do cliente', 'Alt R'], ['Encaminhar a última do cliente', 'Ctrl Alt D'], ['Favoritar a última do cliente', 'Alt 8'],
  ['Painel de emojis', 'Ctrl Alt E'], ['Abrir o menu de anexos', 'Alt A'], ['Editar a última mensagem', 'Ctrl ↑'], ['Pular linha', 'Shift Enter'], ['Configurações', 'Ctrl Alt ,'],
];

function Chave({ nome, detalhe, ligado, mudar }: { nome: string; detalhe?: string; ligado: boolean; mudar: () => void }) {
  return <div className="zap-opcao"><span>{nome}{detalhe && <small>{detalhe}</small>}</span><Interruptor semTexto ligado={ligado} onMudar={mudar} rotulo={nome} /></div>;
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
        <Chave nome="Avisos de mensagem" detalhe="No canto da tela, quando um cliente espera você" ligado={prefs.avisos} mudar={() => mudarPrefs({ avisos: !prefs.avisos })} />
        {prefs.avisos && <><Chave nome="Mostrar o texto" detalhe="Desligado, aparece só o nome do cliente" ligado={prefs.previa} mudar={() => mudarPrefs({ previa: !prefs.previa })} />
          <Chave nome="Som" ligado={prefs.som} mudar={() => mudarPrefs({ som: !prefs.som })} /></>}
      </div>
    );
  }
  if (parte === 'pagamentos') {
    return vm.pix ? (
      <><div className="zap-pix"><span className="zap-pix-selo"><IconeDoZap nome="pix" cheio /></span><span><b>{vm.pix.nome}</b><small>{robos.FORMAS_DO_PIX[vm.pix.forma]} {vm.pix.chave}</small></span><BotaoDoZap icone="lixeira" rotulo="Tirar a chave Pix" onClick={vm.largarPix} /></div>
        <p className="zap-dica">Para mandar ao cliente, use o clipe da conversa e escolha Pix.</p></>
    ) : <FormDoPix vm={vm} />;
  }
  if (parte === 'atalhos') return <div className="zap-cartao">{ATALHOS.map(([nome, teclas]) => <div key={nome} className="zap-opcao"><span>{nome}</span><span className="zap-teclas">{teclas.split(' ').map(t => <kbd key={t}>{t}</kbd>)}</span></div>)}</div>;
  return (
    <div className="zap-cartao zap-ajuda">
      <p className="zap-dica">As mensagens saem e chegam pelo número do escritório, o mesmo do celular.</p>
      <p className="zap-dica">Abrir uma conversa marca como lida, e o cliente vê os tiques azuis.</p>
      <p className="zap-dica">Fixar, arquivar, favoritar e silenciar valem só para você. Apagar uma mensagem apaga também no celular do cliente.</p>
      <p className="zap-dica">Os votos da enquete e as respostas do evento aparecem no celular do escritório.</p>
    </div>
  );
}

export function ConfiguracoesDoZap({ vm, fechar }: { vm: VmDosClientes; fechar: () => void }) {
  const [parte, setParte] = useState<Parte | ''>('');
  const atual = PARTES.find(p => p.parte === parte);
  return (
    <div className="zap-config">
      <header className="zap-lado-topo"><BotaoDoZap icone="voltar" rotulo="Voltar" onClick={() => (parte ? setParte('') : fechar())} /><h2 className="menor">{atual?.nome || 'Configurações'}</h2></header>
      <div key={parte} className="zap-painel-corpo zap-lista-nova">
        {parte ? <Conteudo parte={parte} vm={vm} /> : (
          <>
            <div className="zap-cartao zap-config-eu"><FotoDoCliente foto="" /><span><b>{vm.nome}</b><small>O cliente vê este nome nas suas mensagens</small></span></div>
            {[PARTES.slice(0, 4), PARTES.slice(4)].map((g, i) => (
              <div key={i} className="zap-cartao">{g.map(p => <button key={p.parte} type="button" className="zap-opcao zap-config-item" onClick={() => setParte(p.parte)}><span className="zap-config-icone"><IconeDoZap nome={p.icone} /></span><span>{p.nome}<small>{p.detalhe}</small></span><IconeDoZap nome="avancar" /></button>)}</div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
