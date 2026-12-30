// O "Bipar notas" do LCDPR (07/12/2026), feito para o celular: em cima a câmera no código de barras (ou o número da nota);
// achou a nota, o fornecedor e o valor, os bancos em botões grandes, o dia e o Gravar. Embaixo, as marcadas agora (tocar
// corrige). No computador, sem câmera, o campo recebe o número ou o leitor USB. Em pilha, o banco e o dia uma vez só: as
// notas passam na câmera e gravam sozinhas, com a contagem em cima.
import { BotaoAcao, BotaoFechar, Icone, Segmentado, useJanela } from '@nads/ui';
import { useRef, useState, type ReactNode } from 'react';
import { BancoEDia } from './BancoEDia';
import { FolhaDoLcdpr, RodapeDaFolha } from './FolhaDoLcdpr';
import { useBiparNotas, useNotaParaPagar, usePilha, type EscritoAMao, type VmDeBipar } from './useBiparNotas';
import { useFolhaDoLcdpr } from './useFolhaDoLcdpr';

function MontarPilha({ vm }: { vm: VmDeBipar }) {
  const p = usePilha(vm);
  return (
    <form className="lcdpr-bipar-nota" onSubmit={e => { e.preventDefault(); p.comecar(); }}>
      <p className="hint">Separe as notas pagas no mesmo dia e pelo mesmo banco. Depois de começar, cada nota lida é salva sozinha.</p>
      <BancoEDia contas={vm.contas} p={p} />
      <div className="lcdpr-bipar-acoes">
        <button type="button" className="btn btn-outline" onClick={vm.desistirDaPilha}>Voltar</button>
        <button type="submit" className="btn btn-primary" disabled={!p.pronto}>Começar a bipar</button>
      </div>
    </form>
  );
}

/** A nota para marcar o dia e o banco (também no "Conferir papéis", com o vencimento do boleto como dia sugerido). */
export function NotaParaPagar({ vm, nota, diaSugerido, aMao, children }: { vm: VmDeBipar; nota: NonNullable<VmDeBipar['nota']>; diaSugerido?: string; aMao?: EscritoAMao; children?: ReactNode }) {
  const p = useNotaParaPagar(vm, nota.lancamento, diaSugerido, aMao);
  return (
    <form className="lcdpr-bipar-nota" onSubmit={e => { e.preventDefault(); void p.gravar(); }}>
      <div className="lcdpr-bipar-quem">
        <b>{nota.fornecedor}</b>
        <label className="lcdpr-bipar-valor-campo">
          <span className="hint">Valor da nota (corrija se a leitura veio errada)</span>
          <span className="num">R$ <input className="nf-entrada num" inputMode="decimal" aria-label="Valor da nota" value={p.valorTexto} onChange={e => p.setValorTexto(e.target.value)} /></span>
        </label>
        {p.valorMudou && <p className="hint">O lançamento vai com este valor, não com o da nota.</p>}
        {!p.valorOk && <p className="registro-dica registro-dica-erro" role="alert">Escreva um valor, como 11.697,00.</p>}
        <span className="hint">Nota {nota.documento || 'sem número'} de {nota.daNota}</span>
        {nota.pago && <span className="badge badge-ok">Já marcada: {nota.pago}</span>}
      </div>
      {children}
      <BancoEDia contas={vm.contas} p={p} />
      {p.aviso && <p className="registro-dica"><Icone nome="alert" />{p.aviso}</p>}
      {p.erro && <p className="registro-dica registro-dica-erro" role="alert"><Icone nome="alert" />{p.erro}</p>}
      <div className="lcdpr-bipar-acoes">
        <button type="button" className="btn btn-outline" disabled={p.gravando} onClick={vm.pular}>Pular</button>
        <BotaoAcao type="submit" className="btn btn-primary" disabled={!p.pronto} carregando={p.gravando} textoCarregando="Salvando…">Salvar e próxima</BotaoAcao>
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
  const [naFolha, setNaFolha] = useState(false);
  const vm = useBiparNotas(video, naFolha);
  const folha = useFolhaDoLcdpr();
  useJanela(janela, fechar);
  const { camera } = vm;
  return (
    <div className="modal-overlay">
      <div ref={janela} className={'modal registro-novo lcdpr-bipar' + (naFolha ? ' larga' : '')} role="dialog" aria-modal="true" aria-label="Bipar notas">
        <header className="registro-topo">
          <span className="registro-caminho"><Icone nome="codigoBarras" />LCDPR<Icone nome="chevronRight" /><b>Bipar notas</b></span>
          <BotaoFechar onClick={fechar} />
        </header>
        {/* no celular o foco não entra sozinho no campo: o teclado taparia a câmera */}
        <div className="registro-corpo" {...(vm.temCamera ? { 'data-sem-foco-inicial': '' } : {})}>
          {(folha.quantos > 0 || naFolha || folha.erroDosMeses) && !vm.nota && !vm.montando && !folha.marcando && (
            <Segmentado valor={naFolha ? 'folha' : 'notas'} onMudar={v => setNaFolha(v === 'folha')} opcoes={[{ valor: 'notas', rotulo: 'Notas' }, { valor: 'folha', rotulo: folha.erroDosMeses ? 'Folha e guias' : 'Folha e guias · ' + folha.quantos }]} />
          )}
          {naFolha && <FolhaDoLcdpr vm={folha} />}
          {vm.montando && <MontarPilha vm={vm} />}
          {vm.nota && <NotaParaPagar key={vm.nota.id} vm={vm} nota={vm.nota} />}
          {/* a câmera fica aberta enquanto a nota é marcada (a próxima lê na hora) */}
          <div hidden={!!vm.nota || vm.montando || naFolha} className="lcdpr-bipar-ler">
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
            ) : (vm.procurando || vm.gravandoSozinha || vm.status) && <p className="hint" role="status">{vm.procurando ? 'Procurando a nota…' : vm.gravandoSozinha ? 'Salvando…' : vm.status}</p>}
            {vm.escolher.length > 0 && <Lista titulo="Mais de uma nota com esse número. Qual é?" itens={vm.escolher} abrir={vm.abrir} />}
            <form className="lcdpr-bipar-numero" onSubmit={e => { e.preventDefault(); vm.procurarDigitado(); }}>
              <input type="text" inputMode="numeric" autoComplete="off" autoFocus={!vm.temCamera} aria-label="Número da nota" placeholder={vm.temCamera ? 'Ou digite o número da nota' : 'Número da nota ou leitor USB'}
                value={vm.digitado} onChange={e => vm.setDigitado(e.target.value)} />
              <button type="submit" className="btn btn-outline" disabled={!vm.digitado.trim()}>Procurar</button>
            </form>
            {vm.feitas.length > 0 && <Lista titulo={vm.feitas.length + (vm.feitas.length === 1 ? ' marcada agora' : ' marcadas agora') + ' (toque para corrigir)'} itens={vm.feitas} abrir={vm.abrir} />}
          </div>
        </div>
        {naFolha && <RodapeDaFolha vm={folha} />}
      </div>
    </div>
  );
}
