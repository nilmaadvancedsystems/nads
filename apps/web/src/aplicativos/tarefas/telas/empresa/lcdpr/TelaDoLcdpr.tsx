// A tela do LCDPR com o título e o botão "Meses" no topo (03/12/2026), igual na etapa do executor e no módulo do menu:
// Lançamentos (importar e conferir), as listas da Classificação, as Tabelas de apoio ou a Configuração.
import { MenuSuspenso } from '@nads/ui';
import type { ReactNode } from 'react';
import { CadastrosLcdpr } from './CadastrosLcdpr';
import { ConfiguracaoLcdpr } from './ConfiguracaoLcdpr';
import { LancamentosLcdpr } from './LancamentosLcdpr';
import { LISTAS_DA_PAGINA, type MesesDoLcdpr } from './useMesesDoLcdpr';

export function TelaDoLcdpr({ pagina, titulo, meses, subtitulo }: { pagina: string; /** no módulo, quem mostra é a casca */ titulo?: string; meses: MesesDoLcdpr; subtitulo?: ReactNode }) {
  return (
    <section>
      <header className="topbar">
        <div>
          {titulo && <h2 className="page-title">{titulo}</h2>}
          {subtitulo && <p className="hint">{subtitulo}</p>}
        </div>
        <MenuSuspenso rotulo={meses.rotulo} titulo="Os meses abertos (marque mais de um para mexer neles juntos)" className="btn btn-outline" direita largura={300}
          itens={[
            ...meses.atalhos.map(a => ({ rotulo: a.rotulo, icone: 'calendar' as const, onClick: () => meses.abrirSo(a.meses) })),
            'separador' as const,
            ...meses.opcoes.map(m => ({ rotulo: m.rotulo, marcado: m.marcado, onClick: () => meses.alternar(m.valor) })),
          ]} />
      </header>
      {pagina === 'lancamentos' ? <LancamentosLcdpr abrirMes={m => meses.abrirSo([m])} />
        : pagina === 'configuracao' ? <ConfiguracaoLcdpr />
          : <CadastrosLcdpr key={pagina} listas={LISTAS_DA_PAGINA[pagina] || LISTAS_DA_PAGINA.categorias} />}
    </section>
  );
}
