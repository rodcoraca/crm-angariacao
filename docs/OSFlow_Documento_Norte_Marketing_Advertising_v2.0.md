# OSFlow --- Documento Norte

## Módulo Marketing & Advertising

  Campo                 Valor
  --------------------- -------------------------------------------------
  Produto               OSFlow --- CRM imobiliário
  Repositório/projeto   crm-angariacao
  Documento             Especificação funcional e técnica de referência
  Versão                2.0
  Data                  17/12/2026
  Estado                Aprovado para início do diagnóstico direcionado
  Nome no menu          Marketing
  Nome do módulo        OSFlow Marketing
  Primeira integração   Meta Ads (Facebook e Instagram Lead Ads)

> **Finalidade:** estabelecer a direção funcional, arquitetural, de
> segurança e de experiência de utilização do módulo Marketing do
> OSFlow. Este documento substitui a orientação anterior centrada num
> módulo autónomo de integração Meta Ads. Deve ser consultado no início
> e no encerramento de cada etapa. Alterações relevantes devem ser
> registadas no histórico de versões.

------------------------------------------------------------------------

# 1. Visão, posicionamento e objetivo

## 1.1. Posicionamento

O **OSFlow Marketing** será um módulo individual do OSFlow dedicado à
gestão de aquisição, publicidade digital e acompanhamento do desempenho
das iniciativas de marketing.

A integração Meta Ads será a primeira capacidade do módulo, e não o
próprio módulo.

O módulo não deverá ser subordinado ao módulo Leads. A publicidade, as
campanhas, as plataformas e os resultados de aquisição terão uma área
própria. As leads captadas continuarão a ser geridas comercialmente no
CRM existente.

Princípio central:

**A campanha é a origem da aquisição; a lead é o resultado que entra no
CRM.**

## 1.2. Objetivo da primeira versão

Permitir que cada empresa utilizadora do OSFlow ligue autonomamente as
suas contas Meta e receba automaticamente os contactos gerados através
de formulários de Facebook e Instagram Lead Ads.

A primeira versão deverá contemplar:

-   Ligação autónoma da conta Meta de cada empresa.
-   Seleção de páginas e formulários elegíveis.
-   Receção de eventos de Lead Ads, preferencialmente em tempo real.
-   Importação e normalização dos dados.
-   Identificação da origem e do contexto publicitário disponível.
-   Prevenção de importações repetidas e tratamento controlado de
    duplicados.
-   Encaminhamento para o mecanismo existente de criação e distribuição
    de leads do CRM.
-   Consulta do contexto de aquisição dentro do módulo Marketing.
-   Monitorização, auditoria e recuperação de falhas.
-   Isolamento rigoroso dos dados entre empresas.
-   Experiência responsiva e adaptativa desde a primeira versão.

## 1.3. Evolução pretendida

A arquitetura deve permitir incorporar futuramente:

-   Google Ads;
-   outras plataformas de publicidade;
-   landing pages;
-   formulários próprios do OSFlow;
-   outras fontes de aquisição;
-   análise de desempenho e conversão por campanha.

Estas capacidades futuras devem orientar as decisões arquiteturais, mas
não devem ser antecipadas como funcionalidades do primeiro lançamento
sem aprovação expressa.

------------------------------------------------------------------------

# 2. Princípios obrigatórios

## 2.1. Módulo independente

Marketing será uma área própria no menu principal e terá navegação,
permissões e experiência de utilização próprias.

A integração Meta Ads será uma área funcional dentro de Marketing. Não
será criada como funcionalidade subordinada ao módulo Leads nem como um
segundo CRM.

## 2.2. Multi-tenancy

O OSFlow é uma plataforma SaaS multiempresa. Todas as configurações,
ligações, contas, páginas, formulários, campanhas consultadas, eventos,
importações e registos operacionais devem estar associados ao respetivo
`empresa_id`.

Regras:

-   Cada empresa liga e gere as suas próprias contas Meta.
-   Tokens de autorização de clientes são individualizados por empresa e
    ligação.
-   Uma empresa não pode consultar, alterar ou processar dados de outra.
-   Todas as consultas e operações devem respeitar o contexto da empresa
    autenticada.
-   O isolamento deve ser garantido no backend e na base de dados, não
    apenas na interface.

As credenciais da aplicação Meta podem ser comuns à integração da
plataforma, mas nunca devem ser confundidas com os tokens de autorização
individuais dos clientes.

## 2.3. Segurança por desenho

Respeitar integralmente os mecanismos existentes de:

-   Supabase Auth;
-   RBAC e módulo central de permissões;
-   Row Level Security (RLS);
-   isolamento por `empresa_id`;
-   auditoria e registo de operações.

Tokens e segredos nunca podem ser enviados ao frontend, incluídos em
logs ou disponibilizados através de consultas normais às tabelas. A
comunicação com a Graph API deve ocorrer no backend, através de
infraestrutura segura.

## 2.4. Reutilização do CRM

As leads captadas através de Marketing devem ser criadas ou associadas
através dos mecanismos existentes no CRM.

Reutilizar, sempre que aplicável:

-   criação e atualização de leads;
-   normalização de contactos;
-   atribuição de responsáveis;
-   distribuição comercial;
-   estados e etapas;
-   histórico e atividades;
-   auditoria.

Não criar um segundo CRM, uma tabela paralela de leads operacionais ou
um fluxo alternativo de distribuição sem justificação aprovada.

## 2.5. Separação de responsabilidades

A arquitetura deve separar claramente:

1.  **Marketing:** experiência de gestão de aquisição, plataformas,
    campanhas e indicadores.
2.  **Integrações:** autorização e comunicação com serviços externos.
3.  **Captura:** receção, validação e processamento dos eventos.
4.  **Normalização:** transformação dos dados externos num formato
    interno consistente.
5.  **CRM:** criação ou associação de oportunidades através dos serviços
    existentes.

Evitar acoplar o CRM diretamente a estruturas específicas da Meta.

------------------------------------------------------------------------

# 3. Estrutura funcional do módulo

## 3.1. Menu principal

Criar uma entrada individual no menu principal:

**Marketing**

A visibilidade do menu e das áreas internas deve respeitar as permissões
do módulo central de RBAC.

## 3.2. Organização funcional prevista

A estrutura funcional de referência é:

1.  Visão Geral
2.  Campanhas
3.  Plataformas
4.  Leads de Marketing
5.  Desempenho

A primeira versão poderá apresentar áreas com disponibilidade
progressiva. Não criar ecrãs sem funcionalidade apenas para preencher a
navegação; estados de funcionalidade futura devem ser tratados de forma
explícita e aprovados.

### Visão Geral

Resumo da atividade de aquisição e estado das integrações.

### Campanhas

Consulta das campanhas disponibilizadas pelas plataformas conectadas,
com os metadados que a API permitir obter.

### Plataformas

Gestão das ligações externas, começando por Meta Ads. Esta área poderá
receber outros providers no futuro.

### Leads de Marketing

Consulta contextual das leads captadas por campanhas e respetiva ligação
aos registos do CRM. Esta área não substitui nem duplica a gestão
comercial do módulo Leads.

### Desempenho

Indicadores de aquisição e conversão. Na primeira versão, apresentar
apenas métricas sustentadas pelos dados efetivamente disponíveis. Não
apresentar investimento, CPL ou ROAS como valores reais se não houver
dados de custo e atribuição suficientes.

## 3.3. Visão Geral --- indicadores iniciais

Conforme os dados disponíveis:

-   estado da integração Meta;
-   contas conectadas;
-   páginas monitorizadas;
-   formulários ativos;
-   leads captadas;
-   leads captadas no período;
-   operações pendentes ou com erro;
-   última atividade de sincronização.

Os indicadores devem respeitar a empresa e as permissões do utilizador.

------------------------------------------------------------------------

# 4. Primeira integração: Meta Ads

## 4.1. Âmbito

A primeira integração abrangerá Facebook e Instagram Lead Ads através
das capacidades disponibilizadas pela Meta.

O objetivo inicial é receber contactos submetidos em formulários de
geração de leads e encaminhá-los para o CRM, preservando o contexto de
aquisição.

Não assumir que todos os dados de campanha ou plataforma estarão sempre
disponíveis. A implementação deve refletir os dados efetivamente
devolvidos pela API.

## 4.2. Autenticação OAuth

O utilizador autorizado deverá conseguir:

1.  Selecionar **Conectar Meta** na área Plataformas.
2.  Autenticar-se na Meta.
3.  Autorizar as permissões apresentadas.
4.  Regressar ao OSFlow através de um callback validado.
5.  Consultar as páginas disponíveis.
6.  Selecionar as páginas que pretende utilizar.
7.  Consultar e selecionar os formulários elegíveis.
8.  Ativar a captação para os formulários selecionados.

O fluxo deve ser seguro contra falsificação de pedidos, reutilização
indevida de callbacks e associação incorreta entre a sessão, a empresa e
a ligação criada.

## 4.3. Gestão de ligações

Permitir:

-   consultar ligações e respetivo estado;
-   consultar páginas autorizadas;
-   atualizar a lista de páginas e formulários;
-   reconectar ou renovar autorização, conforme suportado;
-   suspender a captação;
-   desconectar uma conta;
-   consultar a data da última atividade.

A desconexão deve preservar o histórico de leads e importações já
realizado. Deve também impedir novas operações que dependam de uma
autorização revogada.

## 4.4. Permissões Meta

Avaliar, na documentação oficial vigente da Meta, as permissões
estritamente necessárias. Entre as permissões a analisar encontram-se:

-   `leads_retrieval`;
-   `pages_show_list`;
-   `pages_read_engagement`;
-   `pages_manage_metadata`;
-   `ads_read`, quando necessário para enriquecimento de dados
    publicitários.

A lista definitiva depende do fluxo técnico e dos endpoints efetivamente
utilizados. Não solicitar permissões sem necessidade demonstrada.

Planear desde o início os requisitos de App Review, Advanced Access,
verificação empresarial e passagem da aplicação para Live. A
disponibilidade de uma permissão em modo de desenvolvimento não
significa que esteja aprovada para utilização comercial por clientes
externos.

------------------------------------------------------------------------

# 5. Captura e importação automática

## 5.1. Estratégia técnica

Arquitetura de referência:

-   Meta Graph API;
-   Meta Webhooks;
-   Supabase Edge Functions;
-   Supabase PostgreSQL;
-   mecanismo assíncrono de processamento e retry.

Os Webhooks serão o mecanismo principal de notificação. A recuperação
periódica ou manual de leads poderá ser usada como mecanismo
complementar de reconciliação, recuperação ou backfill, conforme os
limites e requisitos da API.

## 5.2. Fluxo de processamento

1.  Um potencial cliente submete um formulário de Lead Ads.
2.  A Meta envia uma notificação ao endpoint de Webhook.
3.  O endpoint valida a autenticidade e a estrutura da notificação.
4.  O evento é persistido de forma idempotente.
5.  O sistema identifica a ligação, empresa, página e formulário
    correspondentes.
6.  O processamento assíncrono recupera os dados da lead através da
    Graph API.
7.  Os dados são validados e normalizados.
8.  É verificada a existência do evento e de possíveis contactos
    correspondentes.
9.  O sistema aplica a política de deduplicação aprovada.
10. A lead é criada ou associada através do mecanismo existente do CRM.
11. São aplicadas as regras de origem e distribuição configuradas.
12. O resultado é registado e fica disponível no módulo Marketing e no
    CRM, conforme as permissões.

A receção do Webhook não equivale à conclusão da importação. O endpoint
deve responder de forma fiável e rápida, deixando o processamento
potencialmente demorado para uma rotina assíncrona.

## 5.3. Dados a recolher

### Dados de contacto

-   nome;
-   apelido;
-   nome completo, quando disponível;
-   telefone;
-   e-mail;
-   localidade, quando recolhida;
-   respostas a perguntas personalizadas;
-   outros campos disponibilizados pelo formulário.

### Contexto de aquisição

-   provider: Meta;
-   plataforma/origem: Facebook ou Instagram, quando identificável;
-   `leadgen_id`;
-   identificador da página;
-   identificador do formulário;
-   identificador do anúncio, quando disponível;
-   identificador do conjunto de anúncios, quando disponível;
-   identificador da campanha, quando disponível;
-   nomes da campanha, conjunto e anúncio, quando disponíveis;
-   data/hora de submissão.

Os campos não disponibilizados pela API devem permanecer nulos. A
ausência de metadados publicitários não pode impedir a importação de uma
lead válida.

------------------------------------------------------------------------

# 6. Normalização, duplicados e ligação ao CRM

## 6.1. Identidade do evento externo

O identificador externo `leadgen_id` deve ser preservado. A combinação
do provider e identificador externo deve possuir uma garantia de
unicidade na base de dados, adequada ao modelo multiempresa.

O processamento deve ser idempotente: receber ou processar novamente o
mesmo evento não pode criar uma segunda lead nem duplicar atividades.

## 6.2. Correspondência com contactos existentes

Antes de criar uma nova lead, verificar:

1.  se o evento externo já foi processado;
2.  se existe contacto correspondente pelo telefone;
3.  se existe contacto correspondente pelo e-mail.

A comparação deve considerar normalização de telefone e e-mail e
respeitar o âmbito da empresa.

## 6.3. Política de duplicados

A existência de um contacto com o mesmo telefone ou e-mail não deve
provocar a perda silenciosa da nova oportunidade.

A política final deve ser definida após diagnóstico do CRM e pode
contemplar:

-   associar a nova origem a um contacto ou lead existente;
-   registar uma nova atividade de aquisição;
-   preservar a submissão e as respostas do formulário;
-   encaminhar casos ambíguos para tratamento manual;
-   impedir a criação repetida do mesmo evento externo.

Não sobrescrever dados existentes nem eliminar histórico comercial sem
regras explícitas e aprovadas.

## 6.4. Separação entre Marketing e CRM

Marketing deverá permitir consultar a origem e o contexto de aquisição.
O CRM continuará a ser a fonte operacional para acompanhamento
comercial, responsável, estado, atividades e evolução da oportunidade.

Não criar um registo comercial independente em Marketing. A área Leads
de Marketing deverá consultar ou referenciar os registos do CRM e os
eventos de aquisição associados.

------------------------------------------------------------------------

# 7. Campanhas e desempenho

## 7.1. Consulta de campanhas

A primeira versão poderá consultar e apresentar campanhas e metadados
disponibilizados pela Meta, desde que as permissões e endpoints
necessários estejam aprovados.

Distinguir claramente:

-   dados obtidos diretamente da Meta;
-   dados derivados pelo OSFlow;
-   dados não disponíveis;
-   dados ainda não sincronizados.

Não assumir que a integração inicial inclui criação, edição, publicação
ou gestão de orçamento de campanhas. Essas capacidades ficam fora do
âmbito inicial, salvo aprovação posterior.

## 7.2. Métricas

Na primeira versão, priorizar métricas verificáveis:

-   número de leads recebidas;
-   leads por página e formulário;
-   leads por campanha, quando identificável;
-   evolução temporal das captações;
-   estado de processamento;
-   correspondência com registos CRM.

Métricas financeiras e de conversão, como investimento, CPL, custo por
visita, custo por angariação e ROAS, dependem de dados adicionais,
atribuição consistente e integração com os resultados comerciais. Devem
ser introduzidas apenas quando houver dados suficientes e regras de
cálculo documentadas.

------------------------------------------------------------------------

# 8. Monitorização, histórico e recuperação

O módulo deve permitir acompanhar o ciclo de vida de cada evento e
importação.

Informação mínima:

-   data/hora;
-   empresa;
-   página;
-   formulário;
-   identificador externo;
-   campanha e anúncio, quando disponíveis;
-   estado;
-   resultado;
-   número de tentativas;
-   mensagem de erro segura e útil;
-   referência à lead criada ou associada, quando aplicável.

Estados funcionais propostos:

-   Recebida;
-   Em processamento;
-   Importada;
-   Associada a registo existente;
-   Duplicada;
-   Pendente;
-   Erro;
-   Ignorada.

Implementar:

-   retry limitado;
-   backoff progressivo;
-   classificação de erros transitórios e permanentes;
-   prevenção de processamento concorrente duplicado;
-   recuperação manual autorizada;
-   reconciliação de eventos quando necessário.

Não registar tokens, segredos ou dados pessoais desnecessários em logs.
Definir política de retenção para eventos e registos operacionais.

------------------------------------------------------------------------

# 9. Modelo de dados --- orientação inicial

O modelo definitivo depende do diagnóstico das tabelas e padrões
existentes. As entidades abaixo são conceitos funcionais, não uma ordem
para criar tabelas sem verificar redundâncias.

  -----------------------------------------------------------------------
  Entidade proposta                   Responsabilidade
  ----------------------------------- -----------------------------------
  `marketing_integrations` ou         Ligações externas por empresa e
  equivalente                         provider

  `marketing_accounts` ou equivalente Contas externas associadas, quando
                                      necessárias

  `marketing_pages` ou equivalente    Páginas autorizadas e respetivo
                                      estado

  `marketing_forms` ou equivalente    Formulários monitorizados

  `marketing_campaigns` ou            Metadados de campanhas consultadas,
  equivalente                         se necessários

  `marketing_webhook_events` ou       Eventos recebidos e respetivo
  equivalente                         processamento

  `marketing_lead_imports` ou         Controlo da importação e ligação ao
  equivalente                         CRM

  `marketing_sync_logs` ou            Registos operacionais e erros
  equivalente
  -----------------------------------------------------------------------

Os nomes são indicativos. A decisão final deve respeitar os padrões
reais do projeto e considerar uma estrutura genérica por provider,
evitando tabelas excessivamente específicas da Meta quando uma abstração
comum fizer sentido.

Requisitos:

-   associação inequívoca à empresa;
-   identificação do provider;
-   índices para consultas operacionais;
-   restrições de unicidade;
-   integridade referencial;
-   timestamps consistentes;
-   RLS adequada;
-   separação entre dados operacionais e segredos.

Os tokens devem ser armazenados num mecanismo protegido no backend. O
desenho deve impedir que utilizadores comuns os leiam por consultas
diretas ou APIs geradas automaticamente.

------------------------------------------------------------------------

# 10. Permissões e controlo de acesso

O módulo deve integrar-se no sistema central de permissões do OSFlow.
Não criar um RBAC independente.

Permissões funcionais propostas, sujeitas à adaptação à nomenclatura
real do projeto:

  -----------------------------------------------------------------------
  Código proposto                     Capacidade
  ----------------------------------- -----------------------------------
  `marketing.view`                    Consultar o módulo

  `marketing.campaigns.view`          Consultar campanhas

  `marketing.platforms.view`          Consultar plataformas e ligações

  `marketing.platforms.connect`       Iniciar uma ligação externa

  `marketing.platforms.manage`        Gerir configurações de plataformas

  `marketing.forms.manage`            Gerir formulários monitorizados

  `marketing.sync`                    Executar sincronizações ou
                                      recuperações

  `marketing.leads.view`              Consultar leads de Marketing e
                                      respetivo contexto

  `marketing.performance.view`        Consultar indicadores de desempenho

  `marketing.logs.view`               Consultar histórico e erros

  `marketing.platforms.disconnect`    Desconectar contas
  -----------------------------------------------------------------------

Os identificadores são propostas e devem ser adaptados ao padrão de
nomenclatura efetivamente utilizado pelo RBAC existente.

Regras obrigatórias:

-   A visibilidade do menu e das ações depende das permissões.
-   As operações são novamente autorizadas no backend.
-   RLS protege os dados por empresa e pelas regras aplicáveis.
-   As permissões devem ser registadas e atribuídas através dos
    mecanismos existentes.
-   A ausência de um botão no frontend nunca é considerada uma medida de
    segurança suficiente.

------------------------------------------------------------------------

# 11. UX/UI e responsividade

O módulo deve nascer responsivo e adaptativo. Não será aceite uma versão
exclusivamente desktop com adaptação posterior.

Respeitar o design system e os padrões atuais do OSFlow: tipografia,
cores, espaçamentos, componentes, estados, navegação e comportamento de
drawers e modais.

## 11.1. Desktop

-   navegação interna clara;
-   indicadores em cards;
-   tabelas completas com filtros e pesquisa;
-   configurações organizadas;
-   drawers laterais para criação e edição;
-   confirmações em modais centrados.

## 11.2. Tablet

-   grelhas e cards reorganizados;
-   tabelas adaptadas ou com scroll horizontal controlado;
-   áreas de toque adequadas;
-   navegação sem sobreposição de conteúdo.

## 11.3. Mobile

-   layout vertical;
-   cards empilhados;
-   ações principais acessíveis;
-   formulários adaptados ao ecrã;
-   listagens em formato compacto;
-   drawers adaptados a ecrã praticamente completo;
-   nenhuma dependência de scroll horizontal para a utilização normal.

## 11.4. Estados de interface

Desenhar e implementar estados de:

-   carregamento;
-   vazio/sem ligação;
-   ligação em curso;
-   ligação concluída;
-   autorização expirada;
-   erro recuperável;
-   erro permanente;
-   sincronização em curso;
-   importação concluída.

Não alterar o layout global do OSFlow para introduzir este módulo.

------------------------------------------------------------------------

# 12. Privacidade e conformidade

Considerar desde o desenho:

-   RGPD e legislação aplicável;
-   finalidade e fundamento jurídico do tratamento;
-   transparência e informação ao titular;
-   retenção e eliminação de dados;
-   exercício dos direitos dos titulares;
-   revogação de autorizações;
-   requisitos de Data Deletion da Meta;
-   gestão de pedidos de eliminação e desassociação;
-   minimização de dados pessoais.

O preenchimento de um formulário publicitário não deve ser interpretado
automaticamente como consentimento para qualquer comunicação ou
finalidade posterior. A utilização comercial dos dados deve respeitar a
informação apresentada ao titular e o fundamento jurídico aplicável.

------------------------------------------------------------------------

# 13. Etapas de desenvolvimento e critérios de saída

Cada etapa deve começar com diagnóstico específico, ter impacto avaliado
e terminar com validação documentada.

## Etapa 0 --- Diagnóstico direcionado

**Objetivo:** identificar os pontos de integração do novo módulo com a
arquitetura existente, sem repetir uma análise geral do OSFlow.

Investigar exclusivamente:

-   ponto de entrada para adicionar Marketing ao menu e às rotas;
-   mecanismo existente para registar permissões no RBAC;
-   padrões de páginas ou módulos de configurações e integrações;
-   mecanismo de criação e distribuição de leads que deverá ser
    reutilizado;
-   estrutura existente para origem das leads;
-   uma Edge Function ou integração externa que sirva de referência;
-   componentes e padrões responsivos adequados ao módulo.

**Entregável:** relatório objetivo com caminhos de ficheiros, funções,
tabelas e evidências; proposta de implementação mínima; lacunas, riscos
e dependências.

**Critério de saída:** pontos de integração identificados e impactos
conhecidos. Nenhuma alteração funcional nesta etapa.

## Etapa 1 --- Fundação do módulo Marketing

**Objetivo:** criar a estrutura de navegação e interface.

Implementar:

-   entrada individual Marketing no menu;
-   rota e página principal;
-   navegação interna;
-   controlo de permissões;
-   layouts desktop, tablet e mobile;
-   estados vazios e de carregamento;
-   área Plataformas preparada para Meta Ads.

**Critério de saída:** módulo navegável, responsivo e protegido, ainda
que sem ligação efetiva à Meta.

## Etapa 2 --- Dados e segurança

**Objetivo:** preparar a infraestrutura persistente.

Implementar, após aprovação do modelo:

-   migrations;
-   tabelas e relacionamentos necessários;
-   índices e restrições;
-   RLS;
-   permissões RBAC;
-   armazenamento protegido de tokens;
-   auditoria.

**Critério de saída:** isolamento multiempresa e autorização validados
por testes.

## Etapa 3 --- Autenticação Meta

**Objetivo:** permitir que cada empresa ligue a sua conta.

Implementar:

-   OAuth;
-   callback seguro;
-   gestão e renovação de tokens, conforme suportado;
-   consulta e seleção de páginas;
-   consulta e seleção de formulários;
-   reconexão e desconexão.

**Critério de saída:** ligação funcional em ambiente de
desenvolvimento/teste, com credenciais e permissões adequadas.

## Etapa 4 --- Webhooks e receção de eventos

**Objetivo:** receber notificações da Meta.

Implementar:

-   verificação do endpoint;
-   validação de assinatura;
-   receção e validação de eventos;
-   associação à ligação e empresa;
-   persistência idempotente;
-   processamento assíncrono.

**Critério de saída:** evento de teste recebido, validado, persistido e
encaminhado corretamente.

## Etapa 5 --- Importação e integração CRM

**Objetivo:** transformar eventos em leads operacionais.

Implementar:

-   recuperação dos dados pela Graph API;
-   normalização;
-   deduplicação;
-   criação ou associação no CRM;
-   identificação da origem;
-   distribuição;
-   histórico de atividades;
-   consulta contextual em Marketing.

**Critério de saída:** lead de teste corretamente criada ou associada,
com origem preservada e sem duplicação.

## Etapa 6 --- Campanhas e monitorização

**Objetivo:** permitir consulta operacional da aquisição e assegurar
controlo técnico.

Implementar, dentro dos dados e permissões disponíveis:

-   consulta de campanhas e metadados;
-   histórico de eventos e importações;
-   indicadores de captação;
-   logs;
-   classificação de erros;
-   retry;
-   recuperação autorizada;
-   reconciliação complementar.

**Critério de saída:** dados de campanha disponíveis quando suportados
pela API; falhas simuladas recuperadas sem duplicidade e com histórico
auditável.

## Etapa 7 --- Validação e produção

**Objetivo:** preparar a disponibilização comercial.

Validar:

-   segurança e isolamento;
-   RBAC e RLS;
-   OAuth e Webhooks;
-   importação e deduplicação;
-   integração CRM;
-   responsividade;
-   performance;
-   testes automatizados e regressão;
-   build de produção;
-   App Review e acessos necessários da Meta;
-   configuração e observabilidade de produção.

**Critério de saída:** critérios de aceitação cumpridos e autorização da
Meta obtida para o cenário de produção.

------------------------------------------------------------------------

# 14. Metodologia obrigatória de trabalho

Todas as intervenções devem seguir o fluxo de desenvolvimento
estabelecido no projeto:

**DIAGNOSIS → IMPACT → IMPLEMENTATION MINIMAL → VALIDATION → TEST**

Regras:

1.  Não implementar antes de diagnosticar.
2.  Não presumir nomes de tabelas, colunas, funções, permissões ou
    componentes.
3.  Não criar estruturas redundantes quando já existir mecanismo
    reutilizável.
4.  Avaliar o impacto em módulos existentes antes de alterar serviços
    partilhados.
5.  Não modificar UX de módulos existentes sem necessidade justificada.
6.  Não contornar RBAC, RLS ou isolamento multiempresa.
7.  Não executar migrations destrutivas sem justificação, revisão e
    validação.
8.  Implementar apenas o âmbito necessário à etapa em curso.
9.  Executar testes direcionados e regressão adequada.
10. Registar decisões, ficheiros alterados, migrations, testes e
    limitações.
11. Atualizar este documento quando uma decisão estrutural for alterada.
12. Não avançar para a etapa seguinte enquanto os critérios de saída da
    etapa atual não estiverem cumpridos.
13. Controlar o esforço de análise do Copilot: investigar apenas os
    ficheiros diretamente relacionados com a questão da etapa, evitando
    varrimentos gerais ou repetidos do repositório.

# 15. Testes e critérios globais de aceitação

## Funcionalidade

-   Uma empresa consegue ligar autonomamente a sua conta Meta.
-   Consegue selecionar páginas e formulários.
-   Consegue ativar e suspender a captação.
-   Uma submissão válida é importada automaticamente.
-   A origem e os metadados disponíveis são preservados.
-   A lead fica disponível no CRM.
-   O contexto de aquisição pode ser consultado no módulo Marketing.

## Segurança

-   A Empresa A não acede a dados da Empresa B.
-   Utilizadores sem permissão não acedem ao módulo nem executam
    operações protegidas.
-   Tokens não ficam expostos no frontend ou em logs.
-   Eventos não autenticados ou inválidos são rejeitados.
-   As operações de backend validam empresa e autorização.

## Integridade

-   O mesmo `leadgen_id` não cria duas importações.
-   Falhas podem ser recuperadas sem duplicação.
-   Contactos existentes são tratados segundo a política aprovada.
-   Dados existentes e histórico comercial não são sobrescritos
    indevidamente.
-   Eventos e resultados são auditáveis.
-   Marketing não cria um segundo registo comercial independente do CRM.

## Responsividade

-   Desktop validado;
-   tablet validado;
-   mobile validado.

## Estabilidade

-   testes unitários e de integração aplicáveis;
-   testes de segurança e isolamento;
-   testes de regressão;
-   build de produção;
-   tratamento de limites, timeouts e erros da API.

------------------------------------------------------------------------

# 16. Definição de conclusão

O primeiro lançamento do OSFlow Marketing será considerado concluído
quando uma empresa conseguir:

1.  Aceder ao módulo Marketing, de acordo com as suas permissões.
2.  Abrir a área Plataformas.
3.  Ligar autonomamente a sua conta Meta.
4.  Selecionar páginas e formulários.
5.  Ativar a captação automática.
6.  Receber leads no CRM sem exportação ou importação manual.
7.  Consultar no Marketing a origem e os dados de aquisição disponíveis.
8.  Acompanhar o estado das importações e os erros.
9.  Recuperar falhas de forma controlada.
10. Gerir ligações e autorizações dentro das permissões atribuídas.

**Resultado esperado:** um módulo Marketing independente, seguro,
multiempresa, responsivo, auditável e preparado para incorporar
múltiplas plataformas de aquisição, mantendo o CRM como fonte
operacional das oportunidades comerciais.

------------------------------------------------------------------------

# 17. Registo de decisões e alterações

Manter este registo atualizado durante o desenvolvimento.

  ------------------------------------------------------------------------
  Versão            Data              Alteração          Observação
  ----------------- ----------------- ------------------ -----------------
  1.0               17/12/2026        Documento inicial  Referência
                                      centrado na        anterior
                                      integração Meta
                                      Ads

  2.0               17/12/2026        Reposicionamento   Meta Ads passa a
                                      para módulo        ser a primeira
                                      independente       integração; Leads
                                      OSFlow Marketing   permanece no CRM
  ------------------------------------------------------------------------

## Referências oficiais

Consultar sempre a documentação vigente da Meta antes de implementar
endpoints, permissões ou requisitos de revisão:

-   [Meta for Developers](https://developers.facebook.com/)
-   [Marketing API --- Lead
    Ads](https://developers.facebook.com/docs/marketing-api/guides/lead-ads/)
-   [Graph API
    Webhooks](https://developers.facebook.com/docs/graph-api/webhooks/)
-   [Graph API ---
    documentação](https://developers.facebook.com/docs/graph-api/)

> A documentação e as versões da API da Meta podem mudar. A
> implementação deve fixar e validar uma versão suportada da Graph API,
> em vez de depender de pressupostos ou exemplos desatualizados.
