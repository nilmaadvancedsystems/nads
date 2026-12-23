// As caixas de uma fileira (o que o QR da fileira abre) e as que estão fora das prateleiras.
import { arquivoFisico as af } from '@nads/core';
import { Vazio } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';
import { ListaDeCaixas } from './ListaDeCaixas';
import { BotaoCadastrar } from './pecas';

export function Fileira({ vm, lugar }: { vm: ArquivoNovo; lugar: af.Lugar }) {
  return <ListaDeCaixas vm={vm} titulo="Caixas" acao={<BotaoCadastrar vm={vm} rotulo="Cadastrar aqui" />}
    vazio={<Vazio compacto icone="arquivo" texto={'Nenhuma caixa em ' + af.rotuloDoLugar(lugar) + '.'} />} />;
}

/** Sem lugar, ou com o lugar escrito à mão. */
export function CaixasSoltas({ vm }: { vm: ArquivoNovo }) {
  return <ListaDeCaixas vm={vm} titulo="Fora das prateleiras" comLocal
    vazio={<Vazio compacto icone="check" texto="Nenhuma caixa fora das prateleiras." />} />;
}
