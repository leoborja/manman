// O agendamento (srsApply) não pode crescer quando a carta é respondida antes da data.
// Roda com:  node tools/test_srs.js
//
// Até 01/12/2026 cada "Acertei" multiplicava o intervalo pelo ease, vencida ou não. O
// Curso, a lição de capítulo e o filtro ❌ põem na fila cartas que ainda não venceram, e
// dez rodadas no mesmo dia levavam a carta pra centenas de anos (o 对不对 do Henrique
// estava em 1.195.125 dias). Este teste reproduz isso e confere a trava.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'dados.js'), 'utf8');
const ini = src.indexOf('// ── SRS');
const fim = src.indexOf('function diaLabel');
let hoje = 0;
const ctx = new Function('todayStr', 'save', 'uk', 'K', 'EASE_START', 'EASE_MIN', 'EASE_MAX', 'srs',
  src.slice(ini, fim) + '\nreturn { srsApply, srsPreview };');
function dia(n) { const d = new Date(2026, 11, 1); d.setDate(d.getDate() + hoje + (n || 0));
  return d.toISOString().slice(0, 10); }
const srs = {};
const { srsApply, srsPreview } = ctx(dia, () => {}, k => k, { srs: 's' }, 2.5, 1.3, 2.5, srs);

let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + msg); if (!cond) falhas++; };

// 1. a carta nova sobe a escada normal no dia em que vence
srsApply('a', 'good'); ok(srs.a.ivl === 1, 'nova + Acertei = 1 dia');
// 2. dez acertos no mesmo dia (o Curso rodando o capítulo de novo) não mexem
for (let i = 0; i < 10; i++) srsApply('a', 'good');
ok(srs.a.ivl === 1 && srs.a.reps === 1, '10 acertos adiantados: continua 1 dia (ivl=' + srs.a.ivl + ')');
srsApply('a', 'hard'); ok(srs.a.ivl === 1, 'Difícil adiantado também não mexe');
ok(srsPreview(srs.a, 'good') === 'prática', 'o botão avisa que é prática');
// 3. no dia em que vence, volta a contar
hoje = 1; srsApply('a', 'good'); ok(srs.a.ivl === 3, 'venceu + Acertei = 3 dias');
hoje = 4; srsApply('a', 'good'); ok(srs.a.ivl === 8, 'venceu de novo = 8 dias');
// 4. "Errei" adiantado continua derrubando — esquecer é informação
srsApply('a', 'again'); ok(srs.a.ivl === 0 && srs.a.reps === 0, 'Errei adiantado zera');
// 5. atrasada (due no passado) conta normal
srs.b = { reps: 3, ivl: 10, ease: 2.5, due: dia(-5) }; srsApply('b', 'good');
ok(srs.b.ivl === 25, 'atrasada + Acertei = 25 dias');

console.log(falhas ? '\n' + falhas + ' falha(s)' : '\ntudo certo');
process.exit(falhas ? 1 : 0);
