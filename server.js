require('dotenv').config();

const express = require('express');
const cors = require('cors');
const conectarBanco = require('./src/config/database');

const Curso = require('./src/models/Curso');
const Matricula = require('./src/models/Matricula');


const cursoRoutes = require('./src/routes/cursoRoutes');
const matriculasRoutes = require('./src/routes/matriculaRoutes');

const app = express();
const PORT = process.env.PORT || 1129;

// [FLUXO] Middlewares de entrada de dados
app.use(cors());
app.use(express.json());

// [FLUXO] Rotas da API
app.use('/cursos', cursoRoutes);
app.use('/matriculas', matriculasRoutes);


// [FLUXO] Endpoint de indicadores gerais do sistema
app.get('/api/v1/dashboard', async (req, res) => {
    try {
        // [TRANSF] Consulta os indicadores no MongoDB
        const [
            totalCursos,
            cursosAtivos,
            cursosInativos,
            totalMatriculas,
            matriculasPorStatus
        ] = await Promise.all([
            Curso.countDocuments(),
            Curso.countDocuments({ status: 'Ativo' }),
            Curso.countDocuments({ status: 'Inativo' }),
            Matricula.countDocuments(),
            Matricula.aggregate([
                {
                    $group: {
                        _id: '$status',
                        quantidade: { $sum: 1 }
                    }
                }
            ])
        ]);

        // [TRANSF] Organiza as matrículas por status
        const statusMatriculas = {
            ATIVA: 0,
            TRANCADA: 0,
            CANCELADA: 0,
            SUSPENSA: 0,
            CONCLUIDA: 0
        };

        matriculasPorStatus.forEach(item => {
            statusMatriculas[item._id] = item.quantidade;
        });

        // [FLUXO] Retorna os indicadores em JSON
        return res.status(200).json({
            sucesso: true,
            dashboard: {
                cursos: {
                    total: totalCursos,
                    ativos: cursosAtivos,
                    inativos: cursosInativos
                },
                matriculas: {
                    total: totalMatriculas,
                    porStatus: statusMatriculas
                }
            }
        });

    } catch (error) {
        // [ERRO] Trata falhas na consulta
        console.error('[ERRO] Falha ao carregar dashboard:', error);

        return res.status(500).json({
            sucesso: false,
            mensagem: 'Erro ao carregar os indicadores do dashboard.'
        });
    }
});

// Inicialização do servidor
conectarBanco().then(() => {
    app.listen(PORT, () => {
        console.log(`[Binario Cursos] Servidor rodando na porta ${PORT}`);
    });

// [FLUXO] Conecta ao banco e inicia o servidor
conectarBanco()
	.then(() => {
		app.listen(PORT, () => {
            		console.log(`[Binario Cursos] Servidor rodando na porta ${PORT}`);
        });
    })
	.catch((erro) => {
	// [ERRO] Falha ao conectar ou iniciar a aplicação
		console.error('[ERRO] Falha ao conectar ao banco:', erro.message);
		process.exit(1);

});
