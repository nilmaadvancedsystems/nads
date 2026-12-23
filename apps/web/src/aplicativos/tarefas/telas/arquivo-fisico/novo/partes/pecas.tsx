// As peças pequenas que se repetem nas partes do arquivo físico novo.
import type { arquivoFisico as af } from '@nads/core';
import { Icone } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';

/** O código em destaque e o nome. */
export const Empresa = ({ codigo, nome }: { codigo: number; nome: string }) => <><strong className="af-cod">{codigo}</strong> {nome}</>;

/** A classe do que está retirado: passou dos 7 dias, em vermelho; antes disso, na cor de atenção. */
export const corDoRetirado = (atrasada: boolean): string => (atrasada ? 'afn-perigo' : 'afn-retirado');

const FORA_A_VISTA = 3;

/** O que está retirado, com quem e há quantos dias, com o Devolver de cada um. `soBotao`: a linha já diz o resto. */
export function CoisasFora({ vm, fora, soBotao }: { vm: ArquivoNovo; fora: readonly af.CoisaFora[]; soBotao?: boolean }) {
  if (!fora.length) return null;
  const mais = fora.length - FORA_A_VISTA;
  return (
    <ul className="afn-coisas">
      {fora.slice(0, FORA_A_VISTA).map(x => (
        <li key={x.chave}>
          {!soBotao && <span className={corDoRetirado(x.atrasada)}>{x.texto}</span>}
          <button type="button" className="btn btn-outline btn-sm" disabled={vm.ocupado} aria-label={'Devolver: ' + x.texto} onClick={e => { e.stopPropagation(); void vm.devolver(x); }}>Devolver</button>
        </li>
      ))}
      {mais > 0 && <li className="fraco">{mais === 1 ? 'e mais 1 retirado' : 'e mais ' + mais + ' retirados'}</li>}
    </ul>
  );
}

export function MostrarMais({ vm }: { vm: ArquivoNovo }) {
  if (!vm.faltam) return null;
  return (
    <div className="afn-mais">
      <button type="button" className="btn btn-outline" onClick={vm.mostrarMais}>
        {vm.faltam > 50 ? 'Mostrar mais 50 (faltam ' + vm.faltam + ')' : vm.faltam === 1 ? 'Mostrar a que falta' : 'Mostrar as ' + vm.faltam + ' que faltam'}
      </button>
    </div>
  );
}

export const BotaoCadastrar = ({ vm, rotulo = 'Cadastrar' }: { vm: ArquivoNovo; rotulo?: string }) => (
  <button type="button" className="btn btn-primary" onClick={() => vm.abrirCadastro()}><Icone nome="plus" width={16} height={16} />{rotulo}</button>
);
