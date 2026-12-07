// O "Bipar notas" do LCDPR (07/12/2026), feito para o celular: em cima a câmera no código de barras (ou o número da nota);
// achou a nota, o fornecedor e o valor, os bancos em botões grandes, o dia e o Gravar. Embaixo, as marcadas agora (tocar
// corrige). No computador, sem câmera, o campo recebe o número ou o leitor USB. Em pilha, o banco e o dia uma vez só: as
// notas passam na câmera e gravam sozinhas, com a contagem em cima.
import { BotaoAcao, BotaoFechar, Icone, LogoBanco, useJanela } from '@nads/ui';
import { useRef } from 'react';
import { useBiparNotas, useNotaParaPagar, usePilha, type VmDeBipar } from './useBiparNotas';

interface Pagamento { conta: string; setConta: (c: string) => void; texto: string; setTexto: (t: string) => void; dica: string; atencao: boolean }

/** Os bancos em botões e o dia. */
function BancoEDia({ vm, p }: { vm: VmDeBipar; p: Pagamento }) {
  return (
    <>
      <div role="group" aria-label="Pago com">
        <span className="lcdpr-rotulo">Pago com</span>
        <div className="lcdpr-bipar-bancos">
          {vm.contas.map(c => (
            <button key={c.codigo} type="button" className={'lcdpr-pagar-opcao' + (c.codigo === p.conta ? ' atual' : '')} aria-pressed={c.codigo === p.conta} onClick={() => p.setConta(c.codigo)}>
              <span className="lcdpr-pagar-logo">{c.marca ? <LogoBanco banco={c.marca} cor /> : <Icone nome="dinheiro" />}</span>
              <span className="lcdpr-corta">{c.nome}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="lcdpr-bipar-data">Dia do pagamento</label>
        <input id="lcdpr-bipar-data" type="text" inputMode="numeric" autoComplete="off" placeholder="0512" value={p.texto} onFocus={e => e.target.select()} onChange={e => p.setTexto(e.target.value)} />
        <p className={'hint' + (p.atencao ? ' lcdpr-bipar-atencao' : '')} role="status">{p.dica}</p>
      </div>
    </>
  );
}

function MontarPilha({ vm }: { vm: VmDeBipar }) {
  const p = usePilha(vm);
  return (
    <form className="lcdpr-bipar-nota" onSubmit={e => { e.preventDefault(); p.comecar(); }}>
      <p className="hint">Separe as notas pagas no mesmo dia e pelo mesmo banco. Depois de começar, cada nota lida grava sozinha.</p>
      <BancoEDia vm={vm} p={p} />
      <div className="lcdpr-bipar-acoes">
        <button type="button" className="btn btn-outline" onClick={vm.desistirDaPilha}>Voltar</button>
        <button type="submit" className="btn btn-primary" disabled={!p.pronto}>Começar a bipar</button>
      </div>
    </form>
  );
}

function NotaParaPagar({ vm, nota }: { vm: VmDeBipar; nota: NonNullable<VmDeBipar['nota']> }) {
  const p = useNotaParaPagar(vm, nota.lancamento);
  return (
    <form className="lcdpr-bipar-nota" onSubmit={e => { e.preventDefault(); void p.gravar(); }}>
      <div className="lcdpr-bipar-quem">
        <b>{nota.fornecedor}</b>
        <span className="lcdpr-bipar-valor num">{nota.valor}</span>
        <span className="hint">Nota {nota.documento || 'sem número'} de {nota.daNota}</span>
        {nota.pago && <span className="badge badge-ok">Já marcada: {nota.pago}</span>}
      </div>
      <BancoEDia vm={vm} p={p} />
      {p.aviso && <p className="registro-dica"><Icone nome="alert" />{p.aviso}</p>}
      {p.erro && <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{p.erro}</p>}
      <div className="lcdpr-bipar-acoes">
        <button type="button" className="btn btn-outline" disabled={p.gravando} onClick={vm.pular}>Pular</button>
        <BotaoAcao type="submit" className="btn btn-primary" disabled={!p.pronto} carregando={p.gravando} textoCarregando="Gravando…">Gravar e próxima</BotaoAcao>
      </div>
    </form>
  );
}

function Lista({ titulo, itens, abrir }: { titulo: string; itens: VmDeBipar['feitas']; abrir: (id: number) => void }) {
  return (
    <div className="lcdpr-bipar-lista">
      <span className="lcdpr-rotulo">{titulo}</span>
      {itens.map(l => (
        <button key={l.id} type="button" className="popover-item" onClick={() => abrir(l.id)}>
          <span className="lcdpr-fornecedor"><span className="lcdpr-corta">{l.fornecedor}</span><span className="lcdpr-itens">Nota {l.documento} · {l.pago || l.daNota}</span></span>
          <span className="num">{l.valor}</span>
        </button>
      ))}
    </div>
  );
}

export function BiparNotas({ fechar }: { fechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const janela = useRef<HTMLDivElement>(null);
  const vm = useBiparNotas(video);
  useJanela(janela, fechar);
  const { camera } = vm;
  return (
    <div className="modal-overlay">
      <div ref={janela} className="modal registro-novo lcdpr-bipar" role="dialog" aria-modal="true" aria-label="Bipar notas">
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="codigoBarras" />LCDPR<Icone nome="chevronRight" /><b>Bipar notas</b></span>
          <BotaoFechar onClick={fechar} />
        </header>
        {/* no celular o foco não entra sozinho no campo: o teclado taparia a câmera */}
        <div className="registro-corpo" {...(vm.temCamera ? { 'data-sem-foco-inicial': '' } : {})}>
          {vm.montando && <MontarPilha vm={vm} />}
          {vm.nota && <NotaParaPagar key={vm.nota.id} vm={vm} nota={vm.nota} />}
          {/* a câmera fica aberta enquanto a nota é marcada (a próxima lê na hora) */}
          <div hidden={!!vm.nota || vm.montando} className="lcdpr-bipar-ler">
            {vm.pilha ? (
              <div className="lcdpr-bipar-pilha">
                <span><b>{vm.pilha.banco} · {vm.pilha.dia}</b><span className="hint">{vm.pilha.quantas === 1 ? '1 nota nesta pilha' : vm.pilha.quantas + ' notas nesta pilha'}</span></span>
                <button type="button" className="btn btn-outline" onClick={vm.acabarPilha}>Acabar a pilha</button>
              </div>
            ) : <button type="button" className="btn btn-outline" onClick={vm.montarPilha}><Icone nome="checklist" />Bipar em pilha (mesmo banco e dia)</button>}
            {vm.temCamera && <video ref={video} className="ent-leitor" playsInline muted />}
            {vm.temCamera && (camera.lanterna !== null || camera.podeTrocar) && (
              <div className="ent-acoes-linha">
                {camera.lanterna !== null && <button type="button" className={'btn btn-outline' + (camera.lanterna ? ' ativo' : '')} onClick={camera.alternarLanterna}><Icone nome="zap" />Lanterna</button>}
                {camera.podeTrocar && <button type="button" className="btn btn-outline" onClick={camera.trocar}><Icone nome="girar" />Trocar câmera</button>}
              </div>
            )}
            {vm.naoAchou ? (
              <>
                <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{vm.naoAchou}</p>
                <button type="button" className="btn btn-outline" onClick={vm.lerOutra}>Ler outra nota</button>
              </>
            ) : (vm.procurando || vm.gravandoSozinha || vm.status) && <p className="hint" role="status">{vm.procurando ? 'Procurando a nota…' : vm.gravandoSozinha ? 'Gravando…' : vm.status}</p>}
            {vm.escolher.length > 0 && <Lista titulo="Mais de uma nota com esse número. Qual é?" itens={vm.escolher} abrir={vm.abrir} />}
            <form className="lcdpr-bipar-numero" onSubmit={e => { e.preventDefault(); vm.procurarDigitado(); }}>
              <input type="text" inputMode="numeric" autoComplete="off" autoFocus={!vm.temCamera} aria-label="Número da nota" placeholder={vm.temCamera ? 'Ou digite o número da nota' : 'Número da nota ou leitor USB'}
                value={vm.digitado} onChange={e => vm.setDigitado(e.target.value)} />
              <button type="submit" className="btn btn-outline" disabled={!vm.digitado.trim()}>Procurar</button>
            </form>
            {vm.feitas.length > 0 && <Lista titulo={vm.feitas.length + (vm.feitas.length === 1 ? ' marcada agora' : ' marcadas agora') + ' (toque para corrigir)'} itens={vm.feitas} abrir={vm.abrir} />}
          </div>
        </div>
      </div>
    </div>
  );
}
