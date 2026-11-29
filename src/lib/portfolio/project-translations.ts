import type { Locale } from "@/lib/i18n";
import type { PortfolioProject } from "./projects";

const copy = {
  "ai-slop-checker": {
    fr: { category: "Produits IA", status: "En ligne", description: "Un produit d'analyse qui examine sites web, textes, documents et captures d'écran pour repérer des signaux de faible qualité ou de génération automatique.", overview: "AI Slop Checker analyse plusieurs formats de contenu à l'aide d'heuristiques, d'éléments observables et de recommandations, sans présenter un score comme une preuve d'auteur.", role: "Création du produit", stage: "En ligne", action: "Visiter le produit", details: ["L'analyse web examine les empreintes de constructeurs, le HTML, les signaux de conception et le texte de la page.", "L'analyse de texte combine huit moteurs heuristiques pondérés, avec score rapide, indicateurs par paragraphe et plan d'amélioration.", "Les documents PDF, DOCX, TXT et Markdown sont extraits avant l'analyse.", "L'analyse des captures d'écran traite les signaux visuels dans le navigateur.", "L'API applique des limites d'entrée, une limitation de débit et des protections lors de la récupération des URL."], externalLabel: "Voir le code sur GitHub" },
    es: { category: "Productos de IA", status: "Disponible", description: "Un producto de análisis que examina sitios web, textos, documentos y capturas para detectar señales de baja calidad o generación automática.", overview: "AI Slop Checker analiza contenido en varios formatos mediante heurísticas, evidencias observables y recomendaciones, sin presentar una puntuación como prueba de autoría.", role: "Creación del producto", stage: "Disponible", action: "Visitar producto", details: ["El análisis web revisa huellas de constructores, HTML, señales de diseño y texto de la página.", "El análisis de texto combina ocho motores heurísticos ponderados, con puntuación rápida, indicadores por párrafo y plan de mejora.", "Los documentos PDF, DOCX, TXT y Markdown se extraen antes del análisis.", "El análisis de capturas procesa señales visuales en el navegador.", "La API aplica límites de entrada, limitación de solicitudes y protecciones al obtener URL."], externalLabel: "Ver código en GitHub" }
  },
  "blueprint-ai": {
    fr: { category: "Outils pour développeurs", status: "En développement", description: "Un système d'architecture produit assisté par l'IA qui transforme des idées logicielles en plans recherchés, structurés et prêts à être mis en œuvre.", overview: "Blueprint AI est développé comme un assistant d'architecture produit réunissant recherche, clarification, décisions structurées, génération documentaire, révision indépendante et approbation humaine.", role: "Produit et ingénierie", stage: "En développement", action: "Voir les détails du projet", details: ["Le plan couvre exigences, parcours utilisateurs, périmètre, règles métier, conception, architecture, données, API, sécurité, tests et livraison.", "Les agents sont séparés entre recherche, clarification, aide à la décision, génération et révision indépendante.", "L'architecture prévoit des workflows durables avec Inngest et un état persistant dans PostgreSQL.", "Le système distingue informations vérifiées, hypothèses, recommandations et décisions approuvées.", "Le projet est toujours en développement."], externalLabel: "Voir le code sur GitHub" },
    es: { category: "Herramientas para desarrolladores", status: "En desarrollo", description: "Un sistema de arquitectura de producto asistido por IA que convierte ideas de software en planes investigados, estructurados y listos para implementar.", overview: "Blueprint AI se desarrolla como un asistente de arquitectura que reúne investigación, aclaraciones, decisiones estructuradas, generación documental, revisión independiente y aprobación humana.", role: "Producto e ingeniería", stage: "En desarrollo", action: "Ver detalles del proyecto", details: ["El plan abarca requisitos, recorridos de usuario, alcance, reglas de negocio, diseño, arquitectura, datos, API, seguridad, pruebas y entrega.", "Los agentes se separan en investigación, aclaración, apoyo a decisiones, generación y revisión independiente.", "La arquitectura contempla flujos duraderos con Inngest y estado persistente en PostgreSQL.", "El sistema distingue información verificada, supuestos, recomendaciones y decisiones aprobadas.", "El proyecto sigue en desarrollo."], externalLabel: "Ver código en GitHub" }
  },
  agentschat: {
    fr: { category: "Agents IA", status: "Expérimental", description: "Un espace de travail expérimental pour agents IA associant une expérience conversationnelle à un runtime d'exécution distinct.", overview: "AgentsChat explore une couche produit pour travailler avec des agents IA dans une interface de discussion. L'application gère comptes, conversations et autorisations ; Hermes reste une dépendance d'exécution séparée.", role: "Projet indépendant", stage: "Expérimental", action: "Voir les détails du projet", details: ["Le dépôt contient des applications web et API ainsi qu'une authentification et des conversations via Supabase.", "L'API expose les opérations de conversation et une interface runtime avec un adaptateur Hermes.", "L'architecture sépare les responsabilités du produit de celles du runtime d'agents.", "Le projet reste expérimental et aucune disponibilité en production n'est revendiquée."], externalLabel: "Voir le dépôt GitHub" },
    es: { category: "Agentes de IA", status: "Experimental", description: "Un espacio experimental de agentes de IA que combina una experiencia conversacional con un entorno de ejecución independiente.", overview: "AgentsChat explora una capa de producto para trabajar con agentes mediante una interfaz de chat. La aplicación gestiona cuentas, conversaciones y permisos; Hermes es una dependencia de ejecución separada.", role: "Proyecto independiente", stage: "Experimental", action: "Ver detalles del proyecto", details: ["El repositorio contiene aplicaciones web y API, autenticación y conversaciones mediante Supabase.", "La API ofrece operaciones de conversación y una interfaz de ejecución con un adaptador Hermes.", "La arquitectura separa las responsabilidades del producto de las del entorno de ejecución.", "El proyecto sigue siendo experimental y no se afirma que esté disponible en producción."], externalLabel: "Ver repositorio de GitHub" }
  },
  prismbyte: {
    fr: { category: "Publication web", status: "En ligne", description: "Une publication éditoriale indépendante aidant les fondateurs solo et les petites entreprises à prendre de meilleures décisions sur l'IA, le SaaS, l'automatisation et les logiciels.", overview: "Prismbyte est un site éditorial consacré à l'éducation logicielle pratique, avec des articles sur l'IA et le SaaS, l'automatisation et le dépannage.", role: "Produit et développement du site", stage: "En ligne", action: "Visiter le site", details: ["Astro Content Collections structure les articles et génère les pages de catégories, de listes et d'articles.", "Le site comprend métadonnées canoniques, Open Graph et X, données structurées, sitemap XML et robots.txt.", "Un Worker Cloudflare gère les redirections d'affiliation configurées avec des composants de divulgation.", "La publication est en ligne ; la présence d'une interface ne prouve pas qu'une intégration commerciale est active."], externalLabel: "Voir le code sur GitHub" },
    es: { category: "Publicación web", status: "Disponible", description: "Una publicación editorial independiente que ayuda a fundadores y pequeñas empresas a decidir mejor sobre IA, SaaS, automatización y software.", overview: "Prismbyte es un sitio editorial dedicado a la educación práctica sobre software, con artículos sobre IA y SaaS, automatización y resolución de problemas.", role: "Producto y desarrollo del sitio", stage: "Disponible", action: "Visitar sitio", details: ["Astro Content Collections estructura artículos y genera páginas de categorías, listados y artículos individuales.", "El sitio incluye metadatos canónicos, Open Graph y X, datos estructurados, sitemap XML y robots.txt.", "Un Worker de Cloudflare gestiona redirecciones de afiliados configuradas con componentes de divulgación.", "La publicación está disponible; la presencia de una interfaz no demuestra que una integración comercial esté activa."], externalLabel: "Ver código en GitHub" }
  },
  "n8n-workflow-vault": {
    fr: { category: "Automatisation", status: "Expérimental", description: "Une archive versionnée d'exports n8n et d'expériences d'automatisation, notamment des workflows de passerelle IA et d'ingénierie logicielle.", overview: "Le n8n Workflow Vault organise les définitions exportées en instantanés datés pour les examiner, les améliorer et les récupérer via Git.", role: "Conception de workflows et automatisation", stage: "Expérimental", action: "Voir les détails du projet", details: ["L'archive comprend une passerelle IA configurable compatible avec les API de chat OpenAI.", "Elle contient une expérience de département d'ingénierie logicielle avec des rôles spécialisés.", "D'autres expériences de publication sociale et d'automatisation sont organisées par date d'export.", "La sauvegarde quotidienne est l'objectif prévu, mais sa fiabilité continue n'est pas confirmée sans historique d'exécution vérifié."], externalLabel: "Voir le dépôt de workflows" },
    es: { category: "Automatización", status: "Experimental", description: "Un archivo versionado de exportaciones n8n y experimentos de automatización, incluidos flujos de puerta de enlace de IA e ingeniería de software.", overview: "n8n Workflow Vault organiza definiciones exportadas en instantáneas fechadas para revisarlas, mejorarlas y recuperarlas mediante Git.", role: "Diseño de flujos y automatización", stage: "Experimental", action: "Ver detalles del proyecto", details: ["El archivo incluye una puerta de enlace de IA configurable compatible con API de chat de OpenAI.", "Contiene un experimento de departamento de ingeniería de software con roles especializados.", "Otros experimentos de publicación social y automatización se organizan por fecha de exportación.", "La copia de seguridad diaria es el objetivo previsto, pero no se confirma su fiabilidad continua sin historial de ejecución verificado."], externalLabel: "Ver repositorio de flujos" }
  },
  "ai-engineering-rag": {
    fr: { category: "Ingénierie IA", status: "Expérience d'apprentissage", description: "Un prototype Python qui explore l'ingestion de documents, les embeddings, la recherche vectorielle et les réponses LLM fondées sur le contexte.", overview: "Ce dépôt documente une expérimentation pratique d'un pipeline RAG utilisant un magasin vectoriel local et un endpoint de modèle compatible OpenAI.", role: "Prototype d'apprentissage", stage: "Expérimental", action: "Voir les détails du projet", details: ["Le script extrait le texte d'un PDF, le découpe en fragments qui se chevauchent et génère des embeddings.", "ChromaDB stocke les fragments et les vecteurs pour la recherche sémantique.", "Un exemple RAG en ligne de commande récupère un fragment de contexte et demande au modèle de répondre à partir de celui-ci.", "L'endpoint FastAPI n'est pas connecté au pipeline RAG ; ce n'est pas un service de production."], externalLabel: "Voir le code sur GitHub" },
    es: { category: "Ingeniería de IA", status: "Experimento de aprendizaje", description: "Un prototipo en Python que explora ingestión de documentos, embeddings, recuperación vectorial y respuestas LLM basadas en contexto.", overview: "Este repositorio documenta una exploración práctica de un flujo RAG con una base vectorial local y un endpoint de modelo compatible con OpenAI.", role: "Prototipo de aprendizaje", stage: "Experimental", action: "Ver detalles del proyecto", details: ["El script extrae texto de un PDF, lo divide en fragmentos solapados y genera embeddings.", "ChromaDB almacena fragmentos y vectores para la recuperación semántica.", "Un ejemplo RAG de línea de comandos recupera contexto y solicita al modelo responder a partir de él.", "El endpoint FastAPI aún no está conectado al flujo de recuperación; no es un servicio de producción."], externalLabel: "Ver código en GitHub" }
  }
} as const;

const haCopy: Record<string, Partial<PortfolioProject>> = {
  "ai-slop-checker": {
    category: "Kayayyakin AI", status: "Aiki yanzu",
    description: "Samfurin nazari da ke duba shafukan yanar gizo, rubutu, takardu da hotunan allo domin gano alamun abun ciki mara inganci ko wanda aka samar ta atomatik.",
    overview: "AI Slop Checker yana nazarin nau'o'in abun ciki daban-daban ta amfani da heuristics, alamun da ake iya gani da shawarwari. Maki ba hujjar wanda ya rubuta abun ciki ba ne.",
    role: "Gina samfur", stage: "Aiki yanzu", action: "Ziyarci samfurin",
    details: [
      "Nazarin yanar gizo yana duba alamun kayan gini, HTML, tsarin zane da rubutun shafi.",
      "Nazarin rubutu yana haɗa injunan heuristics guda takwas masu ma'auni, tare da maki, alamun kowane sakin layi da shirin ingantawa.",
      "Ana fitar da rubutu daga PDF, DOCX, TXT da Markdown kafin nazari.",
      "Nazarin hotunan allo yana duba alamun gani a cikin burauza.",
      "API tana amfani da iyakokin shigarwa, rage yawan buƙatu da kariya yayin karɓar URL."
    ],
    externalLabel: "Duba lambar a GitHub"
  },
  "blueprint-ai": {
    category: "Kayan aikin masu haɓakawa", status: "Ana haɓakawa",
    description: "Tsarin tsara gine-ginen samfur da AI ke taimakawa, wanda ke mayar da ra'ayoyin software zuwa tsare-tsare da aka bincika, aka tsara kuma aka shirya don aiwatarwa.",
    overview: "Blueprint AI mataimakin tsara samfur ne da ke haɗa bincike, fayyace buƙatu, yanke shawara mai tsari, samar da takardu, nazari mai zaman kansa da amincewar mutum.",
    role: "Samfur da injiniya", stage: "Ana haɓakawa", action: "Duba cikakkun bayanai",
    details: [
      "Tsarin ya ƙunshi buƙatu, hanyoyin masu amfani, iyaka, dokokin kasuwanci, zane, gine-gine, bayanai, API, tsaro, gwaji da fitarwa.",
      "An raba wakilai zuwa bincike, fayyace buƙatu, taimakon yanke shawara, samar da takardu da nazari mai zaman kansa.",
      "Gine-ginen yana shirin amfani da workflows masu ɗorewa da bayanan PostgreSQL.",
      "Tsarin yana bambanta bayanan da aka tabbatar, zato, shawarwari da yanke shawarar da aka amince da su.",
      "Har yanzu ana haɓaka aikin."
    ],
    externalLabel: "Duba lambar a GitHub"
  },
  agentschat: {
    category: "Wakilan AI", status: "Na gwaji",
    description: "Wurin gwaji na wakilan AI da ke haɗa tattaunawa da injin gudanarwa mai zaman kansa.",
    overview: "AgentsChat yana binciken hanyar amfani da wakilan AI ta hanyar tattaunawa. Manhajar tana kula da asusu, tattaunawa da izini; Hermes kuma injin gudanarwa ne dabam.",
    role: "Aikin kansa", stage: "Na gwaji", action: "Duba cikakkun bayanai",
    details: [
      "Ma'ajiyar lambar ta ƙunshi manhajojin yanar gizo da API, tantance mai amfani da tattaunawa ta Supabase.",
      "API tana bayar da ayyukan tattaunawa da haɗin injin gudanarwa na Hermes.",
      "Gine-ginen yana raba nauyin samfur daga na injin gudanar da wakilai.",
      "Aikin gwaji ne; ba a tabbatar da samuwarsa a samarwa ba."
    ],
    externalLabel: "Duba ma'ajiyar GitHub"
  },
  prismbyte: {
    category: "Wallafar yanar gizo", status: "Aiki yanzu",
    description: "Wallafar labarai mai zaman kanta da ke taimaka wa masu kafa kasuwanci da ƙananan kamfanoni wajen yanke shawara kan AI, SaaS, automation da software.",
    overview: "Prismbyte shafin wallafa ne kan ilimin software na aikace-aikace, tare da labarai kan AI da SaaS, automation da gyaran matsaloli.",
    role: "Samfur da haɓaka shafi", stage: "Aiki yanzu", action: "Ziyarci shafin",
    details: [
      "Astro Content Collections yana tsara labarai da samar da shafukan rukuni, jerin labarai da cikakkun shafuka.",
      "Shafin yana da canonical metadata, Open Graph da X, structured data, XML sitemap da robots.txt.",
      "Cloudflare Worker yana kula da hanyoyin affiliate da aka tsara tare da bayanin bayyana dangantaka.",
      "Wallafar tana aiki; kasancewar fuskar amfani ba ta tabbatar da cewa haɗin kasuwanci yana aiki ba."
    ],
    externalLabel: "Duba lambar a GitHub"
  },
  "n8n-workflow-vault": {
    category: "Automation", status: "Na gwaji",
    description: "Taskar workflows na n8n da aka fitar tare da gwaje-gwajen automation, ciki har da ayyukan AI da injiniyan software.",
    overview: "n8n Workflow Vault yana tsara workflows da aka fitar cikin hotunan ajiya masu kwanan wata domin dubawa, ingantawa da dawo da su ta Git.",
    role: "Tsarin workflows da automation", stage: "Na gwaji", action: "Duba cikakkun bayanai",
    details: [
      "Taskar ta ƙunshi hanyar haɗa AI mai daidaitawa da API na chat masu dacewa da OpenAI.",
      "Tana ƙunshe da gwajin sashen injiniyan software mai matsayin aiki na musamman.",
      "An tsara sauran gwaje-gwajen wallafa a kafafen sada zumunta da automation bisa ranar fitarwa.",
      "Ajiyar yau da kullum ita ce manufa, amma ba a tabbatar da ci gaba da aiki ba sai an duba tarihin gudanarwa."
    ],
    externalLabel: "Duba ma'ajiyar workflows"
  },
  "ai-engineering-rag": {
    category: "Injiniyan AI", status: "Samfurin koyon aiki",
    description: "Samfurin Python da ke binciken shigar da takardu, embeddings, binciken vector da amsoshin LLM bisa mahallin bayanai.",
    overview: "Wannan ma'ajiyar tana nuna gwajin gina tsarin RAG ta amfani da ma'ajiyar vector ta gida da endpoint na model mai dacewa da OpenAI.",
    role: "Samfurin koyon aiki", stage: "Na gwaji", action: "Duba cikakkun bayanai",
    details: [
      "Script yana fitar da rubutu daga PDF, ya raba shi zuwa gutsuttsura masu haɗuwa sannan ya samar da embeddings.",
      "ChromaDB yana adana gutsuttsura da vectors domin binciken ma'ana.",
      "Misalin RAG na command line yana samo mahallin bayanai sannan ya nemi model ya amsa bisa wannan mahalli.",
      "Har yanzu ba a haɗa endpoint na FastAPI da tsarin RAG ba; ba sabis na samarwa ba ne."
    ],
    externalLabel: "Duba lambar a GitHub"
  }
};

export function getLocalizedProject<T extends PortfolioProject>(project: T, locale: Locale) {
  if (locale === "en") return project;
  if (locale === "ha") return { ...project, ...haCopy[project.slug] };
  const localized = copy[project.slug as keyof typeof copy]?.[locale];
  return localized ? { ...project, ...localized } : project;
}
