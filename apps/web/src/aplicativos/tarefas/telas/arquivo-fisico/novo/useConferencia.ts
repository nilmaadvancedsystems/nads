// O estado da conferência de uma fileira: as caixas lidas ficam só na memória, nada é gravado. O que cada leitura quer dizer é
// conta do core (conferencia.ts); aqui ficam os lidos, a última leitura e o Terminar. Zera quando a conferência acaba
// (lugar null, também pelo voltar do navegador) e quando a fileira passa a ser outra.
import { arquivoFisico as af } from '@nads/core';
import { useMemo, useState } from 'react';
import { lerEnderecoDoArquivo } from './enderecoLido';

export interface VmDaConferencia {
  lugar: af.Lugar;
  /** af.conferirFileira(caixas, lugar, [...lidos]) */
  resultado: af.Conferencia;
  lidos: ReadonlySet<string>;
  temMarcas: boolean;
  /** depois do Terminar: mostra só as que faltaram */
  terminada: boolean;
  /** a frase da última leitura (role="status") */
  ultima: string;
  /** a última leitura não achou a caixa na lista: com a leitura das caixas falha, vale a LEITURA_FALHOU no lugar da `ultima` */
  ultimaSemCaixa?: boolean;
  /** tocar na linha marca ou desmarca */
  marcar(id: string): void;
  /** o QR lido na conferência; false quando não é de uma caixa */
  ler(textoDoQr: string): boolean;
  terminar(): void;
  /** desfaz o Terminar: volta à lista, com as marcas de antes */
  continuar(): void;
  /** fecha sem perguntar (quem chama já perguntou) */
  fechar(): void;
}

/** O último toque ou leitura. Guarda o id, e não a frase: depois do "Mudar para esta fileira" ela já sai certa. */
type Ultima = { tipo: 'lida' | 'repetida' | 'desmarcada'; id: string } | { tipo: 'recusada'; frase: string };

interface Estado { local: string; lidos: ReadonlySet<string>; terminada: boolean; ultima: Ultima | null }

/** Sem a lista de agora, não dá para dizer que a caixa lida não existe. */
export const LEITURA_FALHOU = 'A leitura das caixas falhou. Tente de novo para procurar esta caixa.';

const doZero = (local: string): Estado => ({ local, lidos: new Set(), terminada: false, ultima: null });

/** 'na Prateleira 2 · Fileira 1', 'em Sala dos fundos', 'sem prateleira' (o lugar que o core escreve) */
export const ondeConsta = (caixa: Pick<af.Caixa, 'local'>, lugar: string): string => (af.lerLugar(caixa.local) ? 'na ' + lugar : caixa.local.trim() ? 'em ' + lugar : lugar);

// o resultado vem antes do nome: é o que se lê de relance, com o celular na mão
function fraseDaUltima(caixas: readonly af.Caixa[], lugar: af.Lugar, u: Ultima | null): string {
  if (!u) return '';
  if (u.tipo === 'recusada') return u.frase;
  const l = af.leituraNaConferencia(caixas, lugar, [], u.id);
  if (l.tipo === 'desconhecida') return u.tipo === 'desmarcada' ? 'Desmarcada.' : 'A caixa desta etiqueta não está na lista.';
  const caixa = l.caixa.codigo + ' ' + l.caixa.nome + ', caixa ' + af.codigoDaCaixa(l.caixa.numero) + ' de ' + l.caixa.ano;
  if (u.tipo === 'desmarcada') return 'Desmarcada: ' + caixa;
  if (u.tipo === 'repetida') return 'Já lida: ' + caixa;
  switch (l.tipo) {
    case 'de-outro-lugar': return 'Consta ' + ondeConsta(l.caixa, l.lugar) + ': ' + caixa;
    case 'consta-retirada': return 'Consta retirada, com ' + (l.com || 'alguém') + ': ' + caixa;
    case 'saiu': return 'Consta como ' + l.como + ': ' + caixa;
    default: return 'Conferida: ' + caixa;
  }
}

export function useConferencia({ lugar, caixas, fechar }: { lugar: af.Lugar | null; caixas: readonly af.Caixa[]; fechar: () => void }): VmDaConferencia | null {
  const local = lugar ? af.rotuloDoLugar(lugar) : '';
  const [guardado, setEstado] = useState(() => doZero(local));
  const estado = guardado.local === local ? guardado : doZero(local);
  if (estado !== guardado) setEstado(estado);
  const { lidos, terminada, ultima } = estado;
  const resultado = useMemo(() => (lugar ? af.conferirFileira(caixas, lugar, [...lidos]) : null), [caixas, lugar, lidos]);
  if (!lugar || !resultado) return null;

  const anotar = (id: string) => setEstado(e => ({ ...e, lidos: new Set(e.lidos).add(id), ultima: { tipo: e.lidos.has(id) ? 'repetida' : 'lida', id } }));
  return {
    lugar, resultado, lidos, terminada,
    temMarcas: lidos.size > 0,
    ultima: fraseDaUltima(caixas, lugar, ultima),
    ultimaSemCaixa: !!ultima && ultima.tipo !== 'recusada' && resultado.desconhecidas.includes(ultima.id),
    marcar(id) {
      if (!lidos.has(id)) { anotar(id); return; }
      setEstado(e => {
        const restantes = new Set(e.lidos);
        restantes.delete(id);
        return { ...e, lidos: restantes, ultima: { tipo: 'desmarcada', id } };
      });
    },
    ler(textoDoQr) {
      const e = lerEnderecoDoArquivo(textoDoQr);
      if (e?.tipo === 'caixa' && !e.envelope) { anotar(e.id); return true; }
      // o envelope pode estar fora da caixa: ele não prova que ela está ali
      const frase = !e ? 'Esse QR code não é do arquivo físico.' : e.tipo === 'lugar' ? 'Esse QR code é de uma fileira. Leia o da caixa.' : 'Esse QR code é de um envelope. Leia o da caixa.';
      setEstado(antes => ({ ...antes, ultima: { tipo: 'recusada', frase } }));
      return false;
    },
    terminar() { setEstado(e => ({ ...e, terminada: true })); },
    continuar() { setEstado(e => ({ ...e, terminada: false })); },
    fechar,
  };
}
