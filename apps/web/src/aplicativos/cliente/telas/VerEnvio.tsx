// Só para olhar a animação do envio, quantas vezes quiser, sem escolher arquivo nem mandar nada (29/12/2026, como o
// VerEntrada). Só na versão de exemplo: o site de verdade não leva.
import { useState } from 'react';
import { AreaDeSoltar } from '../partes/AreaDeSoltar';
import { usePastaDoEnvio, type PontoSolto } from '../partes/usePastaDoEnvio';
import { useDevagar } from '../partes/devagar';

const NOMES = ['Extrato novembro.pdf', 'Nota 1532.xml', 'Comprovante.jpg', 'Notas do mês.zip', 'Contrato.pdf'];
const internet = () => new Promise(r => setTimeout(r, 500));

export function VerEnvio() {
  const pasta = usePastaDoEnvio();
  const [lento, setLento] = useState(false);
  const [escuro, setEscuro] = useState(document.documentElement.dataset.theme === 'dark');
  useDevagar(lento);
  async function tocar(nomes: string[], falha = false, onde?: PontoSolto) {
    if (pasta.cena) return;
    void pasta.chegar(nomes, onde);
    for (let i = 0; i < nomes.length; i++) {
      await internet();
      if (falha && i === nomes.length - 1) { await pasta.falhar(); return; }
      await pasta.entrar();
    }
    await pasta.guardar();
  }
  const botao = (rotulo: string, n: number, falha = false) => <button type="button" className="btn btn-outline" disabled={!!pasta.cena} onClick={() => void tocar(NOMES.slice(0, n), falha)}>{rotulo}</button>;
  return (
    <div className="cli-app cli-janela cli-janela-envio" style={{ display: 'grid', alignContent: 'center', gap: 16, width: 'min(100% - 32px, 632px)', minHeight: '100dvh', margin: '0 auto' }}>
      <AreaDeSoltar aceitar="" dica="Página só de teste: nada é enviado" desabilitada={!!pasta.cena} cena={pasta.cena} onArquivos={(fs, onde) => void tocar(fs.map(f => f.name), false, onde)} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{botao('Um arquivo', 1)}{botao('Três arquivos', 3)}{botao('Cinco arquivos', 5)}{botao('Não foi', 1, true)}</div>
      <label><input type="checkbox" checked={lento} onChange={e => setLento(e.target.checked)} /> Devagar</label>
      <label><input type="checkbox" checked={escuro} onChange={e => { setEscuro(e.target.checked); document.documentElement.dataset.theme = e.target.checked ? 'dark' : 'light'; }} /> Escuro</label>
    </div>
  );
}
