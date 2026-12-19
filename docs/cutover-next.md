# Cutover para Next.js — o que muda, conferência e rollback

Documento da migração do Match Vagas do Vite para o Next.js (App
Router), feita em PRs empilhados e conferida pelos previews da Vercel
antes de qualquer merge. A produção só muda quando a pilha inteira for
mesclada, na ordem, com aprovação.

## O que muda no deploy

- O `vercel.json` da pilha declara `"framework": "nextjs"`. É ele que
  faz a Vercel buildar com Next nos previews e, depois do merge,
  também em produção — sem precisar mudar as configurações do projeto
  no painel antes da hora. (Opcional, depois do cutover: trocar o
  preset do projeto para Next.js no painel, para o painel refletir a
  realidade; o `vercel.json` continua valendo.)
- As variáveis de ambiente não mudam: `ADZUNA_APP_ID` e
  `ADZUNA_APP_KEY` continuam as mesmas, lidas só no servidor pelos
  route handlers `/api/adzuna` e `/api/sources`.
- Rotas novas em produção: `/` vira a página inicial pública,
  `/como-funciona` e `/privacidade` são páginas públicas, e o app
  passa a morar em `/app` (as abas continuam por hash: `/app#buscar`,
  `/app#perfil`, `/app#candidaturas`, `/app#acompanhamento`).
- Quem tinha o PWA instalado continua com ele: o service worker novo
  (cache `match-vagas-v2`) substitui o antigo na primeira visita com
  rede, apaga o cache da versão Vite e o app instalado passa a abrir
  em `/app` pelo `start_url` do manifest. Perfil, currículo e
  candidaturas salvos no navegador não são tocados pela migração — as
  chaves `trilha-de-vagas.*` são as mesmas.

## Conferência antes de mesclar (no preview do último PR)

O preview da Vercel é protegido por login; abrir logada na conta da
Vercel. Cada busca real consome quota da Adzuna, então uma busca de
conferência basta.

- [ ] `/` abre a página inicial, com chamada para o app.
- [ ] `/como-funciona` e `/privacidade` abrem e os links do cabeçalho
      e do rodapé funcionam.
- [ ] `/app` abre a ferramenta igual à de hoje: abas, perfil salvo e
      candidaturas salvas continuam lá.
- [ ] Uma busca real retorna vagas das fontes (incluindo Adzuna e as
      fontes do `/api/sources`).
- [ ] Anexar um currículo em PDF lê o texto e sugere habilidades
      (worker do pdf.js).
- [ ] Comparador, plano de estudos e backup exportar/importar
      funcionam.
- [ ] No celular: instalar o PWA (ou abrir o já instalado) e conferir
      que ele abre em `/app`.

## Conferência depois do merge (produção)

- [ ] `https://match-vagas-tau.vercel.app/` mostra a página inicial
      nova e `/app` abre a ferramenta.
- [ ] Compartilhar o link (LinkedIn/WhatsApp) mostra o cartão com a
      imagem OG.
- [ ] Uma busca real em produção retorna vagas.
- [ ] O PWA instalado atualiza sozinho na primeira abertura com rede.

## Rollback

Se algo der errado em produção depois do cutover, o rollback é
reverter os merges da pilha na ordem inversa (do último para o
primeiro) ou, mais rápido, promover na Vercel o deployment de produção
anterior ao cutover (Deployments → deployment anterior → Promote to
Production), que volta a servir a versão Vite na hora, sem mexer no
código. Com a produção estabilizada, os reverts no GitHub deixam a
`main` consistente com o que está no ar.

Os dados de quem usa não entram no rollback: perfil, currículo e
candidaturas vivem no navegador e são lidos igual pelas duas versões.
