// O "Baixar para o SCI" do botão Lançamentos das telas (23/11/2026, docs/sci: "Botão direto nas telas"; fora do modo
// desenvolvedor desde 25/11/2026: "libera a planilha para fora do dev"). Pega a mesma planilha do Baixar (a do Alterdata), pede o CNPJ (o do Cadastro, ou
// o último usado para a empresa neste navegador) e o histórico das linhas sem código, e baixa a planilha que o gerador
// do SCI importa. Nada é gravado no banco: só o CNPJ e o histórico ficam lembrados neste navegador, por conveniência.
import { sci } from '@nads/core';
import { baixarBytes, useRetorno } from '@nads/ui';
import { useState } from 'react';
import { cnpjNoCadastro } from '../aplicativos/tarefas/dados/cadastro.firestore';

const CHAVE_DO_CNPJ = (empresa: string) => 'sciCnpj|' + empresa;
const CHAVE_DO_HISTORICO = 'sciHistorico';
function lembrado(k: string): string { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
function lembrar(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } }

/**
 * participantes (opcional, 17/12/2026, F3 do Infinitus): o CNPJ/CPF de cada lançamento, na ordem em que estão no .xls (as linhas
 * com conta ou valor, sem as vazias do começo); vai na conta que pede participante no plano do SCI. Sem ela, como antes.
 */
export interface PlanilhaDaTela {
  bytes: Uint8Array; linhas: number; participantes?: readonly (string | null | undefined)[];
  /** quantos lançamentos cada linha da tela tem, na ordem do .xls (17/12/2026, N6c): a linha sai inteira ou não sai; sem ele, como antes */
  grupos?: readonly number[];
}

/**
 * aoConcluir (opcional, 17/12/2026): chamado depois de a planilha do SCI ser baixada, com quantos lançamentos foram na aba Importar
 * e QUAIS (17/12/2026: as posições nas linhas do .xls com conta ou valor, a mesma ordem de participantes). O Infinitus registra
 * só esses como saídos: os da Conferir não entraram no SCI, e registrar pela quantidade deixava os prontos saírem em dobro.
 * As outras telas não passam e nada muda para elas.
 * planoSci (opcional, 17/12/2026): o plano do SCI da empresa; com ele, a linha com conta que não existe, sintética ou sem o
 * participante vai para a aba Conferir em vez de o SCI recusar na importação. Sem ele, como antes.
 */
export function useBaixarParaOSci(empresa: string, origem: string, planilha: () => PlanilhaDaTela | null, aoConcluir?: (lancamentos: number, indicesProntos: readonly number[]) => void, planoSci?: sci.PlanoSci | null) {
  // para todos (25/11/2026: "libera a planilha para fora do dev"); o campo fica para as telas que ainda perguntam
  const ligado = true;
  const { modal, aviso } = useRetorno();
  const [ocupado, setOcupado] = useState(false);

  async function baixar() {
    const pl = planilha();
    if (!pl || !pl.linhas) return aviso({ tom: 'info', titulo: 'Nada para o SCI', texto: 'Esta tela ainda não tem lançamentos para baixar.' });
    setOcupado(true);
    try {
      // com participantes, o CNPJ do Cadastro vai à parte (17/12/2026): com a janela vazia, a empresa não vira participante dela mesma
      const doCadastro = pl.participantes?.length ? await cnpjNoCadastro(empresa).catch(() => '') : '';
      let cnpj = lembrado(CHAVE_DO_CNPJ(empresa));
      if (!cnpj) cnpj = doCadastro || await cnpjNoCadastro(empresa).catch(() => '');
      const valores = { cnpj: sci.documentoComMascara(cnpj), historico: lembrado(CHAVE_DO_HISTORICO) };
      const ok = await modal<boolean>({
        icone: 'download', titulo: 'Baixar para o SCI',
        texto: pl.linhas + (pl.linhas === 1 ? ' lançamento' : ' lançamentos') + ' de ' + empresa + ', na planilha que o SCI importa (Lançamentos contábeis via planilha).',
        corpo: (
          <div className="sci-janela">
            <label className="hint" htmlFor="sci-janela-cnpj">CNPJ da empresa no SCI</label>
            <input id="sci-janela-cnpj" type="text" inputMode="numeric" defaultValue={valores.cnpj} placeholder="00.000.000/0000-00" onChange={e => { valores.cnpj = e.target.value; }} />
            <label className="hint" htmlFor="sci-janela-historico">Histórico para as linhas sem código</label>
            <input id="sci-janela-historico" type="text" inputMode="numeric" defaultValue={valores.historico} placeholder="ex.: 116" onChange={e => { valores.historico = e.target.value.replace(/\D/g, ''); }} />
          </div>
        ),
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Baixar', valor: true, variante: 'btn-primary' }],
      });
      if (!ok) return;
      const op = { cnpjEmpresa: valores.cnpj, historicoPadrao: valores.historico, planoSci: planoSci || null, participantes: pl.participantes, grupos: pl.grupos, cnpjDoCadastro: doCadastro || cnpj };
      const r = sci.planilhaDoSciDaTela(pl.bytes, origem, op);
      if (!r.resumo.total) return aviso({ tom: 'erro', titulo: 'Nenhum lançamento pronto para o SCI', texto: 'Não achei lançamentos na planilha desta tela.' });
      if (!r.resumo.prontos) {
        const motivo = sci.lancamentosParaOSci(sci.lerPlanilhaDoNads(pl.bytes, origem), op)
          .flatMap(l => l.problemas);
        return aviso({ tom: 'erro', titulo: 'Nenhum lançamento pronto para o SCI', texto: [...new Set(motivo)].slice(0, 3).join('; ') + '.' });
      }
      lembrar(CHAVE_DO_CNPJ(empresa), valores.cnpj.replace(/\D/g, ''));
      if (valores.historico) lembrar(CHAVE_DO_HISTORICO, valores.historico);
      baixarBytes(r.bytes, r.nome, sci.TIPO_XLSX_SCI);
      aoConcluir?.(r.resumo.prontos, r.indicesProntos);
      if (r.resumo.comProblema) {
        aviso({ tom: 'info', titulo: r.resumo.comProblema + (r.resumo.comProblema === 1 ? ' lançamento ficou' : ' lançamentos ficaram') + ' na aba Conferir', texto: 'A aba Importar leva só os prontos; a Conferir mostra o motivo de cada um.' });
      }
    } catch (e) {
      aviso({ tom: 'erro', titulo: 'Não consegui montar a planilha do SCI', texto: e instanceof Error ? e.message : undefined });
    } finally { setOcupado(false); }
  }

  return { ligado, ocupado, baixar: () => void baixar() };
}
