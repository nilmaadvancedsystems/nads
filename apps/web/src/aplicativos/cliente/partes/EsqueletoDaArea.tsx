// O esqueleto de carregamento da Área do Cliente: o título e os quadros do Início (28/12/2026), com as linhas do Esqueleto do
// nads e o brilho passando.
import { MarcaN } from '@nads/ui';
import { useEffect, useState } from 'react';

const Linha = ({ w, grande }: { w: string; grande?: boolean }) => <span className={'esqueleto-linha' + (grande ? ' grande' : '')} style={{ width: w }} />;

/** Antes de saber se o link pede senha: o fundo liso e, se a resposta demorar, o N no meio. Nada da empresa aparece aqui. */
export function ConferindoOLink() {
  const [demorou, setDemorou] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDemorou(true), 700); return () => clearTimeout(t); }, []);
  return <div className="cli-app cli-raiz cli-conferindo" role="status" aria-label="Carregando">{demorou && <MarcaN />}</div>;
}

export function EsqueletoDaArea() {
  const Quadro = ({ linhas }: { linhas: string[] }) => <div className="card">{linhas.map((w, i) => <Linha key={i} w={w} grande={i === 1} />)}</div>;
  return (
    <div className="cli-esqueleto" role="status" aria-label="Carregando a sua área">
      <div className="cli-esq-titulo"><Linha w="180px" grande /></div>
      <div className="cli-esq-duas"><Quadro linhas={['40%', '55%', '100%', '100%', '100%']} /><Quadro linhas={['45%', '65%', '50%', '60%', '40%']} /></div>
      <div className="cli-esq-duas"><Quadro linhas={['35%', '60%', '45%']} /><Quadro linhas={['35%', '60%', '45%']} /></div>
      <p className="cli-esq-texto">Abrindo a sua área…</p>
    </div>
  );
}
