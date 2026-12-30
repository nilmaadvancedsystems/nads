// A janela "Enviar para o Claudio Secretário": escolher (ou arrastar) os arquivos e, se quiser ajudar o Claude, os clientes e os meses; mostra para
// onde vai (Claudio Secretario › mês › cliente). Os arquivos sobem e o robô grava; a próxima rodada do
// arquivamento põe cada um na pasta certa do cliente. O andamento aparece no canto (EnviosEmAndamento).
import { CampoArquivos, Icone, MenuSuspenso, useJanela } from '@nads/ui';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { VmEnvio } from './useEnvioAoSecretario';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** O cliente pela busca (Vitor, 30/11/2026: o <select> do navegador fora do padrão): o código ou o nome; escolhe vários sem fechar. */
function BuscaDeCliente({ vm }: { vm: VmEnvio }) {
  const [q, setQ] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  // o menu flutuante só aparece depois de medir o lugar: o autoFocus chegaria antes
  useEffect(() => { const t = window.setTimeout(() => campo.current?.focus(), 0); return () => window.clearTimeout(t); }, []);
  const achadas = vm.achadasPara(q);
  const escolher = (id: string) => { vm.adicionarCliente(id); setQ(''); campo.current?.focus(); };
  return (
    <div className="envio-busca">
      <label className="busca-curta">
        <Icone nome="search" width={16} height={16} />
        <input ref={campo} type="text" value={q} onChange={ev => setQ(ev.target.value)} placeholder="Cliente: código ou nome" aria-label="Buscar o cliente por código ou nome" autoComplete="off"
          onKeyDown={ev => { if (ev.key === 'Enter' && achadas[0]) { ev.preventDefault(); escolher(achadas[0].id); } }} />
      </label>
      <div className="envio-busca-lista" role="listbox" aria-label="Clientes encontrados">
        {achadas.map(c => (
          <button key={c.id} type="button" className="popover-item" role="option" aria-selected={false} onClick={() => escolher(c.id)}>
            <span className="popover-texto">{c.rotulo}</span>
          </button>
        ))}
        {!achadas.length && <p className="hint">Nenhum cliente com isso.</p>}
      </div>
    </div>
  );
}

/** Os meses (Vitor, 30/11/2026: "um selecionar meses multiplos de uma vez só"): a grade do ano, cada clique marca ou desmarca. */
function GradeDeMeses({ vm, fechar }: { vm: VmEnvio; fechar: () => void }) {
  const [ano, setAno] = useState(() => Number((vm.meses[0] || String(new Date().getFullYear())).slice(0, 4)));
  return (
    <div className="envio-meses">
      <div className="seletor-mes-ano">
        <button type="button" className="btn btn-ghost" aria-label="Ano anterior" onClick={() => setAno(a => a - 1)}><Icone nome="chevronLeft" /></button>
        <b>{ano}</b>
        <button type="button" className="btn btn-ghost" aria-label="Próximo ano" onClick={() => setAno(a => a + 1)}><Icone nome="chevronRight" /></button>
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
      <div className="envio-meses-pe">
        <button type="button" className="btn btn-outline" disabled={!vm.meses.length} onClick={vm.limparMeses}>Limpar</button>
        <button type="button" className="btn btn-primary" onClick={fechar}><Icone nome="check" />Pronto</button>
      </div>
    </div>
  );
}

export function EnviarAoSecretario({ vm }: { vm: VmEnvio }) {
  const [soltando, setSoltando] = useState(false);
  // revisão da UI, 16/10/2026: Esc, foco preso e o foco de volta pela peça useJanela (antes, um Esc à mão por janela)
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, vm.fechar, vm.aberto);
  if (!vm.aberto) return null;
  const soltar = (ev: DragEvent) => { ev.preventDefault(); setSoltando(false); vm.adicionar(Array.from(ev.dataTransfer.files || [])); };

  return (
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) vm.fechar(); }}>
      <div ref={janela} className="modal envio-janela" role="dialog" aria-modal="true" aria-labelledby="envioTitulo">
        <h3 id="envioTitulo"><Icone nome="upload" />Enviar para o Claudio Secretário</h3>
        <div className="envio-corpo">
          <div className={'envio-soltar' + (soltando ? ' on' : '')}
            onDragOver={ev => { ev.preventDefault(); setSoltando(true); }} onDragLeave={() => setSoltando(false)} onDrop={soltar}>
            <CampoArquivos id="envioArquivos" aceitar="" rotulo={vm.arquivos.length ? 'Escolher mais arquivos' : 'Escolher arquivos (ou arraste para cá)'} onEscolher={vm.adicionar} />
          </div>
          <p className="hint">Até {vm.maxArquivos} arquivos por vez, de {vm.maxTamanho} cada. Maior que isso, ponha direto na pasta Claudio Secretario do Drive.</p>
          {vm.arquivos.length > 0 && (
            <ul className="envio-lista">
              {vm.arquivos.map((a, i) => (
                <li key={a.nome + i} className={a.problema ? 'com-problema' : undefined}>
                  <Icone nome="arquivo" className="drive-ico" />
                  <span className="envio-nome" title={a.nome}>{a.nome}</span>
                  <span className="fraco">{a.problema ? a.problema : a.tamanho}</span>
                  <button type="button" className="explorador-btn" aria-label={'Tirar ' + a.nome} title="Tirar" onClick={() => vm.tirarArquivo(i)}><Icone nome="x" /></button>
                </li>
              ))}
            </ul>
          )}
          {/* os clientes e os meses numa linha só (Vitor, 30/11/2026: "pode colocar esses meses do lado direito de clientes,
              tudo na mesma linha"); os dois abrem por cima da janela, no menu do nads */}
          <div className="envio-campos">
            <div className="envio-linha">
              <MenuSuspenso rotulo="Adicionar cliente" icone="briefcase" className="btn btn-outline envio-clientes" titulo="Adicionar cliente" flutuante largura={420}
                conteudo={() => <BuscaDeCliente vm={vm} />} />
              <MenuSuspenso rotulo={vm.rotuloDosMeses} icone="calendar" className="btn btn-primary" titulo="Meses dos arquivos" dica={vm.dicaDosMeses || undefined} flutuante direita largura={272}
                conteudo={fechar => <GradeDeMeses vm={vm} fechar={fechar} />} />
            </div>
            {vm.clientesEscolhidos.length > 0 && (
              <ul className="envio-lista">
                {vm.clientesEscolhidos.map(c => (
                  <li key={c.id}>
                    <span className="envio-nome" title={c.rotulo}>{c.rotulo}</span>
                    <button type="button" className="explorador-btn" aria-label={'Tirar ' + c.rotulo} title="Tirar" onClick={() => vm.tirarCliente(c.id)}><Icone nome="x" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="envio-onde"><Icone nome="pasta" className="drive-ico pasta" />{vm.onde}</p>
          {vm.automatico && <p className="hint">Sem cliente nem mês, o Claude descobre sozinho (demora mais).</p>}
          {vm.exemplos && <p className="hint">Dados de exemplo: o envio é de mentira, nada vai para o Drive.</p>}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={vm.fechar}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={!vm.podeEnviar} onClick={() => void vm.enviar()}>
            <Icone nome="upload" />Enviar{vm.quantos > 1 ? ' ' + vm.quantos + ' arquivos' : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
