#!/usr/bin/env python3

import csv
import json
import urllib.request
import urllib.error
import subprocess
import tempfile
import shutil
import os
import sys

API = "http://localhost:1129/matriculas"
ARQUIVO_CSV = "dataset_matriculas.csv"

# [FLUXO] Extrai os dados brutos da API
print("[FLUXO] Extraindo dados das matrículas...")

try:
    with urllib.request.urlopen(API, timeout=10) as resposta:
        matriculas = json.loads(resposta.read().decode("utf-8"))

except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as erro:
    print(f"[ERRO] Falha na extração: {erro}")
    sys.exit(1)

# [ERRO] Valida os dados recebidos
if not isinstance(matriculas, list):
    print("[ERRO] A API não retornou uma lista de matrículas.")
    sys.exit(1)

if not matriculas:
    print("[ERRO] Não existem matrículas cadastradas.")
    sys.exit(0)

# [TRANSF] Organiza as matrículas por status
status_contagem = {}

for matricula in matriculas:
    status = matricula.get("status") or "SEM STATUS"
    status_contagem[status] = status_contagem.get(status, 0) + 1

# [TRANSF] Gera o arquivo CSV
print("[TRANSF] Gerando arquivo CSV...")

campos = [
    "ID",
    "ALUNO",
    "EMAIL",
    "CURSO_ID",
    "DATA_MATRICULA",
    "STATUS"
]

try:
    with open(ARQUIVO_CSV, "w", newline="", encoding="utf-8") as arquivo:
        escritor = csv.DictWriter(arquivo, fieldnames=campos)
        escritor.writeheader()

        for matricula in matriculas:
            curso = matricula.get("curso", "")

            if isinstance(curso, dict):
                curso = curso.get("_id", "")

            escritor.writerow({
                "ID": matricula.get("_id", ""),
                "ALUNO": matricula.get("nomeAluno", ""),
                "EMAIL": matricula.get("emailAluno", ""),
                "CURSO_ID": curso,
                "DATA_MATRICULA": matricula.get("dataMatricula", ""),
                "STATUS": matricula.get("status", "")
            })

except OSError as erro:
    print(f"[ERRO] Falha ao gerar CSV: {erro}")
    sys.exit(1)

print(f"[FLUXO] Arquivo {ARQUIVO_CSV} gerado com sucesso.")

# [ERRO] Verifica se o Termgraph está instalado
termgraph = shutil.which("termgraph")

if termgraph is None:
    print("[ERRO] Termgraph não encontrado.")
    print("Instale com: pip install termgraph")
    sys.exit(1)

# [TRANSF] Prepara os dados para o gráfico
print("\n[TRANSF] Preparando gráfico de matrículas por status...")

arquivo_grafico = None

try:
    with tempfile.NamedTemporaryFile(
        mode="w",
        suffix=".dat",
        encoding="utf-8",
        delete=False
    ) as dados:

        for status, quantidade in sorted(
            status_contagem.items(),
            key=lambda item: item[1],
            reverse=True
        ):
            dados.write(f"{status}|{quantidade}\n")

        arquivo_grafico = dados.name

    # [FLUXO] Exibe o gráfico colorido no terminal
    print("\n========== MATRICULAS POR STATUS ==========\n")

    subprocess.run(
        [
            termgraph,
            arquivo_grafico,
            "--title", "Quantidade de matrículas por status",
            "--width", "50",
            "--delim", "|",
            "--color", "cyan"
        ],
        check=True
    )

except (OSError, subprocess.CalledProcessError) as erro:
    print(f"[ERRO] Falha ao gerar gráfico: {erro}")
    sys.exit(1)

finally:
    # [TRANSF] Remove o arquivo temporário
    if arquivo_grafico and os.path.exists(arquivo_grafico):
        os.remove(arquivo_grafico)

# [TRANSF] Calcula o total de matrículas
total = len(matriculas)

print("\n======================================")
print(f"Total de matrículas: {total}")
print("======================================")
print("[FLUXO] Processo finalizado com sucesso.")
