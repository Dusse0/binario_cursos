#!/usr/bin/env python3

import csv
import json
import urllib.request
import urllib.error
import subprocess
import tempfile
import shutil
import sys

API = "http://localhost:1129/cursos"
ARQUIVO_CSV = "dataset_cursos.csv"

# [FLUXO] Extrai os dados brutos da API
print("[FLUXO] Extraindo dados dos cursos...")

try:
    with urllib.request.urlopen(API, timeout=10) as resposta:
        cursos = json.loads(resposta.read().decode("utf-8"))


except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as erro:
    print(f"[ERRO] Falha na extração: {erro}")
    sys.exit(1)

# [ERRO] Verifica se os dados recebidos são válidos
if not isinstance(cursos, list):
    print("[ERRO] A API não retornou uma lista de cursos.")
    sys.exit(1)

if not cursos:
    print("[ERRO] Não existem cursos cadastrados.")
    sys.exit(0)

# [TRANSF] Organiza os dados por categoria
categorias = {}

for curso in cursos:
    categoria = curso.get("categoria") or "Sem categoria"

    categorias[categoria] = categorias.get(categoria, 0) + 1

# [TRANSF] Gera o arquivo CSV
print("[TRANSF] Gerando arquivo CSV...")

campos = [
    "ID",
    "NOME",
    "CATEGORIA",
    "CARGA_HORARIA",
    "INSTRUTOR",
    "STATUS"
]

try:
    with open(ARQUIVO_CSV, "w", newline="", encoding="utf-8") as arquivo:
        escritor = csv.DictWriter(arquivo, fieldnames=campos)
        escritor.writeheader()

        for curso in cursos:
            escritor.writerow({
                "ID": curso.get("_id", ""),
                "NOME": curso.get("nome", ""),
                "CATEGORIA": curso.get("categoria", ""),
                "CARGA_HORARIA": curso.get("cargaHoraria", ""),
                "INSTRUTOR": curso.get("instrutor", ""),
                "STATUS": curso.get("status", "")
            })

except OSError as erro:
    print(f"[ERRO] Não foi possível gerar o CSV: {erro}")
    sys.exit(1)

print(f"[FLUXO] Arquivo {ARQUIVO_CSV} gerado com sucesso.")

# [ERRO] Verifica se o Termgraph está instalado
termgraph = shutil.which("termgraph")

if termgraph is None:
    print("[ERRO] Termgraph não encontrado.")
    print("Instale com: pip install termgraph")
    sys.exit(1)

# [TRANSF] Prepara os dados para o gráfico
print("\n[TRANSF] Preparando gráfico de cursos por categoria...")

try:
    with tempfile.NamedTemporaryFile(
        mode="w",
        suffix=".dat",
        encoding="utf-8",
        delete=False
    ) as dados:

        for categoria, quantidade in sorted(
            categorias.items(),
            key=lambda item: item[1],
            reverse=True
        ):
            # [TRANSF] Separa categoria e quantidade por delimitador
            categoria = categoria.replace("|", "-")
            dados.write(f"{categoria}|{quantidade}\n")

        arquivo_grafico = dados.name

    # [FLUXO] Exibe o gráfico no terminal usando Termgraph
    print("\n========== CURSOS POR CATEGORIA ==========\n")

    subprocess.run(
        [
            termgraph,
            arquivo_grafico,
            "--title", "Quantidade de cursos por categoria",
            "--width", "50",
            "--delim", "|",
            "--color", "cyan"
        ],
        check=True
    )

except (OSError, subprocess.CalledProcessError) as erro:
    print(f"[ERRO] Falha ao gerar o gráfico: {erro}")
    sys.exit(1)

finally:
    # [TRANSF] Remove o arquivo temporário do gráfico
    if "arquivo_grafico" in locals():
        import os
        if os.path.exists(arquivo_grafico):
            os.remove(arquivo_grafico)

print("\n[FLUXO] Processo finalizado com sucesso.")
