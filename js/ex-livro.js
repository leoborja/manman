/* Mànmàn — as folhas que vêm dos exercícios do LIVRO (ver o contrato em js/curso.js).

   🎧 ouvir (辨音, 辨调, 四声), 🗣️ ler (熟读下列词组, 课堂用语, 听述), 🔄 substituir
   (句型替换), 💬 responda (回答下列问题) e 📅 agenda (交际练习). Cada um é o par web da
   Ex*View.swift de mesmo nome no app iOS: mesmo gesto, mesmo texto. As de responda e
   agenda moram juntas lá (ExRespondaView), e aqui também dividem o desenho dos botões.

   O dado vem do iOS pelo tools/traz_do_ios.sh (seed/exercicios.json). */
'use strict';

// ── 🎧 ouvir ────────────────────────────────────────────────
// A sílaba toca sozinha, na gravação da tabela de sons, e escolhe-se qual das opções
// foi dita (bā ou pā? mǎ ou mā?). Antes do toque não há nada escrito além das opções:
// o que se treina é o ouvido. Depois, cada opção mostra o que quer dizer, e tocar numa
// toca ela, pra comparar os dois lados do par.
EX_TIPOS.ouvir = {
  icone: '🎧',
  montar(el, item, ex, api) {
    const opcoes = item.opcoes || [], resposta = item.resposta || '', sentidos = item.sentidos || [];
    const toca = s => api.silaba(s);
    el.innerHTML = '<div class="exe-tit mut">Ouça e escolha</div>' +
      '<button class="exl-play" aria-label="Ouvir de novo">🔊<span>ouvir de novo</span></button>';
    el.querySelector('.exl-play').onclick = () => toca(resposta);
    let escolhida = null;
    const box = document.createElement('div');
    box.className = 'exe-ops exl-ouvir';
    box.innerHTML = opcoes.map((o, i) => '<button class="exe-op" data-i="' + i + '"><span class="exl-sil">' + esc(o) + '</span>' +
      '<small class="exl-sent"></small></button>').join('');
    el.appendChild(box);
    box.querySelectorAll('.exe-op').forEach(b => b.onclick = () => {
      const o = opcoes[+b.dataset.i];
      if (escolhida !== null) { toca(o); return; }   // já respondida: compara os dois lados
      escolhida = o;
      api.responde(o === resposta);
      box.querySelectorAll('.exe-op').forEach(x => {
        const k = +x.dataset.i, ok = opcoes[k];
        x.classList.add(ok === resposta ? 'ok' : ok === escolhida ? 'erro' : 'depois');
        if (sentidos[k]) x.querySelector('.exl-sent').textContent = sentidos[k];
      });
      const d = document.createElement('p');
      d.className = 'exe-dica exl-dica';
      d.textContent = 'Toque numa opção para ouvir e comparar';
      el.appendChild(d);
    });
    // toca sozinha ao abrir, como no iPhone — com um respiro, pra não pisar no clique
    setTimeout(() => { if (escolhida === null && el.isConnected) toca(resposta); }, 250);
  }
};

// ── 🗣️ ler ──────────────────────────────────────────────────
// A locução grande: lê-se em voz alta ANTES de ver. "mostrar" abre o pinyin e o sentido
// e toca a voz pra comparar, e a pessoa mesma marca se sabia — leitura em voz alta não
// tem como o app conferir, como o 🔁 verter.
EX_TIPOS.ler = {
  icone: '🗣️',
  montar(el, item, ex, api) {
    const texto = item.texto || '';
    el.innerHTML = '<div class="exe-tit mut exl-ler-tit">Leia em voz alta</div>' +
      '<button class="exe-verfrase" title="Toque para ouvir"><span class="zh" lang="zh-Hans">' + esc(texto) + '</span>' +
      '<span class="exe-py"></span><span class="exe-pt exl-pt"></span></button>' +
      '<div class="exl-acoes"><button class="exe-conf cheio">mostrar</button></div>';
    const ouvir = () => { if (texto) api.fala(texto); };
    const frase = el.querySelector('.exe-verfrase'), acoes = el.querySelector('.exl-acoes');
    let revelado = false;
    frase.onclick = () => { if (revelado) ouvir(); };
    acoes.querySelector('.exe-conf').onclick = () => {
      if (revelado) return;
      revelado = true;
      el.querySelector('.exl-ler-tit').textContent = 'compare com a voz';
      if (item.pinyin) frase.querySelector('.exe-py').innerHTML = exPinyin(item.pinyin);
      if (item.pt) frase.querySelector('.exl-pt').textContent = item.pt;
      acoes.innerHTML = '<div class="exe-nota"><button class="exe-auto erro">Não sabia</button><button class="exe-auto ok">Sabia</button></div>';
      acoes.querySelectorAll('.exe-auto').forEach(b => b.onclick = () => {
        if (api.respondido()) return;
        const ok = b.classList.contains('ok');
        api.responde(ok);
        acoes.innerHTML = '<p class="exe-marcado ' + (ok ? 'ok' : 'erro') + '">' + (ok ? 'Sabia' : 'Não sabia') + '</p>';
      });
      ouvir();
    };
  }
};

// ── 🔄 substituir ───────────────────────────────────────────
// O diálogo-modelo do livro com os trechos sublinhados, o cartão de substitutos, e o
// diálogo novo com buracos ({0}, {1}…). Tocar numa peça leva ao próximo buraco vazio,
// na ordem do diálogo; um buraco que aparece duas vezes se preenche uma vez só.
// "desfazer" devolve a última. Conferido, cada buraco fica verde ou vermelho e vêm o
// pinyin e a tradução da versão nova.
EX_TIPOS.substituir = {
  icone: '🔄',
  montar(el, item, ex, api) {
    const linhas = item.linhas || [], respostas = item.respostas || [], modelo = item.modelo || [];
    const monte = shuffle(respostas.concat(item.distratores || []).map((t, k) => ({ t, k })));
    const postas = [];
    let conferido = false;
    // a linha com cada {n} trocado pelo que `buraco(n)` devolver
    const monta = (texto, buraco) => esc(texto).replace(/\{(\d+)\}/g, (_, n) => buraco(+n));

    el.innerHTML = '<div class="exl-modelo"><div class="exe-rot">troque as peças do modelo</div>' +
      linhas.map(l => '<div class="exl-mlinha">' + (l.quem ? '<span class="exe-quem">' + esc(l.quem) + '</span>' : '') +
        '<span class="zh" lang="zh-Hans">' + monta(l.texto, n => '<u>' + esc(modelo[n] || '') + '</u>') + '</span></div>').join('') + '</div>' +
      (item.cartao ? '<div class="exl-cartao zh" lang="zh-Hans">' + esc(item.cartao) + '</div>' : '') +
      '<div class="exl-dial"></div><div class="exe-area exl-area"></div>';
    const dial = el.querySelector('.exl-dial'), area = el.querySelector('.exl-area');
    function buraco(n) {
      if (conferido) {
        const ok = postas[n] && postas[n].t === respostas[n];
        return '<span class="exl-b ' + (ok ? 'ok' : 'erro') + '">' + esc(respostas[n] || '') + '</span>';
      }
      if (postas[n]) return '<span class="exl-b posta">' + esc(postas[n].t) + '</span>';
      return '<span class="exl-b vazio' + (n === postas.length ? ' prox' : '') + '">＿＿</span>';
    }
    function desenha() {
      dial.innerHTML = linhas.map(l => '<div class="exe-linha">' + (l.quem ? '<span class="exe-quem">' + esc(l.quem) + '</span>' : '') +
        '<div><div class="zh exl-zh" lang="zh-Hans">' + monta(l.texto, buraco) + '</div>' +
        (conferido && l.pinyin ? '<div class="exe-py">' + exPinyin(l.pinyin) + '</div>' : '') + '</div></div>').join('');
      if (conferido) return;
      const cheio = postas.length === respostas.length;
      area.innerHTML = '<div class="ordpool">' + monte.map(o => '<button class="ordpill zh" lang="zh-Hans" data-k="' + o.k + '">' + esc(o.t) + '</button>').join('') + '</div>' +
        '<div class="exl-botoes"><button class="exl-desfaz"' + (postas.length ? '' : ' disabled') + '>↶ desfazer</button>' +
        '<button class="exe-conf"' + (cheio ? '' : ' disabled') + '>conferir</button></div>';
      area.querySelectorAll('.ordpill').forEach(b => b.onclick = () => {
        if (conferido || postas.length >= respostas.length) return;
        const i = monte.findIndex(o => o.k === +b.dataset.k);
        if (i >= 0) postas.push(monte.splice(i, 1)[0]);
        desenha();
      });
      area.querySelector('.exl-desfaz').onclick = () => { if (postas.length) { monte.push(postas.pop()); desenha(); } };
      area.querySelector('.exe-conf').onclick = confere;
    }
    function confere() {
      if (conferido || postas.length !== respostas.length) return;
      conferido = true;
      const acertou = postas.every((p, n) => p.t === respostas[n]);
      api.responde(acertou);
      desenha();
      area.innerHTML = '<p class="exe-res ' + (acertou ? 'ok' : 'warn') + '">' + (acertou ? '对!' : 'Em vermelho, o que ia no lugar') + '</p>' +
        (item.pt ? '<p class="exe-pt">' + esc(item.pt) + '</p>' : '');
      api.fala(linhas.map(l => l.texto.replace(/\{(\d+)\}/g, (_, n) => respostas[+n] || '')).join(''));
    }
    desenha();
  }
};

// ── 💬 responda e 📅 agenda ─────────────────────────────────
// Uma pergunta (ou o convite do amigo, em `linhas`) e três respostas curtas. Na agenda,
// a semana da folha vem em cima, e a casa que decidia acende ao responder. Com
// `calculo`, a pergunta é do calendário e a resposta sai da data de hoje, pra folha
// continuar certa em qualquer ano — a mesma conta do Calendario do iPhone.
const EXL_DIG = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const EXL_DIGPY = ['líng', 'yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];
function exlNum(n) {
  if (n < 10) return EXL_DIG[n];
  const d = Math.floor(n / 10), u = n % 10;
  return (d === 1 ? '' : EXL_DIG[d]) + '十' + (u ? EXL_DIG[u] : '');
}
function exlNumPy(n) {
  if (n < 10) return EXL_DIGPY[n];
  const d = Math.floor(n / 10), u = n % 10;
  // 十二 = shí'èr: o apóstrofo separa a sílaba que começa com vogal
  const resto = u ? (/^[aeoāáǎàēéěèōóǒò]/.test(EXL_DIGPY[u]) ? "'" : '') + EXL_DIGPY[u] : '';
  return (d === 1 ? '' : EXL_DIGPY[d]) + 'shí' + resto;
}
// getDay(): 0 = domingo
const exlSemana = w => w === 0 ? '星期天' : '星期' + EXL_DIG[w];
const exlSemanaPy = w => w === 0 ? 'xīngqītiān' : 'xīngqī' + (w === 2 ? "'" : '') + EXL_DIGPY[w]; // xīngqī'èr
// mesma ordem no mesmo dia: reabrir a folha não troca os botões de lugar
const exlGira = (a, semente) => { const k = semente % a.length; return a.slice(k).concat(a.slice(0, k)); };
function exlCalculo(c, hoje) {
  const m = hoje.getMonth() + 1, dia = hoje.getDate(), w = hoje.getDay();
  if (c === 'hoje') {
    const certa = exlNum(m) + '月' + exlNum(dia) + '号，' + exlSemana(w);
    const outroDia = exlNum(m) + '月' + exlNum(dia === 1 ? 2 : dia - 1) + '号，' + exlSemana(w);
    const outraSemana = exlNum(m) + '月' + exlNum(dia) + '号，' + exlSemana((w + 1) % 7);
    return { opcoes: exlGira([certa, outroDia, outraSemana], dia), resposta: certa,
      pinyin: exlNumPy(m) + 'yuè ' + exlNumPy(dia) + ' hào, ' + exlSemanaPy(w),
      pt: 'Hoje é ' + hoje.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }) };
  }
  if (c === 'domingo') {
    const dom = new Date(hoje); dom.setDate(dia + (7 - w) % 7);
    const d = dom.getDate();
    const outros = [d > 1 ? d - 1 : d + 2, d < 28 ? d + 1 : d - 2].map(n => exlNum(n) + '号');
    return { opcoes: exlGira([exlNum(d) + '号'].concat(outros), d), resposta: exlNum(d) + '号',
      pinyin: exlNumPy(d) + ' hào', pt: 'O domingo é dia ' + d + '.' };
  }
  if (c === 'domingos-novembro') {
    const ano = hoje.getFullYear();
    const primeiro = 1 + (7 - new Date(ano, 10, 1).getDay()) % 7;
    const n = Math.floor((30 - primeiro) / 7) + 1;
    return { opcoes: ['四个', '五个', '六个'], resposta: exlNum(n) + '个', pinyin: exlNumPy(n) + ' ge',
      pt: 'Em novembro de ' + ano + ', ' + n + ' domingos: o primeiro é dia ' + primeiro + '.' };
  }
  return null;
}
function exlAgenda(ag, acesa) {
  const [diaA, colA] = (acesa || '').split('/');
  return '<div class="exl-agenda" style="grid-template-columns:auto repeat(' + ag.colunas.length + ',1fr)">' +
    '<span></span>' + ag.colunas.map(c => '<b class="zh" lang="zh-Hans">' + esc(c) + '</b>').join('') +
    ag.dias.map(d => '<b class="zh" lang="zh-Hans">' + esc(d.dia) + '</b>' + ag.colunas.map((c, i) =>
      '<span class="zh' + (d.dia === diaA && c === colA ? ' acesa' : '') + '" lang="zh-Hans">' + esc(d.celulas[i] || '') + '</span>').join('')).join('') +
    '</div>';
}
function exlResponda(el, item, ex, api) {
  const p = (item.calculo && exlCalculo(item.calculo, new Date())) ||
    { opcoes: item.opcoes || [], resposta: item.resposta || '', pinyin: item.pinyin, pt: item.pt };
  const linhas = item.linhas || [];
  const ag = ex.agenda;
  const pergunta = respondido =>
    (item.texto ? '<button class="exe-verfrase exl-perg" data-t="1"><span class="zh" lang="zh-Hans">' + esc(item.texto) + '</span></button>' : '') +
    (linhas.length ? '<div class="exe-frase">' + linhas.map((l, i) => '<button class="exe-fala exl-conv" data-i="' + i + '">' +
      (l.quem ? '<span class="exe-quem">' + esc(l.quem) + '</span>' : '') + '<span><span class="zh exl-convzh" lang="zh-Hans">' + esc(l.texto) + '</span>' +
      (respondido && l.pinyin ? '<span class="exe-py">' + exPinyin(l.pinyin) + '</span>' : '') + '</span></button>').join('') + '</div>' : '');
  el.innerHTML = '<div class="exl-ag">' + (ag ? exlAgenda(ag, null) : '') + '</div>' +
    (ex.glossario && ex.glossario.length && ag ? exGlossas(ex.glossario) : '') +
    '<div class="exl-pq">' + pergunta(false) + '</div>';
  const liga = () => el.querySelectorAll('.exl-pq [data-t],.exl-pq [data-i]').forEach(b => b.onclick = () =>
    api.fala(b.dataset.t ? item.texto : linhas[+b.dataset.i].texto));
  liga();
  const bt = exBotoes(el, p.opcoes, o => '<span class="zh exl-resp" lang="zh-Hans">' + esc(o) + '</span>', escolhida => {
    api.responde(escolhida === p.resposta);
    bt.pinta(p.resposta);
    if (ag) el.querySelector('.exl-ag').innerHTML = exlAgenda(ag, item.celula);
    if (linhas.length) { el.querySelector('.exl-pq').innerHTML = pergunta(true); liga(); }
    const d = document.createElement('div');
    d.className = 'exe-trad';
    d.innerHTML = (p.pinyin ? '<div class="exe-py">' + exPinyin(p.pinyin) + '</div>' : '') + (p.pt ? '<div class="exe-pt">' + esc(p.pt) + '</div>' : '');
    el.appendChild(d);
    api.fala(p.resposta);
  });
  el.querySelector('.exe-ops').classList.add('exl-col');
}
EX_TIPOS.responda = { icone: '💬', montar: exlResponda };
EX_TIPOS.agenda = { icone: '📅', montar: exlResponda };

exEstilo(`
.exl-play{align-self:center;display:flex;flex-direction:column;align-items:center;gap:4px;border:0;border-radius:50%;
  width:96px;height:96px;justify-content:center;background:var(--pill);color:var(--txt);font:inherit;font-size:34px;cursor:pointer;margin:0 auto;}
.exl-play span{font-size:11px;font-weight:700;color:var(--mut);}
.exl-ouvir{flex-wrap:wrap;}
.exl-ouvir .exe-op{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:30%;}
.exl-sil{font-size:24px;font-weight:600;}
.exl-sent{font-size:12px;font-weight:500;}
.exl-sent:empty{display:none;}
.exe-op.depois{color:var(--mut);}
.exl-dica{margin:0;text-align:center;}
.exl-pt{font-size:15px;}
.exl-pt:empty{display:none;}
.exl-acoes{display:flex;flex-direction:column;gap:10px;}
.exl-modelo{display:flex;flex-direction:column;gap:2px;}
.exl-mlinha{display:flex;gap:8px;align-items:baseline;color:var(--mut);}
.exl-mlinha .zh{font-size:15px;}
.exl-mlinha u{color:var(--red);text-underline-offset:3px;}
.exl-cartao{position:relative;text-align:center;font-size:20px;padding:8px 16px;border-radius:12px;background:var(--warn-bg);}
.exl-cartao::before{content:"";position:absolute;left:8px;top:8px;width:10px;height:10px;border-radius:50%;background:var(--red);}
.exl-dial{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:14px;background:var(--surface2);border:1px solid var(--line);}
.exl-zh{font-size:24px;line-height:1.45;word-break:break-all;}
.exl-b{text-decoration:underline;text-underline-offset:4px;}
.exl-b.vazio{color:var(--soft);text-decoration:none;}
.exl-b.prox{color:var(--red);}
.exl-b.posta{color:var(--red);}
.exl-b.ok{color:var(--ok);} .exl-b.erro{color:var(--err);}
.exl-area .ordpool{justify-content:center;}
.exl-botoes{display:flex;justify-content:center;gap:10px;}
.exl-desfaz{border:0;border-radius:999px;background:var(--pill);color:var(--txt);font:inherit;font-weight:700;font-size:15px;
  padding:0 16px;min-height:42px;cursor:pointer;}
.exl-desfaz:disabled{color:var(--soft);cursor:default;}
.exl-ag:empty{display:none;}
.exl-agenda{display:grid;gap:3px;font-size:13px;}
.exl-agenda>*{display:flex;align-items:center;justify-content:center;min-height:30px;padding:2px 4px;border-radius:6px;text-align:center;}
.exl-agenda>b{font-weight:700;color:var(--mut);}
.exl-agenda>span{background:var(--pill);}
.exl-agenda>span:first-child{background:none;}
.exl-agenda>span.acesa{background:var(--red);color:#fff;font-weight:700;}
.exl-perg .zh{font-size:30px;}
.exl-conv{align-items:flex-start;}
.exl-conv>span:last-child{display:flex;flex-direction:column;gap:2px;}
.exl-convzh{font-size:22px;line-height:1.45;}
.exe-ops.exl-col{flex-direction:column;}
.exl-resp{font-size:22px;font-weight:500;line-height:1.35;}
`);
