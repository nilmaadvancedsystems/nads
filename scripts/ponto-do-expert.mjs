// Tira o histórico do Expert Ponto para o nads (Ponto › Importar do relógio). Só lê.
//   node scripts/ponto-do-expert.mjs "C:/Expert Ponto/expert_db.db" saida.json
// Vão só as tabelas do ponto: os usuários, a licença, os relógios e o log do programa ficam de fora.
// O arquivo de saída tem dados da equipe: não vai para o git, e se apaga depois de importar.
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const TABELAS = ['empresas', 'definicoes', 'horarios', 'escalas', 'justificativas', 'feriados', 'setores', 'cargos', 'funcionarios', 'demitidos', 'ferias', 'abono_periodo', 'escala_periodo', 'definicao_periodo',
  'ultimaimportacao', 'marcacoes', 'marcacoes_alteradas', 'horas_abonadas', 'desconsiderar_extra', 'horarios_ocasionais', 'extra_dif', 'inclusoes', 'banco_horas'];

const [, , origem, saida] = process.argv;
if (!origem || !saida) { console.error('Uso: node scripts/ponto-do-expert.mjs <expert_db.db> <saida.json>'); process.exit(1); }

// lê de uma cópia: o programa pode estar aberto
const pasta = mkdtempSync(join(tmpdir(), 'ponto-'));
try {
  const copia = join(pasta, 'copia.db');
  copyFileSync(origem, copia);
  const db = new DatabaseSync(copia, { readOnly: true });
  const existem = new Set(db.prepare("select name from sqlite_master where type = 'table'").all().map(t => t.name));
  const tabelas = Object.fromEntries(TABELAS.filter(t => existem.has(t)).map(t => [t, db.prepare(`select * from "${t}"`).all()]));
  db.close();
  writeFileSync(saida, JSON.stringify({ origem: 'expert-ponto', tabelas }));
  for (const [t, l] of Object.entries(tabelas)) console.log(t.padEnd(22), l.length);
} finally { rmSync(pasta, { recursive: true, force: true }); }
