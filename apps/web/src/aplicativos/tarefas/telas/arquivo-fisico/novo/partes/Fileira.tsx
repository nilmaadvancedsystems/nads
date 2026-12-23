// As caixas de uma fileira (o que o QR da fileira abre) e as que estão sem prateleira.
import { arquivoFisico as af } from '@nads/core';
import { Vazio } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';
import { Conferencia } from './Conferencia';
import { ListaDeCaixas } from './ListaDeCaixas';
import { BotaoCadastrar } from './pecas';

export function Fileira({ vm, lugar }: { vm: ArquivoNovo; lugar: af.Lugar }) {
  if (vm.conferencia) return <Conferencia vm={vm} />;
  // no computador, o Cadastrar aqui já está na barra
  return <ListaDeCaixas vm={vm} titulo={'Caixas da ' + af.rotuloDoLugar(lugar)}
    vazio={<Vazio compacto icone="arquivo" texto="Nenhuma caixa aqui.">{vm.estreita && <BotaoCadastrar vm={vm} rotulo="Cadastrar aqui" />}</Vazio>} />;
}

/** Sem lugar, ou com o lugar escrito à mão: o que se faz aqui é dar um lugar a elas. */
export function CaixasSoltas({ vm }: { vm: ArquivoNovo }) {
  return <ListaDeCaixas vm={vm} titulo="Caixas sem prateleira" comLocal botao="Mover"
    vazio={<Vazio compacto icone="check" texto="Nenhuma caixa sem prateleira." />} />;
}
