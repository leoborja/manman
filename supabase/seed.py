#!/usr/bin/env python3
"""Semeia/atualiza a tabela cards com seed/seed_cards.json (upsert por id).

Uso:
  SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_KEY=eyJ... python3 supabase/seed.py
"""
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from sync_guard import exigir_atualizado  # noqa: E402
import json
import urllib.error
import urllib.request

exigir_atualizado()

URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
if not URL or not KEY:
    sys.exit("Defina SUPABASE_URL e SUPABASE_SERVICE_KEY no ambiente.")

here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "..", "seed", "seed_cards.json")) as f:
    cards = json.load(f)

# PostgREST exige as MESMAS chaves em todos os objetos do lote (PGRST102)
# fonte: a ORIGEM da carta, que é o eixo 📖 do app — 'cap1', 'cap2'… (capítulo do livro),
# 'duolingo' (extra de aula entra no capítulo do dia). data_aula: 'YYYY-MM-DD' do dia da aula, guardada como registro.
# deleted: true tira a carta do app pra todo mundo sem apagá-la do JSON — o seed é upsert
# e nunca remove, então apagar do JSON deixaria a carta viva no banco.
# audio_url fica DE FORA de propósito: quem escreve nele é o build_audio_nativo.py, e
# mandá-lo daqui desligaria as gravações nativas a cada seed.
KEYS = ["id", "hanzi", "pinyin", "pt", "deck", "tags", "nota", "data_aula", "fonte", "deleted",
        "created_by"]
# deleted é NOT NULL no banco: carta sem o campo precisa ir como false, não como null
PADRAO = {"created_by": "leo", "tags": [], "deleted": False}

# No JSON a frase se marca com "tipo":"frase", que é o que se quer escrever à mão. No
# banco ela vira a tag 'frase', porque coluna nova exigiria DDL e ninguém do time tem —
# ver o comentário no schema.sql. A tradução mora aqui, num lugar só, e o JSON não
# precisa saber dessa limitação.
def com_tags(c):
    tags = list(c.get("tags") or [])
    if c.get("tipo") == "frase" and "frase" not in tags:
        tags.append("frase")
    return tags


# O backoffice (admin.html) grava direto no banco e marca a carta com editado_em. Subir
# um JSON que ainda não trouxe essa edição desfaria o trabalho do professor sem aviso —
# o upsert sobrescreve tudo. Então: banco com edição que o JSON não tem, nada sobe.
# Banco sem a coluna (fase 3 não rodou) responde 400 e a trava não se aplica.
def trava_backoffice():
    por_id = {c["id"]: c.get("editado_em") for c in cards}
    req = urllib.request.Request(
        URL + "/rest/v1/cards?select=id,hanzi,editado_em&editado_em=not.is.null&limit=10000",
        headers={"apikey": KEY, "Authorization": "Bearer " + KEY})
    try:
        with urllib.request.urlopen(req) as r:
            banco = json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 400:
            return
        raise
    atras = [b for b in banco if por_id.get(b["id"]) != b["editado_em"]]
    if atras:
        lista = ", ".join(f"{b['id']} {b['hanzi']}" for b in atras[:10]) + (" …" if len(atras) > 10 else "")
        sys.exit(f"🛑 {len(atras)} carta(s) editada(s) no backoffice que o seed_cards.json ainda não tem: {lista}\n"
                 "   Rode antes: source ~/.config/manman.env && python3 tools/puxa_cartas.py\n"
                 "   (e confira o diff — é o que o professor mudou).")


trava_backoffice()

cards = [dict({k: c.get(k, PADRAO.get(k)) for k in KEYS}, tags=com_tags(c)) for c in cards]

req = urllib.request.Request(
    URL + "/rest/v1/cards?on_conflict=id",
    data=json.dumps(cards).encode(),
    headers={
        "apikey": KEY,
        "Authorization": "Bearer " + KEY,
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates",
    },
    method="POST",
)
with urllib.request.urlopen(req) as r:
    print(f"HTTP {r.status} — {len(cards)} cartas upsertadas")
