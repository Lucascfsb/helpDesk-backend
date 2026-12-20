# HelpDesk Backend

API REST para gerenciamento de atendimentos de suporte técnico. A aplicação
centraliza usuários, técnicos, clientes, serviços e tickets em uma API Node.js
com autenticação JWT e autorização por perfil.

> **Deploy:** a URL pública ainda não foi informada. Após publicar o serviço no
> Render, substitua este aviso pelo endereço `https://<nome-do-servico>.onrender.com`.
> [Acessar o painel do Render](https://dashboard.render.com/).

## Funcionalidades

- Autenticação de usuários por JWT.
- Controle de acesso por perfil (`ADMIN`, `TECHNICIAN` e `CUSTOMER`).
- Cadastro e gerenciamento de clientes, administradores e técnicos.
- Gerenciamento de disponibilidade e avatar dos técnicos.
- Catálogo de serviços com desativação lógica.
- Criação, consulta e atualização de tickets, incluindo serviços e status.
- Upload e acesso público a arquivos pela rota `/files`.
- Validação de variáveis obrigatórias na inicialização.

## Tecnologias

- Node.js 20+
- TypeScript e Express 5
- PostgreSQL e Prisma ORM
- JWT (`jsonwebtoken`) e Zod
- Multer para upload de arquivos
- Jest e Supertest para testes

## Pré-requisitos

- Node.js 20 ou superior e npm
- PostgreSQL 14 ou superior
- Git

O `docker-compose.yml` também pode iniciar o PostgreSQL localmente.

## Configuração local

Clone o repositório, instale as dependências e crie seu arquivo de ambiente:

```bash
git clone https://github.com/Lucascfsb/helpDesk-backend.git
cd helpDesk-backend
```

Crie `.env` na raiz do projeto:

```env
PORT=3333
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/helpdesk-api?schema=public"
JWT_SECRET="troque-por-uma-chave-segura"
FRONTEND_URL="http://localhost:5173"
```

Instale as dependências depois de criar `.env`. O `postinstall` executa
`prisma generate`, que carrega a configuração do Prisma e precisa de
`DATABASE_URL`:

```bash
npm ci
```

Se estiver usando o PostgreSQL do Compose, inicie somente o banco:

```bash
docker compose up -d postgres
```

O banco criado pelo Compose chama-se `helpdesk-api`, com usuário `postgres` e
senha local `postgres`. A URL acima funciona quando a API é executada no host.
Dentro de outro container da mesma rede Compose, o host do banco é `postgres`,
não `localhost`.

### Variáveis de ambiente

| Variável | Obrigatória | Padrão / formato | Descrição |
| --- | --- | --- | --- |
| `PORT` | Não | `3000` | Porta HTTP. Use `3333` localmente se quiser seguir os exemplos deste README. O Render define essa variável automaticamente. |
| `DATABASE_URL` | Sim | URL PostgreSQL | String de conexão do banco. Exemplo local: `postgresql://postgres:postgres@localhost:5432/helpdesk-api?schema=public`. |
| `JWT_SECRET` | Sim | Texto não vazio | Segredo usado para assinar tokens JWT. Use um valor forte e privado fora do ambiente local. |
| `FRONTEND_URL` | Não | `http://localhost:5173` já é permitido | Origem do front-end autorizada pelo CORS. Para múltiplas origens, separe-as por vírgula e não inclua caminhos. Exemplo: `https://app.example.com,https://admin.example.com`. |

Não publique valores reais de `.env`, senhas ou strings de conexão. Em produção,
configure os segredos nas variáveis do provedor de hospedagem, nunca no README
ou no repositório.

### Banco de dados e execução

Gere o cliente Prisma e aplique as migrações no banco local:

```bash
npx prisma generate
npx prisma migrate dev
```

Inicie a API em modo de desenvolvimento:

```bash
npm run dev
```

Com `PORT=3333`, a API estará em `http://localhost:3333`. Sem `PORT` definido,
a aplicação usa a porta `3000`.

## Scripts

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Executa a API em modo watch e carrega `.env`. |
| `npm run build` | Compila `src/server.ts` para a pasta `build/`. |
| `npm start` | Inicia a versão compilada em `build/server.js`. |
| `npm test` | Executa os testes Jest em sequência. |
| `npm run test:dev` | Executa os testes em modo watch. |
| `npm run seed` | Apaga dados existentes e cria usuários e serviços de exemplo. **Somente para desenvolvimento local.** |
| `npx prisma generate` | Gera o Prisma Client. Também é executado pelo `postinstall` do npm. |
| `npx prisma migrate dev` | Cria/aplica migrações no ambiente de desenvolvimento. |
| `npx prisma migrate deploy` | Aplica migrações existentes em produção; é executado pelo Dockerfile na inicialização. |

## Usuários de exemplo

Após executar `npm run seed`, os usuários abaixo podem ser usados localmente:

| Perfil | E-mail | Senha local |
| --- | --- | --- |
| Administrador | `admin@email.com` | `123456` |
| Técnico | `carlos@tech.com` | `123456` |
| Técnico | `ana@tech.com` | `123456` |
| Técnico | `roberto@tech.com` | `123456` |

Essas credenciais são públicas e inseguras. Use-as somente em um banco local de
desenvolvimento; nunca as utilize em produção. O seed **apaga tickets,
associações, serviços e usuários existentes** antes de recriar os exemplos.
Não execute `npm run seed` em um banco de produção.

## Testes

Os testes usam Jest e Supertest e carregam as variáveis de `.env.test`. Configure
`DATABASE_URL` para um banco de teste separado. Nunca aponte os testes para o
banco de desenvolvimento compartilhado ou para o banco de produção: os testes
criam e removem registros. Não coloque credenciais reais em `.env.test`.

```bash
npm test
```

Para executar em modo watch:

```bash
npm run test:dev
```

## Deploy no Render

O repositório contém um `Dockerfile`; ao criar um Web Service no Render,
selecione este repositório e use o runtime Docker. O container compila a API e,
ao iniciar, executa `npx prisma migrate deploy` antes de `npm start`.

1. Crie ou escolha um banco PostgreSQL acessível pelo serviço do Render.
2. No [painel do Render](https://dashboard.render.com/), crie um **Web Service**
   conectado ao repositório.
3. Configure as variáveis abaixo na seção **Environment** do serviço:
   - `DATABASE_URL`: URL PostgreSQL de produção, com acesso de rede a partir do
     Render.
   - `JWT_SECRET`: segredo forte e exclusivo para produção.
   - `FRONTEND_URL`: origem pública do front-end, por exemplo
     `https://seu-front-end.vercel.app`, sem caminho final. Separe origens
     adicionais por vírgula.
4. Deixe `PORT` sob controle do Render; não fixe essa variável no serviço.
5. Inicie o deploy e confira os logs. A aplicação precisa conectar ao banco e
   aplicar as migrações para iniciar corretamente.
6. Copie a URL `.onrender.com` exibida na página do serviço e atualize o aviso
   no início deste README.

**URL pública da API:** ainda não configurada neste README. Ela só pode ser
preenchida depois que o serviço for criado e publicado na conta Render.

Para uma verificação após o deploy, consulte uma rota pública, por exemplo:

```text
GET https://<nome-do-servico>.onrender.com/technicians
```

As rotas que exigem autenticação precisam do header
`Authorization: Bearer <token>`. Não há uma rota `/health` implementada no
momento.

### Observação sobre arquivos enviados

Os avatares são armazenados no disco local do container. Em hospedagens com
filesystem efêmero, os arquivos podem desaparecer quando a instância for
reiniciada ou substituída. Para garantir persistência, configure um disco
persistente compatível com o serviço ou migre os uploads para armazenamento de
objetos.

## Perfis e rotas principais

| Perfil | Permissões principais |
| --- | --- |
| `ADMIN` | Administra usuários, técnicos, serviços e tickets. |
| `TECHNICIAN` | Gerencia disponibilidade, senha e atendimentos atribuídos. |
| `CUSTOMER` | Cria e acompanha os próprios tickets. |

Rotas protegidas exigem:

```http
Authorization: Bearer <token>
```

| Método | Rota | Acesso | Descrição |
| --- | --- | --- | --- |
| `POST` | `/sessions` | Público | Autentica e retorna um token JWT |
| `POST` | `/customers` | Público | Cadastra um cliente |
| `GET` | `/customers` | Admin | Lista clientes |
| `PUT` | `/customers/:id` | Próprio usuário/Admin | Atualiza um cliente |
| `PATCH` | `/customers/:id/avatar` | Próprio usuário/Admin | Atualiza o avatar |
| `POST` | `/admins` | Admin | Cadastra um administrador |
| `GET` | `/admins` | Admin | Lista administradores |
| `PUT` | `/admins/:id` | Admin | Atualiza um administrador |
| `DELETE` | `/admins/:id` | Admin | Remove um administrador |
| `POST` | `/technicians` | Admin | Cadastra um técnico |
| `GET` | `/technicians` | Público | Lista técnicos |
| `PUT` | `/technicians/:id` | Próprio usuário/Admin | Atualiza um técnico |
| `PATCH` | `/technicians/:id/availability` | Próprio usuário/Admin | Atualiza disponibilidade |
| `PATCH` | `/technicians/:id/avatar` | Próprio usuário/Admin | Atualiza o avatar |
| `PATCH` | `/technicians/password` | Técnico | Atualiza a senha |
| `GET` | `/services` | Autenticado | Lista serviços ativos |
| `POST` | `/services` | Admin | Cadastra um serviço |
| `PUT` | `/services/:id` | Admin | Atualiza um serviço |
| `DELETE` | `/services/:id` | Admin | Desativa um serviço |
| `POST` | `/tickets` | Cliente | Cria um ticket |
| `GET` | `/tickets` | Autenticado | Lista tickets conforme o perfil |
| `POST` | `/tickets/:id/services` | Autenticado | Adiciona serviço ao ticket |
| `PATCH` | `/tickets/:id/services` | Autenticado | Adiciona serviço ao ticket |
| `PATCH` | `/tickets/:id/status` | Autenticado | Atualiza o status do ticket |
| `GET` | `/files/<arquivo>` | Público | Acessa um arquivo enviado |

Os status de ticket disponíveis são `OPEN`, `IN_PROGRESS` e `CLOSED`.

## Estrutura do projeto

```text
.
├── prisma/
│   ├── migrations/       # Migrações do banco
│   ├── schema.prisma     # Modelo de dados
│   └── seed.ts           # Dados iniciais para desenvolvimento
├── src/
│   ├── configs/          # Autenticação e upload
│   ├── controllers/      # Entrada e resposta HTTP
│   ├── database/         # Cliente Prisma
│   ├── middlewares/      # Autenticação, autorização e erros
│   ├── routes/           # Rotas
│   ├── services/         # Regras de negócio
│   └── tests/            # Testes automatizados
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## Licença

Este projeto está licenciado sob a licença ISC, conforme definido em
`package.json`.
