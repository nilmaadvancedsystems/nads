// O tempo do envio na tela (29/12/2026; o dono, depois da senha: "gostei mto desse estilo de animacao"; "Pode começar"): a folha
// chega, espera em cima da pasta enquanto o arquivo vai, entra quando ele foi de verdade, e a pasta fecha com o sinal de
// certo. O envio não espera a animação: é ela que espera por ele. O desenho está no PastaDoEnvio.tsx.
import { useRef, useState } from 'react';
import { semMovimento } from './movimento';

/** onde o arquivo foi solto, a partir do meio da caixa */
export interface PontoSolto { x: number; y: number }
export interface CenaDoEnvio { fase: 'chegando' | 'indo' | 'guardou' | 'falhou' | 'saindo'; nomes: string[]; /** quantos já entraram na pasta */ dentro: number; de: PontoSolto }

const CHEGADA_MS = 620;
const ENTRADA_MS = 560;
/** com muitos arquivos, um entra atrás do outro */
const ENTRE_MS = 260;
const CERTO_MS = 1500;
const FALHA_MS = 900;
const SAIDA_MS = 460;
const esperar = (ms: number) => new Promise<void>(pronto => setTimeout(pronto, Math.max(0, ms)));

export function usePastaDoEnvio() {
  const [cena, setCena] = useState<CenaDoEnvio | null>(null);
  // quando a pasta fica livre para o próximo passo
  const livre = useRef(0);
  const ate = () => esperar(livre.current - Date.now());
  const por = (parte: Partial<CenaDoEnvio>) => setCena(c => c && { ...c, ...parte });
  const sair = async () => { por({ fase: 'saindo' }); await esperar(SAIDA_MS); setCena(null); };
  return {
    cena,
    /** as folhas aparecem onde foram soltas */
    async chegar(nomes: string[], de: PontoSolto = { x: 0, y: 0 }) {
      if (semMovimento() || !nomes.length) return;
      livre.current = Date.now() + CHEGADA_MS;
      setCena({ fase: 'chegando', nomes, dentro: 0, de });
      // um instante parada onde foi solta, para o caminho até a pasta existir
      await esperar(40);
      por({ fase: 'indo' });
    },
    /** o arquivo foi: a folha dele entra na pasta */
    async entrar() {
      if (semMovimento()) return;
      await ate();
      setCena(c => c && { ...c, dentro: c.dentro + 1 });
      livre.current = Date.now() + ENTRE_MS;
    },
    /** foram todos: a pasta fecha com o sinal de certo */
    async guardar() {
      if (semMovimento()) return;
      await esperar(livre.current - Date.now() + ENTRADA_MS - ENTRE_MS);
      por({ fase: 'guardou' });
      await esperar(CERTO_MS);
      await sair();
    },
    /** não foi: a folha que faltou balança e volta */
    async falhar() {
      if (semMovimento()) return;
      await ate();
      por({ fase: 'falhou' });
      await esperar(FALHA_MS);
      await sair();
    },
  };
}
