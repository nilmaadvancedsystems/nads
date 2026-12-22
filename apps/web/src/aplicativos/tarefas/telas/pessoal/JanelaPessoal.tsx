// View da Minha página: uma janela grande por cima da tela, no desenho das Configurações do Notion (e do Entregas,
// que segue o Notion) — à esquerda a pessoa, a busca e os tópicos em grupos; à direita o tópico aberto, em seções
// com cabeçalho e uma opção por linha (o rótulo e a explicação à esquerda, o controle à direita). Fecha no ×, no Esc e
// clicando fora.
import { animacoesPedidas, assinarGavetaComRecursos, BotaoFechar, definirGavetaComRecursos, gavetaComRecursos, CampoArquivo, ConfigLinha, ConfigSecao, definirNivelDeAnimacao, Icone, Interruptor, MenuSuspenso, NIVEIS_DE_ANIMACAO, nivelDeAnimacao, Segmentado, SeletorTema, useIndicador, useJanela, useVisual, VISUAIS, type NivelDeAnimacao, type NomeIcone } from '@nads/ui';
import { animate, cleanInlineStyles, spring, stagger, type JSAnimation } from 'animejs';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { assinarNatal, definirNatalNoNads, natalDesligadoAqui, natalLigado } from '../../../../comum/natal';
import { useNovidade } from '../../../../comum/novidades';
import { simularEmailPrincipal } from '../../casca/simulacaoDoEmailPrincipal';
import { EntradaDeTeste } from '../entrar/EntradaDeTeste';
import { useChaveDoWhatsapp } from '../suporte/useClientesNoWhatsapp';

// As animações (14/10/2026: "faça do clique ao perfil as configurações pessoais", com o animejs): a janela chega com mola e
// a lateral em cascata; trocar de tópico desliza o conteúdo e as linhas chegam em cascata (os ícones de perfil saltam);
// o fundo da lateral desliza até o tópico; fechar encolhe a janela. As Animações › Nenhuma (aqui, em Preferências) tiram, e
// quem pediu menos movimento no computador não vê.
const menosMovimento = () => !animacoesPedidas();
// terminou: tira o estilo que ficou (um transform parado em cada linha punha as de baixo por cima do menu suspenso)
const limpar = { onComplete: (a: JSAnimation) => { cleanInlineStyles(a); } };

/** Quanto o nads anima (14/10/2026: "um botão para tirar/reduzir animações para o normal"): vale na hora, neste navegador. */
function NivelDasAnimacoes() {
  const [nivel, setNivel] = useState<NivelDeAnimacao>(nivelDeAnimacao());
  const atual = NIVEIS_DE_ANIMACAO.find(n => n.id === nivel) || NIVEIS_DE_ANIMACAO[1];
  return (
    <ConfigLinha titulo="Animações" descricao={atual.dica}>
      {/* num menu suspenso (14/10/2026: "coloque um dropdown"): o nome mais longo não cabia nos botões lado a lado */}
      <MenuSuspenso rotulo={atual.nome} className="btn btn-ghost" titulo="Animações" direita largura={340}
        itens={NIVEIS_DE_ANIMACAO.map(n => ({ rotulo: n.nome, marcado: n.id === nivel, onClick: () => { definirNivelDeAnimacao(n.id); setNivel(n.id); } }))} />
    </ConfigLinha>
  );
}
import type { TopicoPessoal } from './contexto';
import { usePaginaPessoal, type VmPessoal } from './usePaginaPessoal';
import { EmpresasDaPessoa } from '../cadastro/responsaveis/EmpresasDaPessoa';
import { MeusAcessos } from './MeusAcessos';

const TOPICOS: { id: TopicoPessoal; rotulo: string; icone: NomeIcone; grupo: string; busca: string; soAdmin?: boolean }[] = [
  { id: 'conta', rotulo: 'Minha conta', icone: 'usuario', grupo: 'Conta', busca: 'foto perfil ícone icone nome e-mail email setor sair senha tema claro escuro aparência animações animacoes movimento' },
  // as próprias empresas, com o Transferir (Vitor, 07/10/2026: "dentro do usuário/configurações vai ter as próprias empresas")
  { id: 'empresas', rotulo: 'Minhas empresas', icone: 'briefcase', grupo: 'Conta', busca: 'empresas responsável transferir transferência' },
  // os computadores liberados e o "Não fui eu" (22/11/2026, ficha E21)
  { id: 'acessos', rotulo: 'Meus acessos', icone: 'lock', grupo: 'Conta', busca: 'acessos computador liberado login segurança não fui eu suspeito' },
  { id: 'aplicativo', rotulo: 'Versão do sistema', icone: 'download', grupo: 'Aplicativo', busca: 'versão atualizar nova' },
  // os Feedbacks saíram daqui (Vitor, 28/10/2026: "para visualizar, deixe apenas no lateral"): só no pé do menu lateral
];

function Foto({ foto, iniciais, grande }: { foto: string | null; iniciais: string; grande?: boolean }) {
  const classe = 'pessoal-foto' + (grande ? ' grande' : '');
  return foto ? <img className={classe} src={foto} alt="" /> : <span className={classe + ' pessoal-iniciais'} aria-hidden="true">{iniciais}</span>;
}

/** O nome: o texto com o Salvar ao lado (Enter salva). */
function EditarNome({ atual, salvar, rotulo = 'Nome' }: { atual: string; salvar: (n: string) => Promise<string | null>; rotulo?: string }) {
  const [nome, setNome] = useState(atual);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudou = nome.trim() !== atual;
  const ir = async () => { setSalvando(true); const e = await salvar(nome); setSalvando(false); setErro(e || ''); };
  return (
    <span className="pessoal-nome">
      <input value={nome} onChange={ev => { setNome(ev.target.value); setErro(''); }} onKeyDown={ev => { if (ev.key === 'Enter' && mudou) void ir(); }} aria-label={rotulo} />
      {mudou && <button type="button" className="btn btn-primary" disabled={salvando} onClick={() => void ir()}>{salvando ? <span className="btn-spinner" /> : null}Salvar</button>}
      {erro && <span className="pessoal-erro">{erro}</span>}
    </span>
  );
}

/**
 * O e-mail: o texto com o lápis ao lado; só o lápis abre a edição (Vitor, 12/11/2026: "coloca um ícone de lápis, não de
 * editar direto"). Pede a senha junto: depois da troca a Tarefas entra de novo com o e-mail novo, sem derrubar a pessoa.
 */
function EditarEmail({ atual, salvar }: { atual: string; salvar: (email: string, senha: string) => Promise<string | null> }) {
  const [editando, setEditando] = useState(false);
  const [email, setEmail] = useState(atual);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const fechar = () => { setEditando(false); setEmail(atual); setSenha(''); setErro(''); };
  if (!editando) {
    return (
      <span className="pessoal-nome">
        <span className="cfg-valor">{atual || '—'}</span>
        <button type="button" className="icon-btn icon-btn-sm" title="Trocar o e-mail" aria-label="Trocar o e-mail" onClick={() => setEditando(true)}><Icone nome="lapis" /></button>
      </span>
    );
  }
  return (
    <form className="pessoal-form" onSubmit={async ev => {
      ev.preventDefault(); setSalvando(true);
      const e = await salvar(email, senha);
      setSalvando(false);
      if (e) setErro(e); else fechar();
    }}>
      <input type="email" autoComplete="username" placeholder="E-mail novo" aria-label="E-mail novo" value={email} onChange={ev => { setEmail(ev.target.value); setErro(''); }} />
      <input type="password" autoComplete="current-password" placeholder="Sua senha (a mesma de agora)" aria-label="Senha" value={senha} onChange={ev => { setSenha(ev.target.value); setErro(''); }} />
      {erro && <p className="pessoal-erro">{erro}</p>}
      <span className="pessoal-nome">
        <button type="submit" className="btn btn-primary" disabled={salvando || !senha || email.trim() === atual}>{salvando ? <span className="btn-spinner" /> : null}Trocar</button>
        <button type="button" className="btn btn-outline" onClick={fechar}>Cancelar</button>
      </span>
    </form>
  );
}

/** A senha: a atual (o Firebase pede de novo) e a nova duas vezes. */
function TrocarSenha({ salvar }: { salvar: (atual: string, nova: string, confirma: string) => Promise<string | null> }) {
  const [aberto, setAberto] = useState(false);
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  if (!aberto) {
    return (
      <ConfigLinha titulo="Senha">
        <button type="button" className="btn btn-outline" onClick={() => setAberto(true)}><Icone nome="lock" />Trocar senha</button>
      </ConfigLinha>
    );
  }
  return (
    <form className="pessoal-form" onSubmit={async ev => {
      ev.preventDefault(); setSalvando(true);
      const e = await salvar(atual, nova, confirma);
      setSalvando(false);
      if (e) setErro(e); else { setAberto(false); setAtual(''); setNova(''); setConfirma(''); setErro(''); }
    }}>
      <b>Trocar senha</b>
      <input type="password" autoComplete="current-password" placeholder="Senha atual" value={atual} onChange={ev => setAtual(ev.target.value)} />
      <input type="password" autoComplete="new-password" placeholder="Senha nova (pelo menos 6 caracteres)" value={nova} onChange={ev => setNova(ev.target.value)} />
      <input type="password" autoComplete="new-password" placeholder="Repita a senha nova" value={confirma} onChange={ev => setConfirma(ev.target.value)} />
      {erro && <p className="pessoal-erro">{erro}</p>}
      <span className="pessoal-nome">
        <button type="submit" className="btn btn-primary" disabled={salvando}>{salvando ? <span className="btn-spinner" /> : null}Trocar</button>
        <button type="button" className="btn btn-outline" onClick={() => { setAberto(false); setErro(''); }}>Cancelar</button>
      </span>
    </form>
  );
}

/** O ⚡ do e-mail principal (16/11/2026, a novidade 'email-principal'; só no modo desenvolvedor): a janela e a entrada por e-mail com uma conta de mentira */
function DadosDeTesteDoEmailPrincipal() {
  const ligada = useNovidade('email-principal');
  if (!ligada) return null;
  return (
    <ConfigLinha titulo="E-mail pessoal" descricao="A janela obrigatória que pede o e-mail e a entrada pelo e-mail, como cada pessoa vai ver.">
      <MenuSuspenso rotulo="Dados de teste" icone="zap" className="btn btn-outline" direita largura={340} titulo="Modo desenvolvedor · nada é gravado"
        itens={[
          // (a conta que já tem e-mail de verdade não vê mais a janela: 16/11/2026, só quem entra pelo nome@nilma.local)
          { rotulo: 'Janela: conta que entra pelo nome (@nilma.local)', icone: 'usuario', onClick: () => simularEmailPrincipal('so-nome') },
          'separador',
          { rotulo: 'Tela de entrada pelo e-mail', icone: 'logOut', onClick: () => simularEmailPrincipal('entrada') },
        ]} />
      <EntradaDeTeste />
    </ConfigLinha>
  );
}

function MinhaConta({ vm }: { vm: VmPessoal }) {
  const c = vm.conta;
  const arquivo = useRef<HTMLInputElement>(null);
  // no dev, só a foto de perfil, sem os ícones (Vitor, 10/12/2026: "remove os icones, vai ser foto de perfil, apenas")
  const soFoto = useNovidade('lembrete-da-foto');
  return (
    <>
      {/* no estilo das configurações do Notion (14/10/2026: "vamos trabalhar nessas telas"): seções com a linha fina, uma
          opção por linha; a foto em cima com os botões, os ícones numa grade menor logo abaixo */}
      <ConfigSecao titulo="Foto de perfil">
        <div className="cfg-linha pessoal-foto-linha">
          <Foto foto={c.foto} iniciais={c.iniciais} grande />
          <div className="cfg-linha-texto">
            <span className="cfg-linha-titulo">{c.completo}</span>
          </div>
          <div className="cfg-linha-controle">
            <CampoArquivo semCaixa semFoco ref={arquivo} aceitar="image/*" onEscolher={f => { if (f) c.trocarFoto(f); }} />
            <button type="button" className="btn btn-outline" disabled={c.salvandoFoto} onClick={() => arquivo.current?.click()}>
              {c.salvandoFoto ? <span className="btn-spinner" /> : <Icone nome="upload" />}{c.foto ? 'Trocar foto' : 'Escolher foto'}
            </button>
            {c.foto && <button type="button" className="btn btn-ghost" disabled={c.salvandoFoto} onClick={c.tirarFoto}>Tirar a foto</button>}
          </div>
        </div>
        {!soFoto && <>
        <p className="cfg-linha-desc pessoal-icones-rotulo">Ou um ícone</p>
        <div className="pessoal-icones" role="list">
          {c.icones.map(i => (
            <button key={i.nome} type="button" role="listitem" className={'pessoal-icone' + (c.foto === i.url ? ' on' : '')} title={i.nome}
              aria-label={'Usar o ícone ' + i.nome} disabled={c.salvandoFoto} onClick={() => c.escolherIcone(i.url)}>
              <img src={i.url} alt="" />
            </button>
          ))}
        </div>
        </>}
      </ConfigSecao>
      <ConfigSecao titulo="Conta">
        <ConfigLinha titulo="Nome" descricao={c.comLogin ? 'O seu nome de usuário: você entra com ele. Não pode repetir o de outra pessoa.' : undefined}>
          {c.comLogin ? <EditarNome atual={c.nome} salvar={c.trocarNome} /> : <span className="cfg-valor">{c.nome}</span>}
        </ConfigLinha>
        {c.comLogin && (
          <ConfigLinha titulo="Sobrenome">
            <EditarNome atual={c.sobrenome} rotulo="Sobrenome" salvar={c.trocarSobrenome} />
          </ConfigLinha>
        )}
        <ConfigLinha titulo="E-mail" descricao={c.comLogin ? 'O e-mail com que você entra. A senha continua a mesma.' : undefined}>
          {c.comLogin ? <EditarEmail atual={c.email} salvar={c.trocarEmail} /> : <span className="cfg-valor">{c.email || '—'}</span>}
        </ConfigLinha>
        <ConfigLinha titulo="Setor" descricao="Quem muda é um administrador."><span className="cfg-valor">{c.setor}</span></ConfigLinha>
        {c.comLogin && <TrocarSenha salvar={c.trocarSenha} />}
        <DadosDeTesteDoEmailPrincipal />
      </ConfigSecao>
      <ConfigSecao titulo="Preferências">
        <ConfigLinha titulo="Tema"><SeletorTema /></ConfigLinha>
        <SeletorDoVisual />
        <ChaveDoNatal />
        <ChaveDaGaveta />
        <ChaveDoWhatsapp />
        <NivelDasAnimacoes />
      </ConfigSecao>
      <ConfigSecao titulo="Sessão">
        <ConfigLinha titulo={c.sair}>
          <button type="button" className="btn btn-outline btn-danger" onClick={c.fazerSair}><Icone nome="logOut" />{c.sair}</button>
        </ConfigLinha>
      </ConfigSecao>
    </>
  );
}

function Aplicativo({ vm }: { vm: VmPessoal }) {
  const a = vm.aplicativo;
  return (
    <ConfigSecao titulo="Atualização">
      <ConfigLinha titulo="Versão"><span className="cfg-valor num">{a.versao}</span></ConfigLinha>
      <ConfigLinha titulo="Versão nova" descricao={a.versaoNova ? 'Saiu a ' + a.versaoNova + '. Atualizar não perde o que está na tela.' : 'Você está na mais nova.'}>
        {a.versaoNova ? <button type="button" className="btn btn-primary" onClick={a.atualizar}><Icone nome="repeat" />Atualizar</button> : <span className="badge badge-ok">Em dia</span>}
      </ConfigLinha>
    </ConfigSecao>
  );
}

export function JanelaPessoal({ topico, mudar, fechar }: { topico: TopicoPessoal; mudar: (t: TopicoPessoal) => void; fechar: () => void }) {
  const vm = usePaginaPessoal();
  const [busca, setBusca] = useState('');
  const janela = useRef<HTMLDivElement>(null);
  const rola = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const saindo = useRef(false);
  // fechar: a janela encolhe e some, depois fecha de verdade
  const sair = () => {
    const el = janela.current;
    if (saindo.current) return;
    if (!el || menosMovimento()) { fechar(); return; }
    saindo.current = true;
    animate(el, { opacity: 0, scale: 0.96, translateY: 8, duration: 180, ease: 'inQuad', onComplete: () => fechar() });
    if (el.parentElement) animate(el.parentElement, { opacity: 0, duration: 200, ease: 'linear' });
  };
  const sairRef = useRef(sair);
  sairRef.current = sair;
  // revisão da UI, 16/10/2026: Esc, foco preso e o foco de volta pela peça useJanela (antes, um Esc à mão por janela) (com a janela de troca por cima, o Esc é dela)
  useJanela(janela, () => sairRef.current());
  // a entrada: a janela cresce com mola e a lateral chega em cascata
  useLayoutEffect(() => {
    const el = janela.current;
    if (!el || menosMovimento()) return;
    animate(el, { opacity: [0, 1], scale: [0.95, 1], translateY: [12, 0], ease: spring({ bounce: 0.25, duration: 520 }), ...limpar });
    animate(el.querySelectorAll('.pessoal-quem, .pessoal-busca, .pessoal-grupo, .pessoal-topico'), { opacity: [0, 1], translateX: [-10, 0], duration: 360, delay: stagger(40, { start: 100 }), ease: 'outQuint', ...limpar });
  }, []);
  // o tópico: o título e o conteúdo deslizam, as linhas chegam em cascata e os ícones de perfil saltam
  useLayoutEffect(() => {
    const r = rola.current;
    if (!r || menosMovimento()) return;
    r.scrollTop = 0;
    if (titulo.current) animate(titulo.current, { opacity: [0, 1], translateY: [6, 0], duration: 300, ease: 'outQuint', ...limpar });
    animate(Array.from(r.querySelectorAll('.cfg-secao-topo, .cfg-linha, .emp-pessoa-lista > li')).slice(0, 18), { opacity: [0, 1], translateY: [8, 0], duration: 360, delay: stagger(28, { start: 60 }), ease: 'outQuint', ...limpar });
    animate(Array.from(r.querySelectorAll('.pessoal-icone')).slice(0, 56), { opacity: [0, 1], scale: [0.5, 1], delay: stagger(10, { start: 180 }), ease: spring({ bounce: 0.45, duration: 420 }), ...limpar });
  }, [topico]);
  // o fundo da lateral desliza até o tópico aberto
  const lateral = useIndicador<HTMLElement>('.pessoal-topico.ativo', [topico, busca], 'fundo');
  const q = busca.trim().toLowerCase();
  const visiveis = TOPICOS.filter(t => (!t.soAdmin || vm.conta.admin) && (!q || (t.rotulo + ' ' + t.busca).toLowerCase().includes(q)));
  const atual = TOPICOS.find(t => t.id === topico) || TOPICOS[0];
  return (
    <div className="modal-overlay pessoal-fundo" onMouseDown={e => { if (e.target === e.currentTarget) sair(); }}>
      <div ref={janela} className="pessoal-janela" role="dialog" aria-modal="true" aria-label="Minha página">
        <aside className="pessoal-lado">
          <div className="pessoal-quem">
            <Foto foto={vm.conta.foto} iniciais={vm.conta.iniciais} />
            <div className="pessoal-quem-texto"><b>{vm.conta.nome}</b><span className="fraco">{vm.conta.email || vm.conta.setor}</span></div>
          </div>
          <label className="busca-curta pessoal-busca">
            <Icone nome="search" />
            <input type="text" placeholder="Buscar" aria-label="Buscar nas configurações" value={busca} onChange={e => setBusca(e.target.value)} />
          </label>
          <nav ref={lateral} className="pessoal-nav com-indicador" aria-label="Tópicos">
            {visiveis.map((t, i) => (
              <div key={t.id}>
                {t.grupo && t.grupo !== visiveis[i - 1]?.grupo && <p className="pessoal-grupo">{t.grupo}</p>}
                <button type="button" className={'pessoal-topico' + (t.id === topico ? ' ativo' : '')} aria-current={t.id === topico ? 'page' : undefined}
                  onClick={() => mudar(t.id)}>
                  <Icone nome={t.icone} />{t.rotulo}
                </button>
              </div>
            ))}
            {!visiveis.length && <p className="fraco pessoal-nada">Nada com "{busca}".</p>}
          </nav>
        </aside>
        <section className="pessoal-conteudo">
          <header className="pessoal-topo">
            <h2 ref={titulo}>{atual.rotulo}</h2>
            <BotaoFechar onClick={sair} />
          </header>
          {/* por enquanto só Minha conta, e Versão do sistema (Vitor, 05/10/2026: saíram a Caixa de entrada, as
              Anotações, Aparência e telas, Perguntar à IA e Perguntas frequentes) */}
          <div ref={rola} className="pessoal-rola">
            {topico === 'aplicativo' ? <Aplicativo vm={vm} /> : topico === 'acessos' ? <MeusAcessos /> : topico === 'empresas' ? <EmpresasDaPessoa pessoa={vm.conta.nome} /> : <MinhaConta vm={vm} />}
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * O tema de Natal (02/12/2026: "coloca para poder desativar o tema de natal no nads assim como na área do cliente"): só
 * aparece no período do tema (comum/natal.ts); desligado, some a neve, o pisca-pisca, as cores e o Feliz NADStal, neste
 * navegador e na hora.
 */
/**
 * A gaveta ☰ com grupos que recolhem e favoritos (16/12/2026: "deixa como opção nas config"): desligada, a gaveta é a de sempre;
 * ligada, Rotinas, Comunicação e Escritório abrem e fecham, e cada aplicativo ganha um alfinete para fixar em Favoritos, no alto,
 * na ordem que a pessoa escolher. Vale neste navegador e na hora.
 */
function ChaveDaGaveta() {
  const ligada = useSyncExternalStore(assinarGavetaComRecursos, gavetaComRecursos, () => false);
  return (
    <ConfigLinha titulo="Menu ☰ com grupos e favoritos" descricao="Os grupos do menu abrem e fecham, e você fixa no alto os aplicativos que mais usa, na ordem que quiser. Vale neste navegador.">
      <Interruptor ligado={ligada} onMudar={() => definirGavetaComRecursos(!ligada)} rotulo="Menu com grupos e favoritos" />
    </ConfigLinha>
  );
}

function ChaveDoNatal() {
  const ligado = useSyncExternalStore(assinarNatal, () => !natalDesligadoAqui(), () => true);
  if (!natalLigado()) return null;
  return (
    <ConfigLinha titulo="Tema de Natal" descricao="A neve, o pisca-pisca e as cores de Natal. Vale neste navegador.">
      <Interruptor ligado={ligado} onMudar={() => definirNatalNoNads(!ligado)} rotulo="Tema de Natal" />
    </ConfigLinha>
  );
}

/**
 * O WhatsApp no balão (14/12/2026: "coloca um liga e desliga pra esse modulo nas config de gustavo"): só para quem usa o
 * WhatsApp dos clientes. Desligado, some a aba do balão, o aviso no canto e o número no botão; guardado na pessoa.
 */
function ChaveDoWhatsapp() {
  const { ve, ligado, mudar } = useChaveDoWhatsapp();
  if (!ve) return null;
  return (
    <ConfigLinha titulo="WhatsApp no balão" descricao="O botão do WhatsApp no canto da tela, com a janela das conversas, o aviso de mensagem e o número no botão. Desligado, o botão some.">
      <Interruptor ligado={ligado} onMudar={mudar} rotulo="WhatsApp no balão" />
    </ConfigLinha>
  );
}

/**
 * O visual do nads (01/12/2026: "coloca isso como uma opção de visual no nads, padrão ou (inventa algum nome)"): o Padrão
 * ou o Cristal (o Liquid Glass da Apple), guardado neste navegador como o tema.
 */
function SeletorDoVisual() {
  const [visual, mudar] = useVisual();
  const atual = VISUAIS.find(v => v.valor === visual);
  return (
    <ConfigLinha titulo="Visual" descricao={atual?.dica}>
      <Segmentado valor={visual} opcoes={VISUAIS.map(v => ({ valor: v.valor, rotulo: v.rotulo }))} onMudar={mudar} />
    </ConfigLinha>
  );
}
