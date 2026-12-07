#!/usr/bin/env python3
"""Publica os exercícios, a teoria e o literal no bucket público `conteudo` do Supabase.

    source ~/.config/manman.env && python3 tools/push_conteudo.py [--dry-run]

O que sobe: `seed/exercicios.json`, `seed/teoria.json` e `seed/literal.json`. O app
iOS lê o bucket ao abrir, guarda a cópia, e sem internet usa a última cópia ou a que
veio dentro do app — então publicar é o que faz uma folha nova chegar a quem já tem o
app instalado, SEM versão na loja. O mesmo desenho do `push_historias.py`.

No app, o publicado vai POR CIMA do que veio empacotado, pelo id: o que chega vence, e
o que só o app tem fica. Por isso publicar de um seed atrasado não apaga nada, mas
TROCA o conteúdo de um item pelo de antes. As travas existem para isso:

  1. os três arquivos precisam ser JSON válido, e todo exercício e nota precisa de id
  2. se o app iOS está clonado ao lado (ou em MANMAN_IOS), o que ele tem e o seed
     não — id que falta, ou o mesmo id com outro conteúdo — para tudo aqui. Traga do
     iOS antes (tools/traz_do_ios.sh, ou junte à mão) ou passe --forcar se o seed
     é que está certo
  3. só sobe o arquivo que mudou

Bucket, e não tabela: tabela nova exige DDL, e a service key não faz DDL. Os arquivos
sobem com cache de um minuto: mudam de conteúdo sem mudar de nome.
"""
import json
import os
import sys
import urllib.error
import urllib.request

BUCKET = "conteudo"
ARQUIVOS = ["exercicios.json", "teoria.json", "literal.json"]

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.abspath(os.path.join(here, ".."))
ios = os.environ.get("MANMAN_IOS") or next(
    (p for p in [os.path.join(root, "..", "..", "..", "RAIZ - Apps - Interno", "LIVE", "App - Manman (iOS)"),
                 os.path.join(root, "..", "..", "Apps", "Manman")]
     if os.path.isdir(os.path.join(p, "Manman", "Resources"))), None)

URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
seco = "--dry-run" in sys.argv
forcar = "--forcar" in sys.argv


def chamar(metodo, caminho, dados=None, tipo=None, upsert=False, cache=None):
    req = urllib.request.Request(URL + caminho, data=dados, method=metodo)
    req.add_header("apikey", KEY)
    req.add_header("Authorization", "Bearer " + KEY)
    if tipo:
        req.add_header("Content-Type", tipo)
    if cache is not None:
        req.add_header("cache-control", f"max-age={cache}")
    if upsert:
        req.add_header("x-upsert", "true")  # sem isto o segundo envio volta 409
    with urllib.request.urlopen(req) as r:
        return r.status, r.read()


def por_id(dados):
    """Lista de itens com id vira {id: item}; o literal já é {id: texto}."""
    if isinstance(dados, dict):
        return dados
    return {x["id"]: x for x in dados}


def main():
    # ── 1: o que subir ────────────────────────────────────────────────────
    seed = {}
    for a in ARQUIVOS:
        with open(os.path.join(root, "seed", a), encoding="utf-8") as f:
            dados = json.load(f)
        if isinstance(dados, list) and any("id" not in x for x in dados):
            sys.exit(f"🛑 seed/{a}: item sem id — nada foi publicado")
        seed[a] = dados

    # ── 2: o iOS tem algo que o seed não tem? ─────────────────────────────
    if ios:
        problemas = []
        for a in ARQUIVOS:
            with open(os.path.join(ios, "Manman", "Resources", a), encoding="utf-8") as f:
                doios = por_id(json.load(f))
            nosso = por_id(seed[a])
            falta = [k for k in doios if k not in nosso]
            outro = [k for k in doios if k in nosso and doios[k] != nosso[k]]
            if falta:
                problemas.append(f"{a}: o iOS tem e o seed não: {', '.join(falta[:8])}"
                                 + (f" (+{len(falta) - 8})" if len(falta) > 8 else ""))
            if outro:
                problemas.append(f"{a}: diferente do iOS: {', '.join(outro[:8])}"
                                 + (f" (+{len(outro) - 8})" if len(outro) > 8 else ""))
        if problemas:
            for p in problemas:
                print("✗", p)
            if not forcar:
                sys.exit("🛑 o seed está atrás do iOS — publicar trocaria a versão nova pela velha.\n"
                         "   Junte o do iOS no seed antes, ou rode com --forcar se o seed é que está certo.")
            print("⚠️  --forcar: publicando o seed mesmo assim")
    else:
        print("(app iOS não encontrado ao lado — pulando a comparação; defina MANMAN_IOS para ligar)")

    corpos = {a: json.dumps(seed[a], ensure_ascii=False, separators=(",", ":")).encode() for a in ARQUIVOS}
    for a in ARQUIVOS:
        print(f"{a}: {len(seed[a])} itens, {len(corpos[a]) // 1024} KB")
    if seco:
        print("--dry-run: nada foi enviado")
        return
    if not URL or not KEY:
        sys.exit("Defina SUPABASE_URL e SUPABASE_SERVICE_KEY no ambiente.\n"
                 "   source ~/.config/manman.env && python3 tools/push_conteudo.py")

    # ── o bucket ──────────────────────────────────────────────────────────
    # Público: texto de estudo, e ler com a anon key evita um segundo segredo no app.
    try:
        chamar("GET", f"/storage/v1/bucket/{BUCKET}")
    except urllib.error.HTTPError as e:
        corpo = e.read().decode(errors="replace")
        if "NoSuchBucket" not in corpo and e.code not in (400, 404):
            sys.exit(f"🛑 storage respondeu {e.code}: {corpo}")
        chamar("POST", "/storage/v1/bucket",
               json.dumps({"id": BUCKET, "name": BUCKET, "public": True}).encode(),
               "application/json")
        print(f"bucket '{BUCKET}' criado (público)")

    # ── 3: só o que mudou ─────────────────────────────────────────────────
    for a in ARQUIVOS:
        try:
            _, atual = chamar("GET", f"/storage/v1/object/public/{BUCKET}/{a}")
            if json.loads(atual) == seed[a]:
                print(f"= {a} já está publicado")
                continue
        except urllib.error.HTTPError:
            pass  # ainda não existe
        chamar("POST", f"/storage/v1/object/{BUCKET}/{a}", corpos[a],
               "application/json", upsert=True, cache=60)
        print(f"↑ {a} publicado")


if __name__ == "__main__":
    main()
