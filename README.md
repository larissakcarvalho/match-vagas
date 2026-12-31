![Match Vagas — a vaga certa para o seu currículo](docs/banner.svg)


**▶ [Testar online](https://match-vagas-tau.vercel.app)**

O Match Vagas busca oportunidades em 14 fontes e mostra a compatibilidade de cada vaga com o seu currículo — nota, habilidades que você já tem e as que faltam.
Você anexa o currículo uma vez e o app gera tags de busca, ranking por compatibilidade, plano de estudos e até carta de apresentação para cada vaga.
Tudo em um só lugar: busca, perfil, candidaturas e acompanhamento, com os dados guardados apenas no seu navegador.

![Tela inicial do Match Vagas, com busca de vagas e menu de acessibilidade](docs/screenshot.svg)

*Tela inicial: busca em 14 fontes, com acessibilidade para diferentes deficiências.*

## Decisões técnicas

- **Privacidade primeiro:** perfil, currículo e candidaturas ficam só no navegador (localStorage/IndexedDB); nada é enviado para servidor.
- **Sem nota inventada:** vagas sem habilidades reconhecíveis aparecem como "sem dados para comparar", em vez de receberem uma pontuação fabricada.
- **Acessível para todos:** recursos para diferentes deficiências — tamanho de fonte ajustável, alto contraste, paleta segura para daltonismo, navegação por teclado, leitor de tela e linguagem simples.
- **14 fontes com cache:** busca em 14 fontes públicas de vagas e projetos freelance, com cache por termo para responder rápido e respeitar os limites das APIs. Uma delas são as páginas oficiais de carreiras de 24 empresas brasileiras, consultadas direto nos ATS públicos de cada uma. Agregadores como Freehire e Conecta ficaram de fora por decisão de produto: a vaga vem da página oficial da empresa, com link direto para a candidatura e prioridade sobre a mesma vaga republicada em outro feed.
- **Identidade grafite e violeta:** gradientes, profundidade, cards com entrada animada e microinterações, mantendo acessibilidade — contraste, foco visível e animações desligáveis por `prefers-reduced-motion` ou pelo painel de acessibilidade.

## Funcionalidades

- Interface organizada em abas — **Buscar vagas**, **Meu perfil**, **Candidaturas** e **Acompanhamento** (plano de estudos, meta da semana e estatísticas) — mostrando uma área por vez, com o endereço refletindo a aba (`#buscar`, `#perfil`, `#candidaturas`, `#acompanhamento`) para link direto e botão voltar funcionarem. Confirmar o currículo ou a importação do LinkedIn leva direto à aba de busca, já com as vagas carregando.
- Busca vagas reais nos feeds públicos do [Arbeitnow](https://www.arbeitnow.com/), [Remote OK](https://remoteok.com/), [Jobicy](https://jobicy.com/), [RemoteJobs.org](https://remotejobs.org/), [We Work Remotely](https://weworkremotely.com/), [Adzuna Brasil](https://www.adzuna.com.br/), [Remotive](https://remotive.com/), [Himalayas](https://himalayas.app/) e [Working Nomads](https://www.workingnomads.com/), [Hacker News (Who is hiring)](https://news.ycombinator.com/) e [Jobspresso](https://jobspresso.co/), além das páginas oficiais de carreiras de 24 empresas brasileiras (Conta Azul, Omie, RD Station, Hotmart, VTEX, Wellhub, CI&T, Softplan, Sankhya, Stone, iFood, Nubank, Creditas, QuintoAndar, Loggi, Asaas, Bling, Pagar.me, Dock, Celcoin, Monuv, Clicksign, Qive e Nasajon), consultadas direto nos ATS públicos de cada uma, sem agregadores — além dos projetos freelance públicos do [99Freelas](https://www.99freelas.com.br/projects) e do [Guru](https://www.guru.com/m/find/freelance-jobs/programming-development/), com filtro próprio para separar de vaga CLT: 14 fontes no total.
- Exibe cargo, empresa, localidade, modalidade, data e competências, com link para o anúncio na fonte original.
- Permite adicionar uma vaga encontrada ao painel de candidaturas com os dados preenchidos.
- Cadastro e edição de vagas com cargo, empresa, status, data, link, descrição do anúncio e anotações. Ao acompanhar uma vaga da busca, a descrição dela vem preenchida automaticamente.
- Busca por cargo, empresa ou conteúdo das anotações.
- Filtros por etapa do processo seletivo.
- Resumo de vagas salvas, processos ativos, entrevistas e ofertas.
- Área "Meu perfil" com habilidades, cargos desejados e link opcional do LinkedIn: cada vaga da busca e cada candidatura salva mostram a compatibilidade com o perfil (pontuação de 0 a 100%, o que você já tem e o que falta). Vagas sem habilidades reconhecíveis aparecem como "sem dados para comparar", sem nota inventada.
- Currículo anexado ao perfil em PDF, DOCX, ODT, RTF ou TXT (até 10 MB), guardado no navegador (IndexedDB), com botões para abrir, baixar, substituir e remover. O texto é lido no próprio navegador (pdf.js para PDF; leitura local de XML/texto para os demais formatos) e as habilidades encontradas são sugeridas para o perfil — você confirma quais entram. Também dá para colar o texto do currículo como alternativa ao arquivo. O formato .doc antigo não é aceito, porque a leitura automática dele não é confiável; salve como DOCX ou PDF.
- Importação da exportação de dados do próprio LinkedIn: selecione o ZIP baixado em Configurações → Privacidade de dados → Obter uma cópia dos seus dados, ou os CSVs `Skills.csv` e `Positions.csv`. As habilidades e cargos encontrados são sugeridos para o perfil e só entram com confirmação. Não há login com LinkedIn, scraping nem envio de dados: o “Entrar com LinkedIn” não libera habilidades/experiências para outros aplicativos, por isso a importação usa o arquivo que a própria pessoa exporta.
- Cada candidatura salva registra qual currículo foi usado (nome do arquivo e data do anexo), a partir do currículo atual do perfil.
- Tags de busca sugeridas a partir do perfil: das habilidades confirmadas (lidas do currículo, importadas do LinkedIn ou digitadas) e dos cargos desejados, o app sugere termos de busca como chips clicáveis ao lado da busca de vagas; clicar numa tag busca por ela na hora, e dá para remover as que não interessam.
- Ranking e filtros por compatibilidade: nos resultados da busca e nas candidaturas, dá para ordenar por maior compatibilidade e filtrar por pontuação mínima (40%+ ou 70%+), com contador de itens com alta compatibilidade e aviso de quantos itens o filtro escondeu. Vagas sem dados para comparar vão para o fim da ordenação e são escondidas por qualquer filtro de nota, sem nota inventada.
- Vagas que "também podem interessar": vagas com compatibilidade parcial (1% a 39%), que combinam com um cargo desejado ou que pedem tecnologias da mesma área das suas aparecem agrupadas como sugestões abaixo dos resultados principais, com o motivo da sugestão e a nota real, sem inflar a compatibilidade. Com um filtro de nota mínima ativo, as sugestões ficam numa área separada e rotulada como abaixo do filtro, com botão para mostrar ou esconder. Sem perfil preenchido, nenhuma sugestão é inventada.
- Backup dos dados em arquivo JSON: na área "Meu perfil", exporte um backup com candidaturas, perfil e o arquivo do currículo (incluído em base64) e importe depois para restaurar tudo — por exemplo ao trocar de aparelho ou limpar o navegador. A importação valida o formato e a versão, mostra um resumo do conteúdo e só substitui os dados atuais com confirmação; registros inválidos são ignorados e contados, e backup de versão mais nova é recusado com aviso. Se o backup não trouxer o arquivo do currículo, o currículo atual é mantido.
- Plano de estudos: painel "O que estudar para destravar mais vagas" agrega as habilidades que mais faltam nas vagas da busca e nas candidaturas, ordenadas pelo impacto, mostrando em quantas vagas cada uma falta e em quantas subiria a faixa de compatibilidade.
- Lembretes de candidatura parada: candidaturas enviadas ou em entrevista sem atualização há 7 dias ou mais ganham destaque no cartão (mais forte a partir de 14 dias), com resumo no painel e ações rápidas para marcar entrevista, encerrar ou atualizar — tudo dentro do app, sem notificações.
- Filtros de modalidade e salário nos resultados: remoto, híbrido ou presencial (inferidos só do que a fonte informa) e salário mensal mínimo quando a fonte publica salário (Adzuna, Remote OK, Jobicy, Remotive e Himalayas). Vaga sem modalidade ou salário informados continua visível, com aviso, para o filtro não esconder oportunidade por falta de dado; a comparação de salário usa o equivalente mensal na moeda da própria vaga, sem conversão.
- Vagas duplicadas agrupadas: a mesma vaga (empresa e título idênticos após normalização) vinda de fontes diferentes vira um cartão só, com links "Também em" para as outras fontes.
- Estatísticas da busca: total acompanhado, candidaturas enviadas, taxa de avanço para entrevista ou oferta e volume de candidaturas por semana.
- Instalável como aplicativo (PWA): manifest e ícone na identidade violeta permitem adicionar o Match Vagas à tela inicial; o service worker usa rede primeiro para a página (deploy novo aparece na hora, sem servir versão velha) e cache só para arquivos com hash no nome.
- Carta de apresentação por vaga: nos cartões da busca e das candidaturas, gera um texto pronto em português a partir do perfil e das habilidades que você tem e a vaga pede, editável antes de copiar. É um modelo local, sem IA externa e sem inventar experiência.
- Preparação para entrevista: em cada candidatura, painel com roteiro "fale sobre você", perguntas prováveis sobre as habilidades da vaga (incluindo as que faltam, com dica de resposta honesta) e perguntas clássicas.
- Alerta de vagas novas: o app guarda localmente as vagas já vistas; nas buscas seguintes, vagas nunca vistas e publicadas desde a última visita ganham o selo "Nova", com contador no topo dos resultados. Na primeira visita nada é marcado como novo. Com limiar de compatibilidade configurável (40–90%), as vagas novas acima do limiar aparecem na seção "Novas pra você". Sem conta e sem backend, o aviso vive no app — e-mail e push ficam fora por custo e infraestrutura.
- Score explicado: cada cartão mostra "Por que X%?", com pontos positivos, lacunas, bônus de cargo e ligação das lacunas ao plano de estudos — sem nota inventada.
- Tracker completo de candidaturas: etapas Para me candidatar, Enviada, Em análise, Teste, Entrevista, Resposta recebida, Oferta e Encerrada, com filtros, datas, notas e persistência local.
- IA local no navegador (opcional): modelo aberto Qwen2.5-0.5B-Instruct via Transformers.js/WebGPU, baixado uma única vez (~460 MB) só quando a pessoa pede, para carta de apresentação, análise da vaga, leitura de currículo, sugestões de busca e cursos gratuitos por lacuna — tudo no aparelho, sem chave e sem enviar dados. Sem WebGPU, os fluxos sem IA continuam funcionando.
- Perfil público compartilhável: rota `/p` com dados codificados no próprio link, sem servidor e sem dados sensíveis (sem e-mail, telefone ou candidaturas), com controle de visibilidade na aba Meu perfil.
- Comparar vagas lado a lado: selecione 2 ou 3 vagas dos resultados para ver compatibilidade, salário, modalidade, local, fonte e habilidades em colunas.
- Linha do tempo da candidatura: cada oportunidade registra eventos com data (criação, mudanças de status e anotações manuais) no próprio cartão. Candidaturas antigas ganham o evento inicial a partir das datas existentes, e a linha do tempo vai junto no backup.
- Exportar candidaturas em CSV: planilha com empresa, cargo, status, data, link, compatibilidade e anotações.
- Meta semanal de candidaturas: defina quantas candidaturas quer fazer por semana e acompanhe a barra de progresso da semana atual.
- Modo demonstração em [`/demo`](https://match-vagas-tau.vercel.app/demo): perfil, vagas, empresas e candidaturas fictícias, claramente rotuladas como exemplo, para conhecer o produto sem montar perfil nem cadastro — pensado também para quem avalia o projeto, como pessoas recrutadoras. As notas de compatibilidade da demonstração são calculadas pelo mesmo motor do app real sobre o perfil fictício (incluindo o caso "sem dados", sem nota inventada). A demonstração vive só na memória da página: não lê nem escreve perfil, currículo ou candidaturas reais, e sair dela descarta qualquer alteração.
- Salvamento automático no navegador, sem conta ou servidor.
- Layout responsivo e formulário acessível por teclado.

As fontes não representam todas as vagas da internet: o app pesquisa os lotes recentes disponibilizados pelas APIs e pelo feed RSS. O Arbeitnow tem foco principalmente na Alemanha e Europa; Remote OK, Jobicy, RemoteJobs.org, We Work Remotely, Remotive, Himalayas, Working Nomads, Hacker News (thread mensal "Who is hiring") e Jobspresso publicam oportunidades remotas (várias aceitam América Latina); a Adzuna pesquisa anúncios no Brasil. Himalayas, Working Nomads e Jobspresso não liberam CORS para o navegador, então o app consulta esses feeds pelo endpoint `/api/sources` (função serverless na Vercel e middleware local do Vite), sem chave e sem enviar dados da pessoa usuária.

## Configurar a API da Adzuna

A Adzuna fornece uma API oficial para exibir anúncios em outros sites e requer credenciais. Crie uma aplicação em [developer.adzuna.com](https://developer.adzuna.com/signup), copie `.env.example` para `.env.local` e preencha `ADZUNA_APP_ID` e `ADZUNA_APP_KEY`. As credenciais são lidas somente pelo backend e não devem ser incluídas no frontend ou enviadas em mensagens.

O endpoint `/api/adzuna` é servido localmente pelo Vite e, em produção, como função serverless da Vercel. Para que a integração funcione no site publicado, implante o projeto na Vercel e configure as duas variáveis nas configurações de ambiente do projeto. Hospedagens somente estáticas, como GitHub Pages, não executam esse endpoint.

## Tecnologias

React, Next.js (App Router) e TypeScript, `localStorage`, IndexedDB, pdf.js (`pdfjs-dist`) para ler PDFs e `fflate` para ler DOCX, ODT e o ZIP da exportação do LinkedIn no navegador.

### Migração para TypeScript

A migração é incremental, um módulo por vez, sem mudar comportamento e com os testes verdes a cada etapa. Na etapa 1 foram convertidos o núcleo puro — `src/types.ts` (tipos centrais de vaga, perfil, compatibilidade e fontes), `src/skills.ts` (dicionário e normalização de habilidades), `src/match.ts` (nota de compatibilidade), `src/ranking.ts` (ordenação e filtro por nota) e `src/jobSearch.ts` (as 11 fontes e a normalização das vagas). Na etapa 2 entraram os módulos de domínio fora da interface — perfil (`src/profile.ts`), candidaturas e estatísticas (`src/applications.ts`, `src/applicationInsights.ts`), currículo (`src/resume.ts`, `src/resumeText.ts`, `src/resumeStorage.ts`, `src/pdfText.ts`), importação do LinkedIn (`src/linkedin.ts`), filtros de modalidade/salário e duplicadas (`src/jobFilters.ts`), comparador (`src/compare.ts`), plano de estudos (`src/studyPlan.ts`), vagas relacionadas (`src/relatedJobs.ts`), tags de busca (`src/searchTags.ts`) e a recuperação de chunk do leitor de currículo (`src/chunkReload.ts`), com os tipos de candidatura e currículo em `src/types.ts`. Na etapa 3 entraram o restante fora da interface principal — backup (`src/backup.ts`), ferramentas de carreira (`src/careerTools.ts`: carta de apresentação, preparação para entrevista, alerta de vagas novas, CSV e meta semanal), acessibilidade (`src/accessibility.ts`), abas (`src/tabs.ts`), busca automática (`src/autoSearch.ts`) e as funções serverless (`api/adzuna.ts`, `api/sources.ts`, com tipos estruturais mínimos de requisição/resposta, sem nova dependência), com os tipos de aba, acessibilidade, backup e vagas vistas em `src/types.ts`. Na etapa 4 entrou a interface — `src/App.tsx` em TSX, com tipos de props, estado, eventos e refs, sem mudar comportamento nem visual (o arquivo continua único, sem divisão em componentes, para a conversão ser só tipagem). Dado que entra de fora (localStorage, arquivo, importação) continua sendo validado em tempo de execução; o tipo não substitui essa conferência. Com isso, todo o código do app está em TypeScript; continuam em JavaScript só os testes (`src/*.test.js`, que rodam direto no Node). O código da era Vite (`index.html`, `src/main.tsx`, `vite.config.js`) foi removido depois da migração para o Next.js. O `tsconfig.json` confere `src/**/*.ts`, `src/**/*.tsx` e `api/**/*.ts` (`npm run typecheck`). ### Migração para Next.js

Com o TypeScript concluído, a migração seguinte é do Vite para o Next.js (App Router), também em etapas e sem mudar o comportamento do app: as páginas públicas — início (`/`), como funciona (`/como-funciona`) e privacidade (`/privacidade`) — são renderizadas no servidor, com metadados e cartão de compartilhamento próprios, e a área do app (`/app`) continua client-side exatamente como era, porque perfil, currículo e candidaturas nunca saem do navegador. A produção roda em Next.js na Vercel: páginas públicas renderizadas no servidor e o app em `/app`, com deploy automático a cada merge na `main`.

## Executar localmente

```bash
npm install
npm run dev
```

Para validar o projeto (211 testes automatizados; os mesmos rodam no CI a cada push na `main` e em todo PR — `.github/workflows/ci.yml` —, junto com typecheck, lint e build):

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Fluxo unificado currículo → busca

Ao anexar o currículo e confirmar as habilidades sugeridas (ou confirmar a importação do LinkedIn), o app rola até a busca, preenche a tag mais relevante do perfil e dispara a busca automaticamente, com aviso "Buscando vagas para o seu perfil". Ao abrir o app com um perfil já salvo, a busca roda uma vez na sessão com essa tag. Edições pequenas de perfil não disparam busca automática.

## Privacidade dos dados

As candidaturas e o perfil (habilidades, cargos desejados e link do LinkedIn) são armazenados no `localStorage` do navegador e não são enviados a um servidor. O backup exportado é um arquivo local da própria pessoa, gerado e lido no navegador; como ele contém candidaturas, perfil e o currículo, guarde-o num lugar seguro e não o compartilhe. O currículo anexado fica no IndexedDB do navegador, também sem sair do aparelho: a leitura do texto, a importação da exportação do LinkedIn e a sugestão de habilidades acontecem localmente. O app não faz login no LinkedIn nem acessa a conta da pessoa. A carta de apresentação, a preparação para entrevista, o alerta de vagas novas, a comparação, a linha do tempo, a exportação em CSV e a meta semanal também são calculados e guardados localmente, sem IA externa. A demonstração em `/demo` usa apenas dados fictícios em memória e não acessa o armazenamento do navegador. A compatibilidade de cada vaga é calculada localmente, comparando as habilidades reconhecidas no anúncio com as do perfil. Para Arbeitnow, Remote OK, Jobicy, RemoteJobs.org, We Work Remotely e Remotive, o navegador baixa os feeds e compara cargo e localidade localmente. Himalayas, Working Nomads e Jobspresso são baixados pelo endpoint `/api/sources`, que só repassa os feeds públicos dessas fontes, sem receber cargo, localidade ou qualquer dado pessoal. Para a Adzuna, o cargo e a localidade são enviados pelo backend à API oficial para buscar anúncios brasileiros; as credenciais ficam no backend. Os anúncios são vinculados às fontes originais, mas o app não verifica a legitimidade das empresas. Confira a vaga no canal oficial e nunca pague para participar de um processo seletivo.

## Acessibilidade

O Match Vagas foi pensado para ser usado por pessoas com diferentes deficiências. No botão **Acessibilidade** do cabeçalho dá para ajustar, com as preferências salvas no navegador:

- **Tamanho da fonte** (diminuir, restaurar, aumentar), com o layout se reorganizando sem cortar conteúdo.
- **Alto contraste** sobre a identidade clara (preto sobre branco).
- **Cores para daltonismo**: selos de compatibilidade em azul/laranja. Os selos nunca dependem só de cor — sempre trazem texto ("Alta compatibilidade: 85%") e um símbolo distinto por faixa.
- **Reduzir animações**: desliga transições e a rolagem suave; o padrão já respeita o `prefers-reduced-motion` do sistema.
- **Destacar links e botões** com sublinhado e contorno reforçado.
- **Modo foco**: menos elementos decorativos e mais espaçamento para ler com calma.
- **Restaurar padrão** volta tudo ao original.

Estrutura: link "Pular para o conteúdo", regiões da página identificadas (cabeçalho, navegação, conteúdo principal e rodapé), títulos em ordem, rótulos descritivos nos controles, foco sempre visível, alvos de toque confortáveis e anúncios de texto para leitor de tela quando a busca termina e quando ações são concluídas. A tabela de comparação de vagas usa cabeçalhos de linha e coluna. Tudo funciona por teclado, incluindo o atalho `/` para ir direto à busca e `Esc` para fechar painéis devolvendo o foco. Nenhuma informação é passada só por som — todo retorno é visual e textual. Ações destrutivas pedem confirmação antes.

## Autora

**Larissa Carvalho** — desenvolvedora full-stack (React, Node.js e APIs REST), de Jaguaruana/CE.

## Contato

- GitHub: [github.com/larissakcarvalho](https://github.com/larissakcarvalho)
- LinkedIn: [linkedin.com/in/larissa-carvalho-b77b4a1a2](https://www.linkedin.com/in/larissa-carvalho-b77b4a1a2)
- Instagram: [@dev.larissakcarvalho](https://www.instagram.com/dev.larissakcarvalho)
- E-mail: [larissak.decarvalho@gmail.com](mailto:larissak.decarvalho@gmail.com)
- Portfólio: [site-portfolio-pessoal](https://muse.ai/s/site-portfolio-pessoal-xmxe6xwxaxixg8emxo/tltco81BxSHwxtWLnH7hP29PLrcnF0A7_-RHNXl0rl8)
- Site do projeto: [match-vagas-tau.vercel.app](https://match-vagas-tau.vercel.app)

## Licença

Este projeto está sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.

© 2026 Larissa Carvalho
