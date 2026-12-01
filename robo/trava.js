// A trava de "um só" guarda o número do processo. Quando o PC reinicia, o Windows dá esse número para outro programa
// (01/12/2026: a trava do Alterdata no PC VITOR apontava para o Copilot e o robô não ligava mais). Por isso a trava
// só vale se o processo ainda existe E é um node.
'use strict';
const { execFileSync } = require('child_process');

function roboVivo(pid) {
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return false; }
  if (process.platform !== 'win32') return true;
  try {
    const linha = execFileSync('tasklist', ['/FI', 'PID eq ' + pid, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    return /^"node(\.exe)?"/i.test(linha.trim());
  } catch (e) { return true; } // sem o tasklist: na dúvida, a trava vale
}

module.exports = { roboVivo };
