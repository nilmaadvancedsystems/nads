// As peças pequenas que se repetem nas partes do arquivo físico novo.
import { arquivoFisico as af } from '@nads/core';
import { Icone } from '@nads/ui';
import type { ArquivoNovo } from '../useArquivoNovo';

/** O código em destaque e o nome. */
export const Empresa = ({ codigo, nome }: { codigo: number; nome: string }) => <><strong className="af-cod">{codigo}</strong> {nome}</>;

/** A frase do que está retirado, na cor de atenção; passados os 7 dias, só o "há 9 dias" do fim dela vai para o vermelho. */
export function TextoDoRetirado({ texto, dias, atrasada }: { texto: string; dias: number; atrasada: boolean }) {
  const tempo = af.haQuantosDias(dias);
  if (!atrasada || !texto.endsWith(tempo)) return <span className="afn-retirado">{texto}</span>;
  return <span className="afn-retirado">{texto.slice(0, -tempo.length)}<span className="afn-perigo">{tempo}</span></span>;
}

const FORA_A_VISTA = 3;

/** O que está retirado, com quem e há quantos dias, com o Devolver de cada um. `soBotao`: a linha já diz o resto. */
export function CoisasFora({ vm, fora, soBotao }: { vm: ArquivoNovo; fora: readonly af.CoisaFora[]; soBotao?: boolean }) {
  if (!fora.length) return null;
  const mais = fora.length - FORA_A_VISTA;
  return (
    <ul className="afn-coisas">
      {fora.slice(0, FORA_A_VISTA).map(x => (
        <li key={x.chave}>
          {!soBotao && <TextoDoRetirado texto={x.texto} dias={x.dias} atrasada={x.atrasada} />}
          <button type="button" className="btn btn-outline btn-sm" disabled={vm.ocupado} aria-label={'Devolver: ' + x.texto} onClick={e => { e.stopPropagation(); void vm.devolver(x); }}>Devolver</button>
        </li>
      ))}
      {mais > 0 && <li className="fraco">{mais === 1 ? 'e mais 1 retirado' : 'e mais ' + mais + ' retirados'}</li>}
    </ul>
  );
}

export const BotaoCadastrar = ({ vm, rotulo = 'Cadastrar' }: { vm: ArquivoNovo; rotulo?: string }) => (
  <button type="button" className="btn btn-primary" onClick={() => vm.abrirCadastro()}><Icone nome="plus" width={16} height={16} />{rotulo}</button>
);

/** "Fileira 1" não se parte na coluna estreita */
export const fileiraInteira = (lugar: string) => lugar.replace('Fileira ', 'Fileira\u00a0');
