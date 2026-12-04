#!/usr/bin/env bash
# ==========================================================
#  BINARIO CURSOS - Dashboard de terminal (menu + painel)
#  Requisitos: bash 4.2+, curl, jq
# ==========================================================

set -uo pipefail

if (( BASH_VERSINFO[0] < 4 || (BASH_VERSINFO[0] == 4 && BASH_VERSINFO[1] < 2) )); then
    echo "[ERRO] Requer bash 4.2 ou superior (atual: $BASH_VERSION)." >&2
    exit 1
fi

# Garante locale UTF-8 (alinhamento correto de acentos)
[[ "$(locale charmap 2>/dev/null)" == "UTF-8" ]] || export LC_ALL=C.UTF-8

API_URL="${API_URL:-http://localhost:1129}"
CACHE_TTL="${CACHE_TTL:-60}"
ARQUIVO_CURSOS="${ARQUIVO_CURSOS:-dataset_cursos.csv}"
ARQUIVO_MATRICULAS="${ARQUIVO_MATRICULAS:-dataset_matriculas.csv}"

CURSOS_JSON="[]"
MATRICULAS_JSON="[]"
DADOS_OK=0
DADOS_TS=0
ULTIMA_ATUALIZACAO=""
MSG_ERRO=""
MSG_AVISO=""

TELA_ATIVA=0
RESIZE=1
NEED=1
SAIR=0
ROWS=24
COLS=80
LW=30          # largura do menu (esquerda)
RW=47          # largura do painel (direita)
H=18           # linhas do corpo
CH=15          # linhas de conteudo por pagina
OFFSET=0
ATUAL=1
TITULO=""
FUNC=""
CONTEUDO=()
DISPLAY=()

KEYS=(1 2 3 4 5 6 7 8 9 r q)
LABELS=("Indicadores gerais" "Cursos por categoria" "Matrículas por status"
        "Status dos cursos" "Top 10 cursos" "Tabela de cursos"
        "Tabela de matrículas" "Exportar CSV" "Auditar arquivos CSV"
        "Atualizar dados" "Sair")

TMP_DIR="$(mktemp -d)"

sair_tela() {
    if (( TELA_ATIVA )); then
        printf '\033[?1006l\033[?1000l\033[?25h\033[?1049l'
        TELA_ATIVA=0
    fi
}
limpeza() { sair_tela; rm -rf "$TMP_DIR"; }
trap limpeza EXIT
trap 'exit 130' INT TERM
trap 'RESIZE=1' WINCH

# ----------------------------------------------------------
# jq: definicoes compartilhadas
# ----------------------------------------------------------
JQ_DEFS='
def txt: (. // "-") | tostring | gsub("[[:cntrl:]]"; " ") | if . == "" then "-" else . end;
def ativo:
  if .ativo != null
  then ((.ativo | tostring | ascii_downcase) | IN("true","1","sim","s"))
  else ((.status // "") | tostring | ascii_downcase) == "ativo"
  end;
def concluida: ((.status // "") | tostring | ascii_downcase | test("^conclu"));
def idv: ((.id // ._id // "-") | txt);
'

# ==========================================================
# AUXILIARES VISUAIS
# ==========================================================

iniciar_cores() {
    if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
        RESET=$'\033[0m' BOLD=$'\033[1m' REV=$'\033[7m'
        RED=$'\033[31m' GREEN=$'\033[32m' YELLOW=$'\033[33m' BLUE=$'\033[34m'
        MAGENTA=$'\033[35m' CYAN=$'\033[36m' WHITE=$'\033[97m' GRAY=$'\033[90m'
    else
        RESET='' BOLD='' REV='' RED='' GREEN='' YELLOW='' BLUE=''
        MAGENTA='' CYAN='' WHITE='' GRAY=''
    fi
    EOL=$'\033[K'
}

# repetir CHAR N -> REPLY
repetir() {
    local n=$2
    (( n < 0 )) && n=0
    printf -v REPLY '%*s' "$n" ''
    REPLY=${REPLY// /$1}
}

# pad TEXTO LARGURA -> REPLY (trunca com … e preenche com espacos)
pad() {
    local t=$1 w=$2
    if (( w <= 0 )); then REPLY=''; return; fi
    if (( ${#t} > w )); then
        if (( w > 1 )); then t="${t:0:w-1}…"; else t="${t:0:w}"; fi
    fi
    printf -v REPLY '%s%*s' "$t" $(( w - ${#t} )) ''
}

# gauge VALOR TOTAL LARGURA -> G1 (cheio) G2 (vazio)
gauge() {
    local v=$1 t=$2 w=$3 n=0
    (( t > 0 )) && n=$(( v * w / t ))
    (( n > w )) && n=$w
    repetir '█' "$n";        G1=$REPLY
    repetir '░' $(( w - n )); G2=$REPLY
}

medir() {
    local r c
    if read -r r c < <(stty size 2>/dev/null) && [[ -n "${r:-}" ]]; then
        ROWS=$r; COLS=$c
    else
        ROWS=$(tput lines 2>/dev/null || echo 24)
        COLS=$(tput cols 2>/dev/null || echo 80)
    fi
    LW=30; (( COLS < 80 )) && LW=26
    RW=$(( COLS - LW - 3 ));   (( RW < 20 )) && RW=20
    H=$(( ROWS - 6 ));         (( H < 13 )) && H=13
}

# ==========================================================
# DEPENDENCIAS E DADOS
# ==========================================================

verificar_dependencias() {
    local faltando=() cmd
    for cmd in curl jq; do
        command -v "$cmd" >/dev/null 2>&1 || faltando+=("$cmd")
    done
    if (( ${#faltando[@]} > 0 )); then
        printf '[ERRO] Dependencias ausentes: %s\n' "${faltando[*]}" >&2
        exit 1
    fi
}

# Aceita array puro ou objeto com .data/.items/.results
buscar_json() {
    local resp
    resp=$(curl -fsS --connect-timeout 3 --max-time 10 \
                --retry 2 --retry-delay 1 "${API_URL%/}/$1") || return 1
    jq -ec '
        (if type == "array" then .
         elif type == "object" then (.data // .items // .results // empty)
         else empty end) | select(type == "array")
    ' <<< "$resp" || {
        echo "resposta de /$1 nao e uma lista JSON valida" >&2
        return 1
    }
}

# Silencioso: preenche MSG_ERRO / MSG_AVISO
carregar_dados() {
    local forcar="${1:-0}" agora
    printf -v agora '%(%s)T' -1
    MSG_AVISO=""

    if (( DADOS_OK && ! forcar && agora - DADOS_TS < CACHE_TTL )); then
        return 0
    fi

    buscar_json cursos     >"$TMP_DIR/c.json" 2>"$TMP_DIR/c.err" &
    local pc=$!
    buscar_json matriculas >"$TMP_DIR/m.json" 2>"$TMP_DIR/m.err" &
    local pm=$!

    local msg=""
    wait "$pc" || msg+="cursos: $(tr '\n' ' ' < "$TMP_DIR/c.err") "
    wait "$pm" || msg+="matriculas: $(tr '\n' ' ' < "$TMP_DIR/m.err") "

    if [[ -n "$msg" ]]; then
        if (( DADOS_OK )); then
            MSG_AVISO="API indisponível: usando cache de ${ULTIMA_ATUALIZACAO}"
            return 0
        fi
        MSG_ERRO="$msg"
        return 1
    fi

    CURSOS_JSON=$(<"$TMP_DIR/c.json")
    MATRICULAS_JSON=$(<"$TMP_DIR/m.json")
    DADOS_OK=1
    printf -v DADOS_TS '%(%s)T' -1
    printf -v ULTIMA_ATUALIZACAO '%(%H:%M:%S)T' -1
    MSG_ERRO=""
    return 0
}

# ==========================================================
# CONTEUDOS (cada funcao imprime linhas com no maximo RW colunas)
# ==========================================================

conteudo_erro() {
    printf '%sNão foi possível obter os dados da API.%s\n\n' "$RED$BOLD" "$RESET"
    pad "URL: $API_URL" "$RW"; printf '%s\n\n' "$REPLY"
    if [[ -n "$MSG_ERRO" ]]; then
        printf '%s' "$RED"; fold -s -w "$RW" <<< "$MSG_ERRO"; printf '%s' "$RESET"
    fi
    printf '\n%sVerifique se a API está online e aperte [r] para tentar de novo.%s\n' "$GRAY" "$RESET"
}

desenhar_barras() {
    local dados="$1" cor_label="$2" cor_barra="$3"
    local -a labels=() vals=()
    local label qtd maior=0 total=0

    while IFS=$'\t' read -r label qtd; do
        [[ -z "$label" || ! "$qtd" =~ ^[0-9]+$ ]] && continue
        labels+=("$label"); vals+=("$qtd")
        (( qtd > maior )) && maior=$qtd
        (( total += qtd ))
    done <<< "$dados"

    if (( ${#labels[@]} == 0 )); then
        printf '%sNenhum dado disponível para exibir.%s\n' "$GRAY" "$RESET"
        return
    fi

    local largura=$(( RW - 18 - 1 - 1 - 4 - 1 - 6 ))
    (( largura < 8 ))  && largura=8
    (( largura > 40 )) && largura=40

    local i tam pct
    for i in "${!labels[@]}"; do
        qtd=${vals[i]}
        tam=0
        if (( maior > 0 )); then
            tam=$(( qtd * largura / maior ))
            (( qtd > 0 && tam == 0 )) && tam=1
        fi
        pct=0
        (( total > 0 )) && pct=$(( qtd * 100 / total ))
        gauge "$tam" "$largura" "$largura"
        # gauge com tam como valor e largura como total => barra de 'tam' blocos
        pad "${labels[i]}" 18
        printf '%s%s%s %s%s%s%s%s %s%4d%s %s(%3d%%)%s\n' \
            "$cor_label" "$REPLY" "$RESET" \
            "$cor_barra" "$G1" "$GRAY" "$G2" "$RESET" \
            "$WHITE" "$qtd" "$RESET" "$GRAY" "$pct" "$RESET"
    done
}

conteudo_indicadores() {
    local tc="" ac="" tm="" cm="" ic taxa=0 gw
    read -r tc ac < <(jq -r "$JQ_DEFS"'[length, ([.[] | select(ativo)] | length)] | @tsv' <<< "$CURSOS_JSON")
    read -r tm cm < <(jq -r "$JQ_DEFS"'[length, ([.[] | select(concluida)] | length)] | @tsv' <<< "$MATRICULAS_JSON")
    (( ic = tc - ac ))
    (( tm > 0 )) && (( taxa = cm * 100 / tm ))
    gw=16; (( RW > 60 )) && gw=24

    printf '%sCURSOS%s\n' "$CYAN$BOLD" "$RESET"
    printf '  Total:     %s%s%d%s\n' "$WHITE" "$BOLD" "$tc" "$RESET"
    gauge "$ac" "$tc" "$gw"
    printf '  Ativos:    %s%s%s%s %s%d%s\n' "$GREEN" "$G1" "$GRAY" "$G2$RESET" "$GREEN$BOLD" "$ac" "$RESET"
    gauge "$ic" "$tc" "$gw"
    printf '  Inativos:  %s%s%s%s %s%d%s\n' "$RED" "$G1" "$GRAY" "$G2$RESET" "$RED$BOLD" "$ic" "$RESET"
    echo
    printf '%sMATRÍCULAS%s\n' "$CYAN$BOLD" "$RESET"
    printf '  Total:      %s%s%d%s\n' "$WHITE" "$BOLD" "$tm" "$RESET"
    gauge "$cm" "$tm" "$gw"
    printf '  Concluídas: %s%s%s%s %s%d (%d%%)%s\n' "$MAGENTA" "$G1" "$GRAY" "$G2$RESET" "$MAGENTA$BOLD" "$cm" "$taxa" "$RESET"
}

conteudo_categorias() {
    local dados
    dados=$(jq -r '
        group_by((.categoria // "Sem categoria") | tostring | ascii_downcase)
        | map({k: (.[0].categoria // "Sem categoria" | tostring), v: length})
        | sort_by(-.v) | .[] | "\(.k)\t\(.v)"
    ' <<< "$CURSOS_JSON")
    desenhar_barras "$dados" "$CYAN" "$GREEN"
}

conteudo_matriculas_status() {
    local dados
    dados=$(jq -r '
        group_by((.status // "Sem status") | tostring | ascii_downcase)
        | map({k: (.[0].status // "Sem status" | tostring), v: length})
        | sort_by(-.v) | .[] | "\(.k)\t\(.v)"
    ' <<< "$MATRICULAS_JSON")
    desenhar_barras "$dados" "$MAGENTA" "$YELLOW"
}

conteudo_status_cursos() {
    local dados
    dados=$(jq -r "$JQ_DEFS"'
        ([.[] | select(ativo)] | length) as $a
        | "ATIVOS\t\($a)", "INATIVOS\t\(length - $a)"
    ' <<< "$CURSOS_JSON")
    desenhar_barras "$dados" "$WHITE" "$CYAN"
}

conteudo_top_cursos() {
    local dados
    dados=$(jq -r --argjson cursos "$CURSOS_JSON" "$JQ_DEFS"'
        ($cursos | map({key: idv, value: (.nome | txt)}) | from_entries) as $nomes
        | [ .[]
            | (.curso_id // .cursoId // .id_curso // .curso)
            | if type == "object" then (.id // ._id) else . end
            | select(. != null) | tostring ]
        | group_by(.)
        | map({k: ($nomes[.[0]] // .[0]), v: length})
        | sort_by(-.v) | .[:10][] | "\(.k)\t\(.v)"
    ' <<< "$MATRICULAS_JSON" 2>/dev/null)

    if [[ -z "$dados" ]]; then
        printf '%sAs matrículas não têm campo de curso%s\n' "$GRAY" "$RESET"
        printf '%s(curso_id, cursoId, id_curso ou curso).%s\n' "$GRAY" "$RESET"
        return
    fi
    desenhar_barras "$dados" "$CYAN" "$MAGENTA"
}

conteudo_tabela_cursos() {
    local wn=$(( RW - 30 )); (( wn < 8 )) && wn=8
    local id nome cat ativo cor l n
    n=$(jq 'length' <<< "$CURSOS_JSON")

    pad "ID" 6;        l="$REPLY "
    pad "NOME" "$wn";  l+="$REPLY "
    pad "CATEGORIA" 16; l+="$REPLY "
    pad "ATIVO" 5;     l+="$REPLY"
    printf '%s%s%s\n' "$CYAN$BOLD" "$l" "$RESET"
    repetir '-' "$RW"; printf '%s%s%s\n' "$BLUE" "$REPLY" "$RESET"

    if (( n == 0 )); then
        printf '%sNenhum curso encontrado.%s\n' "$GRAY" "$RESET"
        return
    fi

    while IFS=$'\t' read -r id nome cat ativo; do
        cor=$WHITE
        [[ $ativo == Sim ]] && cor=$GREEN
        [[ $ativo == Nao ]] && cor=$RED
        pad "$id" 6;       l="$REPLY "
        pad "$nome" "$wn"; l+="$REPLY "
        pad "$cat" 16;     l+="$REPLY "
        pad "$ativo" 5;    l+="$cor$REPLY$RESET"
        printf '%s\n' "$l"
    done < <(jq -r "$JQ_DEFS"'
        .[] | [ idv, (.nome | txt), (.categoria | txt),
                (if (.ativo != null or .status != null)
                 then (if ativo then "Sim" else "Nao" end) else "-" end) ]
        | @tsv' <<< "$CURSOS_JSON")
}

conteudo_tabela_matriculas() {
    local wa=$(( RW - 24 )); (( wa < 8 )) && wa=8
    local id aluno status l n
    n=$(jq 'length' <<< "$MATRICULAS_JSON")

    pad "ID" 8;         l="$REPLY "
    pad "ALUNO" "$wa";  l+="$REPLY "
    pad "STATUS" 14;    l+="$REPLY"
    printf '%s%s%s\n' "$CYAN$BOLD" "$l" "$RESET"
    repetir '-' "$RW"; printf '%s%s%s\n' "$BLUE" "$REPLY" "$RESET"

    if (( n == 0 )); then
        printf '%sNenhuma matrícula encontrada.%s\n' "$GRAY" "$RESET"
        return
    fi

    while IFS=$'\t' read -r id aluno status; do
        pad "$id" 8;       l="$REPLY "
        pad "$aluno" "$wa"; l+="$REPLY "
        pad "$status" 14;  l+="$REPLY"
        printf '%s\n' "$l"
    done < <(jq -r "$JQ_DEFS"'
        .[] | [ idv, ((.aluno // .nomeAluno) | txt), (.status | txt) ] | @tsv
    ' <<< "$MATRICULAS_JSON")
}

# ----------------------------------------------------------
# Exportacao CSV (atomica, com protecao contra CSV injection)
# ----------------------------------------------------------
json_para_csv() {
    local json="$1" cabecalho_padrao="$2" destino="$3"
    local tmp="${destino}.tmp.$$"

    if jq -r --arg fallback "$cabecalho_padrao" '
        def celula:
            if . == null then ""
            elif type == "object" then (.id // ._id // tojson)
            elif type == "array" then (map(tostring) | join("; "))
            elif type == "string" and test("^[=+@-]") then "\u0027" + .
            else tostring end;
        map(select(type == "object"))
        | if length > 0 then
            (reduce (.[] | keys_unsorted[]) as $k
                ([]; if any(.[]; . == $k) then . else . + [$k] end)) as $keys
            | ($keys | @csv),
              (.[] | [ . as $o | $keys[] | ($o[.] | celula) ] | @csv)
          else $fallback end
    ' <<< "$json" > "$tmp"; then
        mv -f "$tmp" "$destino"
    else
        rm -f "$tmp"
        return 1
    fi
}

conteudo_exportar() {
    if ! json_para_csv "$CURSOS_JSON" "id,nome,categoria,ativo" "$ARQUIVO_CURSOS"; then
        printf '%s[ERRO] Falha ao exportar cursos.%s\n' "$RED" "$RESET"; return
    fi
    if ! json_para_csv "$MATRICULAS_JSON" "id,aluno,status" "$ARQUIVO_MATRICULAS"; then
        printf '%s[ERRO] Falha ao exportar matrículas.%s\n' "$RED" "$RESET"; return
    fi
    printf '%s[OK] Arquivos CSV exportados!%s\n\n' "$GREEN$BOLD" "$RESET"
    pad "$ARQUIVO_CURSOS ($(jq 'length' <<< "$CURSOS_JSON") registros)" "$RW"; printf '%s\n' "$REPLY"
    pad "$ARQUIVO_MATRICULAS ($(jq 'length' <<< "$MATRICULAS_JSON") registros)" "$RW"; printf '%s\n' "$REPLY"
    printf '\n%sPasta: %s%s\n' "$GRAY" "$PWD" "$RESET"
}

conteudo_auditar() {
    local arquivo json
    local -a arqs=("$ARQUIVO_CURSOS" "$ARQUIVO_MATRICULAS")
    local -a jsons=("$CURSOS_JSON" "$MATRICULAS_JSON")
    local i linhas bytes registros mod na_api

    for i in 0 1; do
        arquivo=${arqs[i]}; json=${jsons[i]}
        if [[ ! -f "$arquivo" ]]; then
            pad "[ERRO] $arquivo não encontrado." "$RW"
            printf '%s%s%s\n\n' "$RED" "$REPLY" "$RESET"
            continue
        fi
        linhas=$(wc -l < "$arquivo" | tr -d ' ')
        bytes=$(wc -c < "$arquivo" | tr -d ' ')
        registros=$(( linhas > 0 ? linhas - 1 : 0 ))
        mod=$(date -r "$arquivo" '+%d/%m/%Y %H:%M:%S' 2>/dev/null || echo "?")

        pad "[OK] $arquivo" "$RW"; printf '%s%s%s\n' "$GREEN$BOLD" "$REPLY" "$RESET"
        printf '  Registros: %d | %d bytes\n' "$registros" "$bytes"
        printf '  Modificado: %s\n' "$mod"
        (( registros == 0 )) && printf '  %sApenas cabeçalho, sem registros.%s\n' "$YELLOW" "$RESET"
        if (( DADOS_OK )); then
            na_api=$(jq 'length' <<< "$json")
            if (( na_api == registros )); then
                printf '  %sConsistente com a API (%d).%s\n' "$GREEN" "$na_api" "$RESET"
            else
                printf '  %sDivergente: CSV %d x API %d. Exporte de novo.%s\n' \
                    "$YELLOW" "$registros" "$na_api" "$RESET"
            fi
        fi
        echo
    done
    (( DADOS_OK )) || printf '%sSem dados da API: comparação indisponível.%s\n' "$GRAY" "$RESET"
}

# ==========================================================
# PAINEL (esquerda: menu | direita: conteudo)
# ==========================================================

montar_direita() {
    local n=${#CONTEUDO[@]} max i
    CH=$(( H - 3 )); (( CH < 1 )) && CH=1
    max=$(( n - CH )); (( max < 0 )) && max=0
    (( OFFSET > max )) && OFFSET=$max
    (( OFFSET < 0 ))   && OFFSET=0

    DISPLAY=()
    pad "$TITULO" "$RW"
    DISPLAY+=("${YELLOW}${BOLD}${REPLY}${RESET}")
    repetir '─' "$RW"
    DISPLAY+=("${BLUE}${REPLY}${RESET}")

    for (( i = OFFSET; i < OFFSET + CH && i < n; i++ )); do
        DISPLAY+=("${CONTEUDO[i]}")
    done
    while (( ${#DISPLAY[@]} < H - 1 )); do DISPLAY+=(""); done

    if (( n > CH )); then
        local fim=$(( OFFSET + CH )); (( fim > n )) && fim=$n
        pad "linhas $(( OFFSET + 1 ))-${fim} de ${n}  [n/p ou roda do mouse]" "$RW"
        DISPLAY+=("${GRAY}${REPLY}${RESET}")
    else
        DISPLAY+=("")
    fi
}

linha_esquerda() {
    local i=$1 k lab cor
    if (( i == 0 )); then
        pad " MENU" "$LW"; REPLY="${YELLOW}${BOLD}${REPLY}${RESET}"
    elif (( i == 1 )); then
        repetir '─' "$LW"; REPLY="${BLUE}${REPLY}${RESET}"
    elif (( i - 2 < ${#KEYS[@]} )); then
        k=$(( i - 2 ))
        pad "${LABELS[k]}" $(( LW - 6 )); lab=$REPLY
        case ${KEYS[k]} in
            r) cor=$CYAN ;;
            q) cor=$RED ;;
            *) cor=$GREEN ;;
        esac
        if [[ ${KEYS[k]} == "$ATUAL" ]]; then
            REPLY="${REV}${BOLD} [${KEYS[k]}] ${lab}${RESET}"
        else
            REPLY=" ${cor}[${KEYS[k]}]${RESET} ${lab}"
        fi
    else
        pad "" "$LW"
    fi
}

desenhar() {
    if (( RESIZE )); then
        medir
        printf '\033[2J'
        RESIZE=0
        montar_direita
    fi

    local -a out=()
    local i l r txt

    repetir '═' "$COLS"; local borda="${CYAN}${BOLD}${REPLY}${RESET}${EOL}"
    out+=("$borda")

    txt="BINARIO CURSOS"
    printf -v l '%*s%s' $(( (COLS - ${#txt}) / 2 )) '' "$txt"
    out+=("${CYAN}${BOLD}${l}${RESET}${EOL}")

    if [[ -n "$MSG_AVISO" ]]; then
        pad " $MSG_AVISO" "$COLS"; out+=("${YELLOW}${REPLY}${RESET}${EOL}")
    elif (( DADOS_OK )); then
        pad " API: $API_URL • atualizado às $ULTIMA_ATUALIZACAO" "$COLS"
        out+=("${GRAY}${REPLY}${RESET}${EOL}")
    elif [[ -n "$MSG_ERRO" ]]; then
        pad " API offline: $API_URL" "$COLS"; out+=("${RED}${REPLY}${RESET}${EOL}")
    else
        out+=("${EOL}")
    fi
    out+=("$borda")

    for (( i = 0; i < H; i++ )); do
        linha_esquerda "$i"; l=$REPLY
        r=${DISPLAY[i]:-}
        out+=("${l}${BLUE}│${RESET} ${r}${RESET}${EOL}")
    done

    out+=("$borda")
    pad " [1-9] abrir  [↑↓] navegar  [n/p] rolar  [r] atualizar  [q] sair  • clique também funciona" "$COLS"
    out+=("${GRAY}${REPLY}${RESET}${EOL}")

    local IFS=$'\n'
    printf '\033[H%s' "${out[*]}"
}

# ==========================================================
# ACOES
# ==========================================================

atualizar_conteudo() {
    local forcar="${1:-0}" agora ok=1
    printf -v agora '%(%s)T' -1

    if (( forcar || ! DADOS_OK || agora - DADOS_TS >= CACHE_TTL )); then
        CONTEUDO=("${GRAY}Consultando API...${RESET}")
        montar_direita; desenhar
    fi

    carregar_dados "$forcar" || ok=0

    if (( ! ok )) && [[ $ATUAL != 9 ]]; then
        mapfile -t CONTEUDO < <(conteudo_erro)
    else
        mapfile -t CONTEUDO < <("$FUNC")
    fi
    montar_direita
    NEED=1
}

abrir() {
    case $1 in
        1) TITULO="INDICADORES GERAIS";         FUNC=conteudo_indicadores ;;
        2) TITULO="CURSOS POR CATEGORIA";       FUNC=conteudo_categorias ;;
        3) TITULO="MATRÍCULAS POR STATUS";      FUNC=conteudo_matriculas_status ;;
        4) TITULO="STATUS DOS CURSOS";          FUNC=conteudo_status_cursos ;;
        5) TITULO="TOP 10 CURSOS POR MATRÍCULAS" FUNC=conteudo_top_cursos ;;
        6) TITULO="TABELA DE CURSOS";           FUNC=conteudo_tabela_cursos ;;
        7) TITULO="TABELA DE MATRÍCULAS";       FUNC=conteudo_tabela_matriculas ;;
        8) TITULO="EXPORTAÇÃO DOS DATASETS";    FUNC=conteudo_exportar ;;
        9) TITULO="AUDITORIA DOS ARQUIVOS CSV"; FUNC=conteudo_auditar ;;
        *) return ;;
    esac
    ATUAL=$1
    OFFSET=0
    atualizar_conteudo 0
}

navegar() {   # navegar +1 | -1
    local idx=$(( ATUAL - 1 + $1 ))
    (( idx < 0 )) && idx=8
    (( idx > 8 )) && idx=0
    abrir $(( idx + 1 ))
}

rolar() {
    OFFSET=$(( OFFSET + $1 ))
    montar_direita
    NEED=1
}

ler_tecla() {   # preenche KEY; retorna 1 em timeout
    KEY=""
    local k="" k2="" k3="" c="" seq="" b="" x="" y="" st
    IFS= read -rsn1 -t 0.5 k; st=$?
    (( st > 128 )) && return 1
    if (( st != 0 )); then KEY=EOF; return 0; fi

    if [[ $k == $'\033' ]]; then
        if IFS= read -rsn1 -t 0.05 k2 && [[ $k2 == '[' ]]; then
            IFS= read -rsn1 -t 0.05 k3
            case $k3 in
                A) KEY=UP ;;
                B) KEY=DOWN ;;
                5) IFS= read -rsn1 -t 0.05 _; KEY=PGUP ;;
                6) IFS= read -rsn1 -t 0.05 _; KEY=PGDN ;;
                '<')
                    while IFS= read -rsn1 -t 0.05 c; do
                        [[ $c == M || $c == m ]] && break
                        seq+=$c
                    done
                    IFS=';' read -r b x y <<< "$seq"
                    if [[ $c == M ]]; then
                        case $b in
                            0)  KEY="CLICK:$x:$y" ;;
                            64) KEY=WUP ;;
                            65) KEY=WDOWN ;;
                        esac
                    fi ;;
            esac
        else
            KEY=ESC
        fi
    else
        KEY=$k
    fi
    return 0
}

tratar_tecla() {
    local cx cy idx
    case $KEY in
        [1-9])        [[ $KEY != "$ATUAL" ]] && abrir "$KEY" ;;
        r|R)          atualizar_conteudo 1 ;;
        q|Q|EOF)      SAIR=1 ;;
        UP|k)         navegar -1 ;;
        DOWN|j)       navegar +1 ;;
        n|N|PGDN)     rolar "$CH" ;;
        p|P|PGUP)     rolar "-$CH" ;;
        WDOWN)        rolar 3 ;;
        WUP)          rolar -3 ;;
        CLICK:*)
            IFS=: read -r _ cx cy <<< "$KEY"
            if [[ "$cx" =~ ^[0-9]+$ && "$cy" =~ ^[0-9]+$ ]] && (( cx <= LW )); then
                idx=$(( cy - 5 - 2 ))     # corpo comeca na linha 5; itens a partir do indice 2
                if (( idx >= 0 && idx < ${#KEYS[@]} )); then
                    KEY=${KEYS[idx]}
                    tratar_tecla
                fi
            fi ;;
    esac
}

menu_principal() {
    printf '\033[?1049h\033[?25l\033[?1000h\033[?1006h'
    TELA_ATIVA=1
    medir
    printf '\033[2J'
    RESIZE=0

    TITULO="INDICADORES GERAIS"
    CONTEUDO=("${GRAY}Carregando...${RESET}")
    montar_direita
    abrir 1

    while (( ! SAIR )); do
        if (( RESIZE || NEED )); then
            desenhar
            NEED=0
        fi
        ler_tecla || continue
        tratar_tecla
    done
}

# ==========================================================
# CLI
# ==========================================================

uso() {
    cat <<EOF
Uso: ${0##*/} [opcoes]

  -a, --api URL      URL da API (padrao: $API_URL)
  -n, --no-color     desativa cores
      --exportar     exporta os CSV e sai (sem menu)
      --indicadores  mostra os indicadores e sai (sem menu)
  -h, --ajuda        mostra esta ajuda

Variaveis: API_URL, CACHE_TTL, ARQUIVO_CURSOS, ARQUIVO_MATRICULAS, NO_COLOR
EOF
}

modo_texto() {   # executa uma funcao de conteudo sem interface
    local f=$1
    RW=$(tput cols 2>/dev/null || echo 80)
    carregar_dados 1 || { printf '[ERRO] %s\n' "$MSG_ERRO" >&2; exit 1; }
    "$f"
}

main() {
    local modo="menu"
    while (( $# > 0 )); do
        case "$1" in
            -a|--api)          API_URL="${2:?informe a URL}"; shift ;;
            -n|--no-color)     NO_COLOR=1 ;;
            --exportar)        modo="exportar" ;;
            --indicadores)     modo="indicadores" ;;
            -h|--ajuda|--help) uso; exit 0 ;;
            *) echo "Opcao desconhecida: $1" >&2; uso >&2; exit 2 ;;
        esac
        shift
    done

    verificar_dependencias
    iniciar_cores

    case "$modo" in
        exportar)    modo_texto conteudo_exportar;   exit $? ;;
        indicadores) modo_texto conteudo_indicadores; exit $? ;;
    esac

    if [[ ! -t 0 || ! -t 1 ]]; then
        modo_texto conteudo_indicadores
        exit $?
    fi
    menu_principal
    limpeza
    printf '%s%sDashboard encerrado. Até mais!%s\n' "$GREEN" "$BOLD" "$RESET"
}

main "$@"
