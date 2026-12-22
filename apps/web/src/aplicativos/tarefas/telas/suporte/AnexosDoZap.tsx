// O clipe da conversa do WhatsApp (08/12/2026), como o de lá: o menu colorido, a prévia do arquivo antes de enviar e as caixas
// de criar enquete, evento, contato, Pix e a câmera.
import { robos } from '@nads/core';
import { Interruptor } from '@nads/ui';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BotaoDoZap, EMOJIS, FotoDoCliente, ItemDoMenu, MenuDoZap } from './BasicosDoZap';
import { ComEmojis } from './EmojiDoZap';
import { IconeDoZap } from './IconeDoZap';
import { MAX_DO_CAMPO } from './respostasRapidas';
import { useTextoDoCampo } from './textoDoCampo';
import type { VmDosClientes } from './useClientesNoWhatsapp';

export type CriarNoZap = '' | 'camera' | 'contato' | 'enquete' | 'pix' | 'evento';

const CORES: readonly (readonly [RegExp, string, string])[] = [[/^pdf$/, '#d92b44', 'PDF'], [/^xlsx?$/, '#2f9155', 'X'], [/^docx?$/, '#2b6fd6', 'W'], [/^(jpe?g|png|webp)$/, '#0a84ff', 'IMG'], [/^mp4$/, '#8b5cf6', 'MP4'], [/^(m4a|mp3)$/, '#e8703a', 'MP3']];
/** a folha colorida do tipo do arquivo */
export function IconeDoArquivo({ nome }: { nome: string }) {
  const ext = (/\.([a-z0-9]+)$/i.exec(nome)?.[1] || '').toLowerCase();
  const [, cor, letras] = CORES.find(([r]) => r.test(ext)) || [null, '#7b8387', ext.slice(0, 4).toUpperCase()];
  return (
    <svg className="zap-folha" viewBox="0 0 26 30" width="26" height="30" aria-hidden="true">
      <path d="M3 0h14l9 9v18a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3z" fill={cor} /><path d="M17 0l9 9h-7a2 2 0 0 1-2-2z" fill="#fff" opacity=".45" />
      <text x="13" y="23" textAnchor="middle" fill="#fff" fontSize={letras.length > 1 ? 8 : 12} fontWeight="700">{letras}</text>
    </svg>
  );
}

export function BotaoAnexar({ vm, criar, rapidas }: { vm: VmDosClientes; criar: (c: CriarNoZap) => void; /** abre a lista das respostas rápidas no campo */ rapidas?: () => void }) {
  const campo = useRef<HTMLInputElement>(null);
  const escolher = (accept: string) => { const c = campo.current; if (c) { c.accept = accept; c.click(); } };
  return (
    <>
      <MenuDoZap classe="zap-botao" rotulo="Anexar" icone="clipe">{fazer => (<>
        <ItemDoMenu icone="documento" cor="#7f66ff" onClick={fazer(() => escolher(vm.aceita))}>Documento</ItemDoMenu>
        <ItemDoMenu icone="midia" cor="#0a84ff" onClick={fazer(() => escolher('.jpg,.jpeg,.png,.mp4'))}>Fotos e vídeos</ItemDoMenu>
        <ItemDoMenu icone="camera" cor="#ff2e74" onClick={fazer(() => criar('camera'))}>Câmera</ItemDoMenu>
        <ItemDoMenu icone="fone" cor="#fa6533" onClick={fazer(() => escolher('.m4a,.mp3'))}>Áudio</ItemDoMenu>
        <ItemDoMenu icone="pessoa" cor="#3aa0e8" onClick={fazer(() => criar('contato'))}>Contato</ItemDoMenu>
        <ItemDoMenu icone="enquete" cor="#ffb938" onClick={fazer(() => criar('enquete'))}>Enquete</ItemDoMenu>
        <ItemDoMenu icone="pix" cor="#4cc88a" onClick={fazer(() => criar('pix'))}>Pix</ItemDoMenu>
        <ItemDoMenu icone="calendario" cor="#ff2e74" onClick={fazer(() => criar('evento'))}>Evento</ItemDoMenu>
        {rapidas && <ItemDoMenu icone="conversa" onClick={fazer(rapidas)}>Respostas rápidas</ItemDoMenu>}
      </>)}</MenuDoZap>
      <input ref={campo} type="file" multiple hidden aria-label="Escolher arquivos" onChange={e => { vm.anexar(Array.from(e.target.files || [])); e.target.value = ''; }} />
    </>
  );
}

const tamanho = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const ehFoto = (f: File) => /\.(jpe?g|png)$/i.test(f.name);

function Previa({ arquivo, pequena }: { arquivo: File; pequena?: boolean }) {
  // o link do arquivo dura o tempo em que ele está na tela
  const ligar = useCallback((e: HTMLImageElement | HTMLVideoElement | HTMLAudioElement | HTMLIFrameElement | null) => {
    if (!e) return;
    const url = URL.createObjectURL(arquivo);
    e.src = url + (e instanceof HTMLIFrameElement ? '#toolbar=0&navpanes=0&view=FitH' : '');
    return () => URL.revokeObjectURL(url);
  }, [arquivo]);
  if (ehFoto(arquivo)) return <img ref={ligar} alt={arquivo.name} />;
  if (pequena) return <IconeDoArquivo nome={arquivo.name} />;
  if (/\.mp4$/i.test(arquivo.name)) return <video ref={ligar} controls />;
  if (/\.(m4a|mp3)$/i.test(arquivo.name)) return <audio ref={ligar} controls />;
  if (/\.pdf$/i.test(arquivo.name)) return <iframe ref={ligar} title={arquivo.name} />;
  return <div className="zap-previa-sem"><IconeDoArquivo nome={arquivo.name} /><b>Prévia indisponível</b><span>{tamanho(arquivo.size)} - {(/\.([a-z0-9]+)$/i.exec(arquivo.name)?.[1] || '').toUpperCase()}</span></div>;
}

/** a tela antes de enviar: o arquivo grande, a legenda e os escolhidos embaixo */
export function PreviaDosAnexos({ vm }: { vm: VmDosClientes }) {
  const texto = useTextoDoCampo(vm.campo);
  const [qual, setQual] = useState(0);
  const [emojis, setEmojis] = useState(false);
  const mais = useRef<HTMLInputElement>(null);
  const i = Math.min(qual, vm.anexos.length - 1), arquivo = vm.anexos[i];
  if (!arquivo) return null;
  return (
    <form className="zap-previa" onSubmit={e => { e.preventDefault(); vm.enviar(); }}>
      <header className="zap-topo"><BotaoDoZap icone="fechar" rotulo="Cancelar o envio" onClick={vm.largarAnexos} /><span className="zap-previa-nome">{arquivo.name}</span><span className="zap-previa-vao" /></header>
      <div className="zap-previa-meio" key={arquivo.name + i}><Previa arquivo={arquivo} /></div>
      {vm.erro && <p className="zap-erro" role="alert">{vm.erro}</p>}
      {emojis && <Emojis por={e => vm.setTexto(texto + e)} />}
      <div className="zap-legenda"><input type="text" autoFocus maxLength={MAX_DO_CAMPO} placeholder="Adicione uma legenda" aria-label="Adicione uma legenda" value={texto} onChange={e => vm.setTexto(e.target.value)} />{texto.length > 2500 && <small>{texto.length}/{MAX_DO_CAMPO}</small>}<BotaoDoZap icone="sorriso" rotulo="Emojis" onClick={() => setEmojis(x => !x)} /></div>
      <footer className="zap-previa-pe">
        <div className="zap-previa-lista">
          {vm.anexos.map((f, k) => (
            <span key={f.name + k} className={'zap-mini' + (k === i ? ' atual' : '')}>
              <button type="button" aria-label={'Ver ' + f.name} aria-pressed={k === i} onClick={() => setQual(k)}><Previa arquivo={f} pequena /></button>
              {vm.anexos.length > 1 && <BotaoDoZap icone="fechar" rotulo={'Tirar ' + f.name} onClick={() => vm.tirarAnexo(k)} />}
            </span>
          ))}
          <button type="button" className="zap-mini zap-mini-mais" title="Adicionar arquivo" aria-label="Adicionar arquivo" onClick={() => mais.current?.click()}><IconeDoZap nome="mais" /></button>
          <input ref={mais} type="file" multiple hidden aria-label="Adicionar arquivos" accept={vm.aceita} onChange={e => { vm.anexar(Array.from(e.target.files || [])); e.target.value = ''; }} />
        </div>
        <button type="submit" className="zap-botao verde zap-mandar" title="Enviar" aria-label="Enviar" disabled={!vm.podeEnviar(texto)}><IconeDoZap nome="enviar" cheio /></button>
      </footer>
    </form>
  );
}

export function Emojis({ por }: { por: (emoji: string) => void }) {
  return <div className="zap-emojis">{EMOJIS.map(e => <button key={e} type="button" aria-label={'Emoji ' + e} onClick={() => por(e)}><ComEmojis texto={e} /></button>)}</div>;
}

/** a caixa por cima da conversa, com o X e o botão redondo de enviar */
export function Caixa({ titulo, fechar, botao, pronto, solta, enviar, children }: { /** o conteúdo já é um formulário */ solta?: boolean; titulo: string; fechar: () => void; /** com o nome, Cancelar e ele no lugar do botão redondo */ botao?: string; pronto?: boolean; enviar?: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [fechar]);
  const Tag = solta ? 'div' : 'form';
  return (
    <div className="zap-veu" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) fechar(); }}>
      <Tag className="zap-criar" role="dialog" aria-label={titulo} onSubmit={solta ? undefined : (e: FormEvent) => { e.preventDefault(); if (pronto) enviar?.(); }}>
        <header><BotaoDoZap icone="fechar" rotulo="Fechar" onClick={fechar} /><span>{titulo}</span></header>
        <div className="zap-criar-corpo">{children}</div>
        {enviar && botao && <footer><button type="button" className="zap-cancelar" onClick={fechar}>Cancelar</button><button type="submit" className="zap-salvar" disabled={!pronto}>{botao}</button></footer>}
        {enviar && !botao && <button type="submit" className="zap-botao verde zap-mandar" title="Enviar" aria-label="Enviar" disabled={!pronto}><IconeDoZap nome="enviar" cheio /></button>}
      </Tag>
    </div>
  );
}
function Linha({ rotulo, valor, mudar, tipo = 'text', foco, max = 200 }: { rotulo: string; valor: string; mudar: (v: string) => void; tipo?: string; foco?: boolean; max?: number }) {
  const id = useId();
  return <label htmlFor={id} className="zap-campo"><span><small>{rotulo}</small><input id={id} type={tipo} autoFocus={foco} autoComplete="off" maxLength={max} value={valor} onChange={e => mudar(e.target.value)} /></span></label>;
}

function CriarEnquete({ vm, fechar }: { vm: VmDosClientes; fechar: () => void }) {
  const [pergunta, setPergunta] = useState(''), [opcoes, setOpcoes] = useState(['', '']), [varias, setVarias] = useState(true);
  // encheu a última, aparece outra
  const mudar = (i: number, v: string) => setOpcoes(o => { const n = o.map((x, k) => (k === i ? v : x)); return n[n.length - 1].trim() && n.length < robos.MAX_OPCOES_DA_ENQUETE ? [...n, ''] : n; });
  return (
    <Caixa titulo="Criar enquete" fechar={fechar} pronto={!!pergunta.trim() && opcoes.filter(o => o.trim()).length > 1} enviar={() => { if (vm.mandarEspecial({ tipo: 'enquete', pergunta, opcoes, varias })) fechar(); }}>
      <Linha rotulo="Pergunta" foco max={255} valor={pergunta} mudar={setPergunta} />
      {opcoes.map((o, i) => <Linha key={i} rotulo={'Opção ' + (i + 1)} max={100} valor={o} mudar={v => mudar(i, v)} />)}
      <div className="zap-criar-chave"><span>Permitir várias respostas</span><Interruptor semTexto ligado={varias} onMudar={() => setVarias(v => !v)} rotulo="Permitir várias respostas" /></div>
    </Caixa>
  );
}

const iso = (dia: string, hora: string) => { const d = new Date(dia + 'T' + hora); return Number.isFinite(d.getTime()) ? d.toISOString() : ''; };
function CriarEvento({ vm, fechar }: { vm: VmDosClientes; fechar: () => void }) {
  const [e, setE] = useState(() => { const a = new Date(Date.now() + 864e5); return { nome: '', descricao: '', dia: a.getFullYear() + '-' + String(a.getMonth() + 1).padStart(2, '0') + '-' + String(a.getDate()).padStart(2, '0'), hora: '09:00', fim: '', local: '', ligacao: false }; });
  const mudar = (m: Partial<typeof e>) => setE(x => ({ ...x, ...m }));
  return (
    <Caixa titulo="Criar evento" fechar={fechar} pronto={!!e.nome.trim() && !!iso(e.dia, e.hora)} enviar={() => { if (vm.mandarEspecial({ tipo: 'evento', nome: e.nome, descricao: e.descricao, inicio: iso(e.dia, e.hora), fim: e.fim ? iso(e.dia, e.fim) : '', local: e.local, ligacao: e.ligacao })) fechar(); }}>
      <Linha rotulo="Nome do evento" foco max={100} valor={e.nome} mudar={nome => mudar({ nome })} />
      <Linha rotulo="Descrição (opcional)" max={1000} valor={e.descricao} mudar={descricao => mudar({ descricao })} />
      <Linha rotulo="Data" tipo="date" valor={e.dia} mudar={dia => mudar({ dia })} />
      <div className="zap-criar-dupla"><Linha rotulo="Começa às" tipo="time" valor={e.hora} mudar={hora => mudar({ hora })} /><Linha rotulo="Termina às (opcional)" tipo="time" valor={e.fim} mudar={fim => mudar({ fim })} /></div>
      <Linha rotulo="Local (opcional)" valor={e.local} mudar={local => mudar({ local })} />
      <div className="zap-criar-chave"><span>Link de ligação do WhatsApp</span><Interruptor semTexto ligado={e.ligacao} onMudar={() => mudar({ ligacao: !e.ligacao })} rotulo="Link de ligação do WhatsApp" /></div>
    </Caixa>
  );
}

function MandarContato({ vm, fechar }: { vm: VmDosClientes; fechar: () => void }) {
  const [busca, setBusca] = useState(''), [quem, setQuem] = useState('');
  const q = busca.trim().toLowerCase(), escolhida = vm.pessoas.find(p => p.id === quem);
  return (
    <Caixa titulo="Enviar contato" fechar={fechar} pronto={!!escolhida} enviar={() => { if (escolhida && vm.mandarEspecial({ tipo: 'contato', nome: escolhida.nome, numero: escolhida.numero })) fechar(); }}>
      <label className="zap-busca"><IconeDoZap nome="lupa" /><input type="text" autoFocus placeholder="Pesquisar nome ou número" aria-label="Pesquisar nome ou número" value={busca} onChange={e => setBusca(e.target.value)} /></label>
      {vm.pessoas.filter(p => !q || (p.nome + ' ' + p.formatado + ' ' + p.numero).toLowerCase().includes(q)).slice(0, 40).map(p => (
        <button key={p.id} type="button" className="zap-item" aria-current={p.id === quem ? 'true' : undefined} onClick={() => setQuem(p.id)}>
          <FotoDoCliente foto={p.foto} /><span className="zap-item-nome">{p.nome}</span><span className="zap-item-hora">{p.id === quem && <IconeDoZap nome="tique" />}</span><span className="zap-item-texto"><span>{p.formatado}</span></span>
        </button>
      ))}
    </Caixa>
  );
}

/** cadastrar a chave Pix, no clipe e nas Configurações; ela fica guardada com a pessoa */
export function FormDoPix({ vm, cancelar }: { vm: VmDosClientes; cancelar?: () => void }) {
  const id = useId();
  const [d, setD] = useState<robos.PixDaConversa>({ tipo: 'pix', forma: 'celular', chave: '', nome: '' });
  return (
    <form className="zap-pix-form" onSubmit={e => { e.preventDefault(); e.stopPropagation(); vm.guardarPix(d); }}>
      <span className="zap-pix-selo grande"><IconeDoZap nome="pix" cheio /></span>
      <b className="zap-pix-titulo">Adicione sua chave Pix para que ela possa ser compartilhada e copiada com facilidade</b>
      <label htmlFor={id} className="zap-caixinha"><small>Tipo</small><select id={id} value={d.forma} onChange={e => setD({ ...d, forma: e.target.value as robos.FormaDoPix })}>{Object.entries(robos.FORMAS_DO_PIX).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select></label>
      <label htmlFor={id + 'c'} className="zap-caixinha"><small>Chave Pix</small><input id={id + 'c'} type="text" autoFocus autoComplete="off" maxLength={120} value={d.chave} onChange={e => setD({ ...d, chave: e.target.value })} /></label>
      <label htmlFor={id + 'n'} className="zap-caixinha"><small>Nome completo na conta</small><input id={id + 'n'} type="text" autoComplete="off" maxLength={56} value={d.nome} onChange={e => setD({ ...d, nome: e.target.value })} /></label>
      <small className="zap-pix-conta">{d.nome.length}/56</small>
      <footer>{cancelar && <button type="button" className="zap-cancelar" onClick={cancelar}>Cancelar</button>}<button type="submit" className="zap-salvar" disabled={!d.chave.trim() || !d.nome.trim()}>Salvar</button></footer>
    </form>
  );
}
/** na primeira vez a pessoa cadastra a chave; depois só confirma */
function MandarPix({ vm, fechar }: { vm: VmDosClientes; fechar: () => void }) {
  const p = vm.pix;
  if (!p) return <Caixa titulo="Chave Pix" fechar={fechar} solta><FormDoPix vm={vm} cancelar={fechar} /></Caixa>;
  return (
    <Caixa titulo="Enviar chave Pix" fechar={fechar} botao="Enviar" pronto enviar={() => { if (vm.mandarEspecial(p)) fechar(); }}>
      <p className="zap-pix-dica">{vm.aberta?.grupo ? 'Todas as pessoas no grupo poderão copiar sua chave Pix a partir da conversa.' : 'O cliente poderá copiar sua chave Pix a partir da conversa.'}</p>
      <div className="zap-pix"><span className="zap-pix-selo"><IconeDoZap nome="pix" cheio /></span><span><b>{p.nome}</b><small>{robos.FORMAS_DO_PIX[p.forma]} {p.chave}</small></span><BotaoDoZap icone="lapis" rotulo="Trocar a chave" onClick={vm.largarPix} /></div>
    </Caixa>
  );
}

function Camera({ vm, fechar }: { vm: VmDosClientes; fechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState(''), [ligada, setLigada] = useState(false);
  useEffect(() => {
    let fluxo: MediaStream | null = null, saiu = false;
    const desligar = () => { for (const t of fluxo?.getTracks() || []) t.stop(); };
    (async () => {
      fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1600 } } });
      if (saiu || !video.current) { desligar(); return; }
      video.current.srcObject = fluxo;
      setLigada(true);
    })().catch(() => { if (!saiu) setErro('O navegador não liberou a câmera.'); });
    return () => { saiu = true; desligar(); };
  }, []);
  const tirando = useRef(false);
  const tirar = () => {
    const v = video.current, c = document.createElement('canvas');
    if (!v?.videoWidth || tirando.current) return; // 18/12/2026: clique duplo não anexa a foto duas vezes
    tirando.current = true;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    c.toBlob(b => { if (b) vm.anexar([new File([b], 'foto.jpg', { type: 'image/jpeg' })]); tirando.current = false; fechar(); }, 'image/jpeg', 0.85);
  };
  return (
    <Caixa titulo="Tirar foto" fechar={fechar}>
      {erro ? <p className="zap-vazio" role="alert">{erro}</p> : <video ref={video} className="zap-camera" autoPlay playsInline muted />}
      {ligada && <button type="button" className="zap-botao verde zap-mandar" title="Tirar foto" aria-label="Tirar foto" onClick={tirar}><IconeDoZap nome="camera" /></button>}
    </Caixa>
  );
}

export function CaixaDeCriar({ qual, vm, fechar }: { qual: CriarNoZap; vm: VmDosClientes; fechar: () => void }) {
  if (qual === 'enquete') return <CriarEnquete vm={vm} fechar={fechar} />;
  if (qual === 'evento') return <CriarEvento vm={vm} fechar={fechar} />;
  if (qual === 'contato') return <MandarContato vm={vm} fechar={fechar} />;
  if (qual === 'pix') return <MandarPix vm={vm} fechar={fechar} />;
  return qual === 'camera' ? <Camera vm={vm} fechar={fechar} /> : null;
}

/** a enquete, o evento ou o contato mandado, dentro da bolha */
export function EspecialDaBolha({ e, copiar }: { e: robos.EspecialDaConversa; copiar: (t: string) => void }) {
  if (e.tipo === 'pix') return <span className="zap-pix-bolha"><span className="zap-pix"><span className="zap-pix-selo"><IconeDoZap nome="pix" cheio /></span><span><b>{e.nome}</b><small>{robos.FORMAS_DO_PIX[e.forma]}: {e.chave}</small></span></span><button type="button" onClick={() => copiar(robos.pixParaCopiar(e))}><IconeDoZap nome="copiar" />Copiar chave Pix</button></span>;
  if (e.tipo === 'enquete') return <span className="zap-enquete"><b>{e.pergunta}</b><small>{e.varias ? 'Selecione uma ou mais opções' : 'Selecione uma opção'}</small>{e.opcoes.map(o => <span key={o}><i />{o}</span>)}</span>;
  if (e.tipo === 'evento') return <span className="zap-evento"><IconeDoZap nome="calendario" /><span><b>{e.nome}</b><small>{robos.quandoDoEvento(e)}</small>{e.local && <small>{e.local}</small>}{e.descricao && <small>{e.descricao}</small>}{e.ligacao && <small>Com link de ligação</small>}</span></span>;
  return <span className="zap-evento"><FotoDoCliente foto="" /><span><b>{e.nome}</b><small>+{e.numero}</small></span></span>;
}
