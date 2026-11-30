/* Mànmàn — 🎓 Os simulados do HSK: uma prova inteira no formato da oficial (ouvir e ler,
   partes de 5 questões, alternativas de 3 ou um banco de 6), com questões escritas pela
   gente com as palavras do nível. O mesmo do app iOS (SimuladoView.swift), que é onde
   eles nascem: o seed/simulados.json, as faixas de audio/simulados/ e o nome das fotos
   (seed/simulados_fotos.json) vêm de lá pelo tools/traz_do_ios.sh.

   A prova MEDE, como a 📝 do capítulo: não mexe na revisão. A nota vai pro mesmo lugar
   — a linha "prova:hsk1-01" do `progress`, por registraProva (js/prova.js) —, então a
   tentativa feita no iPhone aparece aqui e a daqui aparece lá.

   O texto vem como "我/wǒ 在/zài 喝/hē 茶/chá 。": palavra e pinyin separados por barra,
   palavras por espaço. É assim que a prova escreve — o pinyin em cima de cada palavra —,
   e a tela precisa saber onde uma palavra acaba pra pôr o pinyin no lugar.

   Na de ouvir o áudio toca duas vezes, sozinho, e não volta; na de ler há relógio (20
   minutos no HSK 1, 25 no 2) e dá pra voltar, como na folha de papel. A 🛟 ajuda (botão
   do canto, guardada no aparelho) põe o áudio mais devagar, mostra o que ele diz e o
   nome das fotos, e deixa ouvir de novo. Desligada, é a prova como ela é. */
'use strict';

let SIMULADOS = [];          // seed/simulados.json
let FOTOS_SIM = {};          // emoji (sem o FE0F) → "茶/chá"
async function loadSimulados() {
  try { SIMULADOS = await (await fetch('./seed/simulados.json')).json(); } catch (e) { SIMULADOS = []; }
  try { FOTOS_SIM = await (await fetch('./seed/simulados_fotos.json')).json(); } catch (e) { FOTOS_SIM = {}; }
  // a versão curta dos lembretes do iPhone não tem tela aqui
  SIMULADOS = SIMULADOS.filter(s => /^hsk\d+-/.test(s.id));
}
const nomeDaFoto = e => FOTOS_SIM[e.replace(/️/g, '')] || null;
const simNome = s => 'HSK ' + s.nivel + ' · ' + s.titulo;
const simMinutosDeLer = s => s.nivel === 1 ? 20 : 25;
const SIM_SECAO = { ouvir: 'Ouvir', ler: 'Ler' };
const SIM_VELOCIDADES = [0.5, 0.75, 1, 1.25];
const K_SIM_VEL = 'manman.simulado.velocidade', K_SIM_AJUDA = 'manman.simulado.ajuda';

// As questões na ordem da prova, com o número e as opções já resolvidas (do item ou do
// banco da parte).
function simQuestoes(s) {
  const out = [];
  s.partes.forEach(p => p.itens.forEach((it, i) => out.push({
    n: out.length + 1, secao: p.secao, tipo: p.tipo, instrucao: p.instrucao, item: it,
    opcoes: it.opcoes || p.banco || [], certa: it.certa, abreParte: i === 0
  })));
  return out;
}
const simTotal = (s, sec) => simQuestoes(s).filter(q => q.secao === sec).length;
const simFaixa = (s, q) => './audio/simulados/sim-' + s.id + '-q' + String(q.n).padStart(2, '0') + '.mp3';

// ── o texto com o pinyin em cima ────────────────────────────
const SIM_PONT = new Set('，。？！：；、“”…'.split(''));
function textoComPinyin(texto, cls, lacuna) {
  return '<span class="sp-tx ' + (cls || '') + '" lang="zh-Hans">' + texto.split(' ').map(t => {
    if (t === '___') {
      return lacuna ? '<span class="sp-lac cheia">' + textoComPinyin(lacuna, '') + '</span>'
        : '<span class="sp-w"><small>&nbsp;</small><b class="sp-vazia">（　　）</b></span>';
    }
    const [zh, py] = t.split('/');
    return '<span class="sp-w' + (SIM_PONT.has(zh) ? ' pont' : '') + '"><small>' + (py ? esc(py) : '&nbsp;') + '</small><b>' + esc(zh) + '</b></span>';
  }).join('') + '</span>';
}
const soHanzi = t => t.split(' ').map(x => x.split('/')[0]).join('');

// ── estado ──────────────────────────────────────────────────
let simAberto = null;        // o simulado na tela, ou null (a lista)
let simFase = 'inicio';      // inicio | prova | intervalo | fim
let simIdx = 0, simRespostas = {}, simPrazo = null, simResultado = null, simRelogio = null;
// O tocador: a faixa da questão duas vezes, com uma pausa no meio, como a prova
const simAudio = { el: null, chave: null, vez: 0, tocando: false, espera: null };
const simVel = () => { const v = +load(K_SIM_VEL, 1); return SIM_VELOCIDADES.includes(v) ? v : 1; };
const simAjuda = () => !!load(K_SIM_AJUDA, false);

function simPara() {
  clearTimeout(simAudio.espera);
  if (simAudio.el) { simAudio.el.onended = null; simAudio.el.pause(); }
  simAudio.el = null; simAudio.tocando = false;
}
function simEsquece() { simPara(); simAudio.chave = null; simAudio.vez = 0; }
function simNovoAudio(url) {
  const a = new Audio(url);
  a.playbackRate = simVel();
  a.preservesPitch = true;   // mais devagar sem mudar a altura: num idioma de tom, importa
  a.onended = () => {
    simAudio.tocando = false;
    simDesenhaAudio();
    if (simAudio.vez < 2) simAudio.espera = setTimeout(simProximaVez, 2000);
  };
  return a;
}
function simTocaVez() {
  const a = simAudio.el;
  if (!a) return;
  simAudio.vez++;
  a.currentTime = 0;
  a.playbackRate = simVel();
  simAudio.tocando = true;
  a.play().catch(() => { simAudio.tocando = false; simDesenhaAudio(); });
  simDesenhaAudio();
}
function simProximaVez() { if (simAudio.vez < 2) simTocaVez(); }
function simToca(q) {
  if (simAudio.chave === q.n) return;
  simPara();
  simAudio.chave = q.n; simAudio.vez = 0;
  simAudio.el = simNovoAudio(simFaixa(simAberto, q));
  simAudio.espera = setTimeout(simProximaVez, 600);
}
// Ouvir de novo (só com a ajuda): do começo, agora, e conta mais uma vez.
function simRepete(q) {
  clearTimeout(simAudio.espera);
  if (simAudio.chave !== q.n || !simAudio.el) { simPara(); simAudio.chave = q.n; simAudio.el = simNovoAudio(simFaixa(simAberto, q)); }
  simTocaVez();
}

// ── a lista ─────────────────────────────────────────────────
function renderSimulados() {
  const box = $('sim-corpo');
  if (!box) return;
  if (simAberto) return renderSimulado();
  pararRelogioSim();
  if (!SIMULADOS.length) { box.innerHTML = '<p class="vazio">Nenhum simulado ainda.</p>'; return; }
  const niveis = [...new Set(SIMULADOS.map(s => s.nivel))].sort();
  box.innerHTML = niveis.map(n => {
    const lista = SIMULADOS.filter(s => s.nivel === n);
    return '<div class="curso-sec"><div class="curso-sec-cab"><h3>HSK ' + n + '</h3><span>' + lista.length + ' simulado' + (lista.length > 1 ? 's' : '') + '</span></div>' +
      lista.map(s => {
        const h = historicoDoCap(s.id), z = h[h.length - 1];
        const nq = simQuestoes(s).length;
        const sub = z ? 'Nota ' + notaTexto(z.nota) + ' em ' + rotuloDaChave(z.quando) + (h.length > 1 ? ' · ' + h.length + ' tentativas' : '')
          : nq + ' questões · ~' + (n === 1 ? 40 : 60) + ' min';
        return linhaCurso('data-sim="' + esc(s.id) + '"', '🎓', s.titulo, sub, z ? 1 : 0);
      }).join('') + '</div>';
  }).join('') +
    '<p class="cursonota">No formato da prova oficial: ouvir e ler, com o pinyin em cima de tudo e o relógio correndo. A nota vai para o histórico das provas, junto com a do iPhone. As questões são nossas, escritas com as palavras de cada nível.</p>';
  box.querySelectorAll('[data-sim]').forEach(b => b.onclick = () => abreSimulado(b.dataset.sim));
}
function abreSimulado(id) {
  simAberto = SIMULADOS.find(s => s.id === id) || null;
  simFase = 'inicio'; simIdx = 0; simRespostas = {}; simPrazo = null; simResultado = null;
  simEsquece();
  renderSimulados();
  window.scrollTo(0, 0);
}
function fechaSimulado() {
  simEsquece(); pararRelogioSim();
  simAberto = null;
  renderSimulados();
}
function saiDoSimulado() {
  if ((simFase === 'prova' || simFase === 'intervalo') &&
      !confirm('Sair do simulado? Ele só vale inteiro: saindo agora, nada do que você respondeu fica gravado.')) return;
  fechaSimulado();
}

// ── a prova ─────────────────────────────────────────────────
function renderSimulado() {
  const s = simAberto, box = $('sim-corpo');
  let h = '<div class="teoria-cab sim-cab"><button class="tvolta" id="sim-sair" title="Voltar">‹</button><h3>' + esc(simNome(s)) + '</h3>' +
    (simFase !== 'fim' ? '<button class="ft-quad sim-ajuda' + (simAjuda() ? ' ligado' : '') + '" id="sim-ajuda" title="Áudio e ajuda">' + icone('opcoes') + '</button>' : '') + '</div>';
  if (simFase === 'inicio') h += simInicioHtml(s);
  else if (simFase === 'intervalo') h += simIntervaloHtml(s);
  else if (simFase === 'fim') h += simFimHtml(s);
  else h += simQuestaoHtml(s);
  box.innerHTML = h;
  $('sim-sair').onclick = simFase === 'fim' || simFase === 'inicio' ? fechaSimulado : saiDoSimulado;
  if ($('sim-ajuda')) $('sim-ajuda').onclick = () => abrePop($('sim-ajuda'), 280, simMenuAjuda);
  if (simFase === 'inicio') $('sim-comecar').onclick = () => { simFase = 'prova'; renderSimulado(); };
  else if (simFase === 'intervalo') $('sim-ler').onclick = () => {
    simPrazo = Date.now() + simMinutosDeLer(s) * 60000; simFase = 'prova'; renderSimulado();
  };
  else if (simFase === 'fim') {
    $('sim-volta').onclick = fechaSimulado;
    $('sim-refaz').onclick = () => abreSimulado(s.id);
  } else ligaQuestao(s);
}
function simRegra(ico, tit, tx) {
  return '<div class="sim-regra"><span>' + ico + '</span><div><b>' + esc(tit) + '</b><small>' + esc(tx) + '</small></div></div>';
}
function simInicioHtml(s) {
  return '<div class="excard sim-regras"><h4>Como na prova de verdade</h4>' +
    simRegra('🎧', 'Ouvir: ' + simTotal(s, 'ouvir') + ' questões', 'Cada áudio toca duas vezes, sozinho, e não repete.') +
    simRegra('📖', 'Ler: ' + simTotal(s, 'ler') + ' questões', simMinutosDeLer(s) + ' minutos no relógio. Acabou o tempo, acabou a prova.') +
    simRegra('æ', 'Pinyin em cima de tudo', 'Como no HSK ' + s.nivel + ': cada palavra vem com o pinyin dela.') +
    simRegra('📊', 'Nota de 0 a 10', 'Vai para o histórico das provas, junto com a do iPhone. Não mexe na revisão.') +
    simRegra('🛟', 'Precisa de ajuda?', 'No botão do canto: o áudio mais devagar, o texto do que ele diz, o nome das fotos e ouvir de novo.') +
    '</div><div class="exrodape"><button class="exprox" id="sim-comecar">Começar</button></div>';
}
// Entre ouvir e ler: o relógio só começa quando a pessoa disser.
function simIntervaloHtml(s) {
  return '<div class="excard sim-intervalo"><span class="sim-big">📖</span><h4>Acabou a parte de ouvir</h4>' +
    '<p>A de ler tem ' + simTotal(s, 'ler') + ' questões e ' + simMinutosDeLer(s) + ' minutos. O relógio começa quando você tocar em começar.</p>' +
    '<button class="exprox" id="sim-ler">Começar a ler</button></div>';
}
function simQuestaoHtml(s) {
  const qs = simQuestoes(s), q = qs[simIdx];
  const daSecao = qs.filter(x => x.secao === q.secao), pos = daSecao.indexOf(daSecao.find(x => x.n === q.n)) + 1;
  const esc_ = simRespostas[q.n];
  let h = '<div class="exandamento"><span class="sim-and"><span>' + (q.secao === 'ouvir' ? '🎧 ' : '📖 ') + SIM_SECAO[q.secao] + ' · ' + pos + ' de ' + daSecao.length + '</span>' +
    (q.secao === 'ler' && simPrazo ? '<b id="sim-relogio"></b>' : '') + '</span>' +
    '<div class="exbarra"><i style="width:' + (100 * (pos - 1) / daSecao.length) + '%"></i></div></div>';
  h += '<div class="excard sim-q"><small class="sim-instr">' + esc(q.instrucao) + '</small>';
  if (q.secao === 'ouvir') h += '<div id="sim-audio"></div>';
  else {
    if (q.item.texto) h += '<div class="sim-enun">' + textoComPinyin(q.item.texto, 'g', q.tipo === 'lacuna' && esc_ != null ? q.opcoes[esc_] : null) + '</div>';
    if (q.item.pergunta) h += '<div class="sim-perg"><span>★</span>' + textoComPinyin(q.item.pergunta, 'm') + '</div>';
  }
  h += '<hr class="sim-div">';
  const letra = i => String.fromCharCode(65 + i);
  if (q.tipo === 'foto') {
    h += '<div class="sim-fotos' + (q.opcoes.length > 3 ? ' seis' : '') + '">' + q.opcoes.map((o, i) => {
      const nome = simAjuda() && nomeDaFoto(o);
      return '<button class="sim-foto' + (esc_ === i ? ' on' : '') + '" data-op="' + i + '"><span class="sim-emoji">' + o + '</span>' +
        (nome ? textoComPinyin(nome, 'p') : '') + '<b>' + letra(i) + '</b></button>';
    }).join('') + '</div>';
  } else {
    h += '<div class="sim-ops">' + q.opcoes.map((o, i) =>
      '<button class="sim-op' + (esc_ === i ? ' on' : '') + '" data-op="' + i + '"><b>' + letra(i) + '</b>' + textoComPinyin(o, 'm') + '</button>').join('') + '</div>';
  }
  h += '</div>';
  const podeVoltar = q.secao === 'ler' && simIdx > 0 && qs[simIdx - 1].secao === 'ler';
  const ultima = simIdx === qs.length - 1;
  h += '<div class="exrodape sim-rod">' + (podeVoltar ? '<button class="typeskip" id="sim-ant" title="Questão anterior">‹</button>' : '') +
    '<button class="exprox" id="sim-prox">' + (ultima ? 'Terminar' : esc_ == null ? 'Pular' : 'Próxima') + '</button></div>';
  return h;
}
function ligaQuestao(s) {
  const qs = simQuestoes(s), q = qs[simIdx];
  $('sim-corpo').querySelectorAll('[data-op]').forEach(b => b.onclick = () => { simRespostas[q.n] = +b.dataset.op; renderSimulado(); });
  $('sim-prox').onclick = () => simAvanca(s);
  if ($('sim-ant')) $('sim-ant').onclick = () => { simIdx--; renderSimulado(); };
  if (q.secao === 'ouvir') { simToca(q); simDesenhaAudio(); } else simPara();
  if (q.secao === 'ler' && simPrazo) ligaRelogioSim(); else pararRelogioSim();
}
// O cartão do áudio: em que vez está e, com a ajuda, o ouvir de novo e o que ele diz.
function simDesenhaAudio() {
  const el = $('sim-audio');
  if (!el || !simAberto || simFase !== 'prova') return;
  const q = simQuestoes(simAberto)[simIdx];
  if (!q || q.secao !== 'ouvir') return;
  const vez = simAudio.chave === q.n ? simAudio.vez : 0;
  const tocando = simAudio.chave === q.n && simAudio.tocando;
  const estado = tocando ? 'Tocando · ' + vez + 'ª vez' : vez >= 2 ? (vez === 2 ? 'Já tocou duas vezes' : 'Já tocou ' + vez + ' vezes') : 'Já vai tocar';
  const falas = q.item.audio || [];
  el.innerHTML = '<div class="sim-som"><span class="sim-alto' + (tocando ? ' tocando' : '') + '">' + (tocando ? '🔊' : '🔈') + '</span>' +
    '<div><b>' + estado + '</b><small>' + (falas.length > 1 ? 'um diálogo' : 'uma fala') + '</small></div>' +
    (simAjuda() ? '<button class="sim-denovo" id="sim-denovo" title="Ouvir de novo">↺</button>' : '') + '</div>' +
    (simAjuda() && falas.length ? '<div class="sim-falas">' + falas.map(f =>
      '<div>' + (falas.length > 1 ? '<span class="sim-quem">' + (f.v === 'f' ? '女' : '男') + '</span>' : '') + textoComPinyin(f.t, 'm') + '</div>').join('') + '</div>' : '');
  if ($('sim-denovo')) $('sim-denovo').onclick = () => simRepete(q);
}
function simAvanca(s) {
  const qs = simQuestoes(s), q = qs[simIdx];
  if (simIdx === qs.length - 1) return simTermina();
  if (q.secao === 'ouvir' && qs[simIdx + 1].secao === 'ler') {
    simPara(); simIdx++; simFase = 'intervalo'; renderSimulado(); window.scrollTo(0, 0); return;
  }
  simIdx++;
  renderSimulado();
  window.scrollTo(0, 0);
}
function simTermina() {
  if (simFase === 'fim') return;
  simPara(); pararRelogioSim();
  const qs = simQuestoes(simAberto);
  const erros = qs.filter(q => simRespostas[q.n] !== q.certa).length;
  simResultado = registraProva(simAberto.id, qs.length, erros);
  simFase = 'fim';
  renderSimulado();
  window.scrollTo(0, 0);
}

// O relógio da parte de ler. Acabou, a prova acaba — o que ficou em branco conta como erro.
function ligaRelogioSim() {
  pararRelogioSim();
  const tique = () => {
    const el = $('sim-relogio');
    if (!simPrazo) return;
    const resta = Math.max(0, Math.round((simPrazo - Date.now()) / 1000));
    if (el) { el.textContent = Math.floor(resta / 60) + ':' + String(resta % 60).padStart(2, '0'); el.classList.toggle('fim', resta < 120); }
    if (resta <= 0) simTermina();
  };
  tique();
  simRelogio = setInterval(tique, 1000);
}
function pararRelogioSim() { clearInterval(simRelogio); simRelogio = null; }

// A velocidade e a 🛟 ajuda, guardadas neste aparelho
function simMenuAjuda(el) {
  const desenha = () => {
    const v = simVel(), a = simAjuda();
    el.innerHTML = '<div class="ft-pop-tit">Velocidade do áudio</div>' +
      SIM_VELOCIDADES.map(x => '<button class="ft-item' + (x === v ? ' on' : '') + '" data-v="' + x + '"><i class="ft-q"></i><span>' +
        String(x).replace('.', ',') + '×' + (x === 1 ? ' (normal)' : '') + '</span></button>').join('') +
      '<div class="ft-sep"></div><button class="ft-item' + (a ? ' on' : '') + '" data-a="1"><i class="ft-q"></i><span>Mostrar o texto<br><small>O que o áudio diz, o nome das fotos e ouvir de novo</small></span></button>';
    el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
      save(K_SIM_VEL, +b.dataset.v);
      if (simAudio.el) simAudio.el.playbackRate = +b.dataset.v;
      desenha();
    });
    el.querySelector('[data-a]').onclick = () => { save(K_SIM_AJUDA, !simAjuda()); desenha(); renderSimulado(); };
  };
  desenha();
}

// ── o fim ───────────────────────────────────────────────────
function simFimHtml(s) {
  const r = simResultado, qs = simQuestoes(s);
  if (!r) return '';
  const antes = historicoDoCap(s.id).filter(x => x.quando < r.quando);
  const acertos = sec => qs.filter(q => q.secao === sec && simRespostas[q.n] === q.certa).length;
  const comp = antes.length
    ? '<span>' + difTexto(r.nota - antes[antes.length - 1].nota) + ' desde a anterior, de ' + rotuloDaChave(antes[antes.length - 1].quando) + ' (' + notaTexto(antes[antes.length - 1].nota) + ')</span>'
    : '<small>Primeira vez neste simulado. As próximas comparam com esta.</small>';
  const nivel = r.nota >= 7 ? 'ok' : r.nota >= 5 ? 'meio' : 'erro';
  const erradas = qs.filter(q => simRespostas[q.n] !== q.certa);
  const opc = (q, i) => i == null ? '<small class="sim-branco">em branco</small>'
    : q.tipo === 'foto' ? '<span class="sim-emoji p">' + q.opcoes[i] + '</span>' : textoComPinyin(q.opcoes[i], 'p');
  return '<div class="exfim ' + nivel + ' pv-nota"><b style="color:' + corDaNota(r.nota) + '">' + notaTexto(r.nota) + '</b>' +
    '<span>' + r.acertos + ' de ' + r.total + ' questões</span>' +
    '<div class="sim-secs">' + ['ouvir', 'ler'].map(sec => {
      const a = acertos(sec), t = simTotal(s, sec);
      return '<div><small>' + (sec === 'ouvir' ? '🎧 ' : '📖 ') + SIM_SECAO[sec] + '</small><b style="color:' + corDaNota(t ? a / t * 10 : 0) + '">' + a + ' de ' + t + '</b></div>';
    }).join('') + '</div>' + comp + '</div>' +
    (erradas.length ? '<div class="sheetsep">o que errou</div><div class="sim-erros">' + erradas.map(q => {
      const textos = (q.item.audio || []).map(f => f.t).concat([q.item.texto, q.item.pergunta].filter(Boolean));
      return '<div class="sim-erro"><small>' + q.n + ' · ' + SIM_SECAO[q.secao] + '</small>' + textos.map(t => textoComPinyin(t, 'm')).join('') +
        '<div class="sim-vc"><div><small class="err">Você</small>' + opc(q, simRespostas[q.n]) + '</div><div><small class="ok">Certa</small>' + opc(q, q.certa) + '</div></div></div>';
    }).join('') + '</div>' : '') +
    '<div class="exbotoes"><button class="exprox" id="sim-volta">Voltar</button><button class="typeskip" id="sim-refaz">↺ Refazer o simulado</button></div>';
}

exEstilo(`
.sim-cab{align-items:center;}
.sim-cab h3{flex:1;}
.sim-ajuda.ligado{color:var(--red);}
.sim-regras{gap:14px;min-height:0;}
.sim-regras h4,.sim-intervalo h4{margin:0;font-size:17px;}
.sim-regra{display:flex;gap:12px;align-items:flex-start;}
.sim-regra>span{flex:0 0 26px;text-align:center;font-size:18px;color:var(--red);font-weight:800;}
.sim-regra div{display:flex;flex-direction:column;gap:2px;}
.sim-regra b{font-size:15px;}
.sim-regra small{color:var(--mut);font-size:13px;}
.sim-intervalo{align-items:center;text-align:center;justify-content:center;}
.sim-intervalo p{color:var(--mut);margin:0;max-width:420px;}
.sim-big{font-size:44px;}
.sim-and{display:flex;justify-content:space-between;align-items:center;}
#sim-relogio{font-variant-numeric:tabular-nums;color:var(--txt);font-size:15px;}
#sim-relogio.fim{color:var(--err);}
.sim-q{min-height:0;gap:14px;}
.sim-instr{color:var(--mut);font-size:13px;}
.sim-div{border:0;border-top:1px solid var(--line);margin:0;width:100%;}
.sp-tx{display:flex;flex-wrap:wrap;align-items:flex-end;gap:2px 5px;}
.sp-w{display:inline-flex;flex-direction:column;align-items:center;line-height:1.15;}
.sp-w small{color:var(--mut);font-size:.5em;white-space:nowrap;}
.sp-w b{font-weight:400;}
.sp-w.pont small{visibility:hidden;}
.sp-tx.g{font-size:26px;} .sp-tx.m{font-size:20px;} .sp-tx.p{font-size:15px;}
.sp-vazia{color:var(--soft);}
.sp-lac.cheia{border-bottom:2px solid var(--red);padding:0 4px;color:var(--red);}
.sp-lac.cheia .sp-tx{font-size:inherit;}
.sim-perg{display:flex;gap:8px;align-items:flex-end;}
.sim-perg>span{color:var(--red);font-size:18px;}
.sim-som{display:flex;align-items:center;gap:14px;}
.sim-alto{font-size:28px;width:40px;text-align:center;}
.sim-alto.tocando{animation:simpulsa 1s ease-in-out infinite;}
@keyframes simpulsa{50%{opacity:.45;}}
.sim-som>div{flex:1;display:flex;flex-direction:column;gap:2px;}
.sim-som b{font-size:16px;font-variant-numeric:tabular-nums;}
.sim-som small{color:var(--mut);font-size:13px;}
.sim-denovo{width:44px;height:44px;border-radius:50%;border:0;background:var(--err-bg);color:var(--red);font-size:20px;font-weight:800;cursor:pointer;}
.sim-falas{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:14px;background:var(--surface2);margin-top:12px;}
.sim-falas>div{display:flex;gap:8px;align-items:flex-end;}
.sim-quem{color:var(--mut);font-weight:800;font-size:13px;padding-bottom:4px;}
.sim-fotos{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;}
.sim-foto{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 6px;border-radius:18px;border:3px solid transparent;
  background:var(--surface2);color:var(--txt);font:inherit;cursor:pointer;}
.sim-foto.on{border-color:var(--red);}
.sim-foto>b{font-size:13px;color:var(--mut);} .sim-foto.on>b{color:var(--red);}
.sim-emoji{font-size:56px;line-height:1.1;} .seis .sim-emoji{font-size:44px;} .sim-emoji.p{font-size:30px;}
.sim-ops{display:flex;flex-direction:column;gap:10px;}
.sim-op{display:flex;align-items:center;gap:14px;padding:10px 14px;border-radius:18px;border:2px solid transparent;
  background:var(--surface2);color:var(--txt);font:inherit;cursor:pointer;text-align:left;}
.sim-op>b{flex:0 0 30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--surface);color:var(--mut);font-size:15px;}
.sim-op.on{border-color:var(--red);} .sim-op.on>b{background:var(--red);color:#fff;}
.sim-rod{display:flex;gap:10px;margin-top:12px;}
.sim-rod .typeskip{flex:0 0 56px;}
.sim-secs{display:flex;gap:28px;margin:6px 0;}
.sim-secs div{display:flex;flex-direction:column;align-items:center;gap:2px;}
.sim-secs b{font-size:18px;}
.sim-erros{display:flex;flex-direction:column;gap:8px;margin-bottom:16px;}
.sim-erro{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--surface);}
.sim-erro>small{color:var(--mut);font-weight:700;font-size:12px;}
.sim-vc{display:flex;gap:24px;align-items:flex-start;}
.sim-vc>div{display:flex;flex-direction:column;gap:2px;}
.sim-vc small.err{color:var(--err);font-weight:800;font-size:11px;} .sim-vc small.ok{color:var(--ok);font-weight:800;font-size:11px;}
.sim-branco{color:var(--soft);}
@media (max-width:520px){.sim-emoji{font-size:44px;} .seis .sim-emoji{font-size:36px;} .sp-tx.g{font-size:22px;}}
`);
