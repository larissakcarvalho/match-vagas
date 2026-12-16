# Trilha de Vagas

Um painel simples para organizar candidaturas e acompanhar processos seletivos em um só lugar.

## Funcionalidades

- Busca vagas reais nos feeds públicos do [Arbeitnow](https://www.arbeitnow.com/), [Remote OK](https://remoteok.com/), [Jobicy](https://jobicy.com/), [RemoteJobs.org](https://remotejobs.org/), [We Work Remotely](https://weworkremotely.com/) e [Adzuna Brasil](https://www.adzuna.com.br/).
- Exibe cargo, empresa, localidade, modalidade, data e competências, com link para o anúncio na fonte original.
- Permite adicionar uma vaga encontrada ao painel de candidaturas com os dados preenchidos.
- Cadastro e edição de vagas com cargo, empresa, status, data, link e anotações.
- Busca por cargo, empresa ou conteúdo das anotações.
- Filtros por etapa do processo seletivo.
- Resumo de vagas salvas, processos ativos, entrevistas e ofertas.
- Área "Meu perfil" com habilidades e cargos desejados: cada vaga da busca e cada candidatura salva mostram a compatibilidade com o perfil (pontuação de 0 a 100%, o que você já tem e o que falta). Vagas sem habilidades reconhecíveis aparecem como "sem dados para comparar", sem nota inventada.
- Salvamento automático no navegador, sem conta ou servidor.
- Layout responsivo e formulário acessível por teclado.

As fontes não representam todas as vagas da internet: o app pesquisa os lotes recentes disponibilizados pelas APIs e pelo feed RSS. O Arbeitnow tem foco principalmente na Alemanha e Europa; Remote OK, Jobicy, RemoteJobs.org e We Work Remotely publicam oportunidades remotas; a Adzuna pesquisa anúncios no Brasil.

## Configurar a API da Adzuna

A Adzuna fornece uma API oficial para exibir anúncios em outros sites e requer credenciais. Crie uma aplicação em [developer.adzuna.com](https://developer.adzuna.com/signup), copie `.env.example` para `.env.local` e preencha `ADZUNA_APP_ID` e `ADZUNA_APP_KEY`. As credenciais são lidas somente pelo backend e não devem ser incluídas no frontend ou enviadas em mensagens.

O endpoint `/api/adzuna` é servido localmente pelo Vite e, em produção, como função serverless da Vercel. Para que a integração funcione no site publicado, implante o projeto na Vercel e configure as duas variáveis nas configurações de ambiente do projeto. Hospedagens somente estáticas, como GitHub Pages, não executam esse endpoint.

## Tecnologias

React, Vite, JavaScript e `localStorage`.

## Executar localmente

```bash
npm install
npm run dev
```

Para validar o projeto:

```bash
npm test
npm run lint
npm run build
```

## Privacidade dos dados

As candidaturas e o perfil (habilidades e cargos desejados) são armazenados no `localStorage` do navegador e não são enviados a um servidor. A compatibilidade de cada vaga é calculada localmente, comparando as habilidades reconhecidas no anúncio com as do perfil. Para Arbeitnow, Remote OK, Jobicy, RemoteJobs.org e We Work Remotely, o navegador baixa os feeds e compara cargo e localidade localmente. Para a Adzuna, o cargo e a localidade são enviados pelo backend à API oficial para buscar anúncios brasileiros; as credenciais ficam no backend. Os anúncios são vinculados às fontes originais, mas o app não verifica a legitimidade das empresas. Confira a vaga no canal oficial e nunca pague para participar de um processo seletivo.
