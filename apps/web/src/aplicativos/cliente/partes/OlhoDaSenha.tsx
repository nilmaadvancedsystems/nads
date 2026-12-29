// O olho do campo da senha (29/12/2026; o dono, depois da animação da senha: "gostei mto, faz uma animacao no icone agr"):
// com a senha escondida ele está fechado, com os cílios para baixo; mostrou, a pálpebra sobe com mola, o olho espia a senha e
// a pupila acompanha o que a pessoa escreve. O desenho é um só, que abre de 0 a 1, então dá para clicar no meio do caminho.
import { useEffect, useId, useRef } from 'react';
import { semMovimento } from './movimento';

/** o contorno: a pálpebra de baixo fica quase parada, a de cima desce até encostar nela */
const contorno = (a: number) => {
  const cima = 20 - 19 * a;
  const baixo = 20 + 3 * a;
  return 'M2.5 12Q12 ' + cima.toFixed(2) + ' 21.5 12Q12 ' + baixo.toFixed(2) + ' 2.5 12Z';
};
/** para onde a pupila olha: a ponta do que está escrito (a senha fica à esquerda do olho) */
const olhar = (letras: number) => -2.6 + Math.min(letras, 24) / 24 * 2.6;

export function OlhoDaSenha({ aberto, letras }: { aberto: boolean; /** quantas letras tem a senha */ letras: number }) {
  const recorte = useId();
  const svg = useRef<SVGSVGElement>(null);
  // onde o olho está agora (abertura e pupila) e a velocidade de cada um
  const estado = useRef({ a: aberto ? 1 : 0, va: 0, x: olhar(letras), vx: 0 });
  const inicio = useRef({ d: contorno(aberto ? 1 : 0), a: aberto ? 1 : 0, x: olhar(letras) });
  useEffect(() => {
    const raiz = svg.current;
    if (!raiz) return;
    const e = estado.current;
    const alvo = { a: aberto ? 1 : 0, x: olhar(letras) };
    const partes = { linhas: raiz.querySelectorAll('.olho-contorno'), pupila: raiz.querySelector('.olho-pupila'), cilios: raiz.querySelectorAll<SVGElement>('.olho-cilios') };
    const desenhar = () => {
      partes.linhas.forEach(l => { l.setAttribute('d', contorno(e.a)); });
      partes.pupila?.setAttribute('transform', 'translate(' + e.x.toFixed(2) + ' 0)');
      partes.cilios.forEach(c => { c.style.strokeDashoffset = String(Math.min(1, Math.max(0, e.a * 1.6))); });
    };
    if (semMovimento()) { Object.assign(e, { a: alvo.a, x: alvo.x, va: 0, vx: 0 }); desenhar(); return; }
    let quadro = 0;
    let antes = performance.now();
    const passo = (agora: number) => {
      // em passos curtos: a mola não explode se o navegador engasgar
      let falta = Math.min(.05, Math.max(0, (agora - antes) / 1000));
      antes = agora;
      while (falta > 0) {
        const dt = Math.min(.004, falta);
        falta -= dt;
        e.va += ((alvo.a - e.a) * 260 - e.va * (aberto ? 17 : 26)) * dt;
        e.a += e.va * dt;
        e.vx += ((alvo.x - e.x) * 190 - e.vx * 20) * dt;
        e.x += e.vx * dt;
      }
      const parou = Math.abs(alvo.a - e.a) + Math.abs(alvo.x - e.x) < .002 && Math.abs(e.va) + Math.abs(e.vx) < .02;
      if (parou) Object.assign(e, { a: alvo.a, x: alvo.x, va: 0, vx: 0 });
      desenhar();
      if (!parou) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(quadro); };
  }, [aberto, letras]);
  const { d, a, x } = inicio.current;
  return (
    <svg ref={svg} viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <clipPath id={recorte}><path className="olho-contorno" d={d} /></clipPath>
      <g clipPath={'url(#' + recorte + ')'}><g className="olho-pupila" transform={'translate(' + x + ' 0)'}><circle cx="12" cy="12" r="3.3" fill="currentColor" stroke="none" /><circle cx="13.1" cy="10.9" r="1" fill="#fff" stroke="none" /></g></g>
      <path className="olho-contorno" d={d} />
      <path className="olho-cilios" pathLength="1" strokeDasharray="1" style={{ strokeDashoffset: a }} d="M12 16.5v2.7" />
      <path className="olho-cilios" pathLength="1" strokeDasharray="1" style={{ strokeDashoffset: a }} d="M6.7 15.3l-1.3 2.3" />
      <path className="olho-cilios" pathLength="1" strokeDasharray="1" style={{ strokeDashoffset: a }} d="M17.3 15.3l1.3 2.3" />
    </svg>
  );
}
