import { useEffect, useMemo } from "react";
import logo from "../assets/logo.png";
import "./LegalPage.css";

export const LEGAL_ROUTES = {
  "/privacidade": { document: "privacy", language: "pt" },
  "/en/privacy": { document: "privacy", language: "en" },
  "/termos": { document: "terms", language: "pt" },
  "/en/terms": { document: "terms", language: "en" },
  "/eliminacao-de-dados": { document: "deletion", language: "pt" },
  "/en/data-deletion": { document: "deletion", language: "en" },
};

export function getLegalRoute(pathname) {
  if (typeof pathname !== "string") return null;

  const normalized = pathname
    .split(/[?#]/)[0]
    .trim()
    .toLowerCase()
    .replace(/\/+$/, "");

  return LEGAL_ROUTES[normalized || "/"] || null;
}

const privacyContent = {
  pt: {
    title: "Política de Privacidade",
    eyebrow: "Informação sobre dados pessoais",
    summary:
      "Esta página explica, em linguagem clara, como o OSFlow trata dados pessoais no âmbito do projeto e dos seus serviços. A descrição jurídica e operacional encontra-se em revisão institucional.",
    status: "Estado: versão institucional em preparação",
    updated: "Preparação: 20 de dezembro de 2026",
    sections: [
      {
        id: "responsavel",
        title: "1. Responsável pelo tratamento",
        paragraphs: [
          "O promotor do projeto OSFlow é uma pessoa singular. Os seus dados de identificação jurídica completa e responsável formal continuam pendentes de confirmação.",
          "Morada de referência: Porto, Portugal, 4050-213. O endereço completo, entidade jurídica, NIF, representante e restantes elementos legais serão publicados quando confirmados.",
        ],
        bullets: [
          "Contacto de privacidade: privacy@osflow.pt",
          "Responsável indicado neste documento: pessoa singular promotora do projeto OSFlow",
        ],
      },
      {
        id: "ambito",
        title: "2. Âmbito desta política",
        paragraphs: [
          "Esta política aplica-se ao website público, à plataforma OSFlow, às comunicações comerciais, aos pedidos de demonstração, às contas de utilizador e às integrações utilizadas pelo projeto.",
          "Os dados podem ser tratados em contextos distintos: dados de utilizadores da plataforma, dados introduzidos por clientes ou agências no CRM e dados relacionados com redes sociais, portais imobiliários ou outros fornecedores.",
        ],
      },
      {
        id: "funcoes",
        title: "3. Funções de responsável pelo tratamento e subcontratante",
        paragraphs: [
          "A classificação depende da relação concreta. O OSFlow atua como responsável pelo tratamento dos dados de conta, utilização da plataforma, segurança e contactos comerciais associados ao serviço.",
          "Numa relação SaaS em que uma agência ou empresa utiliza o OSFlow para gerir dados comerciais e CRM próprios, essa entidade é responsável pelo tratamento da operação. O OSFlow atua como subcontratante nesses dados e trata-os apenas segundo instruções documentadas desse cliente.",
          "Cada cliente mantém as instruções, autorizações e avisos necessários aos titulares dos dados que introduz ou importa.",
        ],
      },
      {
        id: "categorias",
        title: "4. Categorias de dados",
        paragraphs: [
          "Podem ser tratados dados de identificação e contacto, credenciais técnicas, perfil profissional, dados de empresa, dados de utilização, registos de segurança e dados de faturação ou administração.",
          "O CRM pode conter dados relativos a leads, clientes, imóveis, mensagens, atividades, documentos e outras informações fornecidas pelos utilizadores. A sua natureza, sensibilidade e volume dependem da utilização feita por cada cliente.",
          "Dados técnicos podem incluir endereço IP, identificadores de sessão, dispositivo, navegador, sistema operativo, logs, eventos de utilização e informações semelhantes necessárias ao funcionamento seguro.",
        ],
      },
      {
        id: "fontes",
        title: "5. Fontes dos dados",
        paragraphs: [
          "Os dados podem ser fornecidos diretamente pelo titular, pelo cliente da plataforma, por serviços de autenticação, por formulários públicos, por integrações autorizadas ou por sistemas utilizados pela operação.",
        ],
      },
      {
        id: "finalidades",
        title: "6. Finalidades do tratamento",
        paragraphs: [
          "Os dados podem ser utilizados para criar e administrar contas, fornecer funcionalidades CRM, aplicar permissões e controlo de acesso, prestar suporte, prevenir abuso e fraude, manter a segurança, cumprir requisitos legais e melhorar a plataforma.",
          "Dados submetidos em pedidos comerciais podem ser utilizados para responder ao pedido, organizar demonstrações e prestar apoio à contratação. Comunicações adicionais só devem ocorrer com base adequada e respeitando as escolhas do titular.",
        ],
      },
      {
        id: "bases",
        title: "7. Bases jurídicas",
        paragraphs: [
          "Conforme o contexto, o tratamento pode basear-se em execução de contrato, diligências pré-contratuais, consentimento, obrigação legal ou interesse legítimo do projeto ou de uma organização cliente.",
          "Interesses legítimos podem incluir segurança da plataforma, prevenção de fraude, conservação de evidência, melhoria técnica e gestão razoável da relação comercial. Os direitos e interesses dos titulares prevalecem quando aplicável.",
        ],
      },
      {
        id: "crm",
        title: "8. Dados dos clientes e dados do CRM",
        paragraphs: [
          "Dados inseridos pelos clientes no CRM são usados, em princípio, para disponibilizar a funcionalidade contratada e para as operações autorizadas pela organização responsável.",
          "O OSFlow não pretende assumir como sua a finalidade comercial de dados que pertencem à operação de um cliente. A organização cliente deve informar os titulares e garantir uma base adequada para recolha, importação e utilização.",
        ],
      },
      {
        id: "integracoes",
        title: "9. Integrações e plataformas externas",
        paragraphs: [
          "A plataforma pode integrar-se com serviços e plataformas externas, incluindo funcionalidades relacionadas com Meta, redes sociais, publicidade, CRM, portais imobiliários e correio eletrónico.",
          "Os dados enviados ou recebidos dependem das autorizações concedidas pelo utilizador ou empresa, das licenças técnicas disponíveis e da configuração ativa. Cada integração deve ser desativada ou revogada pelos meios adequados antes de presumir que deixou de haver acesso.",
        ],
      },
      {
        id: "destinatarios",
        title: "10. Destinatários e fornecedores",
        paragraphs: [
          "Os dados podem ser acedidos por pessoas autorizadas do projeto, prestadores técnicos, fornecedores de infraestrutura, autenticação, comunicação, análise ou suporte e pelas entidades integradas escolhidas pelo cliente.",
          "A lista completa de subcontratantes, contratos e localização dos fornecedores será publicada após a consolidação institucional.",
        ],
      },
      {
        id: "transferencias",
        title: "11. Transferências internacionais",
        paragraphs: [
          "A utilização de fornecedores em serviços digitais pode implicar tratamento fora de Portugal ou do Espaço Económico Europeu. Quando aplicável, deverão ser utilizadas salvaguardas adequadas exigidas pela legislação aplicável.",
          "A localização definitiva dos dados e das cópias técnicas ainda não está publicada porque depende da infraestrutura contratada e das integrações efetivamente ativadas.",
        ],
      },
      {
        id: "conservacao",
        title: "12. Conservação e eliminação",
        paragraphs: [
          "Os prazos de conservação serão definidos em função da operação concreta e poderão considerar segurança, faturação, suporte, obrigação legal, resolução de incidentes ou continuidade da relação contratual.",
          "Os pedidos de eliminação devem ser enviados através da página de eliminação ou por privacy@osflow.pt. A eliminação será aplicada nos sistemas sob controlo da entidade responsável, podendo existir cópias temporárias, logs ou retenções legais.",
        ],
      },
      {
        id: "seguranca",
        title: "13. Segurança da informação",
        paragraphs: [
          "Devem ser aplicadas medidas técnicas e organizativas proporcionais ao risco, incluindo controlo de acessos, autenticação, segregação de informação, registos e práticas de segurança.",
          "Nenhum sistema pode garantir segurança absoluta. Utilizadores e clientes são responsáveis pela proteção das suas credenciais e pela utilização autorizada de dispositivos e integrações.",
        ],
      },
      {
        id: "cookies",
        title: "14. Cookies e tecnologias semelhantes",
        paragraphs: [
          "O website e a plataforma podem utilizar cookies ou armazenamento local estritamente necessários ao funcionamento, segurança, sessão e preferências.",
          "A utilização efetiva de ferramentas de análise, publicidade ou rastreamento depende da respetiva configuração, aviso e base legal. Os fornecedores e funcionalidades efetivamente utilizados serão documentados nesta política.",
        ],
      },
      {
        id: "direitos",
        title: "15. Direitos dos titulares",
        paragraphs: [
          "Nos termos aplicáveis, o titular pode solicitar acesso, retificação, apagamento, restrição, portabilidade, oposição e informações sobre decisões automatizadas.",
          "Quando o titular é utilizador ou cliente do OSFlow, pode contactar privacy@osflow.pt. Quando os dados foram fornecidos pela operação de outra organização, essa organização pode ser responsável pelo tratamento e o pedido deverá ser encaminhado conforme indicado.",
        ],
      },
      {
        id: "contacto",
        title: "16. Reclamações, atualizações e contacto",
        paragraphs: [
          "Sem prejuízo de outros meios de contacto, os pedidos sobre privacidade podem ser enviados para privacy@osflow.pt. Os dados pendentes de identificação do responsável ou da entidade jurídica serão atualizados assim que confirmados.",
          "Pode também apresentar reclamação à autoridade de controlo competente em Portugal, a Comissão Nacional de Proteção de Dados (CNPD), sem prejuízo do direito de contactar diretamente o responsável.",
          "Esta política pode ser atualizada para refletir alterações reais ao projeto, fornecedores, integrações ou requisitos legais. A versão disponível nesta página deve ser consultada antes de assumir condições anteriores.",
        ],
      },
    ],
  },
  en: {
    title: "Privacy Policy",
    eyebrow: "Personal data information",
    summary:
      "This page explains in clear language how OSFlow processes personal data within the project and its services. The legal and operational description is under institutional review.",
    status: "Status: institutional draft in preparation",
    updated: "Draft date: 20 December 2026",
    sections: [
      {
        id: "responsible",
        title: "1. Data controller",
        paragraphs: [
          "The OSFlow project promoter is a natural person. The person's complete legal identity and formal responsible entity remain pending confirmation.",
          "Reference address: Porto, Portugal, 4050-213. The full street address, legal entity, tax identification number, representative and other legal particulars will be published once confirmed.",
        ],
        bullets: [
          "Privacy contact: privacy@osflow.pt",
          "Responsible party identified in this document: natural person promoting the OSFlow project",
        ],
      },
      {
        id: "scope",
        title: "2. Scope of this policy",
        paragraphs: [
          "This policy applies to the public website, the OSFlow platform, commercial communications, demonstration requests, user accounts and integrations used by the project.",
          "Data may be processed in distinct contexts: platform user data, data entered by customers or agencies in the CRM, and data connected to social networks, real-estate portals or other providers.",
        ],
      },
      {
        id: "roles",
        title: "3. Controller and processor roles",
        paragraphs: [
          "The classification depends on the concrete relationship. OSFlow may act as controller for platform-use data, accounts, security and commercial contacts.",
          "When OSFlow provides the platform to an agency or company for its operations, that organization may act as controller of commercial and CRM data, while OSFlow normally acts as processor on its behalf.",
          "Each customer must maintain the notices, authorizations and instructions required for data subjects whose data it enters or imports.",
        ],
      },
      {
        id: "categories",
        title: "4. Data categories",
        paragraphs: [
          "Data may include identity and contact details, technical credentials, professional profile, company data, usage data, security records, and billing or administrative data.",
          "The CRM may contain lead, customer, property, message, activity, document and other information supplied by users. Its nature, sensitivity and volume depend on how each customer uses the system.",
          "Technical data may include IP address, session identifiers, device, browser, operating system, logs, usage events and similar information required for secure operation.",
        ],
      },
      {
        id: "sources",
        title: "5. Data sources",
        paragraphs: [
          "Data may be supplied directly by the data subject, by the platform customer, by authentication services, public forms, authorized integrations or systems used in the customer's operations.",
        ],
      },
      {
        id: "purposes",
        title: "6. Processing purposes",
        paragraphs: [
          "Data may be used to create and administer accounts, provide CRM features, apply permissions and access controls, provide support, prevent abuse and fraud, maintain security, comply with legal requirements and improve the platform.",
          "Data submitted through commercial requests may be used to respond to the request, arrange demonstrations and support contracting. Additional communications should occur only on an appropriate legal basis and respect the data subject's choices.",
        ],
      },
      {
        id: "bases",
        title: "7. Legal bases",
        paragraphs: [
          "Depending on context, processing may rely on contract performance, pre-contractual steps, consent, legal obligations or legitimate interests of the project or a customer organization.",
          "Legitimate interests may include platform security, fraud prevention, evidence preservation, technical improvement and reasonable management of the commercial relationship. Data subject rights and interests prevail where applicable.",
        ],
      },
      {
        id: "crm",
        title: "8. Customer and CRM data",
        paragraphs: [
          "Data entered by customers in the CRM is, in principle, used to provide the contracted functionality and operations authorized by the responsible organization.",
          "OSFlow does not intend to claim the commercial purpose of data belonging to a customer's operations as its own. The customer organization must inform data subjects and ensure an appropriate basis for collection, import and use.",
        ],
      },
      {
        id: "integrations",
        title: "9. Integrations and external platforms",
        paragraphs: [
          "The platform may integrate with external services and platforms, including Meta, social networks, advertising, CRM, real-estate portals and email services.",
          "Data sent or received depends on the permissions granted by the user or company, available technical licenses and active configuration. An integration must be disconnected or revoked through the appropriate mechanism before access is presumed to have ended.",
        ],
      },
      {
        id: "recipients",
        title: "10. Recipients and providers",
        paragraphs: [
          "Data may be accessed by authorized project personnel, technical providers, infrastructure, authentication, communications, analytics or support providers, and external organizations selected by the customer.",
          "The complete subprocessor list, contracts and provider locations will be published after institutional consolidation.",
        ],
      },
      {
        id: "transfers",
        title: "11. International transfers",
        paragraphs: [
          "Use of digital providers may involve processing outside Portugal or the European Economic Area. Where applicable, appropriate safeguards required by applicable law should be used.",
          "The final location of data and technical copies is not yet published because it depends on contracted infrastructure and integrations that are actually enabled.",
        ],
      },
      {
        id: "retention",
        title: "12. Retention and deletion",
        paragraphs: [
          "Retention periods will be defined according to the actual operation and may account for security, billing, support, legal obligations, incident resolution or continuity of the contractual relationship.",
          "Deletion requests should be sent through the deletion page or to privacy@osflow.pt. Deletion will be applied to systems controlled by the responsible entity, while temporary copies, logs or legal retention may remain.",
        ],
      },
      {
        id: "security",
        title: "13. Information security",
        paragraphs: [
          "Technical and organizational measures proportionate to risk should be applied, including access control, authentication, data segregation, audit records and security practices.",
          "No system can guarantee absolute security. Users and customers remain responsible for protecting credentials and for authorized use of devices and integrations.",
        ],
      },
      {
        id: "cookies",
        title: "14. Cookies and similar technologies",
        paragraphs: [
          "The website and platform may use cookies or local storage that are strictly necessary for operation, security, sessions and preferences.",
          "Analytics, advertising or tracking tools are used only when their configuration, notice and legal basis are in place. The providers and features actually used will be documented in this policy.",
        ],
      },
      {
        id: "rights",
        title: "15. Data subject rights",
        paragraphs: [
          "Where applicable, a data subject may request access, rectification, erasure, restriction, portability, objection and information about automated decisions.",
          "For an OSFlow user or customer, contact privacy@osflow.pt. If the data was supplied by another organization's operation, that organization may be the responsible controller and the request should be directed accordingly.",
        ],
      },
      {
        id: "contact",
        title: "16. Complaints, updates and contact",
        paragraphs: [
          "Privacy requests may be sent to privacy@osflow.pt. Details pending confirmation of the responsible party or legal entity will be updated once confirmed.",
          "You may also lodge a complaint with the competent supervisory authority in Portugal, the Comissão Nacional de Proteção de Dados (CNPD), without prejudice to contacting the responsible party directly.",
          "This policy may be updated to reflect genuine changes to the project, providers, integrations or legal requirements. The version displayed on this page should be checked rather than assuming older terms.",
        ],
      },
    ],
  },
};

const termsContent = {
  pt: {
    title: "Termos de Utilização",
    eyebrow: "Condições da plataforma",
    summary:
      "Este documento estabelece uma base provisória para utilização do OSFlow. Condições comerciais, pagamentos, garantias e informação jurídica específica continuam pendentes de definição formal.",
    status: "Estado: versão institucional em preparação",
    updated: "Preparação: 20 de dezembro de 2026",
    sections: [
      { id: "objeto", title: "1. Objeto e aplicabilidade", paragraphs: ["Os presentes termos regulam a utilização do website, da plataforma OSFlow e das funcionalidades disponibilizadas a utilizadores e organizações.", "O acesso ou utilização pressupõe que o utilizador tem autorização da organização que lhe concedeu a conta."] },
      { id: "natureza", title: "2. Natureza do serviço", paragraphs: ["O OSFlow é um projeto de plataforma SaaS destinado a apoiar organização comercial, gestão de leads, operação imobiliária, integração de ferramentas e acompanhamento de atividades.", "O conjunto de funcionalidades efetivamente contratado ou disponibilizado pode variar. A simples publicação desta página não cria um direito de acesso a qualquer módulo adicional."] },
      { id: "condicoes-comerciais", title: "3. Condições comerciais", paragraphs: ["Preços, períodos de faturação, IVA, moedas, descontos, garantias de volume, condições de renovação e regras de reembolso ainda precisam de definição formal.", "Nenhum valor ou promessa comercial deve ser interpretado exclusivamente destas páginas. Os termos aplicáveis devem constar da proposta, contrato ou pedido de ativação aprovado."] },
      { id: "elegibilidade", title: "4. Elegibilidade e autorização", paragraphs: ["O utilizador declara que possui idade e capacidade necessárias para usar o serviço no contexto aplicável e que atua dentro da autorização da organização responsável.", "Contas individuais não podem ser usadas por terceiros não autorizados ou para finalidades contrárias à legislação ou a estes termos."] },
      { id: "conta", title: "5. Conta e credenciais", paragraphs: ["A organização responsável deve designar utilizadores, atribuir funções e rever periodicamente acessos.", "Cada utilizador é responsável por credenciais seguras, pela utilização adequada da sessão e pela comunicação imediata de suspeita de utilização indevida."] },
      { id: "obrigacoes", title: "6. Obrigações dos utilizadores", paragraphs: ["Os utilizadores devem prestar informação verdadeira, cumprir instruções operacionais, respeitar direitos de terceiros e utilizar a plataforma apenas para finalidades legítimas.", "É proibido tentar contornar controlo de acesso, executar automações abusivas, interferir com disponibilidade, aceder indevidamente a dados ou introduzir conteúdo ilícito."] },
      { id: "dados-crm", title: "7. Dados do CRM e responsabilidade da organização", paragraphs: ["A organização cliente determina a finalidade comercial dos dados de leads, clientes, imóveis e contactos que introduz ou importa.", "Cada organização é responsável por obter bases e notificações adequadas, respeitar consentimentos, aplicar minimização e confirmar que pode enviar dados ao OSFlow e às integrações ativadas."] },
      { id: "integracoes", title: "8. Integrações com terceiros", paragraphs: ["Funcionalidades podem depender de fornecedores externos, APIs, credenciais ou permissões de contas associadas.", "O utilizador deve verificar licenças, limites de uso e políticas do fornecedor antes de ativar uma integração. O OSFlow não controla alterações, indisponibilidade ou regras externas."] },
      { id: "meta", title: "9. Meta e plataformas sociais", paragraphs: ["Sempre que Meta, Facebook, Instagram ou serviços associados sejam utilizados, o utilizador ou organização deve possuir autorização necessária e cumprir as políticas aplicáveis.", "Dados obtidos através de integrações devem ser usados apenas dentro das permissões concedidas e no contexto declarado. Pode ser necessário revogar a ligação na conta Meta e também solicitar remoção ao OSFlow."] },
      { id: "disponibilidade", title: "10. Disponibilidade e manutenção", paragraphs: ["Os serviços podem sofrer manutenção, atualizações, incidentes, limitações de fornecedor ou indisponibilidades temporárias.", "O nível formal de disponibilidade, procedimentos de continuidade e compromissos de suporte ainda não foram definidos em termos públicos ou contratuais verificáveis."] },
      { id: "propriedade", title: "11. Propriedade intelectual", paragraphs: ["Marca, interface, software, documentação e elementos associados ao OSFlow pertencem ao respetivo titular ou encontram-se sob licença adequada.", "Os dados e materiais fornecidos pela organização continuam sob os direitos aplicáveis dessa organização, sem transferência de propriedade apenas pelo facto de serem processados na plataforma."] },
      { id: "pagamentos", title: "12. Pagamentos, faturação e alteração de plano", paragraphs: ["A ativação, cobrança, renovação, suspensão por falta de pagamento e regras de alteração de plano dependem de proposta ou contrato formal ainda a publicar.", "Até essa formalização, preço, período mínimo, taxa, data de faturação e política de devolução não são apresentados como condições vigentes."] },
      { id: "suspensao", title: "13. Suspensão e cessação", paragraphs: ["O acesso pode ser suspenso por risco de segurança, utilização não autorizada, incumprimento, exigência legal ou encerramento programado de uma integração.", "A organização deve resolver qualquer procedimento de exportação, transferência ou eliminação antes do encerramento, respeitando os prazos e limitações aplicáveis."] },
      { id: "garantias", title: "14. Exclusão de garantias", paragraphs: ["A plataforma é disponibilizada com caráter comercial em desenvolvimento, sem promessas não escritas de resultado, vendas, conversões ou precisão absoluta.", "Sem prejuízo de direitos que não possam ser excluídos, não se garantem ausência integral de erros, compatibilidade futura ou resultados específicos."] },
      { id: "responsabilidade", title: "15. Responsabilidade", paragraphs: ["Nada nesta página pretende limitar responsabilidade que a lei não permita limitar.", "Sujeito ao enquadramento aplicável, o projeto não assume responsabilidade por decisões comerciais do utilizador, conteúdo introduzido por terceiros, alterações de fornecedores externos ou indisponibilidade fora do seu controlo razoável. Eventuais limites ou exclusões devem constar de contrato formal."] },
      { id: "alteracoes", title: "16. Alterações destes termos", paragraphs: ["Os termos poderão ser atualizados para refletir funcionalidades reais, obrigações legais ou alterações contratuais.", "A utilização posterior deverá ser feita após consulta da versão em vigor. Quando uma alteração exigir consentimento ou acordo adicional, essa formalidade será requerida separadamente."] },
      { id: "lei-contato", title: "17. Lei, foro e contacto", paragraphs: ["Aplicam-se as regras legais obrigatórias aplicáveis à relação e à proteção dos utilizadores. Legislação, foro competente e dados da entidade contratante continuam pendentes de confirmação institucional.", "Dúvidas sobre estes termos podem ser enviadas para privacy@osflow.pt. O endereço fiscal, sede, NIF e entidade jurídica serão publicados quando confirmados."] },
    ],
  },
  en: {
    title: "Terms of Use",
    eyebrow: "Platform terms",
    summary:
      "This document provides a provisional basis for using OSFlow. Commercial conditions, payments, warranties and specific legal information remain pending formal definition.",
    status: "Status: institutional draft in preparation",
    updated: "Draft date: 20 December 2026",
    sections: [
      { id: "scope", title: "1. Subject and applicability", paragraphs: ["These terms govern use of the website, the OSFlow platform and features made available to users and organizations.", "Access or use presupposes that the user is authorized by the organization that granted the account."] },
      { id: "nature", title: "2. Service nature", paragraphs: ["OSFlow is a SaaS platform project intended to support commercial organization, lead management, real-estate operations, tool integrations and activity tracking.", "The set of features actually contracted or made available may vary. Publication of this page alone does not create a right to access any additional module."] },
      { id: "commercial", title: "3. Commercial terms", paragraphs: ["Prices, billing periods, VAT, currencies, discounts, volume commitments, renewal terms and refund rules still require formal definition.", "No commercial value or promise should be inferred exclusively from these pages. Applicable terms must appear in an approved proposal, contract or activation request."] },
      { id: "eligibility", title: "4. Eligibility and authorization", paragraphs: ["The user represents that they have the age and capacity required to use the service in the applicable context and act within the responsible organization's authorization.", "Individual accounts may not be used by unauthorized third parties or for purposes contrary to law or these terms."] },
      { id: "account", title: "5. Account and credentials", paragraphs: ["The responsible organization should assign users, roles and periodically review access.", "Each user is responsible for secure credentials, appropriate use of sessions and prompt notice of suspected misuse."] },
      { id: "duties", title: "6. User obligations", paragraphs: ["Users must provide accurate information, follow operational instructions, respect third-party rights and use the platform only for legitimate purposes.", "It is prohibited to bypass access controls, run abusive automation, interfere with availability, improperly access data or introduce unlawful content."] },
      { id: "crm", title: "7. CRM data and organizational responsibility", paragraphs: ["The customer organization determines the commercial purpose of lead, customer, property and contact data entered or imported.", "Each organization is responsible for obtaining adequate bases and notices, respecting consent, applying minimization and confirming that it may send data to OSFlow and enabled integrations."] },
      { id: "integrations", title: "8. Third-party integrations", paragraphs: ["Features may depend on external providers, APIs, credentials or permissions for linked accounts.", "The user must verify licenses, usage limits and provider policies before activating an integration. OSFlow does not control external changes, outages or rules."] },
      { id: "meta", title: "9. Meta and social platforms", paragraphs: ["Whenever Meta, Facebook, Instagram or associated services are used, the user or organization must hold the necessary authorization and comply with applicable policies.", "Data obtained through integrations must be used only within granted permissions and the declared context. It may be necessary to revoke the connection in Meta and separately request removal from OSFlow."] },
      { id: "availability", title: "10. Availability and maintenance", paragraphs: ["Services may experience maintenance, updates, incidents, provider limitations or temporary outages.", "The formal availability level, continuity procedures and support commitments have not yet been defined in verifiable public or contractual terms."] },
      { id: "ip", title: "11. Intellectual property", paragraphs: ["The OSFlow brand, interface, software, documentation and associated elements belong to the relevant owner or are used under an appropriate license.", "Data and materials supplied by the organization remain subject to that organization's applicable rights; processing on the platform alone does not transfer ownership."] },
      { id: "payments", title: "12. Payments, billing and plan changes", paragraphs: ["Activation, charging, renewal, suspension for non-payment and plan-change rules depend on formal proposals or contracts that still need publication.", "Until formalized, prices, minimum periods, taxes, billing dates and refund policies are not presented as active terms."] },
      { id: "termination", title: "13. Suspension and termination", paragraphs: ["Access may be suspended for security risk, unauthorized use, breach, legal requirement or planned closure of an integration.", "The organization should complete export, transfer or deletion procedures before closure, subject to applicable periods and limitations."] },
      { id: "disclaimers", title: "14. Disclaimers", paragraphs: ["The platform is delivered as a commercial service in development, without unwritten promises of results, sales, conversions or absolute accuracy.", "Without affecting rights that cannot be excluded, uninterrupted operation, future compatibility or specific outcomes are not guaranteed."] },
      { id: "liability", title: "15. Liability", paragraphs: ["Nothing in this page is intended to limit liability that law prohibits limiting.", "Subject to applicable law, the project is not responsible for a user's commercial decisions, third-party content, external-provider changes or outages outside reasonable control. Any limits or exclusions should appear in a formal contract."] },
      { id: "changes", title: "16. Changes to these terms", paragraphs: ["These terms may be updated to reflect real features, legal obligations or contractual changes.", "Later use should follow the version in force. If a change requires consent or additional agreement, that formality will be requested separately."] },
      { id: "law-contact", title: "17. Governing law and contact", paragraphs: ["Mandatory legal rules applicable to the relationship and to user protection apply. Governing law, jurisdiction and contracting entity details remain pending institutional confirmation.", "Questions about these terms may be sent to privacy@osflow.pt. The tax address, registered office, tax number and legal entity will be published once confirmed."] },
    ],
  },
};

const deletionContent = {
  pt: {
    title: "Eliminação de Dados",
    eyebrow: "Pedido de apagamento",
    summary:
      "Esta página explica como solicitar a eliminação ou esclarecimento sobre dados associados ao OSFlow. Também distingue o pedido informativo da implementação técnica de um callback de eliminação exigido por uma plataforma externa.",
    status: "Estado: canal de pedidos em preparação",
    updated: "Preparação: 20 de dezembro de 2026",
    sections: [
      { id: "natureza", title: "1. Natureza do pedido", paragraphs: ["Pode pedir eliminação de dados da conta, dados inseridos na plataforma ou dados associados a uma integração ligada ao seu utilizador ou organização.", "O pedido não elimina automaticamente dados controlados por outra entidade, dados necessários por obrigação legal ou dados que devam ser preservados para segurança, auditoria ou resolução de incidentes."] },
      { id: "canais", title: "2. Canais de pedido", paragraphs: ["Envie o pedido para privacy@osflow.pt com o assunto “Pedido de eliminação de dados”.", "Uma página de formulário dedicada pode ser criada depois da definição dos processos de identidade e resposta. Até lá, o email é o canal público indicado nesta versão institucional."] },
      { id: "identificacao", title: "3. Informações para identificar o pedido", paragraphs: ["Indique nome, email da conta, organização ou empresa associada, tipo de dados e qualquer referência útil à conta, lead, integração ou plataforma externa.", "Não envie palavras-passe, documentos sensíveis ou tokens. Dados necessários à autenticação ou revogação devem ser solicitados por um canal seguro após a identificação inicial."] },
      { id: "verificacao", title: "4. Verificação da identidade", paragraphs: ["Antes de eliminar dados, a entidade responsável pode solicitar verificação razoável da identidade ou da autorização do representante da organização.", "A verificação serve para evitar eliminação indevida de dados de terceiros. A documentação técnica definitiva ainda precisa de ser definida."] },
      { id: "alcance", title: "5. Alcance da eliminação", paragraphs: ["Uma eliminação pode abranger dados de perfil, sessão, preferências, registos operacionais da conta e dados CRM que estejam sob controlo OSFlow, conforme o papel da plataforma no caso concreto.", "Dados CRM podem continuar sob controlo da organização cliente. Nesse caso, o pedido poderá ser encaminhado a essa entidade."] },
      { id: "meta", title: "6. Meta e dados de integrações", paragraphs: ["Para dados associados a Meta, Facebook, Instagram ou contas de anúncios/páginas, indique a ligação pretendida e revogue a integração nas definições da plataforma Meta sempre que possível.", "Revogar o acesso externo e pedir eliminação ao OSFlow são ações distintas. Podem continuar dados armazenados pela Meta ou por fornecedores externos dentro dos respetivos limites e políticas."] },
      { id: "callback", title: "7. Callback de eliminação do utilizador", paragraphs: ["Esta página é informativa e não constitui um endpoint Meta de Eliminação de Dados do Utilizador, nem prova que existe um callback técnico publicado.", "Qualquer endpoint, código de confirmação, verificação de assinatura e URL pública será publicado apenas após implementação e validação."] },
      { id: "retencao", title: "8. Cópias, backups e retenções", paragraphs: ["Poderá existir eliminação faseada em bases operacionais, cópias temporárias, backups, logs e registos sujeitos a obrigação legal.", "Os prazos concretos dependem da infraestrutura, do tipo de dados e das obrigações aplicáveis e serão comunicados quando estiverem definidos."] },
      { id: "resposta", title: "9. Resposta e acompanhamento", paragraphs: ["Após receber o pedido, o OSFlow deverá confirmar a receção, verificar o âmbito, identificar a entidade responsável e comunicar o resultado ou a necessidade de informação adicional.", "O OSFlow não pode garantir um prazo de resposta enquanto o serviço jurídico e operacional não estiver formalmente definido. O pedido continua sujeito à verificação e à capacidade técnica existente."] },
      { id: "limitacoes", title: "10. Limitações e acompanhamento", paragraphs: ["Dados sob controlo de outra organização, dados apenas disponíveis na plataforma externa ou dados sujeitos a obrigação legal podem não estar elimináveis pelo simples pedido ao OSFlow.", "Os dados pendentes de identificação jurídica da entidade promotora serão atualizados assim que confirmados. Para acompanhar ou corrigir um pedido, utilize privacy@osflow.pt."] },
    ],
  },
  en: {
    title: "Data Deletion",
    eyebrow: "Erasure request",
    summary:
      "This page explains how to request deletion or clarification for data associated with OSFlow. It also distinguishes an information request from the technical implementation of a deletion callback required by an external platform.",
    status: "Status: request channel in preparation",
    updated: "Draft date: 20 December 2026",
    sections: [
      { id: "nature", title: "1. Nature of the request", paragraphs: ["You may request deletion of account data, data entered in the platform or data associated with an integration linked to your user or organization.", "The request does not automatically delete data controlled by another entity, data required by law or data that must be preserved for security, audit or incident resolution."] },
      { id: "channels", title: "2. Request channels", paragraphs: ["Send the request to privacy@osflow.pt with the subject “Data deletion request”.", "A dedicated form may be created after identity and response processes are defined. Until then, email is the public channel stated in this institutional version."] },
      { id: "identification", title: "3. Information to identify the request", paragraphs: ["Provide your name, account email, associated organization or company, data type and any useful reference for the account, lead, integration or external platform.", "Do not send passwords, sensitive documents or tokens. Authentication or revocation details should be requested through a secure channel after initial identification."] },
      { id: "verification", title: "4. Identity verification", paragraphs: ["Before deleting data, the responsible entity may require reasonable verification of identity or authorization of the organization's representative.", "Verification prevents improper deletion of third-party data. The definitive technical procedure still needs to be defined."] },
      { id: "scope", title: "5. Deletion scope", paragraphs: ["Deletion may cover profile data, session data, preferences, account operational records and CRM data under OSFlow control, depending on the platform's role in the case.", "CRM data may remain under the customer organization's control. In that case, the request may be forwarded to that entity."] },
      { id: "meta", title: "6. Meta and integration data", paragraphs: ["For data associated with Meta, Facebook, Instagram or advertising/Page accounts, indicate the desired connection and revoke the integration in the Meta platform settings where possible.", "Revoking external access and requesting deletion from OSFlow are distinct actions. Data may remain with Meta or external providers within their own limits and policies."] },
      { id: "callback", title: "7. User deletion callback", paragraphs: ["This page is informational and does not constitute a Meta User Data Deletion endpoint, nor proof that a technical callback is published.", "Any endpoint, confirmation code, signature verification and public URL will be published only after implementation and validation."] },
      { id: "retention", title: "8. Copies, backups and retention", paragraphs: ["Deletion may occur in phases across operational databases, temporary copies, backups, logs and records subject to legal obligations.", "Concrete periods depend on infrastructure, data type and applicable obligations and will be communicated once defined."] },
      { id: "response", title: "9. Response and tracking", paragraphs: ["After receiving the request, OSFlow should confirm receipt, verify scope, identify the responsible entity and communicate the result or request additional information.", "OSFlow cannot guarantee a response period until the legal and operational service is formally defined. The request remains subject to verification and existing technical capacity."] },
      { id: "limitations", title: "10. Limitations and follow-up", paragraphs: ["Data controlled by another organization, data available only from an external platform or data subject to legal obligations may not be deletable merely because OSFlow receives the request.", "Details for which the promoter entity's legal identity is not confirmed will be updated once that information is verified. To follow up or correct a request, use privacy@osflow.pt."] },
    ],
  },
};

const routePair = {
  privacy: { pt: "/privacidade", en: "/en/privacy" },
  terms: { pt: "/termos", en: "/en/terms" },
  deletion: { pt: "/eliminacao-de-dados", en: "/en/data-deletion" },
};

function upsertMeta(name, content, attr = "name") {
  let element = document.querySelector(`meta[${attr}="${name}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attr, name);
    document.head.appendChild(element);
  }
  element.setAttribute("content", content);
}

function upsertLink(rel, href, hreflang) {
  let selector = `link[rel="${rel}"]`;
  if (hreflang) selector += `[hreflang="${hreflang}"]`;
  let element = document.querySelector(selector);
  if (!element) {
    element = document.createElement("link");
    element.setAttribute("rel", rel);
    if (hreflang) element.setAttribute("hreflang", hreflang);
    document.head.appendChild(element);
  }
  element.setAttribute("href", href);
}

function renderTextWithEmailLinks(text) {
  const email = "privacy@osflow.pt";
  const parts = text.split(email);
  const nodes = [];

  parts.forEach((part, index) => {
    if (part) nodes.push(part);
    if (index < parts.length - 1) {
      nodes.push(
        <a className="legal-email-link" href={`mailto:${email}`} key={`email-${index}`}>
          {email}
        </a>
      );
    }
  });

  return nodes;
}

export default function LegalPage(props = {}) {
  const detected = typeof window !== "undefined" ? getLegalRoute(window.location.pathname) : null;
  const documentType = props.document || props.documentType || props.type || props.kind || detected?.document || "privacy";
  const requestedLanguage = props.language || props.locale || props.lang || detected?.language || "pt";
  const language = requestedLanguage === "en" ? "en" : "pt";
  const contentMap = documentType === "terms" ? termsContent : documentType === "deletion" ? deletionContent : privacyContent;
  const content = contentMap[language] || contentMap.pt;
  const pairs = routePair[documentType] || routePair.privacy;

  const metadata = useMemo(() => {
    const titles = {
      privacy: {
        pt: "Política de Privacidade",
        en: "Privacy Policy",
      },
      terms: {
        pt: "Termos de Utilização",
        en: "Terms of Use",
      },
      deletion: {
        pt: "Eliminação de Dados",
        en: "Data Deletion",
      },
    };
    const descriptions = {
      privacy: {
        pt: "Informação institucional sobre tratamento de dados pessoais pelo OSFlow.",
        en: "Institutional information about personal data processing by OSFlow.",
      },
      terms: {
        pt: "Condições provisórias de utilização da plataforma OSFlow.",
        en: "Provisional terms for using the OSFlow platform.",
      },
      deletion: {
        pt: "Como solicitar a eliminação de dados associados ao OSFlow.",
        en: "How to request deletion of data associated with OSFlow.",
      },
    };
    return {
      title: `${titles[documentType]?.[language] || titles.privacy[language]} | OSFlow`,
      description: descriptions[documentType]?.[language] || descriptions.privacy[language],
    };
  }, [documentType, language]);

  useEffect(() => {
    document.documentElement.lang = language === "en" ? "en" : "pt-PT";
    document.title = metadata.title;
    upsertMeta("description", metadata.description);
    upsertMeta("og:title", metadata.title, "property");
    upsertMeta("og:description", metadata.description, "property");
    upsertMeta("og:url", `https://osflow.pt${pairs[language]}`, "property");
    upsertMeta("og:locale", language === "en" ? "en_GB" : "pt_PT", "property");
    upsertMeta("og:locale:alternate", language === "en" ? "pt_PT" : "en_GB", "property");
    upsertMeta("twitter:card", "summary");
    upsertMeta("twitter:title", metadata.title);
    upsertMeta("twitter:description", metadata.description);

    upsertLink("canonical", `https://osflow.pt${pairs[language]}`);
    upsertLink("alternate", "https://osflow.pt" + pairs.pt, "pt");
    upsertLink("alternate", "https://osflow.pt" + pairs.en, "en");
    upsertLink("alternate", "https://osflow.pt" + pairs.pt, "x-default");
  }, [language, metadata, pairs]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.location.hash) return undefined;

    let handle;
    const scrollToHash = () => {
      let sectionId;
      try {
        sectionId = decodeURIComponent(window.location.hash.slice(1));
      } catch {
        sectionId = window.location.hash.slice(1);
      }
      const section = document.getElementById(sectionId);
      if (section) {
        if (typeof section.scrollIntoView === "function") {
          section.scrollIntoView({ block: "start" });
        } else {
          section.scrollIntoView();
        }
      }
    };

    if (typeof window.requestAnimationFrame === "function") {
      handle = window.requestAnimationFrame(scrollToHash);
    } else {
      handle = window.setTimeout(scrollToHash, 0);
    }

    return () => {
      if (typeof window.requestAnimationFrame === "function" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(handle);
      } else {
        window.clearTimeout(handle);
      }
    };
  }, [documentType, language]);

  const homeLabel = language === "en" ? "Back to OSFlow" : "Voltar ao OSFlow";
  const contentsLabel = language === "en" ? "On this page" : "Nesta página";
  const requestLabel = language === "en" ? "Request data deletion" : "Solicitar eliminação de dados";
  const emailLabel = language === "en" ? "Send request" : "Enviar pedido";

  return (
    <div className="legal-root">
      <header className="legal-header">
        <div className="legal-shell legal-header-inner">
          <a className="legal-brand" href="https://osflow.pt" aria-label={homeLabel}>
            <img src={logo} alt="" />
            <span>{homeLabel}</span>
          </a>
          <nav className="legal-language" aria-label={language === "en" ? "Language" : "Idioma"}>
            <a href={pairs.pt} lang="pt" aria-current={language === "pt" ? "page" : undefined}>PT</a>
            <span aria-hidden="true">|</span>
            <a href={pairs.en} lang="en" aria-current={language === "en" ? "page" : undefined}>EN</a>
          </nav>
        </div>
      </header>

      <main>
        <section className="legal-hero">
          <div className="legal-shell">
            <p className="legal-eyebrow">{content.eyebrow}</p>
            <h1>{content.title}</h1>
            <p className="legal-summary">{content.summary}</p>
            <div className="legal-status-row">
              <span className="legal-status">{content.status}</span>
              <span className="legal-updated">{content.updated}</span>
            </div>
          </div>
        </section>

        <div className="legal-shell legal-layout">
          <aside className="legal-toc" aria-label={contentsLabel}>
            <p>{contentsLabel}</p>
            <nav>
              {content.sections.map((section) => (
                <a key={section.id} href={`#${section.id}`}>{section.title}</a>
              ))}
            </nav>
          </aside>

          <article className="legal-document">
            {documentType === "deletion" && (
              <div className="legal-request-card">
                <div>
                  <strong>{requestLabel}</strong>
                  <a className="legal-request-email" href="mailto:privacy@osflow.pt">
                    privacy@osflow.pt
                  </a>
                </div>
                <a
                  href={language === "en"
                    ? "mailto:privacy@osflow.pt?subject=Data%20deletion%20request"
                    : "mailto:privacy@osflow.pt?subject=Pedido%20de%20elimina%C3%A7%C3%A3o%20de%20dados"}
                >
                  {emailLabel}
                </a>
              </div>
            )}

            {content.sections.map((section) => (
              <section className="legal-section" id={section.id} key={section.id}>
                <h2>{section.title}</h2>
                {section.paragraphs?.map((paragraph) => (
                  <p key={paragraph}>{renderTextWithEmailLinks(paragraph)}</p>
                ))}
                {section.bullets && (
                  <ul>
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{renderTextWithEmailLinks(bullet)}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </article>
        </div>
      </main>

      <footer className="legal-footer">
        <div className="legal-shell legal-footer-inner">
          <p>© 2026 OSFlow</p>
          <nav aria-label={language === "en" ? "Legal links" : "Links legais"}>
            <a href={language === "en" ? "/en/privacy" : "/privacidade"}>
              {language === "en" ? "Privacy" : "Privacidade"}
            </a>
            <a href={language === "en" ? "/en/terms" : "/termos"}>
              {language === "en" ? "Terms" : "Termos"}
            </a>
            <a href={language === "en" ? "/en/data-deletion" : "/eliminacao-de-dados"}>
              {language === "en" ? "Data deletion" : "Eliminação de dados"}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
