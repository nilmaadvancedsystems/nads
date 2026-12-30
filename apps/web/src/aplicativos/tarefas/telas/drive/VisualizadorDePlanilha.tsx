// A planilha aberta no navegador, sem baixar (Vitor, 09/11/2026: "quero um visualizador de planilhas online"): só para ver,
// no tema da tela (cada cor do arquivo vai com a sua versão escura, no light-dark() do CSS) e com a cara do Excel (a letra das colunas e o número das linhas fixos ao rolar, as abas embaixo). A leitura é do core
// (lerPlanilhaNoNavegador); aqui só se desenha.
import { entregas as e } from '@nads/core';
import { BotaoFechar, Icone, useJanela } from '@nads/ui';
import { memo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';

const LARGURA_DO_NUMERO = 44;

const noTema = (cor: string) => 'light-dark(' + cor + ',' + e.corNoEscuro(cor) + ')';
/** "1px solid #000000" com a cor no tema */
const bordaNoTema = (b: string) => b.replace(/#[0-9a-f]{6}$/, noTema);

function estiloDe(c: e.CelulaDaPlanilha): CSSProperties {
  const s = c.estilo;
  const horizontal = s?.horizontal ?? (c.numero ? 'right' : undefined);
  const b = s?.bordas;
  return {
    ...(s?.negrito ? { fontWeight: 700 } : {}),
    ...(s?.italico ? { fontStyle: 'italic' } : {}),
    ...(s?.sublinhado || s?.riscado ? { textDecoration: [s.sublinhado && 'underline', s.riscado && 'line-through'].filter(Boolean).join(' ') } : {}),
    // o tamanho do Excel é em pontos
    ...(s?.tamanho ? { fontSize: s.tamanho + 'pt' } : {}),
    ...(s?.cor ? { color: noTema(s.cor) } : {}),
    ...(s?.fundo ? { background: noTema(s.fundo) } : {}),
    ...(horizontal ? { textAlign: horizontal } : {}),
    ...(s?.vertical ? { verticalAlign: s.vertical } : {}),
    ...(s?.recuo ? { paddingLeft: 3 + s.recuo * 9 } : {}),
    ...(b?.top ? { borderTop: bordaNoTema(b.top) } : {}),
    ...(b?.right ? { borderRight: bordaNoTema(b.right) } : {}),
    ...(b?.bottom ? { borderBottom: bordaNoTema(b.bottom) } : {}),
    ...(b?.left ? { borderLeft: bordaNoTema(b.left) } : {}),
  };
}

/** a letra da coluna do Excel (0 = A) */
export function letraDaColuna(n: number): string {
  let s = '';
  for (let x = n + 1; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}

/** o texto da célula no campo: sem o R$, sem o % e sem o traço do zero */
const paraEditar = (texto: string) => texto.replace(/^R\$\s*/, '').replace(/^[-–]$/, '').trim();

/**
 * A aba desenhada com a cara do Excel; `semReguas` tira as letras das colunas e os números das linhas (a DEFIS). Com
 * `editavel` e `aoEditar` (a DEFIS, 09/12/2026), a célula de digitar vira campo no clique: Enter ou sair grava, Esc desiste.
 * `noCampo`: o que o campo mostra quando não é o texto da célula (o zero digitado, as casas do percentual).
 */
export const Folha = memo(function Folha({ aba, semReguas, editavel, noCampo, aoEditar }: { aba: e.AbaDaPlanilha; semReguas?: boolean; editavel?: (endereco: string) => boolean; noCampo?: (endereco: string) => string | undefined; aoEditar?: (endereco: string, texto: string) => void }) {
  const [editando, setEditando] = useState('');
  const terminar = (endereco: string, texto: string | null, antes: string) => {
    setEditando('');
    if (texto != null && texto.trim() !== antes) aoEditar?.(endereco, texto);
  };
  const largura = (semReguas ? 0 : LARGURA_DO_NUMERO) + aba.colunas.reduce((t, c) => t + c.largura, 0);
  return (
    <table className="planilha-tabela" style={{ width: largura }}>
      <colgroup>
        {!semReguas && <col style={{ width: LARGURA_DO_NUMERO }} />}
        {aba.colunas.map(c => <col key={c.letra} style={{ width: c.largura }} />)}
      </colgroup>
      {!semReguas && (
        <thead>
          <tr><th aria-label="Linha" />{aba.colunas.map(c => <th key={c.letra} scope="col">{c.letra}</th>)}</tr>
        </thead>
      )}
      <tbody>
        {aba.linhas.map(l => (
          <tr key={l.numero} style={{ height: l.altura }}>
            {!semReguas && <th scope="row">{l.numero}</th>}
            {l.celulas.map(c => {
              const endereco = letraDaColuna(c.coluna) + l.numero;
              const pode = !!aoEditar && !!editavel?.(endereco);
              const antes = (pode ? noCampo?.(endereco) : undefined) ?? paraEditar(c.texto);
              const tecla = (ev: KeyboardEvent<HTMLInputElement>) => {
                if (ev.key === 'Enter') terminar(endereco, ev.currentTarget.value, antes);
                if (ev.key === 'Escape') { ev.stopPropagation(); terminar(endereco, null, antes); }
              };
              return (
                <td key={c.coluna} className={[c.estilo?.quebra && 'quebra', pode && 'editavel'].filter(Boolean).join(' ') || undefined} colSpan={c.colunas > 1 ? c.colunas : undefined} rowSpan={c.linhas > 1 ? c.linhas : undefined} style={estiloDe(c)}
                  title={pode ? 'Clique para digitar' : undefined} onClick={pode && editando !== endereco ? () => setEditando(endereco) : undefined}>
                  {editando === endereco
                    ? <input className="planilha-campo" defaultValue={antes} autoFocus aria-label={'Célula ' + endereco} onKeyDown={tecla} onBlur={ev => terminar(endereco, ev.currentTarget.value, antes)} onFocus={ev => ev.currentTarget.select()} />
                    : c.texto}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
});

export function VisualizadorDePlanilha({ nome, planilha, baixar, fechar }: { nome: string; planilha: e.PlanilhaNoNavegador; baixar: () => void; fechar: () => void }) {
  const janela = useRef<HTMLDivElement>(null);
  useJanela(janela, fechar, true);
  const [ativa, setAtiva] = useState(0);
  const aba = planilha.abas[ativa];
  const cortada = aba.totalDeLinhas > aba.linhas[aba.linhas.length - 1]?.numero;
  return (
    <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) fechar(); }}>
      <div ref={janela} className="modal planilha-janela" role="dialog" aria-modal="true" aria-labelledby="planilhaTitulo">
        <div className="planilha-topo">
          <h3 id="planilhaTitulo" title={nome}>{nome}</h3>
          <button type="button" className="btn btn-outline" onClick={baixar}><Icone nome="download" width={16} height={16} />Baixar</button>
          <BotaoFechar onClick={fechar} />
        </div>
        {cortada && <p className="hint planilha-aviso" role="status">Mostrando as primeiras {aba.linhas[aba.linhas.length - 1].numero.toLocaleString('pt-BR')} de {aba.totalDeLinhas.toLocaleString('pt-BR')} linhas. Para ver tudo, baixe o arquivo.</p>}
        {/* key: ao trocar de aba, a rolagem volta para o começo */}
        <div key={ativa} className="planilha-folha" tabIndex={0}><Folha aba={aba} /></div>
        {planilha.abas.length > 1 && (
          <div className="planilha-abas" role="tablist" aria-label="Abas da planilha">
            {planilha.abas.map((a, i) => (
              <button key={a.nome} type="button" role="tab" aria-selected={i === ativa} className="btn btn-ghost btn-sm" onClick={() => setAtiva(i)}>{a.nome}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
