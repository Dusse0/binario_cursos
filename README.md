# BINÁRIO CURSOS

Sistema de gerenciamento de cursos e matrículas, desenvolvido como projeto final da disciplina de Programação Back-End 1 (PBE1).

## 1. Apresentação

A **Binário Cursos** é uma aplicação desenvolvida para realizar o gerenciamento de cursos e matrículas de alunos.

O projeto utiliza Node.js, Express e MongoDB na construção de uma API RESTful, além de um Dashboard Web para visualização de indicadores e informações do sistema.

## 2. Tecnologias utilizadas

- Node.js
- Express
- JavaScript
- MongoDB
- Mongoose
- Docker
- HTML5
- CSS3
- Chart.js
- Bash
- cURL
- jq

## 3. Funcionalidades

### 3.1 Cursos

- Cadastrar cursos.
- Listar cursos.
- Filtrar cursos por nome, categoria e status.
- Atualizar cursos.
- Excluir cursos.
- Consultar a quantidade de cursos ativos e inativos.

### 3.2 Matrículas

- Cadastrar matrículas.
- Listar matrículas.
- Atualizar matrículas.
- Excluir matrículas.
- Vincular matrículas aos cursos cadastrados.
- Consultar matrículas por status.

### 3.3 Dashboard Web

- Exibir indicadores gerais do sistema.
- Apresentar a quantidade total de cursos.
- Exibir cursos ativos e inativos.
- Apresentar o total de matrículas.
- Exibir a distribuição de matrículas por status.
- Visualizar gráficos de cursos e matrículas.
- Consultar ranking de cursos por quantidade de matrículas.
- Atualizar os indicadores automaticamente a cada 30 segundos.
- Permitir atualização manual dos dados.

## 4. Estrutura do projeto

    binario_cursos/
    ├── public/
    │   └── dashboard/
    │       ├── css/
    │       │   └── style.css
    │       ├── js/
    │       │   ├── api.js
    │       │   ├── charts.js
    │       │   └── dashboard.js
    │       └── index.html
    ├── src/
    │   ├── config/
    │   │   └── database.js
    │   ├── controllers/
    │   │   ├── cursoController.js
    │   │   └── matriculaController.js
    │   ├── models/
    │   │   ├── Curso.js
    │   │   └── Matricula.js
    │   └── routes/
    │       ├── cursoRoutes.js
    │       └── matriculaRoutes.js
    ├── .env
    ├── .gitignore
    ├── package.json
    ├── package-lock.json
    ├── server.js
    ├── teste_cursos.sh
    └── README.md

## 5. Instalação e configuração

### 5.1 Clonar o repositório

    git clone https://github.com/Dusse0/binario_cursos.git

### 5.2 Acessar a pasta do projeto

    cd binario_cursos

### 5.3 Instalar as dependências

    npm install

### 5.4 Instalar o jq

    sudo apt update
    sudo apt install jq

### 5.5 Configurar as variáveis de ambiente

Criar o arquivo `.env`:

    nano .env

Adicionar:

    PORT=1129
    MONGO_URI=mongodb://127.0.0.1:27017/binario_cursos_nosql

## 6. Configuração do MongoDB

O projeto utiliza MongoDB como banco de dados, podendo ser executado em um container Docker.

### 6.1 Criar o container

    docker run -d \
      --name mongodb-binario \
      -p 27017:27017 \
      -v mongodb_binario_data:/data/db \
      mongo:7

### 6.2 Iniciar o container existente

    docker start mongodb-binario

### 6.3 Verificar o container

    docker ps

## 7. Inicialização do sistema

### 7.1 Iniciar o servidor

    npm start

Ou utilizar o modo de desenvolvimento:

    npm run dev

Após a inicialização, a API estará disponível em:

    http://localhost:1129

### 7.2 Acessar o Dashboard

O Dashboard Web está disponível na rota:

    http://localhost:1129/dashboard/

### 7.3 Acesso pela rede local

Quando o servidor estiver executando na máquina física do SENAI, outros computadores autorizados na mesma rede poderão acessar o Dashboard pelo IP do servidor:

    http://10.85.198.243:1129/dashboard/

O acesso depende de conectividade com a rede e da liberação da porta `1129` pelo firewall e pela infraestrutura de rede.

## 8. Rotas da API

### 8.1 Cursos

| Método | Rota | Descrição |
|---|---|---|
| POST | `/cursos` | Cadastrar curso |
| GET | `/cursos` | Listar cursos |
| PATCH | `/cursos/:id` | Atualizar curso |
| DELETE | `/cursos/:id` | Excluir curso |

**Parâmetros de consulta disponíveis:**

- `nome`: filtra pelo nome do curso.
- `categoria`: filtra pela categoria.
- `status`: filtra pelo status.

Exemplo:

    http://localhost:1129/cursos?categoria=Banco%20de%20Dados

### 8.2 Matrículas

| Método | Rota | Descrição |
|---|---|---|
| POST | `/matriculas` | Cadastrar matrícula |
| GET | `/matriculas` | Listar matrículas |
| PATCH | `/matriculas/:id` | Atualizar matrícula |
| DELETE | `/matriculas/:id` | Excluir matrícula |

### 8.3 Dashboard

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/v1/dashboard` | Consultar indicadores gerais do sistema |

Exemplo:

    curl http://localhost:1129/api/v1/dashboard | jq

A resposta apresenta informações organizadas em dois grupos:

- **Cursos:** total, ativos e inativos.
- **Matrículas:** total e quantidade por status.

Os status de matrícula utilizados são:

- `ATIVA`
- `TRANCADA`
- `CANCELADA`
- `SUSPENSA`
- `CONCLUIDA`

## 9. Comandos para testar a API

### 9.1 Cadastrar cursos

Curso do Felipe:

    curl -X POST http://localhost:1129/cursos \
    -H "Content-Type: application/json" \
    -d '{"nome":"Desenvolvimento Back-End","descricao":"Introdução ao desenvolvimento de APIs","cargaHoraria":40,"categoria":"Programação","instrutor":"Felipe","status":"Ativo"}' | jq

Curso do Myguel:

    curl -X POST http://localhost:1129/cursos \
    -H "Content-Type: application/json" \
    -d '{"nome":"Banco de Dados com MongoDB","descricao":"Introdução aos bancos NoSQL","cargaHoraria":30,"categoria":"Banco de Dados","instrutor":"Myguel","status":"Ativo"}' | jq

### 9.2 Consultar cursos

Listar todos:

    curl http://localhost:1129/cursos | jq

Filtrar por nome:

    curl "http://localhost:1129/cursos?nome=MongoDB" | jq

Filtrar por categoria:

    curl "http://localhost:1129/cursos?categoria=Programação" | jq

Filtrar por status:

    curl "http://localhost:1129/cursos?status=Ativo" | jq

### 9.3 Atualizar e excluir cursos

Atualizar:

    curl -X PATCH http://localhost:1129/cursos/ID_DO_CURSO \
    -H "Content-Type: application/json" \
    -d '{"status":"Inativo"}' | jq

Excluir:

    curl -X DELETE http://localhost:1129/cursos/ID_DO_CURSO | jq

### 9.4 Cadastrar matrículas

Matrícula do Felipe:

    curl -X POST http://localhost:1129/matriculas \
    -H "Content-Type: application/json" \
    -d '{"nomeAluno":"Felipe Rosa","emailAluno":"felipe@email.com","curso":"ID_DO_CURSO","dataMatricula":"2026-12-10","status":"ATIVA"}' | jq

Matrícula do Myguel:

    curl -X POST http://localhost:1129/matriculas \
    -H "Content-Type: application/json" \
    -d '{"nomeAluno":"Myguel Dusse","emailAluno":"myguel@email.com","curso":"ID_DO_CURSO","dataMatricula":"2026-12-10","status":"ATIVA"}' | jq

**Importante:** substitua `ID_DO_CURSO` pelo identificador real de um curso já cadastrado.

### 9.5 Consultar matrículas

Listar todas:

    curl http://localhost:1129/matriculas | jq

### 9.6 Atualizar e excluir matrículas

Atualizar matrícula:

    curl -X PATCH http://localhost:1129/matriculas/ID_DA_MATRICULA \
    -H "Content-Type: application/json" \
    -d '{"status":"CONCLUIDA"}' | jq

Excluir matrícula:

    curl -X DELETE http://localhost:1129/matriculas/ID_DA_MATRICULA | jq

**Observação:** substitua `ID_DA_MATRICULA` pelo identificador real retornado pela API.

### 9.7 Testes de erro

Cadastro de curso sem dados (esperado: HTTP 400):

    curl -i -X POST http://localhost:1129/cursos \
    -H "Content-Type: application/json" \
    -d '{}'

Atualização de curso inexistente (esperado: HTTP 404):

    curl -i -X PATCH http://localhost:1129/cursos/000000000000000000000000 \
    -H "Content-Type: application/json" \
    -d '{"status":"Inativo"}'

## 10. Testes automatizados

O projeto possui um script Bash chamado `teste_cursos.sh`, que automatiza requisições utilizando cURL e jq.

Executar os testes:

    bash teste_cursos.sh

Gerar arquivo de log:

    bash teste_cursos.sh > resultado_execucao.log 2>&1

Visualizar o resultado:

    cat resultado_execucao.log

## 11. Códigos de resposta HTTP

| Código | Descrição |
|---|---|
| 200 | Requisição realizada com sucesso |
| 201 | Registro criado com sucesso |
| 400 | Dados inválidos ou erro na requisição |
| 404 | Registro não encontrado |
| 500 | Erro interno do servidor |

## 12. Banco de dados

O sistema utiliza MongoDB como banco de dados NoSQL e Mongoose para realizar a modelagem e a comunicação com o banco.

São utilizadas duas coleções principais:

- **Cursos:** armazena as informações dos cursos cadastrados.
- **Matrículas:** armazena os dados dos alunos matriculados e a referência ao curso correspondente.

## 13. Autores

**Felipe Rosa da Silva**

**Myguel Dusse Luz Leal**

- **Orientador:** Irineu Moura Caldeira
- **Instituição:** Binário Tech
- **Disciplina:** Programação Back-End 1 (PBE1)
- **Projeto:** Projeto Final
