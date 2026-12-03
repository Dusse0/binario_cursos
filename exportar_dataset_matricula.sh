#!/bin/bash

# [FLUXO] Definição dos parâmetros de origem (API) e destino (CSV)
API_URL="http://localhost:1129/matriculas"
CSV_OUT="dataset_analitico_matricula.csv"

echo "[FLUXO] Extraindo dados brutos da API..."
DADOS_JSON=$(curl -sf "$API_URL")

# [ERRO] Verificando falha na requisição HTTP ou se a API está offline
if [ $? -ne 0 ] || [ -z "$DADOS_JSON" ]; then
  echo "[ERRO] Falha na extração: API offline ou erro HTTP."
  exit 1
fi

# [ERRO] Validando se o retorno é um JSON válido e contém registros
if ! echo "$DADOS_JSON" | jq -e 'length > 0' > /dev/null 2>&1; then
  echo "[ERRO] Resposta inválida ou sem registros disponíveis."
  exit 1
fi

# [TRANSF] Convertendo JSON para formato tabular CSV usando jq
echo "[TRANSF] Transformando JSON em CSV..."
echo "$DADOS_JSON" | jq -r '(["ID","ALUNO","EMAIL","CURSO_ID","DATA_MATRICULA","STATUS"] | @csv), (.[] | [._id, .nomeAluno, .emailAluno, .curso, .dataMatricula, .status] | @csv)' > "$CSV_OUT"

# [ERRO] Garantindo que o arquivo CSV foi criado e não está vazio
if [ ! -s "$CSV_OUT" ]; then
  echo "[ERRO] Falha ao gravar o arquivo $CSV_OUT."
  exit 1
fi

echo "[FLUXO] Dataset gerado com sucesso em $CSV_OUT:"
cat "$CSV_OUT"
echo ""

# [TRANSF] Gerando visualização analítica (Gráfico de Barras em Bash Puro)
echo "[FLUXO] Gerando gráfico de matrículas por status..."
echo "=================================="
echo " ANÁLISE DE MATRÍCULAS POR STATUS "
echo "=================================="

# [TRANSF] Lendo o CSV gerado e desenhando barras proporcionais por status (1 bloco = 1 matrícula)
tail -n +2 "$CSV_OUT" | tr -d '"' | awk -F',' '
{
  status = $6
  if (status == "") status = "INDEFINIDO"
  contagem[status]++
}
END {
  for (s in contagem) {
    qtd = contagem[s]
    barra = ""
    for (i = 0; i < qtd; i++) barra = barra "█"

    printf " %-26s | %-30s %d\n", s, barra, qtd
  }
}'
echo "=================================="
