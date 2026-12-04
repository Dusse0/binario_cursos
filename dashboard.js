const readline = require('readline');
const fs = require('fs');

const API = 'http://localhost:1129';

// [TRANSF] Configuração das cores do terminal
const C = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    cyan: '\x1b[36m',
    blue: '\x1b[34m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    magenta: '\x1b[35m',
    gray: '\x1b[90m',
    orange: '\x1b[38;5;208m',
    white: '\x1b[97m'
};

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

let cursos = [];
let matriculas = [];
let latencia = 0;

// [TRANSF] Aplica cores aos textos
function cor(texto, corTexto) {
    return `${corTexto}${texto}${C.reset}`;
}

// [TRANSF] Limita o tamanho dos textos
function limitar(texto, tamanho) {
    texto = String(texto ?? '-');
    return texto.length > tamanho
        ? texto.substring(0, tamanho - 3) + '...'
        : texto;
}

// [FLUXO] Consulta os dados da API
async function consultar(endpoint) {
    const inicio = performance.now();

    const resposta = await fetch(`${API}${endpoint}`);

    if (!resposta.ok) {
        throw new Error(`HTTP ${resposta.status}`);
    }

    const dados = await resposta.json();

    return {
        dados,
        tempo: performance.now() - inicio
    };
}

// [FLUXO] Extrai cursos e matrículas
async function carregarDados() {
    console.log(cor('[FLUXO] Consultando API...', C.cyan));

    try {
        const resultado = await Promise.all([
            consultar('/cursos'),
            consultar('/matriculas')
        ]);

        cursos = resultado[0].dados;
        matriculas = resultado[1].dados;

        if (!Array.isArray(cursos) || !Array.isArray(matriculas)) {
            throw new Error('Formato de dados inválido.');
        }

        latencia = Math.max(
            resultado[0].tempo,
            resultado[1].tempo
        );

        return true;

    } catch (erro) {
        console.log(cor(`[ERRO] ${erro.message}`, C.red));
        return false;
    }
}

// [TRANSF] Conta cursos por categoria
function contarCategorias() {
    const resultado = {};

    cursos.forEach(curso => {
        const categoria = curso.categoria || 'Sem categoria';

        resultado[categoria] = (resultado[categoria] || 0) + 1;
    });

    return resultado;
}

// [TRANSF] Conta matrículas por status
function contarStatus() {
    const resultado = {};

    matriculas.forEach(matricula => {
        const status = matricula.status || 'SEM STATUS';

        resultado[status] = (resultado[status] || 0) + 1;
    });

    return resultado;
}

// [TRANSF] Cria gráfico horizontal colorido
function grafico(dados, corBarra) {
    const itens = Object.entries(dados)
        .sort((a, b) => b[1] - a[1]);

    if (!itens.length) {
        return '  Nenhum dado disponível.';
    }

    const maior = Math.max(...itens.map(item => item[1]), 1);

    return itens.map(([nome, total]) => {
        const tamanho = Math.max(1, Math.round(total / maior * 35));
        const barra = '█'.repeat(tamanho);
        const percentual = Math.round(total / Object.values(dados)
            .reduce((a, b) => a + b, 0) * 100);

        return (
            `${limitar(nome, 20).padEnd(20)} ` +
            `${cor(barra, corBarra)} ` +
            `${String(total).padStart(3)} (${percentual}%)`
        );
    }).join('\n');
}

// [TRANSF] Monta tabela de cursos
function tabelaCursos() {
    const linhas = cursos.slice(0, 8).map(curso => {
        const status = curso.status || 'N/D';
        const corStatus = status === 'Ativo' ? C.green : C.red;

        return (
            `${limitar(curso.nome, 23).padEnd(24)} ` +
            `${limitar(curso.categoria, 17).padEnd(18)} ` +
            `${String(curso.cargaHoraria ?? '-').padEnd(8)} ` +
            `${cor(status, corStatus)}`
        );
    });

    return linhas.length ? linhas.join('\n') : 'Nenhum curso cadastrado.';
}

// [TRANSF] Monta tabela de matrículas
function tabelaMatriculas() {
    const cores = {
        ATIVA: C.green,
        TRANCADA: C.yellow,
        CANCELADA: C.red,
        SUSPENSA: C.magenta,
        CONCLUIDA: C.cyan
    };

    const linhas = matriculas.slice(0, 8).map(matricula => {
        const status = matricula.status || 'N/D';

        return (
            `${limitar(matricula.nomeAluno, 24).padEnd(25)} ` +
            `${limitar(matricula.emailAluno, 27).padEnd(28)} ` +
            `${cor(status, cores[status] || C.white)}`
        );
    });

    return linhas.length ? linhas.join('\n') : 'Nenhuma matrícula cadastrada.';
}

// [TRANSF] Gera indicadores gerais
function indicadores() {
    const ativos = cursos.filter(c => c.status === 'Ativo').length;
    const inativos = cursos.filter(c => c.status === 'Inativo').length;

    const concluidas = matriculas.filter(
        m => m.status === 'CONCLUIDA'
    ).length;

    console.log(
        cor('┌─────────────────┬─────────────────┬─────────────────┬─────────────────┐', C.gray)
    );

    console.log(
        ` ${cor('TOTAL CURSOS', C.gray).padEnd(28)} ` +
        `${cor('CURSOS ATIVOS', C.gray).padEnd(28)} ` +
        `${cor('MATRÍCULAS', C.gray).padEnd(28)} ` +
        `${cor('CONCLUÍDAS', C.gray)}`
    );

    console.log(
        ` ${cor(String(cursos.length), C.cyan + C.bold).padEnd(28)} ` +
        `${cor(String(ativos), C.green + C.bold).padEnd(28)} ` +
        `${cor(String(matriculas.length), C.yellow + C.bold).padEnd(28)} ` +
        `${cor(String(concluidas), C.magenta + C.bold)}`
    );

    console.log(
        cor('└─────────────────┴─────────────────┴─────────────────┴─────────────────┘', C.gray)
    );

    console.log(
        `${cor('Cursos inativos:', C.gray)} ${cor(inativos, C.red)}`
    );
}

// [TRANSF] Desenha o dashboard completo
function mostrarDashboard() {
    console.clear();

    console.log(
        cor('◆ BINÁRIO TECH', C.orange + C.bold) +
        '                         ' +
        cor('BINÁRIO CURSOS • DATA INTELLIGENCE DASHBOARD', C.white + C.bold)
    );

    console.log(cor('═'.repeat(100), C.gray));

    indicadores();

    console.log('\n' + cor('DISTRIBUIÇÃO POR CATEGORIA', C.orange + C.bold));
    console.log(grafico(contarCategorias(), C.cyan));

    console.log('\n' + cor('DISTRIBUIÇÃO POR STATUS DE MATRÍCULA', C.orange + C.bold));
    console.log(grafico(contarStatus(), C.green));

    console.log('\n' + cor('CURSOS CADASTRADOS', C.orange + C.bold));
    console.log(cor(
        'NOME'.padEnd(24) + ' CATEGORIA'.padEnd(18) +
        ' CARGA'.padEnd(9) + ' STATUS',
        C.gray
    ));
    console.log(tabelaCursos());

    console.log('\n' + cor('MATRÍCULAS RECENTES', C.orange + C.bold));
    console.log(cor(
        'ALUNO'.padEnd(25) + ' E-MAIL'.padEnd(28) + ' STATUS',
        C.gray
    ));
    console.log(tabelaMatriculas());

    console.log('\n' + cor('═'.repeat(100), C.gray));

    console.log(
        `${cor('● API ONLINE', C.green + C.bold)}  ` +
        `${cor('HTTP 200', C.green)}  ` +
        `${cor(`Latência: ${latencia.toFixed(2)} ms`, C.cyan)}  ` +
        `${cor(new Date().toLocaleString('pt-BR'), C.gray)}`
    );

    console.log('\n' + cor('[R] Atualizar   [E] Exportar CSV   [Q] Sair', C.yellow + C.bold));
}

// [TRANSF] Prepara os dados para exportação CSV
function valorCSV(valor) {
    return `"${String(valor ?? '').replace(/"/g, '""')}"`;
}

// [FLUXO] Exporta os datasets
function exportarCSV() {
    try {
        const csvCursos = [
            'ID,NOME,CATEGORIA,CARGA_HORARIA,INSTRUTOR,STATUS',
            ...cursos.map(c => [
                c._id,
                c.nome,
                c.categoria,
                c.cargaHoraria,
                c.instrutor,
                c.status
            ].map(valorCSV).join(','))
        ].join('\n');

        const csvMatriculas = [
            'ID,ALUNO,EMAIL,CURSO_ID,DATA_MATRICULA,STATUS',
            ...matriculas.map(m => {
                const curso = typeof m.curso === 'object'
                    ? m.curso?._id
                    : m.curso;

                return [
                    m._id,
                    m.nomeAluno,
                    m.emailAluno,
                    curso,
                    m.dataMatricula,
                    m.status
                ].map(valorCSV).join(',');
            })
        ].join('\n');

        fs.writeFileSync('dataset_dashboard_cursos.csv', '\uFEFF' + csvCursos);
        fs.writeFileSync('dataset_dashboard_matriculas.csv', '\uFEFF' + csvMatriculas);

        console.log(cor('\n[SUCESSO] Arquivos CSV exportados!', C.green));

    } catch (erro) {
        console.log(cor(`[ERRO] ${erro.message}`, C.red));
    }
}

// [FLUXO] Inicia o menu interativo
async function iniciar() {
    while (true) {
        const online = await carregarDados();

        if (online) {
            mostrarDashboard();
        } else {
            console.clear();
            console.log(cor('BINÁRIO CURSOS • DASHBOARD', C.orange + C.bold));
            console.log(cor('\n[ERRO] Não foi possível conectar à API.', C.red));
            console.log('Verifique se o MongoDB e o servidor estão ligados.');
            console.log('\nEndereço: ' + API);
        }

        const opcao = await new Promise(resolve => {
            rl.question('\nEscolha uma opção: ', resolve);
        });

        switch (opcao.trim().toLowerCase()) {
            case 'r':
                break;

            case 'e':
                if (online) {
                    exportarCSV();
                } else {
                    console.log(cor('[ERRO] API indisponível. Exportação cancelada.', C.red));
                }

                await new Promise(resolve => setTimeout(resolve, 1500));
                break;

            case 'q':
                console.log(cor('\nDashboard encerrado. Até mais!', C.green));
                rl.close();
                return;

            default:
                console.log(cor('\n[ERRO] Opção inválida.', C.red));
                await new Promise(resolve => setTimeout(resolve, 1000));
        }
    }
}

iniciar();

