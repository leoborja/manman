/* Mànmàn — Backoffice das cartas (admin.html).

   A lista de todas as cartas do banco, com filtro, agrupar e colunas, e a edição de cada
   uma: livro e capítulo (o `fonte`), o 汉字, o pinyin, a tradução, o tema, a nota.

   Grava DIRETO no banco, com o token de quem entrou: o RLS da fase 3
   (supabase/fase3_backoffice.sql) só deixa gravar quem está na tabela `admins`, e um
   gatilho guarda o antes e o depois de cada mudança em `cards_historico`. Quem estuda vê a
   mudança na próxima vez que o app buscar as cartas.

   O seed/seed_cards.json continua sendo o arquivo do repositório: o tools/puxa_cartas.py
   traz pra ele o que mudou aqui, e o seed.py se recusa a subir o JSON enquanto houver
   edição daqui que ele ainda não trouxe (senão apagaria o trabalho do professor).

   Sem SDK e sem build, como o resto do app. A sessão é a mesma do app (manman.auth.v1):
   o GoTrue troca o refresh token a cada renovação, e duas cópias da sessão derrubariam
   uma à outra. */
'use strict';

// ── utilidades ───────────────────────────────────────────────
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fmtN = n => n.toLocaleString('pt-BR');
const plural = (n, um, varios) => fmtN(n) + ' ' + (n === 1 ? um : varios);
function dataHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const p = n => String(n).padStart(2, '0');
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function dataCurta(iso) {
  if (!iso) return '—';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return d + '/' + m + '/' + a.slice(2);
}
const cmp = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true });
const load = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

const IC = {
  busca: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  baixo: '<path d="m6 9 6 6 6-6"/>', dir: '<path d="m9 18 6-6-6-6"/>', cima: '<path d="m18 15-6-6-6 6"/>', esq: '<path d="m15 18-6-6 6-6"/>',
  camadas: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  colunas: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="M15 3v18"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', mais: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  lapis: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  ord: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>',
  ordC: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>', ordB: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  alerta: '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  som: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>',
  recarregar: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>'
};
const ic = (n, cls) => '<svg' + (cls ? ' class="' + cls + '"' : '') + ' xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + IC[n] + '</svg>';

function toast(msg, tipo) {
  const t = document.createElement('div');
  t.className = 'toast ' + (tipo || 'ok');
  t.innerHTML = ic(tipo === 'erro' ? 'alerta' : 'check') + '<span>' + esc(msg) + '</span>';
  $('toasts').appendChild(t);
  setTimeout(() => t.remove(), tipo === 'erro' ? 7000 : 3500);
}

// ── a sessão (a mesma do app) ───────────────────────────────
const K_AUTH = 'manman.auth.v1';
let sessao = load(K_AUTH, null);
function guardaSessao(s) { sessao = s; if (s) save(K_AUTH, s); else localStorage.removeItem(K_AUTH); }
function sessaoDe(j) {
  if (!j || !j.access_token || !j.refresh_token || !j.user || !j.user.id) return null;
  return { access: j.access_token, refresh: j.refresh_token, userId: String(j.user.id).toLowerCase(), email: j.user.email || null,
    expira: j.expires_at || (Date.now() / 1000 + (j.expires_in || 3600)) };
}
async function authPost(caminho, corpo, token) {
  let r;
  try {
    r = await fetch(HW_CONFIG.SUPABASE_URL + '/auth/v1/' + caminho, {
      method: 'POST',
      headers: { apikey: HW_CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (token || HW_CONFIG.SUPABASE_ANON_KEY), 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo || {})
    });
  } catch (e) { throw new Error('Sem conexão. Confira a internet e tente de novo.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const c = j.error_code || j.error || '';
    if (c === 'invalid_credentials' || c === 'invalid_grant') throw new Error('E-mail ou senha errados.');
    throw new Error(j.msg || j.error_description || j.message || 'Não deu certo (HTTP ' + r.status + ').');
  }
  return j;
}
let renovando = null;
async function garanteToken(forcar) {
  if (!sessao || (!forcar && sessao.expira - Date.now() / 1000 > 60)) return;
  if (!renovando) renovando = (async () => {
    try { guardaSessao(sessaoDe(await authPost('token?grant_type=refresh_token', { refresh_token: sessao.refresh }))); }
    catch (e) { if (!/Sem conexão/.test(e.message)) guardaSessao(null); }
    finally { renovando = null; }
  })();
  await renovando;
}

// Uma chamada ao PostgREST com o token de quem entrou. Erro vira mensagem legível.
async function sb(caminho, opcoes) {
  opcoes = opcoes || {};
  await garanteToken();
  const fazer = () => fetch(HW_CONFIG.SUPABASE_URL + '/rest/v1/' + caminho, {
    method: opcoes.method || 'GET',
    headers: Object.assign({
      apikey: HW_CONFIG.SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + (sessao ? sessao.access : HW_CONFIG.SUPABASE_ANON_KEY),
      'Content-Type': 'application/json'
    }, opcoes.prefer ? { Prefer: opcoes.prefer } : {}),
    body: opcoes.body === undefined ? undefined : JSON.stringify(opcoes.body)
  });
  let r;
  try { r = await fazer(); } catch (e) { throw new Error('Sem conexão com o banco.'); }
  if (r.status === 401 && sessao) { await garanteToken(true); r = await fazer(); }
  const txt = await r.text();
  const j = txt ? (() => { try { return JSON.parse(txt); } catch (e) { return txt; } })() : null;
  if (!r.ok) {
    const e = new Error((j && (j.message || j.msg)) || ('HTTP ' + r.status));
    e.status = r.status; e.code = j && j.code;
    if (r.status === 403 || e.code === '42501') e.message = 'O banco recusou: sua conta não tem permissão de edição.';
    throw e;
  }
  return j;
}
// O PostgREST corta em 1.000 linhas sem avisar: toda leitura que pode crescer pagina.
async function sbTodas(consulta) {
  const out = [];
  for (let ini = 0; ; ini += 1000) {
    const pag = await sb(consulta + '&limit=1000&offset=' + ini);
    out.push(...pag);
    if (pag.length < 1000) return out;
  }
}

// ── o domínio: de onde a carta veio ─────────────────────────
// `fonte` guarda livro e capítulo numa coisa só ('cap3'). O backoffice mostra as duas
// separadas, que é como o professor pensa, e junta de volta na hora de gravar.
// Os livros vêm da tabela `livros` (aba Livros). O Livro 1 é `cap3`, sem prefixo; livro
// novo leva o id na frente: `npcr2-cap3` (ver supabase/livros.sql).
const LIVRO_PADRAO = 'npcr1';
const LIVROS_BASE = [{ id: LIVRO_PADRAO, nome: 'New Practical Chinese Reader 1', sigla: 'Livro 1', ordem: 1 }];
const livroDe = id => S.livros.find(l => l.id === id);
const ehLivro = id => !!livroDe(id);
function origemDe(fonte) {
  const f = fonte || '';
  const m = /^(?:([a-z0-9]+)-)?cap(\d+)$/.exec(f);
  if (m) return { livro: m[1] || LIVRO_PADRAO, cap: +m[2] };
  return { livro: f, cap: null };
}
const fonteDoCap = (livro, n) => (livro === LIVRO_PADRAO ? '' : livro + '-') + 'cap' + n;
function nomeLivro(livro) {
  const l = livroDe(livro);
  if (l) return l.sigla;
  if (livro === 'duolingo') return 'Duolingo';
  if (livro === 'caractere') return 'Caractere';
  const m = /^hsk(\d+)$/.exec(livro || '');
  if (m) return 'HSK ' + m[1];
  return livro || '—';
}
function nomeFonte(fonte) {
  const o = origemDe(fonte);
  if (o.cap != null) return (S.livros.length > 1 ? nomeLivro(o.livro) + ' · ' : '') + 'Cap. ' + o.cap;
  if (o.livro === 'caractere') return 'Caractere (sala de espera)';
  return nomeLivro(o.livro);
}
function ordemLivro(l) {
  const x = livroDe(l);
  if (x) return x.ordem * 1000;
  if (l === 'caractere') return 100000;
  const m = /^hsk(\d+)$/.exec(l || '');
  if (m) return 200000 + +m[1];
  if (l === 'duolingo') return 300000;
  return l ? 400000 : 999999;
}
function ordemFonte(fonte) {
  const o = origemDe(fonte);
  return o.cap != null ? ordemLivro(o.livro) + o.cap : ordemLivro(o.livro);
}
const ultimoCapDe = livro => Math.max(1, ...S.cards.map(x => origemDe(x.fonte)).filter(o => o.livro === livro).map(o => o.cap || 0));
const DECK_LABELS = { saudacoes: 'Saudações', numeros: 'Números', pronomes: 'Pronomes', verbos: 'Verbos', uteis: 'Úteis',
  estados: 'Estados', nomes: 'Nomes', familia: 'Família', comida: 'Comida', paises: 'Países', escola: 'Escola',
  identidade: 'Identidade', gostos: 'Gostos', animais: 'Animais', natureza: 'Natureza', tempo: 'Tempo',
  interrogativos: 'Interrogativos', lugares: 'Lugares', classificadores: 'Classificadores' };
const nomeDeck = d => d ? (DECK_LABELS[d] || d.charAt(0).toUpperCase() + d.slice(1)) : '—';
const ehFrase = c => (c.tags || []).includes('frase');
// Sentidos. Um 汉字 com mais de um sentido, ensinados em capítulos diferentes (在 "estar"
// no cap. 5, "em" no cap. 10), é uma carta por sentido. A principal é a do sentido mais
// antigo e fica como sempre foi; cada sentido extra é outra linha de `cards`, com o mesmo
// 汉字, o próprio pt, pinyin e capítulo, e a tag `sentido-de:<id da principal>`. Formato
// combinado com o iPhone e com a parte do aluno: não mudar.
const SENTIDO = 'sentido-de:';
const principalDe = c => { const t = (c.tags || []).find(x => x.startsWith(SENTIDO)); return t ? t.slice(SENTIDO.length) : null; };
const sentidosDe = id => S.cards.filter(c => principalDe(c) === id && !c.deleted)
  .sort((a, b) => ordemFonte(a.fonte) - ordemFonte(b.fonte) || cmp(a.id, b.id));
const raizDe = c => { const p = principalDe(c); return p && S.porId[p] ? S.porId[p] : c; };
const tagsSemSentido = c => (c.tags || []).filter(t => !t.startsWith(SENTIDO));
// Quantos sentidos tem a palavra de cada carta (a principal e os extras contam o mesmo).
// Contado uma vez por carga e refeito quando uma carta muda: a tabela pergunta isso por linha.
let cacheSentidos = null;
function nSentidos(c) {
  if (!cacheSentidos) {
    cacheSentidos = new Map();
    S.cards.forEach(x => { const p = principalDe(x); if (p && !x.deleted && S.porId[p]) cacheSentidos.set(p, (cacheSentidos.get(p) || 1) + 1); });
  }
  if (ehFrase(c)) return 0;
  return cacheSentidos.get(raizDe(c).id) || 1;
}
// O id do sentido novo: o pinyin sem tom + a primeira palavra do português (zai-em)
function idDeSentido(pinyin, pt) {
  const base = slug(pinyin).replace(/-/g, '');
  const w = slug(pt).split('-').filter(x => x.length > 1 && !['o', 'a', 'os', 'as', 'de', 'do', 'da', 'um', 'uma', 'e'].includes(x))[0] || 'sentido';
  let id = base + '-' + w, n = 2;
  while (S.porId[id]) id = base + '-' + w + '-' + n++;
  return id;
}
const nomeTipo = c => ehFrase(c) ? 'Frase' : 'Palavra';
function nomeAudio(c) {
  if (!c.audio_url) return 'Voz do aparelho';
  if (/\/nativo\//.test(c.audio_url)) return 'Gravação nativa';
  return 'Voz sintética';
}
const HANZI_RE = /[㐀-鿿]/g;
const nomeQuem = uid => uid ? (S.nomes[uid] || 'alguém') : 'script';

// ── estado ───────────────────────────────────────────────────
const S = {
  admin: false, cards: [], porId: {}, livros: LIVROS_BASE, semLivros: false, strokes: null, nomes: {}, hist: null, histCarta: {},
  aba: 'cartas', carregando: true,
  f: { busca: '', tipo: '', sentidos: '', livro: [], fonte: [], deck: [], situacao: 'app' },
  fh: { busca: '', quem: [] },
  fechados: new Set(), sel: new Set(), aberta: null
};

// ── colunas ──────────────────────────────────────────────────
const SITUACAO = c => c.deleted ? 'Fora do app' : 'No app';
const COLUNAS = [
  { key: 'hanzi', label: '汉字', valor: c => c.hanzi,
    render: c => '<span class="hz c-hz' + (ehFrase(c) ? ' frase' : '') + '">' + esc(c.hanzi) + '</span>' },
  { key: 'pinyin', label: 'Pinyin', valor: c => semAcento(c.pinyin), render: c => esc(c.pinyin) },
  { key: 'pt', label: 'Português', valor: c => semAcento(c.pt), render: c => '<div class="c-pt">' + esc(c.pt) + '</div>' },
  { key: 'tipo', label: 'Tipo', valor: nomeTipo, grupo: nomeTipo,
    render: c => '<span class="bd ' + (ehFrase(c) ? 'bd-b' : 'bd-n') + '">' + nomeTipo(c) + '</span>' },
  { key: 'livro', label: 'Livro', valor: c => ordemLivro(origemDe(c.fonte).livro), grupo: c => nomeLivro(origemDe(c.fonte).livro),
    ordemGrupo: c => ordemLivro(origemDe(c.fonte).livro), render: c => esc(nomeLivro(origemDe(c.fonte).livro)) },
  { key: 'cap', label: 'Capítulo', align: 'right', valor: c => ordemFonte(c.fonte), grupo: c => nomeFonte(c.fonte),
    ordemGrupo: c => ordemFonte(c.fonte), labelGrupo: 'Capítulo / origem',
    render: c => { const o = origemDe(c.fonte); return o.cap != null ? '<span class="num">' + o.cap + '</span>' : '<span class="t400">—</span>'; } },
  { key: 'deck', label: 'Tema', valor: c => nomeDeck(c.deck), grupo: c => nomeDeck(c.deck), render: c => esc(nomeDeck(c.deck)) },
  { key: 'sentidos', label: 'Sentidos', align: 'right', valor: nSentidos,
    grupo: c => nSentidos(c) > 1 ? nSentidos(c) + ' sentidos' : nSentidos(c) === 1 ? 'Um sentido' : 'Frases', ordemGrupo: c => -nSentidos(c),
    render: c => nSentidos(c) > 1 ? '<span class="num">' + nSentidos(c) + '</span>' : '<span class="t400">' + (nSentidos(c) ? '1' : '—') + '</span>' },
  { key: 'nota', label: 'Nota', valor: c => c.nota || '', render: c => c.nota ? '<div class="c-nota" title="' + esc(c.nota) + '">' + esc(c.nota) + '</div>' : '<span class="t400">—</span>' },
  { key: 'data_aula', label: 'Data da aula', oculta: true, valor: c => c.data_aula || '', render: c => '<span class="num">' + dataCurta(c.data_aula) + '</span>' },
  { key: 'audio', label: 'Áudio', oculta: true, valor: nomeAudio, grupo: nomeAudio, render: c => esc(nomeAudio(c)) },
  { key: 'situacao', label: 'Situação', oculta: true, valor: SITUACAO, grupo: SITUACAO,
    render: c => '<span class="bd ' + (c.deleted ? 'bd-r' : 'bd-g') + '">' + SITUACAO(c) + '</span>' },
  { key: 'editado', label: 'Editado', valor: c => c.editado_em || '', grupo: c => c.editado_em ? 'Editadas no backoffice' : 'Nunca editadas',
    labelGrupo: 'Editadas ou não',
    render: c => c.editado_em ? '<span class="num">' + dataHora(c.editado_em) + '</span> <span class="t400">· ' + esc(nomeQuem(c.editado_por)) + '</span>' : '<span class="t400">—</span>' },
  { key: 'id', label: 'Id', oculta: true, valor: c => c.id, render: c => '<span class="mono t300">' + esc(c.id) + '</span>' }
];
const COL = Object.fromEntries(COLUNAS.map(c => [c.key, c]));
const GRUPOS = COLUNAS.filter(c => c.grupo).map(c => ({ key: c.key, label: c.labelGrupo || c.label }));

// preferências da tabela (8.6): colunas visíveis, ordem, agrupamento, ordenação
const K_PREFS = 'manman-admin:tabela:cartas';
const prefs = (() => {
  const p = load(K_PREFS, {});
  const ordem = (p.ordem || []).filter(k => COL[k]);
  COLUNAS.forEach((c, i) => {           // coluna nova entra logo depois da que vem antes dela no código
    if (ordem.includes(c.key)) return;
    const antes = i > 0 ? ordem.indexOf(COLUNAS[i - 1].key) : -1;
    ordem.splice(antes + 1, 0, c.key);
  });
  const vis = Object.assign(Object.fromEntries(COLUNAS.map(c => [c.key, !c.oculta])), p.vis || {});
  return { ordem, vis, grupo: p.grupo === undefined ? 'cap' : p.grupo, ord: p.ord || { key: 'pinyin', dir: 'asc' } };
})();
const salvaPrefs = () => save(K_PREFS, prefs);

// ── carregar ─────────────────────────────────────────────────
async function carregar() {
  S.carregando = true; render();
  try {
    const [cards, ehAdmin, livros] = await Promise.all([
      sbTodas('cards?select=*&order=created_at.asc,id.asc'),
      sb('rpc/sou_admin', { method: 'POST', body: {} }).catch(e => { if (e.status === 404) return null; throw e; }),
      // sem a tabela (supabase/livros.sql não rodou), fica o Livro 1 de sempre
      sbTodas('livros?select=*&order=ordem.asc,id.asc').catch(() => null)
    ]);
    S.semLivros = !livros || !livros.length;
    S.livros = S.semLivros ? LIVROS_BASE : livros;
    S.admin = ehAdmin === true;
    S.semFase3 = ehAdmin === null;
    S.cards = cards; cacheSentidos = null;
    S.porId = Object.fromEntries(cards.map(c => [c.id, c]));
    if (S.admin) {
      const nomes = await sb('rpc/admins_nomes', { method: 'POST', body: {} }).catch(() => []);
      S.nomes = Object.fromEntries((nomes || []).map(n => [n.user_id, n.nome]));
    }
  } catch (e) {
    toast('Não consegui ler as cartas: ' + e.message, 'erro');
  }
  S.carregando = false;
  S.hist = null; S.histCarta = {};
  render();
  if (!S.strokes) fetch('strokes/strokes.json').then(r => r.json()).then(j => { S.strokes = new Set(Object.keys(j)); }).catch(() => {});
}

// ── filtros ──────────────────────────────────────────────────
function opcoesFonte() {
  const n = {};
  S.cards.forEach(c => { const k = c.fonte || ''; n[k] = (n[k] || 0) + 1; });
  return Object.keys(n).sort((a, b) => ordemFonte(a || null) - ordemFonte(b || null) || cmp(a, b))
    .map(k => ({ id: k, nome: (k ? nomeFonte(k) : '— sem origem') }));
}
function opcoesLivro() {
  const n = new Set(S.cards.map(c => origemDe(c.fonte).livro));
  return [...n].sort((a, b) => ordemLivro(a) - ordemLivro(b)).map(k => ({ id: k, nome: k ? nomeLivro(k) : '— sem origem' }));
}
function opcoesDeck() {
  return [...new Set(S.cards.map(c => c.deck))].sort((a, b) => cmp(nomeDeck(a), nomeDeck(b))).map(d => ({ id: d, nome: nomeDeck(d) }));
}
function filtradas() {
  const f = S.f, q = semAcento(f.busca).trim();
  return S.cards.filter(c =>
    (f.situacao === 'todas' || (f.situacao === 'fora' ? c.deleted : f.situacao === 'editadas' ? !!c.editado_em : !c.deleted)) &&
    (!f.tipo || (f.tipo === 'frase') === ehFrase(c)) &&
    (!f.sentidos || (f.sentidos === 'varios' ? nSentidos(c) > 1 : nSentidos(c) === 1)) &&
    (!f.livro.length || f.livro.includes(origemDe(c.fonte).livro)) &&
    (!f.fonte.length || f.fonte.includes(c.fonte || '')) &&
    (!f.deck.length || f.deck.includes(c.deck)) &&
    (!q || [c.hanzi, c.pinyin, c.pt, c.nota, c.id].some(v => semAcento(v).includes(q)) ||
      semAcento(c.pinyin).replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))));
}
const SELECTS = {
  tipo: { label: 'Tipo', opcoes: [{ id: 'palavra', nome: 'Palavras' }, { id: 'frase', nome: 'Frases' }] },
  sentidos: { label: 'Sentidos', opcoes: [{ id: 'varios', nome: 'Mais de um sentido' }, { id: 'um', nome: 'Um sentido só' }] },
  situacao: { label: 'Situação', sempre: true, opcoes: [{ id: 'app', nome: 'No app' }, { id: 'fora', nome: 'Fora do app' },
    { id: 'editadas', nome: 'Editadas no backoffice' }, { id: 'todas', nome: 'Todas' }] }
};
const MULTIS = {
  livro: { label: 'Livro', opcoes: opcoesLivro },
  fonte: { label: 'Capítulo', opcoes: opcoesFonte },
  deck: { label: 'Tema', opcoes: opcoesDeck }
};

// ── render: a página ─────────────────────────────────────────
function render() {
  if (!sessao) return renderEntrar();
  const m = $('main');
  if (!$('pg')) {
    m.innerHTML = '<div class="pagina" id="pg">' +
      '<div class="ph"><div class="ph-esq">' +
        '<a class="voltar" href="./">' + ic('esq', '').replace('<svg', '<svg width="16" height="16"') + 'Mànmàn</a><span class="sep">/</span>' +
        '<h1>Backoffice</h1><span id="selo"></span></div>' +
      '<div class="ph-dir">' +
        '<button class="bq" data-act="info" title="Como funciona" aria-label="Como funciona">' + ic('info') + '</button>' +
        '<button class="btn btn-sec" data-act="recarregar" title="Buscar de novo no banco">' + ic('recarregar') + 'Atualizar</button>' +
        '<button class="btn btn-sec" data-act="sair" title="' + esc(sessao.email || '') + '">' + ic('sair') + 'Sair</button>' +
        '<span id="add"></span>' +
      '</div></div>' +
      '<div class="abas" id="abas"></div>' +
      '<div id="conteudo"></div></div>';
  }
  $('selo').innerHTML = S.carregando ? '' : S.admin ? '' :
    '<span class="bd bd-a" title="' + esc(S.semFase3 ? 'O banco ainda não tem o backoffice: falta rodar supabase/fase3_backoffice.sql no SQL Editor.' :
      'Sua conta (' + (sessao.email || '') + ') não está na tabela admins do banco.') + '">Só leitura</span>';
  $('add').innerHTML = !S.admin ? '' : S.aba === 'livros'
    ? (S.semLivros ? '' : '<button class="btn btn-add" data-act="novo-livro">' + ic('mais') + 'Novo livro</button>')
    : '<button class="btn btn-add" data-act="nova">' + ic('mais') + 'Nova carta</button>';
  $('abas').innerHTML = [['cartas', 'Cartas'], ['livros', 'Livros'], ['historico', 'Histórico']].map(([k, l]) =>
    '<button class="aba' + (S.aba === k ? ' on' : '') + '" data-act="aba" data-v="' + k + '"' +
    (k === 'historico' && !S.admin ? ' disabled style="opacity:.4;cursor:not-allowed" title="Só para quem pode editar"' : '') + '>' + l + '</button>').join('');
  if (S.aba === 'cartas') renderCartas(); else if (S.aba === 'livros') renderLivros(); else renderHistorico();
}

function botaoSelect(k) {
  const d = SELECTS[k], v = S.f[k];
  const cheio = !!v;
  const nome = v ? d.opcoes.find(o => o.id === v).nome : d.label;
  return '<button class="sel' + (cheio ? ' cheio' : '') + '" data-act="select" data-k="' + k + '"><span>' + esc(nome) + '</span>' + ic('baixo') + '</button>';
}
function botaoMulti(k, alvo) {
  const d = MULTIS[k] || alvo, v = (alvo ? S.fh : S.f)[k];
  const ops = typeof d.opcoes === 'function' ? d.opcoes() : d.opcoes;
  const nomes = v.map(x => (ops.find(o => o.id === x) || { nome: x }).nome).join(', ');
  return '<button class="sel' + (v.length ? ' cheio' : '') + '" data-act="multi" data-k="' + k + '"' + (alvo ? ' data-h="1"' : '') + '>' +
    (v.length ? '<span><span class="chipqtd">' + v.length + '</span><span class="sel-nomes">' + esc(nomes) + '</span></span>' : '<span>' + esc(d.label) + '</span>') +
    ic('baixo') + '</button>';
}

function renderCartas() {
  const c = $('conteudo');
  if (!$('tb-cartas')) {
    c.innerHTML = '<div class="barra"><div class="filtros">' +
      '<label class="busca" id="busca-w">' + ic('busca') + '<input id="busca" placeholder="Buscar 汉字, pinyin, português…" autocomplete="off"></label>' +
      '<span id="fbtns" style="display:contents"></span></div>' +
      '<div class="dir"><button class="bq" data-act="grupo" aria-label="Agrupar por" title="Agrupar por">' + ic('camadas') + '</button>' +
      '<button class="bq" data-act="colunas" aria-label="Colunas para exibir" title="Colunas para exibir">' + ic('colunas') + '</button></div></div>' +
      '<div class="moldura" id="tb-cartas"><div class="contagem" id="contagem"></div><div class="rolar"><table><thead id="thead"></thead><tbody id="tbody"></tbody></table></div></div>';
    $('busca').value = S.f.busca;
    $('busca').oninput = e => { S.f.busca = e.target.value; S.sel.clear(); renderTabela(); };
  }
  renderTabela();
}

function renderBarra() {
  $('busca-w').classList.toggle('cheio', !!S.f.busca);
  $('fbtns').innerHTML = botaoMulti('livro') + botaoMulti('fonte') + botaoMulti('deck') + botaoSelect('tipo') + botaoSelect('sentidos') + botaoSelect('situacao');
  const [bg, bc] = document.querySelectorAll('.dir .bq');
  bg.classList.toggle('ativo', !!prefs.grupo);
  bc.classList.toggle('ativo', COLUNAS.some(c => prefs.vis[c.key] === false));
}

function colunasVisiveis() {
  return prefs.ordem.map(k => COL[k]).filter(c => prefs.vis[c.key] !== false && c.key !== prefs.grupo);
}
function ordenar(linhas) {
  const o = prefs.ord;
  if (!o || !COL[o.key]) return linhas;
  const v = COL[o.key].valor, s = o.dir === 'desc' ? -1 : 1;
  return linhas.slice().sort((a, b) => {
    const x = v(a), y = v(b);
    return s * (typeof x === 'number' && typeof y === 'number' ? x - y : cmp(x, y)) || cmp(a.id, b.id);
  });
}

function renderTabela() {
  renderBarra();
  const linhas = ordenar(filtradas());
  S.visiveis = linhas;
  // Os sentidos vão logo embaixo da principal (e no grupo dela), não soltos. Sentido cuja
  // principal ficou de fora do filtro aparece sozinho, com a etiqueta.
  const naLista = new Set(linhas.map(c => c.id)), filhos = new Map();
  linhas.forEach(c => { const p = principalDe(c); if (p && naLista.has(p)) { if (!filhos.has(p)) filhos.set(p, []); filhos.get(p).push(c); } });
  const blocos = linhas.filter(c => !(principalDe(c) && naLista.has(principalDe(c))))
    .map(c => [c].concat((filhos.get(c.id) || []).sort((a, b) => ordemFonte(a.fonte) - ordemFonte(b.fonte))));
  const bloco = b => b.map((c, i) => linha(c, cols, i > 0)).join('');
  const cols = colunasVisiveis();
  const span = cols.length + (S.admin ? 1 : 0);
  // cabeçalho
  const todasSel = S.admin && linhas.length > 0 && linhas.every(c => S.sel.has(c.id));
  $('thead').innerHTML = '<tr>' + (S.admin ? '<th class="chk"><input type="checkbox" data-act="sel-todas"' + (todasSel ? ' checked' : '') + ' title="Selecionar as ' + fmtN(linhas.length) + ' da lista"></th>' : '') +
    cols.map(c => {
      const on = prefs.ord.key === c.key;
      const icone = on ? (prefs.ord.dir === 'asc' ? 'ordC' : 'ordB') : 'ord';
      return '<th class="ord" data-act="ord" data-k="' + c.key + '"' + (c.align === 'right' ? ' style="text-align:right"' : '') + '><span class="th-in"' +
        (c.align === 'right' ? ' style="flex-direction:row-reverse"' : '') + '>' + esc(c.label) + ic(icone, on ? 'on' : '') + '</span></th>';
    }).join('') + '</tr>';
  // contagem + ações em lote
  const nSel = [...S.sel].filter(id => S.porId[id]).length;
  $('contagem').innerHTML = '<span>' + (S.carregando ? 'Carregando…' : plural(linhas.length, 'carta encontrada', 'cartas encontradas')) + '</span>' +
    (nSel ? '<span class="lote"><span class="t200"><b>' + fmtN(nSel) + '</b> ' + (nSel === 1 ? 'selecionada' : 'selecionadas') + '</span>' +
      '<button class="btn btn-sec btn-sm" data-act="lote-origem">Mudar livro / capítulo</button>' +
      '<button class="btn btn-sec btn-sm" data-act="lote-deck">Mudar tema</button>' +
      '<button class="btn btn-ghost btn-sm" data-act="lote-limpar">Limpar seleção</button></span>' : '');
  // corpo
  let h = '';
  if (S.carregando) h = '<tr><td class="vazio" colspan="' + span + '">Carregando…</td></tr>';
  else if (!linhas.length) h = '<tr><td class="vazio" colspan="' + span + '">Nenhuma carta com esses filtros.</td></tr>';
  else if (prefs.grupo && COL[prefs.grupo]) {
    const g = COL[prefs.grupo], grupos = new Map();
    blocos.forEach(b => { const k = g.grupo(b[0]) || '—'; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(b); });
    const chaves = [...grupos.keys()].sort((a, b) => g.ordemGrupo ? g.ordemGrupo(grupos.get(a)[0][0]) - g.ordemGrupo(grupos.get(b)[0][0]) : cmp(a, b));
    chaves.forEach(k => {
      const fechado = S.fechados.has(prefs.grupo + ':' + k), itens = grupos.get(k);
      h += '<tr class="grp" data-act="grp" data-k="' + esc(prefs.grupo + ':' + k) + '"><td colspan="' + span + '"><span class="g-in">' +
        ic(fechado ? 'dir' : 'baixo') + esc(k) + '<span class="g-n">(' + fmtN(itens.reduce((n, b) => n + b.length, 0)) + ')</span></span></td></tr>';
      if (!fechado) h += itens.map(bloco).join('');
    });
  } else h = blocos.map(bloco).join('');
  $('tbody').innerHTML = h;
}
function linha(c, cols, sub) {
  const on = S.sel.has(c.id), p = principalDe(c), pc = p && S.porId[p];
  // sentido embaixo da principal: a seta; solto (principal fora do filtro): a etiqueta
  const marca = sub ? '<span class="sub-seta" title="Outro sentido de ' + esc(pc ? pc.hanzi + ' · ' + pc.pt : '') + '">↳</span>'
    : p ? ' <span class="bd bd-n" title="Sentido de ' + esc(pc ? pc.hanzi + ' · ' + pc.pt : p) + '">sentido</span>' : '';
  return '<tr class="l' + (on ? ' sel-on' : '') + (sub ? ' sub' : '') + '" data-act="abrir" data-id="' + esc(c.id) + '">' +
    (S.admin ? '<td class="chk" data-act="sel"><input type="checkbox" data-act="sel" data-id="' + esc(c.id) + '"' + (on ? ' checked' : '') + '></td>' : '') +
    cols.map((k, i) => '<td' + (k.align === 'right' ? ' style="text-align:right"' : '') + '>' +
      (i === 0 && sub ? marca : '') + k.render(c) + (i === 0 && !sub ? marca : '') + '</td>').join('') + '</tr>';
}

// ── render: histórico ────────────────────────────────────────
const CAMPOS_DIFF = [['hanzi', '汉字'], ['pinyin', 'Pinyin'], ['pt', 'Português'], ['fonte', 'Capítulo'], ['deck', 'Tema'], ['nota', 'Nota'],
  ['data_aula', 'Data da aula'], ['tags', 'Tipo / sentido'], ['deleted', 'Situação'], ['audio_url', 'Áudio']];
function mostraCampo(k, v) {
  if (k === 'audio_url') return v ? 'com áudio' : 'sem áudio';
  if (v == null || v === '') return '—';
  if (k === 'fonte') return nomeFonte(v);
  if (k === 'deck') return nomeDeck(v);
  if (k === 'tags') {
    const p = (v || []).find(t => t.startsWith(SENTIDO)), pc = p && S.porId[p.slice(SENTIDO.length)];
    return ((v || []).includes('frase') ? 'Frase' : 'Palavra') + (p ? ' · sentido de ' + (pc ? pc.hanzi + ' ' + pc.pt : p.slice(SENTIDO.length)) : '');
  }
  if (k === 'deleted') return v ? 'Fora do app' : 'No app';
  if (k === 'data_aula') return dataCurta(v);
  return String(v);
}
function mudancas(h) {
  if (h.acao === 'criou') return [['', 'Carta nova', null, null]];
  return CAMPOS_DIFF.filter(([k]) => JSON.stringify(h.antes[k] ?? null) !== JSON.stringify(h.depois[k] ?? null))
    .map(([k, l]) => [k, l, h.antes[k], h.depois[k]]);
}
function diffHtml(h) {
  const ms = mudancas(h);
  if (h.acao === 'criou') return '<span class="bd bd-g">Carta nova</span>';
  if (!ms.length) return '<span class="t400">sem mudança visível</span>';
  return '<div class="diff">' + ms.map(([k, l, a, d]) => '<span class="t400">' + esc(l) + '</span><span><del' + (k === 'hanzi' ? ' class="hz"' : '') + '>' + esc(mostraCampo(k, a)) +
    '</del> → <ins' + (k === 'hanzi' ? ' class="hz"' : '') + '>' + esc(mostraCampo(k, d)) + '</ins></span>').join('') + '</div>';
}
async function renderHistorico() {
  const c = $('conteudo');
  if (!S.admin) { c.innerHTML = ''; return; }
  if (!$('tb-hist')) {
    c.innerHTML = '<div class="barra"><div class="filtros">' +
      '<label class="busca" id="hbusca-w">' + ic('busca') + '<input id="hbusca" placeholder="Buscar carta" autocomplete="off"></label>' +
      '<span id="hbtns" style="display:contents"></span></div></div>' +
      '<div class="moldura" id="tb-hist"><div class="contagem" id="hcontagem"></div><div class="rolar"><table><thead><tr>' +
      '<th>Quando</th><th>Quem</th><th>Carta</th><th>O que mudou</th></tr></thead><tbody id="hbody"></tbody></table></div></div>';
    $('hbusca').value = S.fh.busca;
    $('hbusca').oninput = e => { S.fh.busca = e.target.value; renderHistLinhas(); };
  }
  if (S.hist === null) {
    renderHistLinhas();
    try { S.hist = await sbTodas('cards_historico?select=*&order=quando.desc,id.desc'); }
    catch (e) { S.hist = []; toast('Não consegui ler o histórico: ' + e.message, 'erro'); }
  }
  renderHistLinhas();
}
const HQUEM = { label: 'Quem', opcoes: () => [...new Set((S.hist || []).map(h => h.quem || ''))].map(u => ({ id: u, nome: nomeQuem(u) })) };
function renderHistLinhas() {
  if (!$('hbody')) return;
  $('hbusca-w').classList.toggle('cheio', !!S.fh.busca);
  $('hbtns').innerHTML = botaoMulti('quem', HQUEM);
  if (S.hist === null) { $('hcontagem').textContent = 'Carregando…'; $('hbody').innerHTML = '<tr><td class="vazio" colspan="4">Carregando…</td></tr>'; return; }
  const q = semAcento(S.fh.busca).trim();
  const ls = S.hist.filter(h => (!S.fh.quem.length || S.fh.quem.includes(h.quem || '')) &&
    (!q || [h.card_id, h.depois.hanzi, h.depois.pinyin, h.depois.pt].some(v => semAcento(v).includes(q))));
  $('hcontagem').textContent = plural(ls.length, 'mudança encontrada', 'mudanças encontradas');
  $('hbody').innerHTML = ls.length ? ls.map(h => '<tr class="l" data-act="abrir" data-id="' + esc(h.card_id) + '">' +
    '<td class="num" style="white-space:nowrap">' + dataHora(h.quando) + '</td><td>' + esc(nomeQuem(h.quem)) + '</td>' +
    '<td><span class="hz" style="font-size:16px">' + esc(h.depois.hanzi) + '</span> <span class="t300">' + esc(h.depois.pinyin) + '</span></td>' +
    '<td>' + diffHtml(h) + '</td></tr>').join('') :
    '<tr><td class="vazio" colspan="4">Nenhuma mudança feita pelo backoffice ainda.</td></tr>';
}

// ── render: livros ───────────────────────────────────────────
function renderLivros() {
  const linhas = S.livros.slice().sort((a, b) => a.ordem - b.ordem || cmp(a.id, b.id)).map(l => {
    const cs = S.cards.filter(c => origemDe(c.fonte).livro === l.id && origemDe(c.fonte).cap != null && !c.deleted);
    const caps = [...new Set(cs.map(c => origemDe(c.fonte).cap))];
    return Object.assign({ cartas: cs.length, caps: caps.length, exemplo: fonteDoCap(l.id, 1) }, l);
  });
  const clicavel = S.admin && !S.semLivros;
  $('conteudo').innerHTML = '<div class="moldura"><div class="contagem"><span>' +
    (S.semLivros ? 'A tabela de livros ainda não existe no banco (falta rodar supabase/livros.sql). Até lá, vale o Livro 1.' : plural(linhas.length, 'livro', 'livros')) +
    '</span></div><div class="rolar"><table><thead><tr><th>Sigla</th><th>Nome</th><th>Capítulo no fonte</th><th style="text-align:right">Ordem</th>' +
    '<th style="text-align:right">Capítulos</th><th style="text-align:right">Cartas</th></tr></thead><tbody>' +
    linhas.map(l => '<tr class="l"' + (clicavel ? ' data-act="editar-livro" data-id="' + esc(l.id) + '"' : ' style="cursor:default"') + '><td style="font-weight:500">' + esc(l.sigla) + '</td>' +
      '<td>' + esc(l.nome) + '</td><td><span class="mono t300">' + esc(l.exemplo) + '</span></td>' +
      '<td class="num" style="text-align:right">' + l.ordem + '</td><td class="num" style="text-align:right">' + fmtN(l.caps) + '</td>' +
      '<td class="num" style="text-align:right">' + fmtN(l.cartas) + '</td></tr>').join('') +
    '</tbody></table></div></div>';
}
function abreLivro(id) {
  const l = id ? livroDe(id) : null;
  const prox = Math.max(0, ...S.livros.map(x => x.ordem)) + 1;
  const d = dialog('<h2>' + (l ? 'Editar livro' : 'Novo livro') + '</h2><form class="form" id="lf" autocomplete="off">' +
    '<div class="campo largo"><label for="lv-nome">Nome</label><input class="inp" id="lv-nome" value="' + esc(l ? l.nome : '') + '" placeholder="New Practical Chinese Reader 2"></div>' +
    '<div class="campo"><label for="lv-sigla">Sigla</label><input class="inp" id="lv-sigla" value="' + esc(l ? l.sigla : 'Livro ' + prox) + '">' +
      '<span class="ajuda">O que o app mostra no seletor e antes do capítulo.</span></div>' +
    '<div class="campo"><label for="lv-ordem">Ordem</label><input class="inp num" type="number" min="1" max="99" id="lv-ordem" value="' + (l ? l.ordem : prox) + '"></div>' +
    '<div class="campo largo"><label for="lv-id">Id</label><input class="inp mono" id="lv-id" value="' + esc(l ? l.id : 'npcr' + prox) + '"' + (l ? ' disabled' : '') + '>' +
      '<span class="ajuda" id="lv-aj"></span></div></form>' +
    '<div class="dlg-rodape"><button class="btn btn-ghost" data-act="cancelar">Cancelar</button><button class="btn btn-default" id="lv-ok">' + (l ? 'Salvar' : 'Criar livro') + '</button></div>', true);
  const v = k => d.querySelector('#lv-' + k);
  const aj = () => { v('aj').textContent = l ? 'Não muda depois de criado: está no capítulo de cada carta (' + fonteDoCap(l.id, 3) + ').'
    : 'Minúsculo, sem espaço. O capítulo 3 deste livro fica "' + fonteDoCap(v('id').value.trim() || '…', 3) + '" nas cartas.'; };
  v('id').oninput = aj; aj();
  v('nome').focus();
  d.querySelector('[data-act=cancelar]').onclick = fechaDialog;
  d.querySelector('#lf').onsubmit = e => { e.preventDefault(); v('ok').click(); };
  v('ok').onclick = async () => {
    const corpo = { nome: v('nome').value.trim(), sigla: v('sigla').value.trim(), ordem: parseInt(v('ordem').value, 10) };
    const novoId = v('id').value.trim();
    if (!corpo.nome) return toast('Falta o nome.', 'erro');
    if (!corpo.sigla) return toast('Falta a sigla.', 'erro');
    if (!(corpo.ordem >= 1)) return toast('Falta a ordem.', 'erro');
    if (!l && !/^[a-z0-9]{2,20}$/.test(novoId)) return toast('Id só com letras minúsculas e números (ex.: npcr2).', 'erro');
    if (!l && (livroDe(novoId) || S.cards.some(c => c.fonte === novoId))) return toast('Esse id já é usado.', 'erro');
    v('ok').disabled = true; v('ok').textContent = 'Salvando…';
    try {
      const r = l ? await sb('livros?id=eq.' + encodeURIComponent(l.id), { method: 'PATCH', body: corpo, prefer: 'return=representation' })
        : await sb('livros', { method: 'POST', body: Object.assign({ id: novoId }, corpo), prefer: 'return=representation' });
      if (!r || !r.length) throw new Error('O banco não gravou.');
      S.livros = S.livros.filter(x => x.id !== r[0].id).concat(r).sort((a, b) => a.ordem - b.ordem || cmp(a.id, b.id));
      fechaDialog(); toast(l ? 'Livro salvo' : 'Livro criado'); render();
    } catch (e) { v('ok').disabled = false; v('ok').textContent = l ? 'Salvar' : 'Criar livro'; toast(e.message, 'erro'); }
  };
}

// ── popovers (13) ────────────────────────────────────────────
let pop = null;
function fechaPop() { if (pop) { pop.el.remove(); pop = null; } }
function abrePop(ancora, larg, alinhar, desenha) {
  fechaPop();
  const el = document.createElement('div');
  el.className = 'pop'; el.style.width = larg + 'px';
  document.body.appendChild(el);
  pop = { el, ancora, desenha };
  desenha(el);
  const r = ancora.getBoundingClientRect();
  el.style.top = (r.bottom + 4) + 'px';
  el.style.left = Math.max(8, Math.min(window.innerWidth - larg - 8, alinhar === 'end' ? r.right - larg : r.left)) + 'px';
}
function popMulti(ancora, k, h) {
  const d = h ? HQUEM : MULTIS[k], alvo = h ? S.fh : S.f;
  let busca = '';
  const atualiza = () => { if (h) renderHistLinhas(); else { S.sel.clear(); renderTabela(); } };
  abrePop(ancora, 256, 'start', el => {
    const ops = (typeof d.opcoes === 'function' ? d.opcoes() : d.opcoes).filter(o => semAcento(o.nome).includes(semAcento(busca)));
    el.innerHTML = '<div class="pop-busca">' + ic('busca') + '<input id="pop-q" placeholder="Buscar…" value="' + esc(busca) + '"></div>' +
      '<div class="pop-lista">' + (ops.map(o => '<button class="pop-item" data-o="' + esc(o.id) + '"><span class="qd' + (alvo[k].includes(o.id) ? ' on' : '') + '">' +
        (alvo[k].includes(o.id) ? ic('check') : '') + '</span><span>' + esc(o.nome) + '</span></button>').join('') || '<p class="pop-item t400">Nada encontrado.</p>') + '</div>' +
      '<div class="pop-rodape"><button data-todos>Marcar todos</button><button data-limpar>Limpar</button></div>';
    const q = el.querySelector('#pop-q');
    q.oninput = () => { busca = q.value; pop.desenha(el); const n = el.querySelector('#pop-q'); n.focus(); n.setSelectionRange(busca.length, busca.length); };
    el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
      const id = b.dataset.o;
      alvo[k] = alvo[k].includes(id) ? alvo[k].filter(x => x !== id) : [...alvo[k], id];
      pop.desenha(el); atualiza();
    });
    el.querySelector('[data-todos]').onclick = () => { alvo[k] = (typeof d.opcoes === 'function' ? d.opcoes() : d.opcoes).map(o => o.id); pop.desenha(el); atualiza(); };
    el.querySelector('[data-limpar]').onclick = () => { alvo[k] = []; pop.desenha(el); atualiza(); };
  });
}
function popSelect(ancora, k) {
  const d = SELECTS[k];
  abrePop(ancora, 200, 'start', el => {
    const ops = (d.sempre ? [] : [{ id: '', nome: d.label + ': todos' }]).concat(d.opcoes);
    el.innerHTML = ops.map(o => '<button class="pop-item" data-o="' + o.id + '"><span style="flex:1">' + esc(o.nome) + '</span>' +
      (S.f[k] === o.id ? ic('check').replace('<svg', '<svg width="14" height="14"') : '') + '</button>').join('');
    el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { S.f[k] = b.dataset.o; S.sel.clear(); fechaPop(); renderTabela(); });
  });
}
function popGrupo(ancora) {
  abrePop(ancora, 208, 'end', el => {
    el.innerHTML = '<p class="pop-tit">Agrupar por</p>' + GRUPOS.map(g => {
      const on = prefs.grupo === g.key;
      return '<button class="pop-item g' + (on ? ' on' : '') + '" data-g="' + g.key + '"><span class="qd' + (on ? ' on' : '') + '">' + (on ? ic('check') : '') + '</span>' + esc(g.label) + '</button>';
    }).join('') + (prefs.grupo ? '<button class="pop-remover" data-g="">Remover agrupamento</button>' : '');
    el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
      prefs.grupo = prefs.grupo === b.dataset.g ? '' : b.dataset.g; salvaPrefs(); pop.desenha(el); renderTabela();
    });
  });
}
function popColunas(ancora) {
  abrePop(ancora, 288, 'end', el => {
    const n = COLUNAS.filter(c => prefs.vis[c.key] !== false).length, todas = n === COLUNAS.length;
    el.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;padding:0 8px 4px"><p class="pop-tit" style="padding:0">Colunas (' + n + '/' + COLUNAS.length + ')</p>' +
      '<button class="link" data-todas style="padding:4px 8px">' + (todas ? 'Ocultar todas' : 'Mostrar todas') + '</button></div>' +
      '<p class="t400" style="padding:0 8px 8px;margin:0">Use as setas para reordenar</p><div class="pop-lista">' +
      prefs.ordem.map((k, i) => '<div class="col-linha"><label><input type="checkbox" data-c="' + k + '"' + (prefs.vis[k] !== false ? ' checked' : '') + '>' + esc(COL[k].label) + '</label>' +
        '<button data-m="' + i + '" data-d="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="Subir">' + ic('cima') + '</button>' +
        '<button data-m="' + i + '" data-d="1"' + (i === prefs.ordem.length - 1 ? ' disabled' : '') + ' aria-label="Descer">' + ic('baixo') + '</button></div>').join('') + '</div>';
    el.querySelectorAll('[data-c]').forEach(b => b.onchange = () => { prefs.vis[b.dataset.c] = b.checked; salvaPrefs(); pop.desenha(el); renderTabela(); });
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const i = +b.dataset.m, j = i + +b.dataset.d; [prefs.ordem[i], prefs.ordem[j]] = [prefs.ordem[j], prefs.ordem[i]];
      salvaPrefs(); pop.desenha(el); renderTabela();
    });
    el.querySelector('[data-todas]').onclick = () => { COLUNAS.forEach(c => { prefs.vis[c.key] = !todas; }); salvaPrefs(); pop.desenha(el); renderTabela(); };
  });
}

// ── gaveta (11.1) ────────────────────────────────────────────
function fechaGaveta() { S.aberta = null; $('camada').innerHTML = ''; }
function gaveta(titulo, acoes, etiquetas, corpo) {
  $('camada').innerHTML = '<div class="veu" data-act="fechar-gaveta"></div><aside class="gaveta" role="dialog" aria-label="' + esc(titulo) + '"><div class="g-corpo">' +
    '<header class="g-cab"><div class="ph"><div class="ph-esq"><button class="bq" data-act="fechar-gaveta" aria-label="Fechar" title="Fechar">' + ic('x') + '</button>' +
    '<h2>' + titulo + '</h2></div><div class="ph-dir">' + acoes + '</div></div></header>' +
    (etiquetas ? '<div class="g-etq">' + etiquetas + '</div>' : '') + '<div class="secoes">' + corpo + '</div></div></aside>';
}
const secao = (titulo, conteudo, extra) => '<section><div class="sec-tit"><h3>' + esc(titulo) + '</h3>' + (extra ? '<span>' + extra + '</span>' : '') + '</div>' + conteudo + '</section>';
const campos = pares => '<dl class="campos">' + pares.map(([r, v]) => '<dt>' + esc(r) + '</dt><dd>' + (v == null || v === '' ? '—' : v) + '</dd>').join('') + '</dl>';

async function abreCarta(id) {
  const c = S.porId[id];
  if (!c) { toast('Essa carta não está mais no banco.', 'erro'); return; }
  S.aberta = id;
  const acoes = S.admin ? '<button class="btn btn-sec" data-act="tirar" data-id="' + esc(id) + '">' + (c.deleted ? 'Voltar pro app' : 'Tirar do app') + '</button>' +
    '<button class="btn btn-sec" data-act="editar" data-id="' + esc(id) + '">' + ic('lapis') + 'Editar</button>' : '';
  const etq = '<span class="mono t400">' + esc(c.id) + '</span><span class="t400">·</span>' + COL.tipo.render(c) + ' ' + COL.situacao.render(c);
  // cada coluna da tabela, inclusive as ocultas (11.1); o livro por extenso
  const dados = COLUNAS.filter(k => !['hanzi', 'id', 'nota'].includes(k.key)).map(k => [k.label,
    k.key === 'livro' && livroDe(origemDe(c.fonte).livro) ? esc(livroDe(origemDe(c.fonte).livro).nome) : k.key === 'cap' && origemDe(c.fonte).cap == null ? '—' : k.render(c)]);
  const temHist = S.admin;
  const corpo = '<div class="cartao" style="display:flex;align-items:center;gap:20px">' +
      '<span class="hz hz-grande' + (ehFrase(c) ? ' frase' : '') + '">' + esc(c.hanzi) + '</span>' +
      '<div style="min-width:0"><div style="font-size:16px">' + esc(c.pinyin) + '</div><div class="t300" style="font-size:14px;margin-top:2px">' + esc(c.pt) + '</div>' +
      (c.audio_url ? '<button class="link" data-act="ouvir" data-id="' + esc(id) + '" style="margin-top:8px;display:inline-flex;align-items:center;gap:4px">' +
        ic('som').replace('<svg', '<svg width="14" height="14"') + 'Ouvir</button>' : '') + '</div></div>' +
    secao('Dados', '<div class="cartao">' + campos(dados) + '</div>') +
    (c.nota && nSentidos(c) < 2 ? secao('Nota', '<p style="margin:0;font-size:14px;line-height:1.5">' + esc(c.nota) + '</p>') : '') +
    secaoSentidosGaveta(c) +
    (temHist ? secao('Histórico', '<div class="cartao" id="g-hist"><span class="t400">Carregando…</span></div>') : '');
  gaveta(esc(c.hanzi) + ' <span class="t300" style="font-weight:400">· ' + esc(c.pinyin) + '</span>', acoes, etq, corpo);
  if (temHist) {
    try {
      const hs = S.histCarta[id] || (S.histCarta[id] = await sb('cards_historico?select=*&card_id=eq.' + encodeURIComponent(id) + '&order=quando.desc,id.desc'));
      if (S.aberta !== id || !$('g-hist')) return;
      $('g-hist').innerHTML = hs.length ? '<div class="lista-hist">' + hs.map(h => '<div><span class="num">' + dataHora(h.quando) + '</span> <span class="t400">· ' +
        esc(nomeQuem(h.quem)) + '</span>' + (h.acao === 'criou' ? ' <span class="bd bd-g">criou</span>' : diffHtml(h)) + '</div>').join('') + '</div>' :
        '<span class="t400">Nenhuma mudança pelo backoffice. Antes dele, o que vale é o histórico do git do seed_cards.json.</span>';
    } catch (e) { if ($('g-hist')) $('g-hist').innerHTML = '<span class="erro-txt">' + esc(e.message) + '</span>'; }
  }
}

function linhaSentido(x, n, extra) {
  return '<div class="sent-l"><span class="sent-n num">' + n + '</span><span class="sent-tx"><b>' + esc(x.pt) + '</b> <span class="t300">' + esc(x.pinyin) +
    ' · ' + esc(nomeFonte(x.fonte)) + '</span></span>' + (extra || '') + '</div>';
}
function secaoSentidosGaveta(c) {
  const raiz = raizDe(c), extras = sentidosDe(raiz.id);
  if (!extras.length && raiz === c) return '';
  const todos = [raiz].concat(extras);
  return secao('Sentidos', '<div class="cartao"><div class="lista-hist">' + todos.map((x, i) =>
    '<div' + (x.id === c.id ? '' : ' data-act="abrir" data-id="' + esc(x.id) + '" style="cursor:pointer"') + '>' +
    linhaSentido(x, i + 1, x.id === c.id ? '<span class="bd bd-n">esta</span>' : '') +
    '<div class="sent-nota' + (x.nota ? '' : ' t400') + '">' + (x.nota ? esc(x.nota) : 'Sem nota.') + '</div></div>').join('') + '</div></div>', plural(todos.length, 'sentido', 'sentidos'));
}

function comoFunciona() {
  S.aberta = null;
  const item = (t, d) => '<div style="padding:8px 12px;border-top:1px solid hsl(var(--menu-border-300))"><div style="font-weight:500">' + t + '</div><div class="t300" style="margin-top:2px;line-height:1.5">' + d + '</div></div>';
  const lista = itens => '<div class="cartao" style="padding:0"><div style="margin-top:-1px">' + itens.join('') + '</div></div>';
  gaveta('Como funciona: Backoffice', '', '',
    secao('O que a tela mostra', '<div class="cartao" style="line-height:1.5">Todas as cartas do banco — palavras e frases —, que são o que o app e o iPhone mostram. ' +
      'Filtre por livro, capítulo, tema e tipo; agrupe por capítulo (o padrão), livro, tema, tipo ou situação; escolha as colunas. Clicar numa linha abre a carta.</div>') +
    secao('O que dá para fazer', lista([
      item('Editar', 'Livro e capítulo, 汉字, pinyin, português, tema, nota e data da aula. Grava direto no banco: quem abrir o app com internet já recebe.'),
      item('Mudar várias de uma vez', 'Marque as caixinhas à esquerda e use “Mudar livro / capítulo” ou “Mudar tema” na faixa da contagem.'),
      item('Nova carta', 'Cria a carta no banco. O id sai do pinyin e não muda depois: é a chave do progresso de quem estuda e do arquivo de áudio.'),
      item('Tirar do app', 'A carta some para todo mundo, mas não é apagada: o progresso e o registro ficam, e “Voltar pro app” desfaz.'),
      item('Sentidos', 'Um 汉字 com mais de um sentido (在: estar, cap. 5; em, cap. 10) é uma carta por sentido. Na edição da carta, “+ sentido” cria o extra, “Juntar” liga uma carta de mesmo 汉字 que já existe, e “Separar” desfaz. Na lista, os sentidos aparecem logo embaixo da carta principal.'),
      item('Livros', 'O cadastro dos livros do curso: nome, sigla e ordem. Livro novo aparece no seletor de livro do app assim que tiver carta num capítulo dele.'),
      item('Histórico', 'Cada mudança feita aqui, com quem, quando, o antes e o depois.')
    ])) +
    secao('Regras', lista([
      item('Capítulo', 'Vale o que está no 生词 ou no 汉字 da lição. O que o professor trouxe fora do livro vai pro capítulo que a turma estudava naquele dia. “Caractere” é a sala de espera: o ideograma que só entrou por ter sido quebrado de uma palavra maior e que o livro ainda não ensinou.'),
      item('Áudio', 'Trocou o 汉字 ou o pinyin? A gravação antiga não bate mais, e o editor oferece desligá-la: a carta passa a usar a voz do aparelho até alguém gerar o áudio novo.'),
      item('Caractere novo', 'Um 汉字 que o app ainda não tem aparece na fonte do sistema e sem animação de traçado até alguém rodar o passo 3 do CLAUDE.md (fonte e traçados). O editor avisa quando é o caso.'),
      item('O repositório', 'O seed/seed_cards.json precisa trazer o que mudou aqui (tools/puxa_cartas.py). Enquanto não trouxer, o seed.py se recusa a rodar, pra não desfazer este trabalho.')
    ])));
}

// ── dialog: editar / nova ────────────────────────────────────
function fechaDialog() { const d = $('dlg'); if (d) d.remove(); }
function dialog(html, sm) {
  fechaDialog(); fechaPop();
  const d = document.createElement('div');
  d.className = 'dlg-fundo'; d.id = 'dlg';
  d.innerHTML = '<div class="dlg' + (sm ? ' sm' : '') + '" role="dialog">' + html + '</div>';
  d.addEventListener('mousedown', e => { if (e.target === d) fechaDialog(); });
  document.body.appendChild(d);
  return d;
}
function slug(s) { return semAcento(s).replace(/ü/g, 'v').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
function sugereId(tipo, pinyin, pt) {
  if (tipo === 'frase') {
    const p = slug(pt).split('-').filter(w => w.length > 1 && !['o', 'a', 'os', 'as', 'de', 'do', 'da', 'eu', 'um', 'uma', 'e'].includes(w)).slice(0, 3).join('-');
    return p ? 'fr-' + p : '';
  }
  const base = slug(pinyin).replace(/-/g, '');
  if (!base || !S.porId[base]) return base;
  const w = slug(pt).split('-')[0];
  return w ? base + '-' + w : base;
}
function opcoesLivroForm(atual) {
  const outros = [...new Set(S.cards.map(c => origemDe(c.fonte).livro).filter(l => l && !ehLivro(l)))];
  if (atual && !ehLivro(atual) && !outros.includes(atual)) outros.push(atual);
  outros.sort((a, b) => ordemLivro(a) - ordemLivro(b));
  return S.livros.map(l => [l.id, l.sigla + ' · ' + l.nome]).concat(outros.map(l => [l, l === 'caractere' ? 'Caractere (sala de espera)' : nomeLivro(l)]), [['__outra', 'Outra origem…']]);
}
function abreEditor(id) {
  fechaGaveta();   // 11.1: o formulário abre em Dialog e a gaveta fecha
  const c = id ? S.porId[id] : null;
  const o = origemDe(c ? c.fonte : null);
  const tipo0 = c ? (ehFrase(c) ? 'frase' : 'palavra') : 'palavra';
  const decks = opcoesDeck();
  const livro0 = c ? o.livro : (S.livros[S.livros.length - 1] || LIVROS_BASE[0]).id;
  const d = dialog(
    '<h2>' + (c ? 'Editar carta' : 'Nova carta') + '</h2>' +
    '<form class="form" id="fm" autocomplete="off">' +
      '<div class="campo"><label>Tipo</label><div class="seg" id="f-tipo">' +
        ['palavra', 'frase'].map(t => '<button type="button" data-t="' + t + '" class="' + (tipo0 === t ? 'on' : '') + '">' + (t === 'palavra' ? 'Palavra' : 'Frase') + '</button>').join('') + '</div></div>' +
      '<div class="campo"><label for="f-id">Id</label><input class="inp mono" id="f-id" value="' + esc(c ? c.id : '') + '"' + (c ? ' disabled title="O id não muda: é a chave do progresso de quem estuda e do arquivo de áudio"' : '') + '>' +
        '<span class="ajuda">' + (c ? 'Não muda depois de criada.' : 'Sai do pinyin, sem tom e sem espaço. Frase começa com fr-.') + '</span></div>' +
      '<div class="campo"><label for="f-hanzi">汉字</label><input class="inp hz" id="f-hanzi" value="' + esc(c ? c.hanzi : '') + '"></div>' +
      '<div class="campo"><label for="f-pinyin">Pinyin (com tom)</label><input class="inp" id="f-pinyin" value="' + esc(c ? c.pinyin : '') + '" placeholder="shū">' +
        '<span class="ajuda" id="aj-pinyin">Na frase, separado por palavra: Wǒ shì Bāxī rén</span></div>' +
      '<div class="campo largo"><label for="f-pt">Português</label><input class="inp" id="f-pt" value="' + esc(c ? c.pt : '') + '" placeholder="livro"></div>' +
      '<div class="campo"><label for="f-livro">Livro / origem</label><select class="inp" id="f-livro">' +
        opcoesLivroForm(o.livro).map(([v, n]) => '<option value="' + esc(v) + '"' + (livro0 === v ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>' +
        '<input class="inp mono oculto" id="f-outra" placeholder="ex.: hsk2" style="margin-top:6px"></div>' +
      '<div class="campo"><label for="f-cap">Capítulo</label><input class="inp num" type="number" min="1" max="99" id="f-cap" value="' + (o.cap != null ? o.cap : (c ? '' : ultimoCapDe(livro0))) + '"></div>' +
      '<div class="campo"><label for="f-deck">Tema</label><select class="inp" id="f-deck">' +
        (c ? '' : '<option value="">Escolha…</option>') + decks.map(x => '<option value="' + esc(x.id) + '"' + (c && c.deck === x.id ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('') +
        '<option value="__novo">Tema novo…</option></select>' +
        '<input class="inp mono oculto" id="f-deck-novo" placeholder="minúsculo, sem acento" style="margin-top:6px"></div>' +
      '<div class="campo"><label for="f-data">Data da aula</label><input class="inp num" type="date" id="f-data" value="' + esc(c && c.data_aula ? c.data_aula : '') + '">' +
        '<span class="ajuda">Só registro. Vazio se não veio de aula.</span></div>' +
      '<div class="campo largo"><label for="f-nota">Nota <span class="t400" style="font-weight:400">— aparece no verso da carta</span></label><textarea class="inp" id="f-nota" rows="3">' + esc(c && c.nota ? c.nota : '') + '</textarea></div>' +
      '<div class="campo largo" id="avisos"></div>' +
    '</form>' + (c && !ehFrase(c) ? '<section class="sentidos" id="sentidos"></section>' : '') +
    '<div class="dlg-rodape"><button class="btn btn-ghost" data-act="cancelar">Cancelar</button><button class="btn btn-default" id="salvar">' + (c ? 'Salvar' : 'Criar carta') + '</button></div>');

  let tipo = tipo0, idMexido = !!c;
  const v = k => d.querySelector('#f-' + k);
  const atualiza = () => {
    const livro = v('livro').value;
    v('cap').disabled = !ehLivro(livro);
    if (!ehLivro(livro)) v('cap').value = '';
    else if (!v('cap').value) v('cap').value = livro === o.livro && o.cap ? o.cap : ultimoCapDe(livro);
    v('outra').classList.toggle('oculto', livro !== '__outra');
    v('deck-novo').classList.toggle('oculto', v('deck').value !== '__novo');
    v('hanzi').classList.toggle('frase', tipo === 'frase');
    d.querySelector('#aj-pinyin').classList.toggle('oculto', tipo !== 'frase');
    // avisos: o que esta mudança faz além do óbvio
    const av = [];
    const hz = v('hanzi').value.trim(), py = v('pinyin').value.trim();
    // carta nova com um 汉字 que o deck já tem: talvez seja outro sentido da mesma palavra
    const ja = !c && tipo === 'palavra' && hz ? S.cards.find(x => x.hanzi === hz && !x.deleted && !ehFrase(x)) : null;
    const raiz = ja ? raizDe(ja) : null;
    const comoSentido = d.querySelector('#f-sentido') ? d.querySelector('#f-sentido').checked : false;
    if (raiz) {
      const n = sentidosDe(raiz.id).length + 1;
      av.push('<label class="aviso aviso-b check"><input type="checkbox" id="f-sentido"' + (comoSentido ? ' checked' : '') + '><span><b>' +
        '<span class="hz">' + esc(hz) + '</span> já existe:</b> ' + esc(raiz.pinyin) + ' · ' + esc(raiz.pt) + ' (' + esc(nomeFonte(raiz.fonte)) + ')' +
        (n > 1 ? ', com ' + plural(n, 'sentido', 'sentidos') : '') + '. Se esta é outra acepção da mesma palavra, marque para criar como <b>novo sentido</b> dela ' +
        '(carta própria, ligada à principal).</span></label>');
    }
    d.dataset.sentidoDe = raiz && comoSentido ? raiz.id : '';
    if (!idMexido) v('id').value = raiz && comoSentido ? idDeSentido(v('pinyin').value, v('pt').value) : sugereId(tipo, v('pinyin').value, v('pt').value);
    if (raiz && comoSentido && !v('deck').value) v('deck').value = raiz.deck;
    if (S.strokes) {
      const falta = [...new Set(hz.match(HANZI_RE) || [])].filter(ch => !S.strokes.has(ch));
      if (falta.length) av.push('<div class="aviso aviso-a"><b class="hz">' + esc(falta.join(' ')) + '</b> ainda não ' + (falta.length > 1 ? 'estão' : 'está') +
        ' na fonte nem nos traçados do app. A carta funciona, mas ' + (falta.length > 1 ? 'esses caracteres aparecem' : 'esse caractere aparece') +
        ' na fonte do sistema e sem animação de traçado até alguém rodar o passo 3 do CLAUDE.md.</div>');
    }
    if (c && c.audio_url && (hz !== c.hanzi || py !== c.pinyin)) {
      av.push('<label class="aviso aviso-b check"><input type="checkbox" id="f-mudo" checked><span><b>Desligar o áudio gravado.</b> Ele foi feito para ' +
        '<span class="hz">' + esc(c.hanzi) + '</span> (' + esc(c.pinyin) + ') e não bate mais. Desligado, a carta usa a voz do aparelho até alguém gerar o áudio novo (passos 4 e 5 do CLAUDE.md).</span></label>');
    }
    const caixa = d.querySelector('#avisos');
    const mudo = d.querySelector('#f-mudo'), marcado = mudo ? mudo.checked : true;
    caixa.innerHTML = av.join('<div style="height:8px"></div>');
    if (d.querySelector('#f-mudo')) d.querySelector('#f-mudo').checked = marcado;
    if (d.querySelector('#f-sentido')) d.querySelector('#f-sentido').onchange = atualiza;
    caixa.classList.toggle('oculto', !av.length);
  };
  if (c && !ehFrase(c)) renderSentidosEditor(d, c);
  d.querySelectorAll('#f-tipo button').forEach(b => b.onclick = () => {
    tipo = b.dataset.t; d.querySelectorAll('#f-tipo button').forEach(x => x.classList.toggle('on', x === b)); atualiza();
  });
  ['livro', 'deck'].forEach(k => v(k).onchange = atualiza);
  ['hanzi', 'pinyin', 'pt'].forEach(k => v(k).oninput = atualiza);
  v('id').oninput = () => { idMexido = true; };
  atualiza();
  (c ? v('livro') : v('hanzi')).focus();
  d.querySelector('[data-act=cancelar]').onclick = fechaDialog;
  d.querySelector('#fm').onsubmit = e => { e.preventDefault(); d.querySelector('#salvar').click(); };

  d.querySelector('#salvar').onclick = async () => {
    d.querySelectorAll('.inp.erro').forEach(x => x.classList.remove('erro'));
    const erro = (campo, msg) => { if (campo) { v(campo).classList.add('erro'); v(campo).focus(); } toast(msg, 'erro'); };
    const hanzi = v('hanzi').value.trim(), pinyin = v('pinyin').value.trim().replace(/\s+/g, ' '), pt = v('pt').value.trim();
    let livro = v('livro').value;
    if (livro === '__outra') livro = slug(v('outra').value).replace(/-/g, '');
    const cap = parseInt(v('cap').value, 10);
    let deck = v('deck').value;
    if (deck === '__novo') deck = slug(v('deck-novo').value).replace(/-/g, '');
    const novoId = (v('id').value || '').trim();
    if (!hanzi) return erro('hanzi', 'Falta o 汉字.');
    if (!(hanzi.match(HANZI_RE) || []).length) return erro('hanzi', 'O 汉字 precisa ter pelo menos um caractere chinês.');
    if (!pinyin) return erro('pinyin', 'Falta o pinyin.');
    if (!pt) return erro('pt', 'Falta o português.');
    if (v('livro').value === '__outra' && !livro) return erro('outra', 'Escreva a origem (minúscula, sem espaço).');
    if (ehLivro(livro) && !(cap >= 1)) return erro('cap', 'Falta o capítulo.');
    if (!deck) return erro(v('deck').value === '__novo' ? 'deck-novo' : 'deck', 'Falta o tema.');
    if (!c) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(novoId)) return erro('id', 'Id só com letras minúsculas, números e hífen (ex.: shu, ma-cavalo, fr-sou-brasileiro).');
      if (S.porId[novoId]) return erro('id', 'Já existe uma carta com o id “' + novoId + '”. Desempate com um sufixo em português (ex.: ' + novoId + '-livro).');
      if (tipo === 'frase' && !novoId.startsWith('fr-')) return erro('id', 'Id de frase começa com fr-.');
    }
    const tags = (c ? (c.tags || []).filter(t => t !== 'frase') : []).concat(tipo === 'frase' ? ['frase'] : [])
      .concat(!c && d.dataset.sentidoDe ? [SENTIDO + d.dataset.sentidoDe] : []);
    const linhaNova = {
      hanzi, pinyin, pt, deck, tags,
      fonte: ehLivro(livro) ? fonteDoCap(livro, cap) : (livro || null),
      nota: v('nota').value.trim() || null,
      data_aula: v('data').value || null
    };
    const mudo = d.querySelector('#f-mudo');
    if (mudo && mudo.checked) linhaNova.audio_url = null;
    let corpo = linhaNova;
    if (c) {   // só o que mudou: o histórico e a conversa com o banco ficam limpos
      corpo = {};
      Object.keys(linhaNova).forEach(k => { if (JSON.stringify(linhaNova[k] ?? null) !== JSON.stringify(c[k] ?? null)) corpo[k] = linhaNova[k]; });
      if (!Object.keys(corpo).length) { fechaDialog(); toast('Nada mudou.'); return; }
    }
    const btn = d.querySelector('#salvar');
    btn.disabled = true; btn.textContent = 'Salvando…';
    try {
      let r;
      if (c) r = await sb('cards?id=eq.' + encodeURIComponent(c.id), { method: 'PATCH', body: corpo, prefer: 'return=representation' });
      else r = await sb('cards', { method: 'POST', prefer: 'return=representation',
        body: Object.assign({ id: novoId, deleted: false, created_by: (S.nomes[sessao.userId] || 'backoffice').toLowerCase() }, corpo) });
      if (!r || !r.length) throw new Error('O banco não gravou (a conta pode ter perdido o acesso de edição).');
      aplicaLinhas(r);
      fechaDialog();
      toast(c ? 'Carta salva' : 'Carta criada');
      abreCarta(r[0].id);
    } catch (e) {
      btn.disabled = false; btn.textContent = c ? 'Salvar' : 'Criar carta';
      toast(e.message, 'erro');
    }
  };
}
// A seção Sentidos da edição. Ao contrário do formulário de cima, cada ação aqui grava na
// hora (é outra carta que muda, não esta).
function renderSentidosEditor(d, c) {
  const box = d.querySelector('#sentidos');
  if (!box) return;
  c = S.porId[c.id];
  const p = principalDe(c), pc = p && S.porId[p];
  const tit = (extra) => '<div class="sec-tit"><h3>Sentidos</h3><span>' + (extra || 'grava na hora') + '</span></div>';
  if (p) {   // esta carta É um sentido extra
    box.innerHTML = tit() + '<div class="cartao"><div class="lista-hist">' +
      [pc].concat(sentidosDe(p)).filter(Boolean).map((x, i) => '<div>' + linhaSentido(x, i + 1, x.id === c.id ? '<span class="bd bd-n">esta</span>'
        : i === 0 ? '<span class="bd bd-b">principal</span><button class="link" data-s="abrir" data-id="' + esc(x.id) + '">Editar</button>' : '') + '</div>').join('') +
      '</div></div><div class="sent-acoes"><button class="btn btn-sec btn-sm" data-s="separar" data-id="' + esc(c.id) + '">Separar desta palavra</button>' +
      '<span class="t400">Vira uma carta solta, sem ligação com ' + esc(pc ? pc.hanzi + ' · ' + pc.pt : p) + '.</span></div>';
  } else {
    const extras = sentidosDe(c.id);
    // juntar: outra carta de mesmo 汉字 que ainda não é sentido de ninguém nem tem sentidos
    const cand = S.cards.filter(x => x.hanzi === c.hanzi && x.id !== c.id && !x.deleted && !ehFrase(x) && !principalDe(x) && !sentidosDe(x.id).length);
    const o = origemDe(c.fonte), livro0 = ehLivro(o.livro) ? o.livro : (S.livros[S.livros.length - 1] || LIVROS_BASE[0]).id;
    box.innerHTML = tit(plural(extras.length + 1, 'sentido', 'sentidos') + ' · grava na hora') + '<div class="cartao"><div class="lista-hist">' +
      '<div>' + linhaSentido(c, 1, '<span class="bd bd-n">esta carta</span>') + '</div>' +
      extras.map((x, i) => '<div>' + linhaSentido(x, i + 2,
        '<button class="link" data-s="abrir" data-id="' + esc(x.id) + '">Editar</button>' +
        '<button class="link" data-s="separar" data-id="' + esc(x.id) + '">Separar</button>' +
        '<button class="link link-r" data-s="remover" data-id="' + esc(x.id) + '">Remover</button>') + '</div>').join('') +
      '</div></div>' +
      '<div class="sent-novo oculto" id="s-novo"><div class="form">' +
        '<div class="campo largo"><label for="s-pt">Significado (português)</label><input class="inp" id="s-pt" placeholder="ex.: em (lugar onde se faz algo)"></div>' +
        '<div class="campo"><label for="s-pinyin">Pinyin</label><input class="inp" id="s-pinyin" value="' + esc(c.pinyin) + '"><span class="ajuda">Mude se a leitura muda (得 de / dé).</span></div>' +
        '<div class="campo"><label for="s-cap">Capítulo</label><div style="display:flex;gap:6px"><select class="inp" id="s-livro" style="flex:1">' +
          S.livros.map(l => '<option value="' + esc(l.id) + '"' + (l.id === livro0 ? ' selected' : '') + '>' + esc(l.sigla) + '</option>').join('') + '</select>' +
          '<input class="inp num" type="number" min="1" max="99" id="s-cap" style="width:72px" value="' + ultimoCapDe(livro0) + '"></div></div>' +
      '</div><div class="sent-acoes"><button class="btn btn-default btn-sm" data-s="criar">Adicionar sentido</button><button class="btn btn-ghost btn-sm" data-s="fechar-novo">Cancelar</button></div></div>' +
      '<div class="sent-acoes" id="s-botoes"><button class="btn btn-sec btn-sm" data-s="novo">' + ic('mais') + 'sentido</button>' +
      (cand.length ? '<select class="inp" id="s-juntar" style="width:auto;height:32px;max-width:320px">' + cand.map(x => '<option value="' + esc(x.id) + '">' +
        esc(x.hanzi + ' · ' + x.pinyin + ' · ' + x.pt + ' (' + nomeFonte(x.fonte) + ')') + '</option>').join('') + '</select>' +
        '<button class="btn btn-sec btn-sm" data-s="juntar">Juntar como sentido</button>' : '') + '</div>';
  }
  const grava = async (id, corpo, msg) => {
    try {
      const r = await sb('cards?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: corpo, prefer: 'return=representation' });
      if (!r || !r.length) throw new Error('O banco não gravou.');
      aplicaLinhas(r); toast(msg); renderSentidosEditor(d, c);
    } catch (e) { toast(e.message, 'erro'); }
  };
  box.querySelectorAll('[data-s]').forEach(b => b.onclick = async e => {
    e.preventDefault();
    const a = b.dataset.s, x = b.dataset.id && S.porId[b.dataset.id];
    if (a === 'abrir') abreEditor(x.id);
    else if (a === 'separar') grava(x.id, { tags: tagsSemSentido(x) }, 'Sentido separado: virou carta solta');
    else if (a === 'remover') {
      if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar remoção'; return; }
      grava(x.id, { deleted: true }, 'Sentido tirado do app');
    } else if (a === 'juntar') { /* tratado abaixo */
    } else if (a === 'novo') { box.querySelector('#s-novo').classList.remove('oculto'); box.querySelector('#s-botoes').classList.add('oculto'); box.querySelector('#s-pt').focus(); }
    else if (a === 'fechar-novo') renderSentidosEditor(d, c);
    else if (a === 'criar') {
      const pt = box.querySelector('#s-pt').value.trim(), pinyin = box.querySelector('#s-pinyin').value.trim().replace(/\s+/g, ' ');
      const livro = box.querySelector('#s-livro').value, cap = parseInt(box.querySelector('#s-cap').value, 10);
      if (!pt) return toast('Falta o significado.', 'erro');
      if (!pinyin) return toast('Falta o pinyin.', 'erro');
      if (!(cap >= 1)) return toast('Falta o capítulo.', 'erro');
      b.disabled = true; b.textContent = 'Salvando…';
      try {
        const r = await sb('cards', { method: 'POST', prefer: 'return=representation', body: {
          id: idDeSentido(pinyin, pt), hanzi: c.hanzi, pinyin, pt, deck: c.deck, tags: [SENTIDO + c.id],
          fonte: fonteDoCap(livro, cap), nota: null, data_aula: null, deleted: false,
          created_by: (S.nomes[sessao.userId] || 'backoffice').toLowerCase() } });
        if (!r || !r.length) throw new Error('O banco não gravou.');
        aplicaLinhas(r); toast('Sentido adicionado'); renderSentidosEditor(d, c);
      } catch (err) { b.disabled = false; b.textContent = 'Adicionar sentido'; toast(err.message, 'erro'); }
    }
  });
  const bj = box.querySelector('[data-s=juntar]');
  if (bj) bj.onclick = e => {
    e.preventDefault();
    const x = S.porId[box.querySelector('#s-juntar').value];
    if (x) grava(x.id, { tags: tagsSemSentido(x).concat([SENTIDO + c.id]) }, 'Carta juntada como sentido de ' + c.hanzi);
  };
}

// o que o banco devolveu entra na lista sem buscar tudo de novo
function aplicaLinhas(rs) {
  rs.forEach(n => {
    if (S.porId[n.id]) Object.assign(S.porId[n.id], n);
    else { S.cards.push(n); S.porId[n.id] = n; }
    delete S.histCarta[n.id];
  });
  S.hist = null; cacheSentidos = null;
  if (S.aba === 'cartas') renderTabela();
}

// ── lote ─────────────────────────────────────────────────────
function abreLote(qual) {
  const ids = [...S.sel].filter(id => S.porId[id]);
  if (!ids.length) return;
  const n = ids.length;
  const livro0 = (S.livros[S.livros.length - 1] || LIVROS_BASE[0]).id;
  const corpo = qual === 'origem'
    ? '<div class="campo"><label for="l-livro">Livro / origem</label><select class="inp" id="l-livro">' +
        opcoesLivroForm(livro0).filter(([v]) => v !== '__outra').map(([v, nm]) => '<option value="' + esc(v) + '"' + (v === livro0 ? ' selected' : '') + '>' + esc(nm) + '</option>').join('') + '</select></div>' +
      '<div class="campo"><label for="l-cap">Capítulo</label><input class="inp num" type="number" min="1" max="99" id="l-cap" value="' + ultimoCapDe(livro0) + '"></div>'
    : '<div class="campo largo"><label for="l-deck">Tema</label><select class="inp" id="l-deck">' + opcoesDeck().map(x => '<option value="' + esc(x.id) + '">' + esc(x.nome) + '</option>').join('') + '</select></div>';
  const amostra = ids.slice(0, 12).map(id => S.porId[id].hanzi).join(' ') + (n > 12 ? ' …' : '');
  const d = dialog('<h2>' + (qual === 'origem' ? 'Mudar livro / capítulo' : 'Mudar tema') + ' de ' + plural(n, 'carta', 'cartas') + '</h2>' +
    '<p class="hz t300" style="margin:-8px 0 16px;font-size:16px">' + esc(amostra) + '</p>' +
    '<div class="form">' + corpo + '</div>' +
    '<div class="dlg-rodape"><button class="btn btn-ghost" data-act="cancelar">Cancelar</button><button class="btn btn-default" id="l-ok">Mudar ' + plural(n, 'carta', 'cartas') + '</button></div>', true);
  const liv = d.querySelector('#l-livro');
  if (liv) liv.onchange = () => { const k = d.querySelector('#l-cap'); k.disabled = !ehLivro(liv.value); if (!k.disabled) k.value = ultimoCapDe(liv.value); };
  d.querySelector('[data-act=cancelar]').onclick = fechaDialog;
  d.querySelector('#l-ok').onclick = async () => {
    let corpoReq;
    if (qual === 'origem') {
      const cap = parseInt(d.querySelector('#l-cap').value, 10);
      if (ehLivro(liv.value) && !(cap >= 1)) { toast('Falta o capítulo.', 'erro'); return; }
      corpoReq = { fonte: ehLivro(liv.value) ? fonteDoCap(liv.value, cap) : liv.value };
    } else corpoReq = { deck: d.querySelector('#l-deck').value };
    const btn = d.querySelector('#l-ok');
    btn.disabled = true; btn.textContent = 'Salvando…';
    try {
      const out = [];
      for (let i = 0; i < ids.length; i += 100) {     // a URL tem limite; 100 ids por vez
        const lista = ids.slice(i, i + 100).map(x => '"' + x.replace(/"/g, '') + '"').join(',');
        out.push(...await sb('cards?id=in.(' + encodeURIComponent(lista) + ')', { method: 'PATCH', body: corpoReq, prefer: 'return=representation' }));
      }
      if (out.length !== ids.length) throw new Error('O banco gravou ' + out.length + ' de ' + ids.length + '.');
      aplicaLinhas(out);
      S.sel.clear(); renderTabela();
      fechaDialog();
      toast(plural(out.length, 'carta mudada', 'cartas mudadas'));
    } catch (e) { btn.disabled = false; btn.textContent = 'Mudar ' + plural(n, 'carta', 'cartas'); toast(e.message, 'erro'); }
  };
}

function confirmaTirar(id) {
  const c = S.porId[id];
  const tirar = !c.deleted;
  const d = dialog('<h2>' + (tirar ? 'Tirar do app' : 'Voltar pro app') + ': <span class="hz">' + esc(c.hanzi) + '</span></h2>' +
    '<p style="font-size:14px;line-height:1.5;margin:0">' + (tirar
      ? 'A carta some do app de todo mundo na próxima vez que ele buscar as cartas. Ela não é apagada: o progresso de quem estudava e o registro ficam, e dá pra voltar com ela daqui.'
      : 'A carta volta pro app de todo mundo, com o progresso de quem já estudava.') + '</p>' +
    '<div class="dlg-rodape"><button class="btn btn-ghost" data-act="cancelar">Cancelar</button><button class="btn ' + (tirar ? 'btn-destr' : 'btn-default') + '" id="t-ok">' + (tirar ? 'Tirar do app' : 'Voltar pro app') + '</button></div>', true);
  d.querySelector('[data-act=cancelar]').onclick = fechaDialog;
  d.querySelector('#t-ok').onclick = async () => {
    try {
      const r = await sb('cards?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { deleted: tirar }, prefer: 'return=representation' });
      if (!r || !r.length) throw new Error('O banco não gravou.');
      aplicaLinhas(r); fechaDialog(); toast(tirar ? 'Carta fora do app' : 'Carta de volta no app'); abreCarta(id);
    } catch (e) { toast(e.message, 'erro'); }
  };
}

// ── entrar ───────────────────────────────────────────────────
function renderEntrar(erro) {
  $('camada').innerHTML = '';
  $('main').innerHTML = '<div class="entrar"><div class="cartao"><h1>Mànmàn · Backoffice</h1>' +
    '<p class="t300" style="margin:0 0 16px">Entre com a mesma conta do app.</p>' +
    '<form id="fe"><div class="campo"><label for="e-email">E-mail</label><input class="inp" id="e-email" type="email" autocomplete="username" required></div>' +
    '<div class="campo"><label for="e-senha">Senha</label><input class="inp" id="e-senha" type="password" autocomplete="current-password" required></div>' +
    (erro ? '<p class="erro-txt">' + esc(erro) + '</p>' : '') +
    '<button class="btn btn-default" style="width:100%" id="e-ok">Entrar</button></form>' +
    '<p class="t400" style="margin:16px 0 0;font-size:11px">Esqueceu a senha? Use “Esqueci a senha” no app.</p></div></div>';
  $('e-email').focus();
  $('fe').onsubmit = async e => {
    e.preventDefault();
    const b = $('e-ok'); b.disabled = true; b.textContent = 'Entrando…';
    try {
      const s = sessaoDe(await authPost('token?grant_type=password', { email: $('e-email').value.trim(), password: $('e-senha').value }));
      if (!s) throw new Error('Não deu certo.');
      guardaSessao(s);
      $('main').innerHTML = '';
      carregar();
    } catch (err) { renderEntrar(err.message); }
  };
}

// ── eventos (delegados) ──────────────────────────────────────
document.addEventListener('click', e => {
  const alvo = e.target.closest('[data-act]');
  // composedPath: a opção clicada pode já ter sido redesenhada (e saído do DOM) quando o clique chega aqui
  if (pop && !e.composedPath().includes(pop.el) && !(alvo && alvo === pop.ancora)) fechaPop();
  if (!alvo) return;
  const a = alvo.dataset.act, id = alvo.dataset.id;
  switch (a) {
    case 'aba': if (alvo.disabled) return; S.aba = alvo.dataset.v; $('conteudo').innerHTML = ''; render(); break;
    case 'select': if (pop && pop.ancora === alvo) return fechaPop(); popSelect(alvo, alvo.dataset.k); break;
    case 'multi': if (pop && pop.ancora === alvo) return fechaPop(); popMulti(alvo, alvo.dataset.k, alvo.dataset.h); break;
    case 'grupo': if (pop && pop.ancora === alvo) return fechaPop(); popGrupo(alvo); break;
    case 'colunas': if (pop && pop.ancora === alvo) return fechaPop(); popColunas(alvo); break;
    case 'ord': {
      const k = alvo.dataset.k, o = prefs.ord;
      prefs.ord = o.key !== k ? { key: k, dir: 'asc' } : o.dir === 'asc' ? { key: k, dir: 'desc' } : { key: '', dir: 'asc' };
      salvaPrefs(); renderTabela(); break;
    }
    case 'grp': { const k = alvo.dataset.k; S.fechados.has(k) ? S.fechados.delete(k) : S.fechados.add(k); renderTabela(); break; }
    case 'sel': {
      e.stopPropagation();
      const cb = alvo.tagName === 'INPUT' ? alvo : alvo.querySelector('input');
      if (alvo.tagName !== 'INPUT') cb.checked = !cb.checked;
      cb.checked ? S.sel.add(cb.dataset.id) : S.sel.delete(cb.dataset.id);
      renderTabela(); break;
    }
    case 'sel-todas': {
      const todas = S.visiveis.every(c => S.sel.has(c.id));
      S.visiveis.forEach(c => todas ? S.sel.delete(c.id) : S.sel.add(c.id));
      renderTabela(); break;
    }
    case 'abrir': abreCarta(id); break;
    case 'fechar-gaveta': fechaGaveta(); break;
    case 'editar': abreEditor(id); break;
    case 'nova': abreEditor(null); break;
    case 'novo-livro': abreLivro(null); break;
    case 'editar-livro': abreLivro(id); break;
    case 'tirar': confirmaTirar(id); break;
    case 'ouvir': { const c = S.porId[id]; if (c && c.audio_url) new Audio(new URL(c.audio_url, location.href).href).play().catch(() => toast('Não consegui tocar o áudio.', 'erro')); break; }
    case 'lote-origem': abreLote('origem'); break;
    case 'lote-deck': abreLote('deck'); break;
    case 'lote-limpar': S.sel.clear(); renderTabela(); break;
    case 'info': comoFunciona(); break;
    case 'recarregar': carregar(); break;
    case 'sair':
      if (sessao) authPost('logout', {}, sessao.access).catch(() => {});
      guardaSessao(null); $('main').innerHTML = ''; renderEntrar(); break;
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (pop) return fechaPop();
  if ($('dlg')) return fechaDialog();
  if ($('camada').innerHTML) fechaGaveta();
});
window.addEventListener('resize', fechaPop);
$('main').addEventListener('scroll', fechaPop);

if (sessao) carregar(); else renderEntrar();
