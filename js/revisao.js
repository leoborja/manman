/* Mànmàn — 🎲 A Revisão do Curso: folhas do professor sorteadas a cada dia, embaixo das
   lições de hoje. A mesma do iPhone (Perfil › Revisão do Curso):

   - quantas por dia (0 desliga a seção);
   - de quais capítulos: automático (os que a turma já passou, antes do da semana) ou a
     escolha da pessoa — quem está atrás da turma desmarca o que ainda não estudou;
   - como escolher: aleatório, vencidos primeiro, ou feitos há mais tempo;
   - se as nunca feitas entram.

   Os ajustes moram em `settings.revisao`, só neste aparelho, como no iPhone (lá também
   não sincronizam). O que sincroniza é o feito de cada folha — a chave `exercicios` de
   sempre (js/curso.js) —, então a folha feita aqui fica feita lá.

   A escolha é do DIA, e não de cada vez que a tela abre: fica guardada até o dia virar ou
   o ajuste mudar. Sem isso, terminar uma folha a faria "feita agora" e a conta a trocaria
   por outra no meio do dia — o ✓ sumiria junto. */
'use strict';

const K_REVISAO_DIA = 'manman.revisao.dia';      // por usuário: { chave, ids }
const REVISAO_POR_DIA = [0, 3, 5, 10];
// O "vencido" do iPhone segue o prazo do Refazer o Curso (padrão 2 semanas). A web não
// tem esse ajuste: usa o padrão de lá.
const REVISAO_PRAZO_DIAS = 14;
const REVISAO_ORDENS = [
  { id: 'aleatoria', ico: '🎲', nome: 'Aleatório entre todos', resumo: 'aleatório' },
  { id: 'vencidos', ico: '⏰', nome: 'Vencidos primeiro', resumo: 'vencidos primeiro' },
  { id: 'antigos', ico: '🕰️', nome: 'Feitos há mais tempo', resumo: 'mais antigos primeiro' }
];

function ajustesDaRevisao() {
  const r = Object.assign({ porDia: 5, ordem: 'vencidos', nuncaFeitas: true, capitulos: null }, settings.revisao || {});
  if (!REVISAO_POR_DIA.includes(r.porDia)) r.porDia = 5;
  if (!REVISAO_ORDENS.some(o => o.id === r.ordem)) r.ordem = 'vencidos';
  if (r.capitulos !== null && !Array.isArray(r.capitulos)) r.capitulos = null;
  return r;
}
function mudaRevisao(f) {
  const r = ajustesDaRevisao();
  f(r);
  settings.revisao = r;
  save(K.settings, settings);
}

// Os capítulos que a turma já passou: todos os do livro ANTES do da semana. O da semana
// ainda está sendo visto — as folhas dele moram no Curso, não na revisão.
function capitulosVencidos() {
  const caps = capitulosDoCurso();
  const atual = capituloDaSemana() || caps[caps.length - 1];
  const i = caps.indexOf(atual);
  return i < 0 ? [] : caps.slice(0, i);
}
// De onde a revisão sorteia: os escolhidos ou, sem escolha, os que a turma já passou.
// Sempre na ordem do livro, e só capítulos que existem.
function capitulosDaRevisao() {
  const r = ajustesDaRevisao();
  if (!r.capitulos) return capitulosVencidos();
  const marcados = new Set(r.capitulos);
  return capitulosDoCurso().filter(c => marcados.has(c));
}

// 1 = em dia, 0 = vencida (ou nunca feita); no meio, esvaziando — cheia até a metade do
// prazo e caindo até zero no fim, como o círculo do Curso no iPhone.
function frescorDaFolha(quando) {
  if (!quando) return 0;
  const feita = new Date(quando); feita.setHours(0, 0, 0, 0);
  const dias = Math.max(0, Math.round((new Date(todayStr() + 'T00:00') - feita) / 864e5));
  const metade = REVISAO_PRAZO_DIAS / 2;
  if (dias <= metade) return 1;
  return Math.max(0, 1 - (dias - metade) / (REVISAO_PRAZO_DIAS - metade));
}
// O sorteio do dia: semente na data, então o mesmo dia sorteia igual mesmo se a escolha
// guardada se perder.
function sorteioDoDia(semente) {
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) { h ^= semente.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function revisaoDoDia() {
  const r = ajustesDaRevisao();
  if (!r.porDia) return [];
  const caps = capitulosDaRevisao();
  const chave = [settings.user || '', todayStr(), r.ordem, r.porDia, r.nuncaFeitas ? 1 : 0, caps.join(',')].join('|');
  const porId = {};
  exerciciosDB.forEach(e => { if (EX_TIPOS[e.tipo]) porId[e.id] = e; });
  const salva = load(uk(K_REVISAO_DIA), null);
  if (salva && salva.chave === chave) {
    const folhas = salva.ids.map(id => porId[id]).filter(Boolean);
    if (folhas.length === salva.ids.length) return folhas;
  }
  const folhas = escolherRevisao(new Set(caps), r);
  save(uk(K_REVISAO_DIA), { chave, ids: folhas.map(e => e.id) });
  return folhas;
}
function escolherRevisao(caps, r) {
  const feitos = exFeitos();
  let pool = exerciciosDB.filter(e => caps.has(e.capitulo) && EX_TIPOS[e.tipo]).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if (!r.nuncaFeitas) pool = pool.filter(e => feitos[e.id]);
  const rnd = sorteioDoDia(todayStr());
  const sorteio = pool.slice();
  for (let i = sorteio.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sorteio[i], sorteio[j]] = [sorteio[j], sorteio[i]]; }
  const lugar = {};
  sorteio.forEach((e, i) => { lugar[e.id] = i; });
  const quando = e => (feitos[e.id] && feitos[e.id].quando) || 0;
  let ordenado = sorteio;
  if (r.ordem === 'vencidos') {
    // 0 = vencida ou nunca feita, 1 = esvaziando, 2 = em dia
    const faixa = e => { const f = frescorDaFolha(quando(e)); return f <= 0 ? 0 : f < 1 ? 1 : 2; };
    ordenado = sorteio.slice().sort((a, b) => (faixa(a) - faixa(b)) || (lugar[a.id] - lugar[b.id]));
  } else if (r.ordem === 'antigos') {
    ordenado = sorteio.slice().sort((a, b) => (quando(a) - quando(b)) || (lugar[a.id] - lugar[b.id]));
  }
  return ordenado.slice(0, r.porDia);
}
function feitaHoje(e) {
  const f = exFeitos()[e.id];
  return !!(f && f.quando && new Date(f.quando).toDateString() === new Date(todayStr() + 'T12:00').toDateString());
}

// ── a seção no Hoje ─────────────────────────────────────────
function secaoRevisao() {
  const folhas = revisaoDoDia();
  const r = ajustesDaRevisao();
  if (!r.porDia) return '';
  const de = r.capitulos ? 'dos capítulos que você escolheu' : 'dos capítulos que a turma já passou';
  if (!folhas.length) {
    return '<div class="painel hoje-sec"><h3 class="hoje-tit">Revisão do Curso</h3>' +
      '<p class="vazio">Nada para revisar ' + de + '.</p>' +
      '<p class="cursonota">Escolha os capítulos no Perfil, em Revisão do Curso.</p></div>';
  }
  const feitas = folhas.filter(feitaHoje).length;
  return '<div class="painel hoje-sec"><h3 class="hoje-tit">Revisão do Curso · ' + feitas + ' de ' + folhas.length + '</h3>' +
    folhas.map(e => linhaCurso('data-revisao="' + esc(e.id) + '"', EX_TIPOS[e.tipo].icone || '📋', e.titulo,
      origemLabel(e.capitulo) + ' · ' + (e.resumo || ''), feitaHoje(e) ? 1 : 0)).join('') +
    '<p class="cursonota">' + (feitas === folhas.length ? 'Tudo revisado por hoje. Amanhã vem outra escolha.'
      : 'Exercícios sorteados ' + de + '. Amanhã vem outra escolha; quantos, de quais capítulos e como mudam no Perfil, em Revisão do Curso.') +
    '</p></div>';
}
function ligaRevisao(box) {
  box.querySelectorAll('[data-revisao]').forEach(b => b.onclick = () => {
    const ex = exerciciosDB.find(e => e.id === b.dataset.revisao);
    if (!ex) return;
    folhaVoltaPro = 'hoje';
    switchView('curso');
    abreFolha(ex);
  });
}

// ── os ajustes (folha de baixo, aberta pelo Perfil) ─────────
function resumoDaRevisao() {
  const r = ajustesDaRevisao();
  if (!r.porDia) return 'Desligada';
  const o = REVISAO_ORDENS.find(x => x.id === r.ordem);
  return 'Até ' + r.porDia + ' por dia · ' + o.resumo + (r.capitulos ? ' · ' + capitulosDaRevisao().length + ' cap.' : '');
}
function opcao(attrs, ico, titulo, sub, ativo) {
  return '<button class="modeopt' + (ativo ? ' active' : '') + '" ' + attrs + '><span class="zhx">' + ico + '</span>' +
    '<span class="info"><b>' + esc(titulo) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><span class="check"></span></button>';
}
function renderRevisaoSheet() {
  const r = ajustesDaRevisao();
  let h = '<div class="handle"></div><h3>Revisão do Curso</h3>' +
    '<div class="sheetsep">quantos por dia</div>' +
    REVISAO_POR_DIA.map(n => opcao('data-rv-n="' + n + '"', n ? '#' : '✕', n ? 'Até ' + n + ' por dia' : 'Desligada', '', r.porDia === n)).join('') +
    '<p class="cursonota">Os exercícios aparecem na aba Hoje, embaixo das lições.</p>';
  if (r.porDia) {
    const vencidos = capitulosVencidos();
    h += '<div class="sheetsep">de quais capítulos</div>' +
      opcao('data-rv-caps="turma"', '👥', 'Os que a turma já passou',
        vencidos.length ? 'Hoje: até o ' + origemLabel(vencidos[vencidos.length - 1]) : 'Nenhum ainda', !r.capitulos) +
      opcao('data-rv-caps="escolha"', '☑️', 'Escolher os capítulos', 'Desmarque os que você ainda não estudou', !!r.capitulos);
    if (r.capitulos) {
      const marcados = new Set(r.capitulos), caps = capitulosDoCurso();
      h += '<div class="rv-ate"><label>Marcar até <select id="rv-ate"><option value="">…</option>' +
        caps.map(c => '<option value="' + esc(c) + '">' + esc(origemLabel(c)) + '</option>').join('') +
        '</select></label><button class="rv-todos" id="rv-todos">' + (marcados.size ? 'Desmarcar todos' : 'Marcar todos') + '</button></div>' +
        caps.map(c => {
          const nome = nomeDoCap(c);
          return opcao('data-rv-cap="' + esc(c) + '"', '<span class="zh" lang="zh-Hans">' + esc(String(numCap(c))) + '</span>',
            origemLabel(c), nome ? nome[0] + ' · ' + nome[1] : '', marcados.has(c));
        }).join('') +
        '<p class="cursonota">' + (marcados.size ? 'Só entram exercícios dos capítulos marcados.' : 'Nenhum capítulo marcado: a revisão fica vazia.') + '</p>';
    } else {
      h += '<p class="cursonota">Segue a turma: entram os capítulos antes do da semana, que fica no Curso.</p>';
    }
    h += '<div class="sheetsep">como escolher</div>' +
      REVISAO_ORDENS.map(o => opcao('data-rv-ordem="' + o.id + '"', o.ico, o.nome, '', r.ordem === o.id)).join('') +
      '<p class="cursonota">' + explicaOrdem(r.ordem) + '</p>' +
      '<div class="sheetsep">nunca feitos</div>' +
      opcao('data-rv-nunca', '✨', 'Incluir os que nunca fiz', '', r.nuncaFeitas) +
      '<p class="cursonota">' + (!r.nuncaFeitas ? 'Só entram exercícios que você já fez pelo menos uma vez.'
        : r.ordem === 'aleatoria' ? 'Os nunca feitos entram no sorteio junto com os outros.'
        : 'Os nunca feitos contam como os mais atrasados e passam na frente.') + '</p>';
  }
  const sheet = $('revisaosheet').querySelector('.sheet');
  const rolagem = sheet.scrollTop;
  sheet.innerHTML = h;
  sheet.scrollTop = rolagem;
  const muda = f => { mudaRevisao(f); renderRevisaoSheet(); redesenhaRevisao(); };
  sheet.querySelectorAll('[data-rv-n]').forEach(b => b.onclick = () => muda(r => { r.porDia = +b.dataset.rvN; }));
  sheet.querySelectorAll('[data-rv-ordem]').forEach(b => b.onclick = () => muda(r => { r.ordem = b.dataset.rvOrdem; }));
  sheet.querySelectorAll('[data-rv-nunca]').forEach(b => b.onclick = () => muda(r => { r.nuncaFeitas = !r.nuncaFeitas; }));
  sheet.querySelectorAll('[data-rv-caps]').forEach(b => b.onclick = () => muda(r => {
    if (b.dataset.rvCaps === 'turma') r.capitulos = null;
    else if (!r.capitulos) r.capitulos = capitulosVencidos();
  }));
  sheet.querySelectorAll('[data-rv-cap]').forEach(b => b.onclick = () => muda(r => {
    const s = new Set(r.capitulos || []), c = b.dataset.rvCap;
    if (s.has(c)) s.delete(c); else s.add(c);
    r.capitulos = [...s];
  }));
  if ($('rv-ate')) $('rv-ate').onchange = e => {
    const caps = capitulosDoCurso(), i = caps.indexOf(e.target.value);
    if (i >= 0) muda(r => { r.capitulos = caps.slice(0, i + 1); });
  };
  if ($('rv-todos')) $('rv-todos').onclick = () => muda(r => {
    r.capitulos = r.capitulos && r.capitulos.length ? [] : capitulosDoCurso();
  });
}
function explicaOrdem(o) {
  if (o === 'aleatoria') return 'Sorteia entre todos, sem olhar quando você fez cada um. Amanhã vem outro sorteio.';
  if (o === 'antigos') return 'Do que você fez há mais tempo para o mais recente. Empatou, sorteia.';
  return 'Primeiro os vencidos, depois os que estão esvaziando, e só então os em dia. Vencido é o que você fez há mais de 2 semanas. Empatou, sorteia.';
}
function redesenhaRevisao() {
  if ($('pf-revisao-resumo')) $('pf-revisao-resumo').textContent = resumoDaRevisao();
  const v = document.querySelector('.view.active');
  if (v && v.id === 'view-hoje') renderHoje();
}
function abreRevisaoSheet() {
  $('perfilsheet').classList.remove('show');
  renderRevisaoSheet();
  $('revisaosheet').classList.add('show');
}
// A folha mora aqui, e não no index.html, como o CSS dos ex-*.js.
(function montaRevisaoSheet() {
  const w = document.createElement('div');
  w.className = 'sheetwrap';
  w.id = 'revisaosheet';
  w.innerHTML = '<div class="sheetbg" id="revisaosheet-bg"></div><div class="sheet scroll"></div>';
  document.body.appendChild(w);
  $('revisaosheet-bg').onclick = () => w.classList.remove('show');
})();
exEstilo(`
.rv-ate{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 2px 10px;color:var(--mut);font-size:13px;font-weight:600;}
.rv-ate select{font:inherit;color:var(--txt);background:var(--surface2);border:1px solid var(--line);border-radius:8px;padding:4px 6px;margin-left:6px;}
.rv-todos{border:0;background:none;color:var(--red);font:inherit;font-weight:700;cursor:pointer;padding:4px 0;}
#revisaosheet .cursonota{margin:4px 4px 6px;}
`);
