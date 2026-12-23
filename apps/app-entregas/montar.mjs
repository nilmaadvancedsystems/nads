#!/usr/bin/env node
// Monta o app do Entregas para Android (01/12/2026): o site do app (VITE_APLICATIVO=app-entregas, ligado ao banco) vai para
// www/, o Capacitor copia para o projeto Android e o Gradle gera o APK em apps/app-entregas/saida/.
//
//   npm run app:entregas                 APK de teste (debug), para instalar direto no celular
//   npm run app:entregas -- --play       pacote da Play Store (.aab), assinado com a chave do android/assinatura.properties
//   npm run app:entregas -- --exemplos   APK de teste com os dados de exemplo (nada vai para o banco)
//
// Precisa do Java 21 e do Android SDK: JAVA_HOME e ANDROID_HOME, ou as pastas em ~/android-ferramentas (jdk-21*, sdk).
// O google-services.json (o app Android no Firebase do Entregas; sem ele, sem avisos) vem pelo firebase login do PC.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const aqui = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const web = path.resolve(aqui, '..', 'web');
const android = path.join(aqui, 'android');
const argumentos = process.argv.slice(2);
const play = argumentos.includes('--play');
const exemplos = argumentos.includes('--exemplos');
const ID_DO_APP_NO_FIREBASE = '1:1009094556836:android:5c188c7e2df6e13a64fa31';
const PROJETO = 'entregas-2e5e2';

const rodar = (cmd, cwd, env = {}) => execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

function ferramentas() {
  const pasta = path.join(os.homedir(), 'android-ferramentas');
  let java = process.env.JAVA_HOME || '';
  if (!java && fs.existsSync(pasta)) {
    const jdk = fs.readdirSync(pasta).find(n => /^jdk-21/.test(n));
    if (jdk) java = path.join(pasta, jdk);
  }
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (fs.existsSync(path.join(pasta, 'sdk')) ? path.join(pasta, 'sdk') : '');
  if (!java || !sdk) throw new Error('Falta o Java 21 ou o Android SDK (JAVA_HOME e ANDROID_HOME, ou a pasta ' + pasta + ').');
  return { java, sdk };
}

/** A versão do nads (0.1.95) e o código do Android (1095): sobe a cada publicação, como a Play Store pede. */
function versao() {
  const texto = fs.readFileSync(path.join(web, 'src', 'versao.ts'), 'utf8');
  const nome = /VERSAO_SISTEMA = '([^']+)'/.exec(texto)?.[1] || '0.0.1';
  const [a, b, c] = nome.split('.').map(n => parseInt(n, 10) || 0);
  return { nome, codigo: a * 1_000_000 + b * 1000 + c };
}

function configDoFirebase() {
  const destino = path.join(android, 'app', 'google-services.json');
  if (fs.existsSync(destino)) return;
  try {
    const json = execSync('firebase apps:sdkconfig ANDROID ' + ID_DO_APP_NO_FIREBASE + ' --project ' + PROJETO, { cwd: aqui, encoding: 'utf8' });
    const inicio = json.indexOf('{');
    fs.writeFileSync(destino, json.slice(inicio));
    console.log('google-services.json baixado do Firebase.');
  } catch {
    console.warn('AVISO: sem o google-services.json (firebase login?). O app sai sem os avisos do Android.');
  }
}

const { java, sdk } = ferramentas();
const v = versao();
console.log('App do Entregas ' + v.nome + ' (código ' + v.codigo + ')' + (exemplos ? ', com dados de exemplo' : '') + (play ? ', para a Play Store' : ', APK de teste'));

// 1. o site do app
rodar('npx vite build --mode ' + (exemplos ? 'exemplos' : 'banco') + ' --outDir ' + JSON.stringify(path.join(aqui, 'www')) + ' --emptyOutDir', web, { VITE_APLICATIVO: 'app-entregas' });
// 2. o projeto Android com o site novo
configDoFirebase();
rodar('npx cap sync android', aqui);
fs.writeFileSync(path.join(android, 'local.properties'), 'sdk.dir=' + sdk.replace(/\\/g, '/') + '\n');
// 3. o APK (ou o .aab da Play Store)
const gradle = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew';
const tarefa = play ? 'bundleRelease' : 'assembleDebug';
rodar(gradle + ' ' + tarefa + ' --no-daemon -PcodigoDaVersao=' + v.codigo + ' -PnomeDaVersao=' + v.nome, android, { JAVA_HOME: java, ANDROID_HOME: sdk });

const saida = path.join(aqui, 'saida');
fs.mkdirSync(saida, { recursive: true });
const origem = play
  ? path.join(android, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')
  : path.join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const final = path.join(saida, 'entregas-nilma-' + v.nome + (exemplos ? '-exemplos' : '') + (play ? '.aab' : '-teste.apk'));
fs.copyFileSync(origem, final);
console.log('Pronto: ' + final);
// o APK de teste ligado ao banco fica guardado na pasta principal do nads: a próxima publicação do site da equipe
// (npm run sites -- tarefas) o leva para /app/entregas-nilma.apk, e o app instalado oferece "Atualizar o app" (23/12/2026)
if (!play && !exemplos) {
  let principal = path.resolve(aqui, '..', '..');
  try {
    const comum = execSync('git rev-parse --path-format=absolute --git-common-dir', { cwd: aqui, encoding: 'utf8' }).trim();
    if (path.basename(comum) === '.git') principal = path.dirname(comum);
  } catch { /* fora do git: fica a pasta de cima */ }
  const guardado = path.join(principal, 'apps', 'web', 'dist-sites', '.app-entregas');
  fs.mkdirSync(guardado, { recursive: true });
  fs.copyFileSync(final, path.join(guardado, 'entregas-nilma.apk'));
  fs.writeFileSync(path.join(guardado, 'entregas-nilma.json'), JSON.stringify({ versao: v.nome, codigo: v.codigo, montadoEm: new Date().toISOString() }) + '\n');
  console.log('Guardado para a publicação: ' + guardado + '. Publique o site da equipe (npm run sites -- tarefas) para os celulares verem a atualização.');
}
