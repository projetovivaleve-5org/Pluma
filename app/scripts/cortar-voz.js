/**
 * Corta um áudio com as falas do panda (gerado no site do ElevenLabs, uma voz por arquivo) nas
 * 4 falas que o app usa: assets/voz/<voz>/{inspire,segure,expire,muito-bem}.mp3
 * Precisa do ffmpeg instalado (brew install ffmpeg).
 *
 * 1) Ver os trechos de fala do arquivo (separados pelos silêncios):
 *      node scripts/cortar-voz.js ~/Downloads/voz.mp3
 * 2) Ouvir os trechos e dizer qual é qual, na ordem inspire,segure,expire,muito-bem:
 *      node scripts/cortar-voz.js ~/Downloads/voz.mp3 davi 1+2,5,3+4,6
 *    (ex.: trecho 1 = "Inspire" + 2 = som de inspirar, 5 = "Segure", 3 = "Expire" + 4 = som de expirar,
 *     6 = "Muito bem"; o "+" junta trechos numa fala só, com uma pausa curta entre eles)
 * Depois, registrar a voz em VOZES_PANDA (src/entities/catalogo.ts) e em src/controllers/vozPanda.ts.
 */
/* global __dirname -- script Node, roda fora do app */
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const SAIDA = path.join(__dirname, '..', 'assets', 'voz');
const FALAS = ['inspire', 'segure', 'expire', 'muito-bem'];
const FOLGA = 0.1; // segundos de silêncio mantidos antes e depois de cada fala
const PAUSA = 0.15; // segundos entre trechos juntados com "+" (ex.: palavra e som de respiração)

function duracao(arquivo) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arquivo]);
  return Number(String(out).trim());
}

/** Trechos com fala: o que sobra entre os silêncios (>= 0,3 s abaixo de -40 dB). */
function trechos(arquivo) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', arquivo, '-af', 'silencedetect=noise=-40dB:d=0.3', '-f', 'null', '-']);
  const log = String(r.stderr || '');
  const total = duracao(arquivo);
  const inicios = [...log.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const fins = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const lista = [];
  let comeco = 0;
  inicios.forEach((ini, i) => {
    if (ini > comeco) lista.push([comeco, ini]);
    comeco = fins[i] ?? total;
  });
  if (comeco < total - 0.05) lista.push([comeco, total]);
  return lista.filter(([a, b]) => b - a > 0.15);
}

function main() {
  const [arquivo, voz, ordem] = process.argv.slice(2);
  if (!arquivo || !fs.existsSync(arquivo)) {
    console.error('Uso: node scripts/cortar-voz.js <arquivo.mp3> [voz] [inspire,segure,expire,muito-bem] (ex.: 1+2,5,3+4,6)');
    process.exit(1);
  }
  const lista = trechos(arquivo);
  lista.forEach(([a, b], i) => console.log(`trecho ${i + 1}: ${a.toFixed(2)}s – ${b.toFixed(2)}s (${(b - a).toFixed(2)}s)`));
  if (!voz || !ordem) {
    console.log('\nOuça os trechos e rode de novo com: <voz> <inspire,segure,expire,muito-bem> (números dos trechos).');
    return;
  }
  if (!/^[a-z0-9-]+$/.test(voz)) {
    console.error('Nome da voz: só letras minúsculas, números e hífen (ex.: davi).');
    process.exit(1);
  }
  // cada fala é um trecho ou vários juntos com "+" (ex.: 1+2 = palavra "Inspire" + som de inspirar)
  const grupos = ordem.split(',').map((g) => g.split('+').map(Number));
  if (grupos.length !== 4 || grupos.flat().some((n) => !lista[n - 1])) {
    console.error(`Informe 4 falas (trechos de 1 a ${lista.length}, juntos com +), na ordem ${FALAS.join(',')}.`);
    process.exit(1);
  }
  const total = duracao(arquivo);
  const pasta = path.join(SAIDA, voz);
  fs.mkdirSync(pasta, { recursive: true });
  grupos.forEach((nums, i) => {
    const destino = path.join(pasta, `${FALAS[i]}.mp3`);
    // corta ANTES de ler (-ss/-t antes do -i): assim cada trecho começa em 0 e o fade-out cai no fim dele.
    // (com -ss depois do -i o filtro via o tempo do arquivo original e o fade zerava o trecho inteiro)
    const entradas = [];
    const filtros = [];
    const juntar = [];
    nums.forEach((n, k) => {
      const [a, b] = lista[n - 1];
      const ini = Math.max(0, a - FOLGA);
      const dur = Math.min(total, b + FOLGA) - ini;
      entradas.push('-ss', String(ini), '-t', String(dur), '-i', arquivo);
      filtros.push(
        `[${k}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=44100:channel_layouts=mono,` +
          `afade=t=in:d=0.02,afade=t=out:st=${(dur - 0.05).toFixed(3)}:d=0.05[t${k}]`,
      );
      if (k > 0) juntar.push(`[pausa${k}]`);
      juntar.push(`[t${k}]`);
    });
    // pausa curta entre os trechos juntados
    for (let k = 1; k < nums.length; k++) {
      entradas.push('-f', 'lavfi', '-t', String(PAUSA), '-i', 'anullsrc=r=44100:cl=mono');
      filtros.push(`[${nums.length + k - 1}:a]anull[pausa${k}]`);
    }
    filtros.push(`${juntar.join('')}concat=n=${juntar.length}:v=0:a=1[saida]`);
    execFileSync('ffmpeg', [
      '-loglevel', 'error', '-y', ...entradas,
      '-filter_complex', filtros.join(';'), '-map', '[saida]',
      '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '128k', destino,
    ]);
    console.log(`ok  assets/voz/${voz}/${FALAS[i]}.mp3  <- trecho ${nums.join(' + ')} (${duracao(destino).toFixed(2)}s)`);
  });
}

main();
