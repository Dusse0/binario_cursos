#!/bin/bash

# [FLUXO] Definição dos parâmetros de origem (API) e destino (CSV)
API_URL="http://localhost:1129/cursos"
CSV_OUT="dataset_analitico_curso.csv"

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
echo "$DADOS_JSON" | jq -r '(["ID","NOME","CARGA_HORARIA","INSTRUTOR","STATUS"] | @csv), (.[] | [._id, .nome, .cargaHoraria, .instrutor, .status] | @csv)' > "$CSV_OUT"

# [ERRO] Garantindo que o arquivo CSV foi criado e não está vazio
if [ ! -s "$CSV_OUT" ]; then
  echo "[ERRO] Falha ao gravar o arquivo $CSV_OUT."
  exit 1
fi

echo "[FLUXO] Dataset gerado com sucesso em $CSV_OUT:"
cat "$CSV_OUT"
echo ""

# [TRANSF] Gerando visualização analítica (Gráfico de Barras em Bash Puro)
echo "[FLUXO] Gerando gráfico de carga horária por curso..."
echo "=========================================================================="
echo " 📊 ANÁLISE DE CARGA HORÁRIA POR CURSO (BASH PURO)"
echo "=========================================================================="

# [TRANSF] Lendo o CSV gerado e desenhando barras proporcionais (1 bloco = 10h)
tail -n +2 "$CSV_OUT" | tr -d '"' | awk -F',' '
{
  nome = $2
  horas = $3 + 0
  if (length(nome) > 25) nome = substr(nome, 1, 22) "..."

  blocos = int(horas / 10)
  if (horas > 0 && blocos == 0) blocos = 1

  barra = ""
  for (i = 0; i < blocos; i++) barra = barra "█"

  printf " %-26s | %-30s %dh\n", nome, barra, horas
}'
echo "=========================================================================="
