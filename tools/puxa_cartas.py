#!/usr/bin/env python3
"""Traz pro seed/seed_cards.json o que foi editado no backoffice (admin.html).

O backoffice grava direto no banco e marca a carta com `editado_em`. Este script lê
essas cartas e reescreve, no JSON, só as linhas delas — o resto do arquivo (a ordem, as
linhas em branco que separam os capítulos) fica como está, pro diff mostrar exatamente o
que o professor mudou. Carta criada no backoffice entra no fim.

Cada carta trazida leva o `editado_em` do banco pro JSON. É ele que o seed.py compara:
enquanto o banco tiver uma edição mais nova que a do JSON, o seed.py não sobe nada.

Uso:
  source ~/.config/manman.env && python3 tools/puxa_cartas.py --dry-run   # só mostra
  source ~/.config/manman.env && python3 tools/puxa_cartas.py
"""
import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sync_guard import exigir_atualizado  # noqa: E402

SECO = "--dry-run" in sys.argv
if not SECO:
    exigir_atualizado()

URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
if not URL or not KEY:
    sys.exit("Defina SUPABASE_URL e SUPABASE_SERVICE_KEY (source ~/.config/manman.env).")

ARQ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "seed", "seed_cards.json")

# A ordem dos campos numa linha nova, igual à das cartas escritas à mão
ORDEM = ["id", "tipo", "hanzi", "pinyin", "pt", "deck", "fonte", "data_aula", "nota", "tags", "deleted", "editado_em"]
CAMPOS = ["hanzi", "pinyin", "pt", "deck", "fonte", "data_aula", "nota", "deleted"]


def editadas():
    out, ini = [], 0
    while True:
        req = urllib.request.Request(
            URL + "/rest/v1/cards?select=*&editado_em=not.is.null&order=id.asc&limit=1000&offset=%d" % ini,
            headers={"apikey": KEY, "Authorization": "Bearer " + KEY})
        with urllib.request.urlopen(req) as r:
            pag = json.load(r)
        out += pag
        if len(pag) < 1000:
            return out
        ini += 1000


def como_no_json(antiga, b):
    """A carta do banco no formato do JSON: tipo em vez da tag, campo vazio fora."""
    c = dict(antiga or {"id": b["id"]})
    for k in CAMPOS:
        v = b.get(k)
        if v in (None, "") or (k == "deleted" and v is False):
            c.pop(k, None)
        else:
            c[k] = v
    tags = [t for t in (b.get("tags") or []) if t != "frase"]
    if "frase" in (b.get("tags") or []):
        c["tipo"] = "frase"
    else:
        c.pop("tipo", None)
    if tags:
        c["tags"] = tags
    else:
        c.pop("tags", None)
    c["editado_em"] = b["editado_em"]
    return {k: c[k] for k in ORDEM if k in c} | {k: v for k, v in c.items() if k not in ORDEM}


def linha(c):
    return "  " + json.dumps(c, ensure_ascii=False, separators=(",", ":"))


def main():
    banco = {b["id"]: b for b in editadas()}
    if not banco:
        print("Nenhuma carta editada no backoffice. Nada a trazer.")
        return

    linhas = open(ARQ, encoding="utf-8").read().split("\n")
    vistos, mudou = set(), []
    for i, l in enumerate(linhas):
        s = l.strip()
        if not s.startswith("{"):
            continue
        virgula = s.endswith(",")
        c = json.loads(s[:-1] if virgula else s)
        b = banco.get(c["id"])
        if not b:
            continue
        vistos.add(c["id"])
        nova = como_no_json(c, b)
        if nova != c:
            dif = [k for k in set(c) | set(nova) if k != "editado_em" and c.get(k) != nova.get(k)]
            mudou.append((c["id"], nova.get("hanzi"), dif, c, nova))
            linhas[i] = linha(nova) + ("," if virgula else "")

    novas = [como_no_json(None, banco[i]) for i in sorted(banco) if i not in vistos]
    if novas:
        fim = max(i for i, l in enumerate(linhas) if l.strip() == "]")
        ult = max(i for i in range(fim) if linhas[i].strip().startswith("{"))
        if not linhas[ult].rstrip().endswith(","):
            linhas[ult] = linhas[ult].rstrip() + ","
        linhas[fim:fim] = [linha(c) + ("," if j < len(novas) - 1 else "") for j, c in enumerate(novas)]

    for id_, hz, dif, a, n in mudou:
        so_data = not dif
        print(f"  ✏️  {id_} {hz}: " + ("(só a marca de edição)" if so_data else
              "; ".join(f"{k}: {a.get(k, '—')} → {n.get(k, '—')}" for k in sorted(dif))))
    for c in novas:
        print(f"  ➕ {c['id']} {c['hanzi']} ({c.get('fonte', '—')}, {c['deck']})")
    print(f"{len(mudou)} carta(s) atualizada(s), {len(novas)} nova(s).")

    if SECO:
        print("--dry-run: nada foi gravado.")
        return
    texto = "\n".join(linhas)
    json.loads(texto)  # nunca grava um JSON quebrado
    open(ARQ, "w", encoding="utf-8").write(texto)
    print("seed/seed_cards.json atualizado. Confira o diff e commite no main.")


main()
