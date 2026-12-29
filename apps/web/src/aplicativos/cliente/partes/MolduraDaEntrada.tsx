// A moldura das telas de entrar e de criar a senha (23/12/2026; o dono: "voce podia melhorar essa ui aqui de login nao?").
// A continuação do site da Nilma: o vinho, a letra, o botão e as formas redondas dele. O desenho é o "meio a meio", que ele
// escolheu entre sete (24/12/2026: "trabalha mais nessa aqui"; antes vieram o leque do site ao lado do formulário, "acho q
// vc chapou o coco nessa ui ai", as folhas inclinadas atrás de um cartão, "da pra deixar mais bonito", e o cartão branco no
// vinho, "Gostei mais preciso que melhore a logo, troca pelo N"). De um lado o vinho: o N, o título, o apoio e o caminho
// de volta. Do outro, a folha branca: o que se preenche e, no pé dela, o recado do cadeado. As formas são só o disco e a
// pétala, tom sobre tom. Já voltaram atrás: duas folhas coloridas atrás da branca e o texto espalhado pelos cantos
// ("ficou estranho"), e o formulário solto no branco ("Melhora a questao do layout principalmente da parte branca"; entre
// o título do passo dentro da folha e o título no vinho, ele ficou com o título no vinho). Na tela estreita, o vinho em
// cima e a folha subindo por baixo. O visual é sempre este: não segue o claro/escuro da Área.
import { Icone, MarcaN } from '@nads/ui';
import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { semNatal } from '../dados/aparencia';
import { LogoDaEmpresa } from './LogoDaEmpresa';
import type { FaseDaSenha } from './movimento';
import { assentarOCampo, mexerASenha } from './senhaQueSeMexe';
import '../telas/entrar.css';

export function MolduraDaEntrada({ titulo, destaque, apoio, children, pe, voltar }: {
  titulo: string; /** o fim do título, em rosa */ destaque: string; apoio?: ReactNode; children: ReactNode;
  /** no pé da folha branca: o recado do cadeado */ pe?: ReactNode; /** embaixo do título, no vinho: o caminho de volta ao site (só a entrada que vem do site tem) */ voltar?: ReactNode;
}) {
  useLayoutEffect(semNatal, []);
  return (
    <div className="porta">
      {/* o fundo, na ordem em que se empilha: o disco, a pétala e, por cima, a folha branca */}
      <div className="porta-fundo" aria-hidden="true"><i className="porta-disco" /><i className="porta-petala" /><i className="porta-folha" /></div>
      <div className="porta-palco">
        <header className="porta-cabeca">
          <div className="porta-marca" role="img" aria-label="Nilma Contabilidade"><MarcaN /></div>
          <h1>{titulo} <span>{destaque}</span></h1>
          {apoio && <p className="porta-apoio">{apoio}</p>}
        </header>
        <main className="porta-cartao">{children}</main>
        {pe && <div className="porta-recado">{pe}</div>}
        {voltar && <footer className="porta-pe">{voltar}</footer>}
      </div>
    </div>
  );
}

/** quantas caixinhas a senha vira: uma por letra, sem ficar solta demais nem apertada */
const caixinhas = (letras: number) => Math.min(8, Math.max(6, letras));

/** O campo da senha com o olho para ver o que digitou (cada tela guarda se está vendo). O rótulo aponta só para o campo:
 *  com o olho dentro do <label>, o leitor de tela lia "Senha Mostrar a senha".
 *  Entrando (29/12/2026; o dono, com o vídeo da senha que vira código: "Quero na entrada"): as bolinhas se espalham e viram
 *  caixinhas; com a senha aceita, ficam verdes e se juntam no sinal de certo. */
export function CampoDaSenha({ rotulo, valor, mudar, vendo, mudarVendo, nova, fase = 'parada', erro = '' }: {
  rotulo: string; valor: string; mudar: (v: string) => void; vendo: boolean; mudarVendo: (v: boolean) => void; /** a senha que a pessoa está criando */ nova?: boolean; fase?: FaseDaSenha; /** o que não deu certo, escrito embaixo do campo */ erro?: string;
}) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const raiz = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { if (raiz.current) mexerASenha(raiz.current, fase); }, [fase]);
  // não entrou: o cursor volta para o fim da senha (no celular não, para o teclado não subir sozinho). Nunca selecionada: a
  // marca por cima das bolinhas ficava feia na volta e no meio do movimento (29/12/2026)
  const errou = useRef(false);
  useEffect(() => {
    if (fase === 'parada' && errou.current && window.matchMedia?.('(hover: hover)').matches) campo.current?.focus();
    const fim = campo.current?.value.length ?? 0;
    if (fase !== 'parada' || errou.current) campo.current?.setSelectionRange(fim, fim);
    if (fase === 'parada' && errou.current && raiz.current) assentarOCampo(raiz.current);
    errou.current = fase === 'errou';
  }, [fase]);
  return (
    <div className={'porta-campo' + (erro ? ' com-erro' : '')}>
      <label htmlFor={id}>{rotulo}</label>
      <span ref={raiz} className={'porta-senha ' + fase}>
        <input ref={campo} id={id} aria-invalid={erro ? true : undefined} aria-describedby={erro ? id + 'e' : undefined} type={vendo ? 'text' : 'password'} autoComplete={nova ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false} readOnly={fase !== 'parada'} value={valor} onChange={e => mudar(e.target.value)} />
        <button type="button" aria-label="Mostrar a senha" aria-pressed={vendo} onClick={() => mudarVendo(!vendo)}><Icone nome="olho" width={20} height={20} /></button>
        {fase !== 'parada' && (
          <span className="porta-pontos" aria-hidden="true" style={{ '--n': caixinhas(valor.length) } as CSSProperties}>
            <s />
            {Array.from({ length: caixinhas(valor.length) }, (_, i) => (
              <i key={i}><b /><u />{i === caixinhas(valor.length) - 1 && Array.from({ length: Math.min(24, valor.length) - i - 1 }, (_, k) => <u key={k} />)}</i>
            ))}
            <svg viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="11" /><path pathLength="1" d="m7 12.4 3.4 3.4 6.8-7.4" /></svg>
          </span>
        )}
      </span>
      {erro && <p id={id + 'e'} className="porta-campo-erro" role="alert">{erro}</p>}
    </div>
  );
}

/** A lista de empresas para abrir com um toque (a escolha depois de entrar, a senha criada, o link que não vale mais). */
export function EmpresasDaEntrada({ empresas, abrir }: { empresas: readonly { token: string; nome: string; documento?: string; logo?: string }[]; abrir: (token: string) => void }) {
  return (
    <div className="porta-empresas">
      {empresas.map(e => (
        <button key={e.token} type="button" onClick={() => abrir(e.token)}>
          <i>{e.logo ? <LogoDaEmpresa src={e.logo} alt="" /> : <Icone nome="predio" width={20} height={20} />}</i>
          <span><b>{e.nome}</b>{e.documento && <small>{e.documento}</small>}</span>
          <Icone nome="chevronRight" width={18} height={18} />
        </button>
      ))}
    </div>
  );
}

/** O recado do pé da folha, com o cadeado (a senha é da pessoa; a Nilma nunca pede). */
export function NotaDaEntrada({ children }: { children: ReactNode }) {
  return <p className="porta-nota"><Icone nome="lock" width={18} height={18} /><span>{children}</span></p>;
}
