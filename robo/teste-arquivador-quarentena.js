// A limpeza da quarentena: node teste-arquivador-quarentena.js (numa pasta temporária)
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const Q = require('./arquivador-quarentena');
let n = 0; const igual = (nome, a, b) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('FALHOU ' + nome + '\n  veio    ' + JSON.stringify(a) + '\n  esperado ' + JSON.stringify(b)); process.exitCode = 1; } };
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const AGORA = new Date(2026, 11, 31, 23, 0);
(async () => {
  const sb = fs.mkdtempSync(path.join(os.tmpdir(), 'teste-quarentena-'));
  try {
    const montar = nome => {
      const drive = path.join(sb, nome, 'drive'), controle = path.join(sb, nome, 'controle'), q = path.join(controle, 'QUARENTENA');
      const por = (dia, rel, txt, destino, noDrive, relNoRegistro) => {
        const f = path.join(q, dia, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt);
        if (destino !== undefined) fs.appendFileSync(path.join(q, dia, '_quarentena.jsonl'), JSON.stringify({ hash_original: sha(txt), arquivo_original_caminho: relNoRegistro || rel, destino_final: destino && path.join(drive, destino) + (noDrive === 'lote' ? ' (neste lote)' : '') }) + '\n');
        if (noDrive) { const d = path.join(drive, destino); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, noDrive === 'lote' || noDrive === true ? txt : noDrive); }
      };
      fs.mkdirSync(path.join(drive, '2026', '1 - A'), { recursive: true }); fs.mkdirSync(path.join(controle, 'continuo'), { recursive: true });
      const resta = dia => { const l = []; const a = d => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) e.isDirectory() ? a(path.join(d, e.name)) : l.push(path.relative(path.join(q, dia), path.join(d, e.name)).replace(/\\/g, '/')); }; a(path.join(q, dia)); return l.filter(x => !/^_/.test(x)).sort(); };
      return { drive, controle, q, por, resta, raiz: path.join(drive, '2026') };
    };
    const encher = x => {
      x.por('01-11-2026', 'p/bom.xml', 'um', '2026/1 - A/bom.xml', true);
      x.por('01-11-2026', 'p/lote.xml', 'dois', '2025/1 - A/lote.xml', 'lote');
      x.por('01-11-2026', 'sumiu.xml', 'tres', '2026/1 - A/sumiu.xml');
      x.por('01-11-2026', 'mudou.xml', 'quatro', '2026/1 - A/mudou.xml', 'outro tamanho');
      x.por('01-11-2026', 'certificado.pfx', 'cinco', null);
      x.por('01-11-2026', 'semregistro.pdf', 'seis');
      x.por('01-11-2026', 'passagem.pdf', 'sete', 'Claudio Secretario/NÃO IDENTIFICADOS/passagem.pdf', true);
      // o mesmo nome duas vezes no dia: quem é, pelo conteúdo
      x.por('01-11-2026', 'rep.xml', 'oito', '2026/1 - A/rep1.xml', true);
      x.por('01-11-2026', 'rep (2).xml', 'nove!', '2026/1 - A/rep2.xml', undefined, 'rep.xml');
      x.por('05-12-2026', 'novo.xml', 'dez', '2026/1 - A/novo.xml', true);
      x.por('fgts-guia-trocada-2026-10-23', 'g.pdf', 'onze', '2026/1 - A/g.pdf', true);
    };
    const FICAM = ['certificado.pfx', 'mudou.xml', 'passagem.pdf', 'rep (2).xml', 'semregistro.pdf', 'sumiu.xml'];
    { const x = montar('conta'); encher(x); const antes = x.resta('01-11-2026');
      const r = await Q.limparQuarentena({ quarentena: x.q, raiz: x.raiz, agora: +AGORA });
      igual('só contar: diz o que sairia', [r.apagados, r.ficaram, r.dias, r.acabou], [3, 6, 1, true]);
      igual('só contar: não apaga nada', x.resta('01-11-2026'), antes); }
    { const x = montar('apaga'); encher(x); const ativ = []; const c = Q.criar({ controle: x.controle, raiz: x.raiz, log() {}, atividade: (a, b) => ativ.push(a + ' | ' + b) });
      igual('de dia não limpa', [await c.olhar(new Date(2026, 11, 31, 14)), x.resta('01-11-2026').length], [null, 9]);
      const r = await c.olhar(AGORA);
      igual('sai só o que está no Drive com o mesmo tamanho', x.resta('01-11-2026'), FICAM);
      igual('os motivos de cada um que ficou', Object.entries(r.motivos).sort(), [['não está mais nesse lugar do Drive', 2], ['o destino não é a pasta de um ano', 1], ['o do Drive tem outro tamanho', 1], ['sem destino no registro', 2]]);
      igual('a de menos de 30 dias e a das correções ficam', [x.resta('05-12-2026'), x.resta('fgts-guia-trocada-2026-10-23')], [['novo.xml'], ['g.pdf']]);
      igual('nada do Drive é tocado', ['bom.xml', 'rep1.xml'].every(f => fs.existsSync(path.join(x.raiz, '1 - A', f))), true);
      igual('o que saiu fica escrito', fs.readFileSync(path.join(x.q, '01-11-2026', '_apagados.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l).arquivo.replace(/\\/g, '/')).sort(), ['p/bom.xml', 'p/lote.xml', 'rep.xml']);
      igual('a pasta vazia de dentro sai', fs.existsSync(path.join(x.q, '01-11-2026', 'p')), false);
      igual('avisa uma vez', ativ.length, 1);
      igual('uma vez por noite', await c.olhar(new Date(2027, 0, 1, 3)), null);
      const de = await c.olhar(new Date(2027, 0, 1, 23)); igual('o dia conferido não é olhado de novo', [de.apagados, de.ficaram], [0, 0]);
      const dep = await c.olhar(new Date(2027, 0, 5, 23)); igual('passou dos 30 dias: sai', [dep.apagados, x.resta('05-12-2026')], [1, []]); }
    { const x = montar('semdrive'); encher(x); fs.rmSync(x.drive, { recursive: true }); const estado = {};
      const r = await Q.limparQuarentena({ quarentena: x.q, raiz: x.raiz, agora: +AGORA, apagar: true, estado });
      igual('sem o Drive no ar não faz nada, e o dia volta', [r.apagados, r.acabou, estado, x.resta('01-11-2026').length], [0, false, {}, 9]); }
    { const x = montar('prazo'); encher(x); const estado = {}; let k = 0;
      const o = { quarentena: x.q, raiz: x.raiz, agora: +AGORA, apagar: true, estado, juntos: 1 };
      const r = await Q.limparQuarentena({ ...o, parar: () => ++k > 3 }); igual('mandaram parar no meio: o dia não fica como feito', [r.acabou, estado], [false, {}]);
      await Q.limparQuarentena(o); igual('continua de onde parou', x.resta('01-11-2026'), FICAM); }
    { // arquivado em outubro e mudado para a pasta do mês em novembro
      const x = montar('mes'), F = '1 - A/FISCAL/SIMPLES NACIONAL/', noDrive = (d, t) => { const p = path.join(x.raiz, F, d); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
      const reg = (rel, t, d) => x.por('01-11-2026', rel, t, '2026/' + F + d);
      reg('a.xml', 'aaa', '12. XML/NF-e/09-2026_NF-e_10.xml'); noDrive('12. XML/NF-e/09/09-2026_NF-e_10.xml', 'aaa');
      reg('b.xml', 'bbb', '12. XML/CT-e/EVENTOS/18-08-2026 - AUTORIZADO CT-e 2.xml'); noDrive('12. XML/CT-e/EVENTOS/08/18-08-2026 - AUTORIZADO CT-e 2.xml', 'bbb');
      reg('c.pdf', 'ccc', '03. DOCUMENTOS FISCAIS/EMITIDOS/RELATÓRIO MENSAL/2026/07-2026 - RELATORIO.pdf'); noDrive('03. DOCUMENTOS FISCAIS/07/EMITIDOS/RELATÓRIO MENSAL/07-2026 - RELATORIO.pdf', 'ccc');
      reg('d.xml', 'ddd', '12. XML/NF-e/09-2026_NF-e_11.xml'); noDrive('12. XML/NF-e/09/09-2026_NF-e_11.xml', 'dddd');
      reg('e.xml', 'eee', '12. XML/NF-e/09-2026_NF-e_12.xml'); noDrive('12. XML/NF-e/09/09-2026_NF-e_12.xml', 'eee'); noDrive('12. XML/NF-e/09/09-2026_NF-e_12 (1).xml', 'fff');
      reg('f.xml', 'fff', '12. XML/NF-e/09-2026_NF-e_13.xml');
      await Q.limparQuarentena({ quarentena: x.q, raiz: x.raiz, agora: +AGORA, apagar: true });
      igual('acha na pasta do mês; outro tamanho, dois com o nome e o que sumiu ficam', x.resta('01-11-2026'), ['d.xml', 'e.xml', 'f.xml']); }
  } finally { fs.rmSync(sb, { recursive: true, force: true }); }
  if (!process.exitCode) console.log('ok: ' + n + ' testes');
})();
