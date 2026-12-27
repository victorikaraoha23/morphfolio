import Link from "next/link";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Code2, Github, MessageCircle,
  Layers3, MonitorSmartphone, PenLine, Sparkles, WandSparkles
} from "lucide-react";
import { getLocale } from "@/lib/i18n";
import { ThemeToggle } from "@/components/theme-toggle";

const copy = {
  en: {
    nav: ["How it works", "Features", "Publishing"], navFaq: "FAQ",
    eyebrow: "An original portfolio website, made with AI",
    headline: "Your work deserves\nits own point of view.",
    intro: "Describe the portfolio you want. MorphFolio turns your brief and verified professional information into an original website you can refine in conversation and publish when it is ready. GitHub is optional.",
    primary: "Explore the studio", secondary: "Sign in to workspace",
    note: "Private preview · Owner access by invitation",
    workspace: "Your workspace", updated: "Repository sync", connected: "Connected",
    projects: "Projects", profile: "Profile", design: "Design", publish: "Publishing",
    activity: "Recent repository activity", reviewed: "Ready for your review",
    projectOne: "Signal Board", projectOneMeta: "Next.js · TypeScript",
    projectTwo: "Open Source Toolkit", projectTwoMeta: "Python · FastAPI",
    projectThree: "Commerce API", projectThreeMeta: "Node.js · PostgreSQL",
    preview: "Portfolio preview", previewTag: "Illustrative workspace preview",
    previewTitle: "Thoughtful work, clearly presented.",
    previewText: "A clean, responsive home for the projects and experience that matter.",
    studioLabel: "Portfolio studio", draftLabel: "Private draft", directionLabel: "YOUR DIRECTION",
    directionText: "Create a confident, editorial portfolio. Give the introduction room to breathe and make the selected work feel unmistakably yours.",
    siteLabel: "WEBSITE PREVIEW", siteNav: "WORK   ABOUT   CONTACT", featuredWork: "Selected work", projectCardOne: "Product experience", projectCardTwo: "Digital systems",
    howEyebrow: "A simpler workflow", howTitle: "From a clear brief to a website that feels like yours.",
    howIntro: "Start with your vision, add the facts that matter, and let AI create an original website. Refine the result naturally before anything goes public.",
    step1: "Describe your vision", step1Text: "Tell MorphFolio who you are, what you do, and what kind of website you want. Start with a short brief or a detailed creative direction.",
    step2: "Create and refine", step2Text: "AI composes the pages, visual identity, and content presentation. Ask for changes in plain language; your verified facts and previous version stay protected.",
    step3: "Preview and publish", step3Text: "Inspect the real website, refine it across screen sizes, then publish a static site to a destination you control. Publishing is always your decision.",
    featureEyebrow: "Built for people with work worth showing", featureTitle: "Less portfolio maintenance. More useful control.",
    feature1: "Original by design", feature1Text: "No fixed templates or preset layouts. The AI chooses a distinct visual direction for your work and your brief.",
    feature2: "Natural-language editing", feature2Text: "Rework structure, typography, color, project storytelling, interactions, and motion through conversation.",
    feature3: "Grounded in your work", feature3Text: "Professional details come from your information and approved sources. MorphFolio does not invent credentials, clients, or outcomes.",
    feature4: "Your website, your control", feature4Text: "Publish a standalone static website to a destination you choose. Your source repositories and default branches remain untouched.",
    roadmap: "Available in private preview", template: "No templates. No design presets.", templateText: "MorphFolio is not a template catalogue. Each first generation starts from your brief; each later request can reshape the entire design without losing your content.",
    publishing: "Publish with GitHub Pages", publishingText: "When you are ready, publish your website as static files to a dedicated GitHub Pages branch. The live site runs independently of MorphFolio and your default branch stays untouched.",
    roadmapNote: "GitHub Pages publishing is available in the private preview. The first publish may require selecting the publishing branch once in your repository settings.",
    ctaEyebrow: "Built around your work", ctaTitle: "A better portfolio should not become another project to maintain.",
    ctaText: "Create an original portfolio, refine it with AI, and publish only when it is ready. MorphFolio is in private preview; sign in if your account has been authorized.",
    faqEyebrow: "Good to know", faqTitle: "A few things before you begin.", faq1: "Do I need GitHub?", faq1Text: "No. Start with a brief and add your professional information when you are ready. You can connect GitHub later to bring in verified project context.", faq2: "Will MorphFolio change my source code?", faq2Text: "No. Repository synchronization is read-only. Publishing writes generated website files only to the dedicated morphfolio-site branch in the repository you choose; your default branch stays untouched.", faq3: "Can I create an account?", faq3Text: "Not yet. MorphFolio is a private preview for the authorized owner account; public self-service signup is not enabled.", ctaButton: "Sign in to your workspace", footer: "An AI portfolio builder.", signIn: "Sign in"
  },
  fr: {
    nav: ["Fonctionnement", "Fonctionnalités", "Publication"], navFaq: "FAQ",
    eyebrow: "Un portfolio original, conçu avec l’IA",
    headline: "Votre travail mérite\nune vraie identité.",
    intro: "Décrivez le portfolio que vous imaginez. MorphFolio transforme votre brief et vos informations professionnelles vérifiées en un site original que vous pouvez affiner par conversation et publier lorsque vous le souhaitez. GitHub reste facultatif.",
    primary: "Voir le fonctionnement", secondary: "Connexion à l’espace",
    note: "Aperçu privé · Accès sur invitation uniquement",
    workspace: "Votre espace", updated: "Synchronisation des dépôts", connected: "Connecté",
    projects: "Projets", profile: "Profil", design: "Design", publish: "Publication",
    activity: "Activité récente des dépôts", reviewed: "À vérifier",
    projectOne: "Signal Board", projectOneMeta: "Next.js · TypeScript",
    projectTwo: "Open Source Toolkit", projectTwoMeta: "Python · FastAPI",
    projectThree: "Commerce API", projectThreeMeta: "Node.js · PostgreSQL",
    preview: "Aperçu du portfolio", previewTag: "Aperçu illustratif de l’espace",
    previewTitle: "Un travail réfléchi, clairement présenté.",
    previewText: "Un espace clair et adaptatif pour vos projets et expériences.",
    studioLabel: "Studio portfolio", draftLabel: "Brouillon privé", directionLabel: "VOTRE DIRECTION",
    directionText: "Créez un portfolio éditorial affirmé. Donnez de l’espace à votre présentation et une identité forte à vos projets.",
    siteLabel: "APERÇU DU SITE", siteNav: "PROJETS   À PROPOS   CONTACT", featuredWork: "Projets sélectionnés", projectCardOne: "Expérience produit", projectCardTwo: "Systèmes numériques",
    howEyebrow: "Un flux de travail simple", howTitle: "Du brief à un site qui vous ressemble.",
    howIntro: "Commencez par votre vision, ajoutez les informations utiles et laissez l’IA créer un site original. Affinez le résultat avant toute publication.",
    step1: "Décrivez votre vision", step1Text: "Expliquez qui vous êtes, votre travail et le site que vous souhaitez. Commencez par quelques phrases ou une direction créative détaillée.",
    step2: "Créez et affinez", step2Text: "L’IA compose les pages, l’identité visuelle et la présentation. Demandez des changements naturellement ; vos faits et votre version précédente restent protégés.",
    step3: "Prévisualisez et publiez", step3Text: "Examinez le vrai site, affinez-le sur plusieurs écrans, puis publiez un site statique sur une destination que vous contrôlez.",
    featureEyebrow: "Pour celles et ceux qui ont un travail à montrer", featureTitle: "Moins de maintenance. Plus de contrôle.",
    feature1: "Une création originale", feature1Text: "Aucun modèle fixe ni thème prédéfini. L’IA choisit une direction visuelle adaptée à votre travail et à votre brief.",
    feature2: "Édition conversationnelle", feature2Text: "Recomposez la structure, la typographie, les couleurs, les projets et les interactions en langage naturel.",
    feature3: "Fondé sur votre travail", feature3Text: "Les informations professionnelles proviennent de vos données et de sources approuvées. MorphFolio n’invente pas de résultats ni de références.",
    feature4: "Votre site, votre contrôle", feature4Text: "Publiez un site statique autonome vers une destination choisie. Vos dépôts sources et leurs branches principales restent intacts.",
    roadmap: "Disponible en aperçu privé", template: "Aucun modèle. Aucune mise en page imposée.", templateText: "MorphFolio n’est pas un catalogue de modèles. Chaque création part de votre brief et chaque demande peut transformer le design sans perdre votre contenu.",
    publishing: "Publication avec GitHub Pages", publishingText: "Lorsque vous êtes prêt, publiez votre site statique sur une branche GitHub Pages dédiée. Le site fonctionne indépendamment de MorphFolio et votre branche principale reste intacte.",
    roadmapNote: "La publication GitHub Pages est disponible dans l’aperçu privé. La première publication peut nécessiter de sélectionner une fois la branche dans les paramètres du dépôt.",
    ctaEyebrow: "Centré sur votre travail", ctaTitle: "Votre portfolio ne devrait pas devenir un projet de plus à maintenir.",
    ctaText: "Créez un portfolio original, affinez-le avec l’IA et publiez-le uniquement lorsqu’il est prêt. MorphFolio est en aperçu privé ; connectez-vous si votre compte est autorisé.",
    faqEyebrow: "Bon à savoir", faqTitle: "Quelques précisions avant de commencer.", faq1: "Ai-je besoin de GitHub ?", faq1Text: "Non. Commencez par un brief et ajoutez vos informations professionnelles lorsque vous le souhaitez. Vous pourrez connecter GitHub plus tard pour importer le contexte vérifié de vos projets.", faq2: "MorphFolio modifie-t-il mon code source ?", faq2Text: "Non. La synchronisation des dépôts est en lecture seule. La publication écrit les fichiers du site uniquement dans la branche dédiée morphfolio-site du dépôt choisi ; votre branche principale reste intacte.", faq3: "Puis-je créer un compte ?", faq3Text: "Pas encore. MorphFolio est un aperçu privé réservé au compte propriétaire autorisé ; l’inscription publique n’est pas activée.", ctaButton: "Se connecter à votre espace", footer: "Un créateur de portfolio avec IA.", signIn: "Connexion"
  },
  es: {
    nav: ["Cómo funciona", "Funciones", "Publicación"], navFaq: "Preguntas",
    eyebrow: "Un portfolio original, creado con IA",
    headline: "Tu trabajo merece\nuna identidad propia.",
    intro: "Describe el portfolio que imaginas. MorphFolio convierte tu idea y tu información profesional verificada en una web original que puedes perfeccionar conversando y publicar cuando esté lista. GitHub es opcional.",
    primary: "Ver cómo funciona", secondary: "Acceso al espacio",
    note: "Vista privada · Acceso solo por invitación",
    workspace: "Tu espacio", updated: "Sincronización de repositorios", connected: "Conectado",
    projects: "Proyectos", profile: "Perfil", design: "Diseño", publish: "Publicación",
    activity: "Actividad reciente", reviewed: "Pendiente de revisión",
    projectOne: "Signal Board", projectOneMeta: "Next.js · TypeScript",
    projectTwo: "Open Source Toolkit", projectTwoMeta: "Python · FastAPI",
    projectThree: "Commerce API", projectThreeMeta: "Node.js · PostgreSQL",
    preview: "Vista previa del portfolio", previewTag: "Vista ilustrativa del espacio",
    previewTitle: "Trabajo bien pensado, presentado con claridad.",
    previewText: "Un espacio limpio y adaptable para tus proyectos y experiencia.",
    studioLabel: "Estudio de portfolio", draftLabel: "Borrador privado", directionLabel: "TU DIRECCIÓN",
    directionText: "Crea un portfolio editorial con personalidad. Dale espacio a tu presentación y una identidad propia a tus proyectos.",
    siteLabel: "VISTA PREVIA", siteNav: "TRABAJO   SOBRE MÍ   CONTACTO", featuredWork: "Proyectos destacados", projectCardOne: "Experiencia de producto", projectCardTwo: "Sistemas digitales",
    howEyebrow: "Un flujo más sencillo", howTitle: "Del código publicado a un portfolio cuidado.",
    howIntro: "Mantén la fuente de información cerca de tu trabajo. MorphFolio convierte el contexto de tus repositorios en contenido y te permite revisar el resultado antes de publicarlo.",
    step1: "Describe tu visión", step1Text: "Cuéntale a MorphFolio quién eres, a qué te dedicas y qué web quieres crear. Puedes empezar con unas frases o una dirección creativa detallada.",
    step2: "Crea y perfecciona", step2Text: "La IA compone las páginas, la identidad visual y la presentación del contenido. Pide cambios con naturalidad; tus datos y la versión anterior permanecen protegidos.",
    step3: "Previsualiza y publica", step3Text: "Revisa la web real, ajústala para distintos tamaños de pantalla y publícala cuando quieras en un destino que controles.",
    featureEyebrow: "Para quienes tienen trabajo que mostrar", featureTitle: "Menos mantenimiento. Más control.",
    feature1: "Diseño original", feature1Text: "Sin plantillas fijas ni temas predefinidos. La IA elige una dirección visual distinta según tu trabajo y tus indicaciones.",
    feature2: "Edición conversacional", feature2Text: "Cambia estructura, tipografía, colores, proyectos, interacciones y movimiento usando lenguaje natural.",
    feature3: "Basado en tu trabajo", feature3Text: "La información profesional procede de tus datos y fuentes aprobadas. MorphFolio no inventa credenciales, clientes ni resultados.",
    feature4: "Tu web, bajo tu control", feature4Text: "Publica una web estática independiente en el destino que elijas. Tus repositorios de origen y sus ramas principales permanecen intactos.",
    roadmap: "Disponible en vista privada", template: "Sin plantillas. Sin diseños prefijados.", templateText: "MorphFolio no es un catálogo de plantillas. Cada creación parte de tu idea y cada nueva petición puede transformar el diseño sin perder el contenido.",
    publishing: "Publica con GitHub Pages", publishingText: "Cuando esté listo, publica tu sitio como archivos estáticos en una rama GitHub Pages dedicada. El sitio funciona sin MorphFolio y tu rama principal permanece intacta.",
    roadmapNote: "La publicación con GitHub Pages está disponible en la vista privada. La primera publicación puede requerir seleccionar una vez la rama en los ajustes del repositorio.",
    ctaEyebrow: "Centrado en tu trabajo", ctaTitle: "Tu portfolio no debería convertirse en otro proyecto que mantener.",
    ctaText: "Crea un portfolio original, perfecciónalo con IA y publícalo solo cuando esté listo. MorphFolio está en vista privada; inicia sesión si tu cuenta está autorizada.",
    faqEyebrow: "Información útil", faqTitle: "Algunos detalles antes de empezar.", faq1: "¿Necesito GitHub?", faq1Text: "No. Empieza con una descripción y añade tu información profesional cuando quieras. Puedes conectar GitHub más adelante para incorporar contexto verificado de tus proyectos.", faq2: "¿MorphFolio modificará mi código fuente?", faq2Text: "No. La sincronización de repositorios es de solo lectura. La publicación escribe los archivos del sitio únicamente en la rama dedicada morphfolio-site del repositorio elegido; tu rama principal permanece intacta.", faq3: "¿Puedo crear una cuenta?", faq3Text: "Todavía no. MorphFolio es una vista privada para la cuenta propietaria autorizada; el registro público no está habilitado.", ctaButton: "Entrar a tu espacio", footer: "Un creador de portfolios con IA.", signIn: "Iniciar sesión"
  }
} as const;

const steps = ["step1", "step2", "step3"] as const;

export default async function Home() {
  const locale = await getLocale();
  const t = copy[locale];
  const text = t as unknown as Record<string, string>;
  return (
    <main className="min-h-screen overflow-hidden">
      <header className="sticky top-0 z-40 border-b border-line bg-background/85 backdrop-blur-xl">
        <div className="shell flex h-[72px] items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5" aria-label="MorphFolio home">
            <span className="grid size-9 place-items-center rounded-xl bg-brand text-sm font-black text-white">M</span>
            <span className="text-lg font-bold tracking-[-.06em]">morphfolio<span className="text-brand">.</span></span>
          </Link>
          <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
            <a className="nav-link" href="#how-it-works">{t.nav[0]}</a>
            <a className="nav-link" href="#features">{t.nav[1]}</a>
            <a className="nav-link" href="#publishing">{t.nav[2]}</a>
            <a className="nav-link" href="#faq">{t.navFaq}</a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle locale={locale} />
            <Link href="/sign-in" className="primary-button !min-h-10 !px-4 !text-xs">{t.signIn}<ArrowUpRight size={13}/></Link>
          </div>
        </div>
      </header>

      <section className="relative pb-20 pt-16 sm:pb-28 sm:pt-24">
        <div className="hero-grid pointer-events-none absolute inset-x-0 top-0 h-[780px] opacity-70" />
        <div className="pointer-events-none absolute -right-40 top-10 size-[520px] rounded-full bg-brand/10 blur-[110px]" />
        <div className="shell relative grid items-center gap-14 lg:grid-cols-[.94fr_1.06fr]">
          <div>
            <div className="eyebrow mb-6 inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-soft/50 px-3 py-2 tracking-[.12em]">
              <span className="size-1.5 rounded-full bg-brand" />{t.eyebrow}
            </div>
            <h1 className="max-w-[650px] whitespace-pre-line text-[clamp(3.2rem,7vw,6.3rem)] font-semibold leading-[.96] tracking-[-.085em]">{t.headline}</h1>
            <p className="mt-7 max-w-[570px] text-base leading-8 text-muted sm:text-lg">{t.intro}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <a href="#how-it-works" className="primary-button">{t.primary}<ArrowDownRight size={16}/></a>
              <Link href="/sign-in" className="secondary-button">{t.secondary}<ArrowUpRight size={14}/></Link>
            </div>
            <p className="mt-7 flex items-center gap-2 text-xs text-muted"><span className="size-1.5 rounded-full bg-positive"/>{t.note}</p>
          </div>

          <div className="relative mx-auto w-full max-w-[650px]">
            <div className="absolute -inset-6 rounded-[36px] bg-brand/10 blur-3xl" />
            <div className="studio-landing-mockup relative overflow-hidden rounded-[24px] border border-line bg-background shadow-[0_35px_100px_rgba(22,22,20,.16)]">
              <div className="flex items-center justify-between border-b border-line bg-panel/70 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-lg bg-brand text-[10px] font-black text-white">M</span><span className="text-[11px] font-semibold">{t.studioLabel}</span><span className="text-[10px] text-muted">/</span><span className="text-[10px] text-muted">Untitled</span></div>
                <span className="rounded-full border border-positive/30 bg-positive/10 px-2.5 py-1 text-[9px] font-semibold text-positive">{t.draftLabel}</span>
              </div>
              <div className="grid min-h-[390px] sm:grid-cols-[.72fr_1.28fr]">
                <aside className="border-b border-line bg-panel/35 p-4 sm:border-b-0 sm:border-r sm:p-4">
                  <p className="text-[8px] font-extrabold tracking-[.15em] text-brand">{t.directionLabel}</p>
                  <div className="mt-4 flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-brand-soft text-[9px] font-bold text-brand">Y</span><span className="text-[9px] font-semibold">You</span></div>
                  <p className="mt-2 rounded-xl border border-line bg-background p-3 text-[10px] leading-5 text-muted">{t.directionText}</p>
                  <div className="mt-4 flex items-center gap-2 text-[9px] font-semibold text-brand"><Sparkles size={12}/>{t.studioLabel}</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full w-4/5 rounded-full bg-brand"/></div>
                  <div className="mt-4 flex flex-wrap gap-1.5"><span className="rounded-full border border-line px-2 py-1 text-[8px] text-muted">Type</span><span className="rounded-full border border-line px-2 py-1 text-[8px] text-muted">Layout</span><span className="rounded-full border border-line px-2 py-1 text-[8px] text-muted">Motion</span></div>
                </aside>
                <div className="min-w-0 p-3 sm:p-4">
                  <div className="flex items-center justify-between gap-3"><p className="text-[8px] font-extrabold tracking-[.15em] text-muted">{t.siteLabel}</p><span className="flex items-center gap-1.5 text-[8px] text-positive"><span className="size-1.5 rounded-full bg-positive"/>Responsive</span></div>
                  <div className="mt-3 overflow-hidden rounded-xl border border-line bg-[#f5f1e9] p-4 text-[#191816] sm:p-5">
                    <div className="flex items-center justify-between gap-3 border-b border-[#d9d3c8] pb-3"><span className="text-[9px] font-bold tracking-tight">YOUR NAME<span className="text-[#d91b79]">.</span></span><span className="text-[7px] tracking-[.12em]">{t.siteNav}</span></div>
                    <div className="py-8 sm:py-10"><p className="text-[7px] font-bold tracking-[.2em] text-[#a05c70]">INDEPENDENT · CREATIVE · TECHNICAL</p><h3 className="mt-3 max-w-[300px] text-[clamp(1.65rem,4vw,2.8rem)] font-semibold leading-[.94] tracking-[-.075em]">{t.previewTitle}</h3><p className="mt-3 max-w-[260px] text-[9px] leading-5 text-[#68635c]">{t.previewText}</p><span className="mt-4 inline-flex rounded-full bg-[#191816] px-3 py-2 text-[8px] font-semibold text-white">{t.featuredWork} ↗</span></div>
                    <div className="grid grid-cols-2 gap-2 border-t border-[#d9d3c8] pt-3"><div className="min-h-[76px] rounded-lg bg-[#d7b9a6] p-2"><span className="text-[7px] font-bold text-[#49352e]">01 / {t.projectCardOne}</span><div className="mt-3 h-4 w-4 rounded-full border border-[#49352e]/50"/></div><div className="min-h-[76px] rounded-lg bg-[#b6b7a4] p-2"><span className="text-[7px] font-bold text-[#33382f]">02 / {t.projectCardTwo}</span><div className="mt-3 h-4 w-8 rounded-full border border-[#33382f]/50"/></div></div>
                  </div>
                </div>
              </div>
              <div className="border-t border-line bg-panel/40 px-4 py-3 text-[9px] text-muted sm:px-5">{t.previewTag}</div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="section-divider py-20 sm:py-24">
        <div className="shell">
          <div className="max-w-2xl"><p className="eyebrow">{t.howEyebrow}</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.065em] sm:text-5xl">{t.howTitle}</h2><p className="mt-5 text-sm leading-7 text-muted sm:text-base">{t.howIntro}</p></div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {steps.map((step,i)=><article key={step} className="relative rounded-2xl border border-line bg-background p-6 sm:p-7">
              <span className="text-xs font-bold tracking-widest text-brand">0{i+1}</span>
              <div className="mt-8 grid size-11 place-items-center rounded-xl bg-brand-soft text-brand">{i===0?<MessageCircle size={19}/>:i===1?<PenLine size={19}/>:<WandSparkles size={19}/>}</div>
              <h3 className="mt-6 text-lg font-semibold tracking-tight">{t[step]}</h3>
              <p className="mt-3 text-sm leading-7 text-muted">{text[`${step}Text`]}</p>
            </article>)}
          </div>
        </div>
      </section>

      <section id="features" className="section-divider bg-panel/30 py-20 sm:py-24">
        <div className="shell">
          <div className="max-w-2xl"><p className="eyebrow">{t.featureEyebrow}</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.065em] sm:text-5xl">{t.featureTitle}</h2></div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <article className="rounded-2xl border border-line bg-background p-6 sm:p-7"><div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Sparkles size={18}/></div><h3 className="mt-6 text-lg font-semibold tracking-tight">{t.feature1}</h3><p className="mt-2 text-sm leading-7 text-muted">{t.feature1Text}</p></article>
            <article className="rounded-2xl border border-line bg-background p-6 sm:p-7"><div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Layers3 size={18}/></div><h3 className="mt-6 text-lg font-semibold tracking-tight">{t.feature2}</h3><p className="mt-2 text-sm leading-7 text-muted">{t.feature2Text}</p></article>
            <article className="rounded-2xl border border-line bg-background p-6 sm:p-7"><div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Sparkles size={18}/></div><h3 className="mt-6 text-lg font-semibold tracking-tight">{t.feature3}</h3><p className="mt-2 text-sm leading-7 text-muted">{t.feature3Text}</p></article>
            <article className="rounded-2xl border border-line bg-background p-6 sm:p-7"><div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><MonitorSmartphone size={18}/></div><h3 className="mt-6 text-lg font-semibold tracking-tight">{t.feature4}</h3><p className="mt-2 text-sm leading-7 text-muted">{t.feature4Text}</p></article>
          </div>
        </div>
      </section>

      <section id="publishing" className="section-divider py-20 sm:py-24">
        <div className="shell">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl"><p className="eyebrow">{t.roadmap}</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.065em] sm:text-5xl">{t.publishing}</h2><p className="mt-5 text-sm leading-7 text-muted">{t.publishingText}</p></div>
            <span className="inline-flex w-fit items-center rounded-full border border-line bg-panel px-3 py-2 text-xs font-semibold text-muted">{t.roadmap}</span>
          </div>
          <div className="mt-9 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-line bg-panel/50 p-6"><div className="flex items-center gap-2 text-brand"><Layers3 size={18}/><span className="text-sm font-semibold">{t.template}</span></div><p className="mt-3 text-sm leading-7 text-muted">{t.templateText}</p></div>
            <div className="rounded-2xl border border-line bg-panel/50 p-6"><div className="flex items-center gap-2 text-brand"><Code2 size={18}/><span className="text-sm font-semibold">{t.publishing}</span></div><p className="mt-3 text-sm leading-7 text-muted">{t.publishingText}</p></div>
          </div>
          <p className="mt-5 text-xs text-muted">{t.roadmapNote}</p>
        </div>
      </section>

      <section id="faq" className="section-divider py-20 sm:py-24">
        <div className="shell">
          <div className="max-w-2xl"><p className="eyebrow">{t.faqEyebrow}</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.065em] sm:text-5xl">{t.faqTitle}</h2></div>
          <div className="mt-9 grid gap-3 md:grid-cols-2">
            {([1, 2, 3] as const).map((number) => <details key={number} className="rounded-2xl border border-line bg-panel/40 p-5 sm:p-6">
              <summary className="cursor-pointer list-none font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-4">{text[`faq${number}`]}</summary>
              <p className="mt-3 text-sm leading-7 text-muted">{text[`faq${number}Text`]}</p>
            </details>)}
          </div>
        </div>
      </section>

      <section className="section-divider py-20 sm:py-24">
        <div className="shell">
          <div className="relative overflow-hidden rounded-[28px] border border-line bg-panel p-8 sm:p-12">
            <div className="absolute -right-24 -top-24 size-80 rounded-full bg-brand/10 blur-3xl"/>
            <div className="relative max-w-2xl"><p className="eyebrow">{t.ctaEyebrow}</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.065em] sm:text-5xl">{t.ctaTitle}</h2><p className="mt-5 text-sm leading-7 text-muted">{t.ctaText}</p><Link href="/sign-in" className="primary-button mt-8">{t.ctaButton}<ArrowRight size={15}/></Link></div>
          </div>
        </div>
      </section>

      <footer className="section-divider py-8">
        <div className="shell flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <Link href="/" className="flex items-center gap-2.5"><span className="grid size-8 place-items-center rounded-lg bg-brand text-xs font-black text-white">M</span><span className="text-sm font-bold tracking-[-.05em]">morphfolio<span className="text-brand">.</span></span></Link>
          <p className="text-xs text-muted">© {new Date().getFullYear()} MorphFolio. {t.footer}</p>
          <nav aria-label="Legal and project links" className="flex flex-wrap items-center gap-4 text-xs text-muted"><Link href="/privacy" className="hover:text-brand">Privacy</Link><Link href="/terms" className="hover:text-brand">Terms</Link><a href="https://github.com/victorikaraoha23/morphfolio" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 transition hover:text-brand">GitHub <ArrowUpRight size={12}/></a></nav>
        </div>
      </footer>
    </main>
  );
}
