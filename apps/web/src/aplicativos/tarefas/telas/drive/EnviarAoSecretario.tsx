// A janela "Enviar para o Claudio Secretário", refeita em 30/12/2026 (Vitor: "reformula essa tela aqui, para caber tbm uns
// 200mb, deixa bem ituitivo para uma crianca de 12 anos usar"). Três passos numerados, de cima para baixo, tudo à vista, sem
// menu para abrir: 1) soltar os arquivos (o mesmo botão grande do Drive; até 200 MB cada), 2) o cliente e 3) o mês, os dois só
// "se souber". Embaixo, uma frase diz para onde vai. Os arquivos sobem e o robô grava; a próxima rodada do arquivamento põe
// cada um na pasta certa do cliente. O andamento aparece no canto da tela do Drive.
import { Icone, useJanela } from '@nads/ui';
import { useRef, useState, type DragEvent } from 'react';
import { SolteAqui } from './SolteAqui';
import type { VmEnvio } from './useEnvioAoSecretario';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** O cliente pela busca (Vitor, 30/11/2026: o <select> do navegador fora do padrão): o código ou o nome; a lista só aparece ao digitar. */
function BuscaDeCliente({ vm }: { vm: VmEnvio }) {
  const [q, setQ] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const achadas = q.trim() ? vm.achadasPara(q).slice(0, 8) : [];
  const escolher = (id: string) => { vm.adicionarCliente(id); setQ(''); campo.current?.focus(); };
  return (
    <div className="envio-busca">
      <label className="busca-curta larga">
        <Icone nome="search" width={16} height={16} />
        <input ref={campo} type="text" value={q} onChange={ev => setQ(ev.target.value)} placeholder="Digite o código ou o nome do cliente" aria-label="Buscar o cliente por código ou nome" autoComplete="off"
          onKeyDown={ev => { if (ev.key === 'Enter' && achadas[0]) { ev.preventDefault(); escolher(achadas[0].id); } }} />
      </label>
      {q.trim() !== '' && (
        <div className="envio-busca-lista" role="listbox" aria-label="Clientes encontrados">
          {achadas.map(c => (
            <button key={c.id} type="button" className="popover-item" role="option" aria-selected={false} onClick={() => escolher(c.id)}>
              <span className="popover-texto">{c.rotulo}</span>
            </button>
          ))}
          {!achadas.length && <p className="hint">Nenhum cliente com esse nome ou código.</p>}
        </div>
      )}
      {vm.clientesEscolhidos.length > 0 && (
        <ul className="envio-escolhidos">
          {vm.clientesEscolhidos.map(c => (
            <li key={c.id}>
              <Icone nome="check" />
              <span className="envio-nome" title={c.rotulo}>{c.rotulo}</span>
              <button type="button" className="explorador-btn" aria-label={'Tirar ' + c.rotulo} title="Tirar" onClick={() => vm.tirarCliente(c.id)}><Icone nome="x" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Os meses (Vitor, 30/11/2026: "um selecionar meses multiplos de uma vez só"): o ano e os 12 meses à vista, cada toque marca ou desmarca. */
function GradeDeMeses({ vm }: { vm: VmEnvio }) {
  const [ano, setAno] = useState(() => Number((vm.meses[0] || String(new Date().getFullYear())).slice(0, 4)));
  return (
    <div className="envio-meses">
      <div className="envio-ano">
        <button type="button" className="explorador-btn" aria-label="Ano anterior" onClick={() => setAno(a => a - 1)}><Icone nome="chevronLeft" /></button>
        <b aria-live="polite">{ano}</b>
        <button type="button" className="explorador-btn" aria-label="Próximo ano" onClick={() => setAno(a => a + 1)}><Icone nome="chevronRight" /></button>
      </div>
      <div className="seletor-mes-grade">
        {MESES.map((nome, i) => {
          const v = ano + '-' + String(i + 1).padStart(2, '0');
          const marcado = vm.meses.includes(v);
          return (
            <button key={nome} type="button" className={'seletor-mes-item' + (marcado ? ' active' : '')} aria-pressed={marcado} onClick={() => vm.alternarMes(v)}>{nome}</button>
          );
        })}
      </div>
    </div>
  );
}

export function EnviarAoSecretario({ vm }: { vm: VmEnvio }) {
  const [arrastando, setArrastando] = useState(false);
  // revisão da UI, 16/10/2026: Esc, foco preso e o foco de volta pela peça useJanela (antes, um Esc à mão por janela)
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fechar, vm.aberto);
  if (!vm.aberto) return null;
  const temArquivos = (ev: DragEvent) => Array.from(ev.dataTransfer.types).includes('Files');
  const tem = vm.arquivos.length > 0;

  return (
    // soltar em qualquer ponto da janela vale (fora do botão o navegador abriria o arquivo no lugar do nads)
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) vm.fechar(); }}
      onDragOver={ev => { if (temArquivos(ev)) { ev.preventDefault(); setArrastando(true); } }}
      onDragLeave={ev => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setArrastando(false); }}
      onDrop={ev => {
        setArrastando(false);
        // o botão já recebeu
        if (ev.defaultPrevented || !temArquivos(ev)) return;
        ev.preventDefault();
        vm.adicionar(Array.from(ev.dataTransfer.files));
      }}>
      <div ref={janela} className="modal envio-janela passos" role="dialog" aria-modal="true" aria-labelledby="envioTitulo">
        <h3 id="envioTitulo"><Icone nome="upload" />Enviar para o Claudio Secretário</h3>
        <div className="envio-corpo">
          <section className="envio-passo">
            <h4><span className="envio-num" aria-hidden="true">1</span>Coloque os arquivos</h4>
            <SolteAqui arrastando={arrastando} aoReceber={vm.adicionar} tamanho={tem ? 'linha' : 'medio'}
              titulo={tem ? 'Colocar mais arquivos' : 'SOLTE OS ARQUIVOS AQUI'} texto={tem ? '' : 'ou clique aqui para escolher'} />
            {tem && (
              <ul className="envio-lista">
                {vm.arquivos.map((a, i) => (
                  <li key={a.nome + i} className={a.problema ? 'com-problema' : undefined}>
                    <Icone nome="arquivo" className="drive-ico" />
                    <span className="envio-nome" title={a.nome}>{a.nome}</span>
                    <span className="fraco">{a.problema ? 'não vai: ' + a.problema : a.tamanho}</span>
                    <button type="button" className="explorador-btn" aria-label={'Tirar ' + a.nome} title="Tirar" onClick={() => vm.tirarArquivo(i)}><Icone nome="x" /></button>
                  </li>
                ))}
              </ul>
            )}
            <p className="hint">Cada arquivo pode ter até {vm.limite}. Dá para mandar até {vm.maxArquivos} de uma vez.</p>
          </section>
          <section className="envio-passo">
            <h4><span className="envio-num" aria-hidden="true">2</span>De qual cliente é?<small>se souber</small></h4>
            <BuscaDeCliente vm={vm} />
          </section>
          <section className="envio-passo">
            <h4><span className="envio-num" aria-hidden="true">3</span>De qual mês é?<small>se souber</small></h4>
            <GradeDeMeses vm={vm} />
          </section>
          <p className="envio-onde">
            <Icone nome={vm.automatico ? 'robo' : 'pasta'} className={'drive-ico' + (vm.automatico ? '' : ' pasta')} />
            <span>{vm.automatico ? 'Não sabe o cliente ou o mês? Pode deixar em branco, o Claudio Secretário descobre sozinho.' : vm.ondeEmPalavras + '.'}</span>
          </p>
          {vm.temGrande && <p className="hint">Arquivo grande leva alguns minutos para subir. Deixe esta aba aberta até terminar.</p>}
          {vm.exemplos && <p className="hint">Dados de exemplo: o envio é de mentira, nada vai para o Drive.</p>}
        </div>
        <div className="modal-actions">
          {vm.resumo && <span className="envio-resumo">{vm.resumo}</span>}
          <button type="button" className="btn btn-outline" onClick={vm.fechar}>Cancelar</button>
          <button type="button" className="btn btn-primary envio-enviar" disabled={!vm.podeEnviar} onClick={() => void vm.enviar()}>
            <Icone nome="upload" />{tem && !vm.quantos ? 'Nenhum arquivo pode ir' : 'Enviar' + (vm.quantos > 1 ? ' ' + vm.quantos + ' arquivos' : '')}
          </button>
        </div>
      </div>
    </div>
  );
}
