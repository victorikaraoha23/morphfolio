import Link from "next/link";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Code2, Github,
  Layers3, MonitorSmartphone, PenLine, Sparkles, WandSparkles
} from "lucide-react";
import { getLocale } from "@/lib/i18n";
import { ThemeToggle } from "@/components/theme-toggle";

const copy = {
  en: {
    nav: ["How it works", "Features", "Publishing"], navFaq: "FAQ",
    eyebrow: "Turn your GitHub work into a portfolio you control",
    headline: "Ship the code.\nKeep the portfolio current.",
    intro: "MorphFolio is a visual portfolio manager for developers. Bring your profile, projects, skills and experience into one workspace, use GitHub context to keep projects current, then publish a responsive website you own. AI drafts are optional—and you approve every change before it goes live.",
    outputEyebrow: "What you actually publish", outputTitle: "A real portfolio website, not just another dashboard.", outputIntro: "Your workspace is where you manage the content. The result is a separate, responsive website visitors can browse and you can keep—even if you stop using MorphFolio. Add your story, select the projects worth showing, review the design, and publish.", outputBullet1: "A personal homepage with your introduction and links.", outputBullet2: "Selected projects with descriptions, technologies and links.", outputBullet3: "A responsive static site published to your GitHub repository.", outputExampleLabel: "Illustrative published portfolio", outputPreviewBadge: "Live-site preview", outputRole: "Software engineer", outputBio: "I build thoughtful digital products, useful tools and reliable software.", outputWork: "Selected work", outputProjectOneDesc: "A focused analytics workspace for turning complex data into clear decisions.", outputProjectTwoDesc: "Small, dependable tools that make everyday engineering work easier.", outputFootnote: "Illustrative content and layout—not a customer website or a live account.",
    primary: "Explore how it works", secondary: "Sign in (invited users)",
    note: "Private preview · Access is currently invite-only",
    workspace: "Your workspace", updated: "Repository sync", connected: "Connected",
    projects: "Projects", profile: "Profile", design: "Design", publish: "Publishing",
    activity: "Recent repository activity", reviewed: "Ready for your review",
    projectOne: "Signal Board", projectOneMeta: "Next.js · TypeScript",
    projectTwo: "Open Source Toolkit", projectTwoMeta: "Python · FastAPI",
    projectThree: "Commerce API", projectThreeMeta: "Node.js · PostgreSQL",
    preview: "Portfolio preview", previewTag: "Illustrative workspace preview",
    previewTitle: "Thoughtful work, clearly presented.",
    previewText: "A clean, responsive home for the projects and experience that matter.",
    howEyebrow: "A simpler workflow", howTitle: "From shipped code to a considered portfolio.",
    howIntro: "Keep the source of truth close to your work. MorphFolio helps you turn repository context into portfolio content, then shape the result before it goes public.",
    step1: "Connect GitHub", step1Text: "Choose the repositories you want to feature. MorphFolio reads repository information to keep project context current.",
    step2: "Review and shape", step2Text: "Edit your profile and projects, use AI suggestions as a starting point, and stay in control of every published detail.",
    step3: "Preview and publish", step3Text: "Choose a template, check your site on desktop and mobile, connect a GitHub repository, and publish a standalone website you control.",
    featureEyebrow: "Made for the way developers work", featureTitle: "Less portfolio maintenance. More useful control.",
    feature1: "GitHub-aware projects", feature1Text: "Bring repository details into one place and review changes before they become portfolio content.",
    feature2: "A real content workspace", feature2Text: "Manage your profile, projects, experience, skills and links without editing website code.",
    feature3: "AI that assists, not decides", feature3Text: "Generate structured suggestions you can inspect, edit and approve. Your manual changes remain yours.",
    feature4: "Your site, your repository", feature4Text: "Publish static files to a dedicated branch in a GitHub repository you choose. Your default branch stays untouched.",
    roadmap: "Available in private preview", template: "Folio Editorial template", templateText: "Start with a responsive editorial layout. Additional visual directions can be added without rebuilding your content.",
    publishing: "Publish with GitHub Pages", publishingText: "Choose a repository you own. MorphFolio publishes your portfolio as static website files to a dedicated morphfolio-site branch. Your source code and default branch stay untouched, and the published site keeps working independently of MorphFolio.",
    publishDetail: "One responsive template is available in this preview. After the first setup, publishing updates the dedicated site branch; your live website does not depend on an active MorphFolio account.",
    roadmapNote: "GitHub Pages publishing is available in the private preview. One portfolio template is currently available; the first publish may require a one-time branch selection in GitHub Pages settings.",
    ctaEyebrow: "Built around your work", ctaTitle: "A better portfolio should not become another project to maintain.",
    ctaText: "MorphFolio brings repository context, content editing, AI-assisted drafts, preview and publishing into one guided workspace. Public self-service signup is not open yet; sign in if you have been invited.",
    faqEyebrow: "Good to know", faqTitle: "A few things before you connect.", faq1: "Do I need to know GitHub?", faq1Text: "No. Approve the MorphFolio App, choose the repositories you want to use, and follow the guided workspace. The first GitHub Pages publish may ask you to select the dedicated branch once.", faq2: "Will MorphFolio change my source code?", faq2Text: "No. Repository synchronization is read-only. Publishing writes generated website files only to the dedicated morphfolio-site branch in the repository you choose; your default branch stays untouched.", faq3: "Can I sign up now?", faq3Text: "Not yet. This preview is invite-only while multi-user security, support and legal details are completed.", ctaButton: "Sign in to your workspace", footer: "A portfolio CMS for developers.", signIn: "Sign in"
  },
  fr: {
    nav: ["Fonctionnement", "Fonctionnalités", "Publication"], navFaq: "FAQ",
    eyebrow: "Transformez votre travail GitHub en portfolio que vous contrôlez",
    headline: "Livrez votre code.\nGardez votre portfolio à jour.",
    intro: "MorphFolio est un gestionnaire visuel de portfolio pour développeurs. Réunissez profil, projets, compétences et expérience dans un espace unique, utilisez le contexte GitHub pour actualiser vos projets, puis publiez un site adaptatif qui vous appartient. Les brouillons IA sont facultatifs et vous validez chaque modification.",
    outputEyebrow: "Le résultat publié", outputTitle: "Un vrai site portfolio, pas seulement un tableau de bord.", outputIntro: "Votre espace sert à gérer le contenu. Le résultat est un site adaptatif indépendant que les visiteurs peuvent consulter et que vous conservez, même si vous cessez d’utiliser MorphFolio. Présentez votre parcours, sélectionnez vos projets, vérifiez le design et publiez.", outputBullet1: "Une page d’accueil personnelle avec votre présentation et vos liens.", outputBullet2: "Des projets sélectionnés avec descriptions, technologies et liens.", outputBullet3: "Un site statique adaptatif publié dans votre dépôt GitHub.", outputExampleLabel: "Exemple illustratif de portfolio publié", outputPreviewBadge: "Aperçu du site", outputRole: "Ingénieur logiciel", outputBio: "Je crée des produits numériques réfléchis, des outils utiles et des logiciels fiables.", outputWork: "Projets sélectionnés", outputProjectOneDesc: "Un espace d’analyse pour transformer des données complexes en décisions claires.", outputProjectTwoDesc: "Des outils simples et fiables pour faciliter le travail quotidien des développeurs.", outputFootnote: "Contenu et mise en page illustratifs — pas un site client ni un compte actif.",
    primary: "Voir le fonctionnement", secondary: "Connexion (sur invitation)",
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
    howEyebrow: "Un flux de travail simple", howTitle: "Du code livré à un portfolio soigné.",
    howIntro: "Gardez la source de vérité proche de votre travail. MorphFolio transforme le contexte de vos dépôts en contenu, puis vous laisse façonner le résultat avant publication.",
    step1: "Connectez GitHub", step1Text: "Choisissez les dépôts à présenter. MorphFolio lit leurs informations pour maintenir le contexte des projets.",
    step2: "Vérifiez et personnalisez", step2Text: "Modifiez votre profil et vos projets, utilisez les suggestions IA comme point de départ et gardez le contrôle.",
    step3: "Prévisualisez et publiez", step3Text: "Choisissez un modèle, vérifiez votre site sur ordinateur et mobile, connectez un dépôt GitHub et publiez un site autonome que vous contrôlez.",
    featureEyebrow: "Pensé pour les développeurs", featureTitle: "Moins de maintenance. Plus de contrôle.",
    feature1: "Projets liés à GitHub", feature1Text: "Centralisez les informations des dépôts et vérifiez les changements avant leur publication.",
    feature2: "Un véritable CMS", feature2Text: "Gérez profil, projets, expérience, compétences et liens sans modifier le code du site.",
    feature3: "Une IA qui vous assiste", feature3Text: "Générez des suggestions structurées que vous pouvez examiner, modifier et approuver.",
    feature4: "Votre site, votre dépôt", feature4Text: "Publiez des fichiers statiques dans une branche dédiée du dépôt GitHub de votre choix. Votre branche principale reste intacte.",
    roadmap: "Disponible en aperçu privé", template: "Modèle Folio Editorial", templateText: "Commencez avec une mise en page éditoriale adaptative. D’autres styles pourront être ajoutés sans reconstruire votre contenu.",
    publishing: "Publication avec GitHub Pages", publishingText: "Choisissez un dépôt qui vous appartient. MorphFolio publie votre portfolio sous forme de fichiers statiques dans une branche dédiée morphfolio-site. Votre code source et votre branche principale restent intacts ; le site fonctionne indépendamment de MorphFolio.",
    publishDetail: "Un seul modèle adaptatif est disponible dans cet aperçu. Après la configuration initiale, les publications mettent à jour la branche du site ; votre site public ne dépend pas d’un compte MorphFolio actif.",
    roadmapNote: "La publication GitHub Pages est disponible dans l’aperçu privé. Un seul modèle est proposé ; la première publication peut nécessiter de sélectionner une fois la branche dans les paramètres GitHub Pages.",
    ctaEyebrow: "Centré sur votre travail", ctaTitle: "Votre portfolio ne devrait pas devenir un projet de plus à maintenir.",
    ctaText: "MorphFolio réunit le contexte GitHub, l’édition, les suggestions IA, l’aperçu et la publication dans un espace guidé. L’inscription publique autonome n’est pas encore ouverte ; connectez-vous si vous avez reçu une invitation.",
    faqEyebrow: "Bon à savoir", faqTitle: "Quelques précisions avant de connecter GitHub.", faq1: "Dois-je connaître GitHub ?", faq1Text: "Non. Approuvez l’application MorphFolio, choisissez les dépôts à utiliser et suivez les étapes guidées. Lors de la première publication GitHub Pages, vous devrez peut-être sélectionner une fois la branche dédiée.", faq2: "MorphFolio modifie-t-il mon code source ?", faq2Text: "Non. La synchronisation des dépôts est en lecture seule. La publication écrit les fichiers du site uniquement dans la branche dédiée morphfolio-site du dépôt choisi ; votre branche principale reste intacte.", faq3: "Puis-je créer un compte maintenant ?", faq3Text: "Pas encore. L’aperçu est accessible sur invitation pendant la finalisation de la sécurité multi-utilisateur, du support et des informations juridiques.", ctaButton: "Se connecter à votre espace", footer: "Un CMS de portfolio pour développeurs.", signIn: "Connexion"
  },
  es: {
    nav: ["Cómo funciona", "Funciones", "Publicación"], navFaq: "Preguntas",
    eyebrow: "Convierte tu trabajo de GitHub en un portfolio que controlas",
    headline: "Publica código.\nMantén tu portfolio al día.",
    intro: "MorphFolio es un gestor visual de portfolios para desarrolladores. Reúne perfil, proyectos, habilidades y experiencia en un solo espacio, utiliza el contexto de GitHub para mantener los proyectos al día y publica una web adaptable que te pertenece. Los borradores de IA son opcionales y tú apruebas cada cambio.",
    outputEyebrow: "Lo que publicas", outputTitle: "Un sitio web de portfolio real, no solo un panel de control.", outputIntro: "Tu espacio de trabajo sirve para gestionar el contenido. El resultado es una web adaptable e independiente que cualquiera puede visitar y que seguirá siendo tuya aunque dejes de usar MorphFolio. Cuenta tu historia, selecciona proyectos, revisa el diseño y publica.", outputBullet1: "Una página personal con tu presentación y enlaces.", outputBullet2: "Proyectos seleccionados con descripciones, tecnologías y enlaces.", outputBullet3: "Un sitio estático adaptable publicado en tu repositorio de GitHub.", outputExampleLabel: "Ejemplo ilustrativo de portfolio publicado", outputPreviewBadge: "Vista previa del sitio", outputRole: "Ingeniero de software", outputBio: "Creo productos digitales bien pensados, herramientas útiles y software fiable.", outputWork: "Proyectos seleccionados", outputProjectOneDesc: "Un espacio de analítica para convertir datos complejos en decisiones claras.", outputProjectTwoDesc: "Herramientas pequeñas y fiables que facilitan el trabajo diario de desarrollo.", outputFootnote: "Contenido y diseño ilustrativos; no es una web de cliente ni una cuenta real.",
    primary: "Ver cómo funciona", secondary: "Entrar (solo invitados)",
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
    howEyebrow: "Un flujo más sencillo", howTitle: "Del código publicado a un portfolio cuidado.",
    howIntro: "Mantén la fuente de información cerca de tu trabajo. MorphFolio convierte el contexto de tus repositorios en contenido y te permite revisar el resultado antes de publicarlo.",
    step1: "Conecta GitHub", step1Text: "Elige los repositorios que quieres mostrar. MorphFolio lee su información para mantener actualizado el contexto.",
    step2: "Revisa y personaliza", step2Text: "Edita tu perfil y proyectos, utiliza sugerencias de IA como punto de partida y conserva el control.",
    step3: "Previsualiza y publica", step3Text: "Elige una plantilla, revisa tu sitio en escritorio y móvil, conecta un repositorio de GitHub y publica una web independiente que controlas.",
    featureEyebrow: "Diseñado para desarrolladores", featureTitle: "Menos mantenimiento. Más control.",
    feature1: "Proyectos conectados a GitHub", feature1Text: "Centraliza los datos de los repositorios y revisa los cambios antes de convertirlos en contenido.",
    feature2: "Un CMS de verdad", feature2Text: "Gestiona perfil, proyectos, experiencia, habilidades y enlaces sin editar código.",
    feature3: "IA que ayuda, no decide", feature3Text: "Genera sugerencias estructuradas que puedes revisar, editar y aprobar.",
    feature4: "Tu web, tu repositorio", feature4Text: "Publica archivos estáticos en una rama dedicada del repositorio de GitHub que elijas. Tu rama principal permanece intacta.",
    roadmap: "Disponible en vista privada", template: "Plantilla Folio Editorial", templateText: "Empieza con un diseño editorial adaptable. Se pueden añadir nuevos estilos sin reconstruir tu contenido.",
    publishing: "Publica con GitHub Pages", publishingText: "Elige un repositorio propio. MorphFolio publica tu portfolio como archivos web estáticos en una rama dedicada morphfolio-site. Tu código fuente y la rama principal permanecen intactos; el sitio funciona de forma independiente de MorphFolio.",
    publishDetail: "Esta vista previa incluye una plantilla adaptable. Tras la configuración inicial, las publicaciones actualizan la rama del sitio; tu web pública no depende de una cuenta activa de MorphFolio.",
    roadmapNote: "La publicación con GitHub Pages está disponible en la vista privada. Hay una plantilla; la primera publicación puede requerir seleccionar una vez la rama en la configuración de GitHub Pages.",
    ctaEyebrow: "Centrado en tu trabajo", ctaTitle: "Tu portfolio no debería convertirse en otro proyecto que mantener.",
    ctaText: "MorphFolio reúne el contexto de GitHub, edición de contenido, sugerencias de IA, vista previa y publicación en un espacio guiado. El registro público todavía no está abierto; inicia sesión si tienes una invitación.",
    faqEyebrow: "Información útil", faqTitle: "Algunos detalles antes de conectar GitHub.", faq1: "¿Necesito saber usar GitHub?", faq1Text: "No. Aprueba la aplicación MorphFolio, elige los repositorios que quieres usar y sigue los pasos guiados. La primera publicación en GitHub Pages puede pedirte que selecciones una vez la rama dedicada.", faq2: "¿MorphFolio modificará mi código fuente?", faq2Text: "No. La sincronización de repositorios es de solo lectura. La publicación escribe los archivos del sitio únicamente en la rama dedicada morphfolio-site del repositorio elegido; tu rama principal permanece intacta.", faq3: "¿Puedo registrarme ahora?", faq3Text: "Todavía no. La vista previa es solo por invitación mientras terminamos la seguridad multiusuario, el soporte y los detalles legales.", ctaButton: "Entrar a tu espacio", footer: "Un CMS de portfolio para desarrolladores.", signIn: "Iniciar sesión"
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
            <div className="absolute -inset-5 rounded-[34px] bg-brand/10 blur-3xl" />
            <div className="relative overflow-hidden rounded-[24px] border border-line bg-background shadow-[0_35px_100px_rgba(22,22,20,.16)]">
              <div className="flex items-center justify-between border-b border-line bg-panel/70 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-brand"/><span className="text-xs font-semibold">{t.workspace}</span></div>
                <div className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-positive"/><span className="text-[10px] text-muted">{t.connected}</span></div>
              </div>
              <div className="grid min-h-[360px] sm:grid-cols-[142px_1fr]">
                <aside className="hidden border-r border-line bg-panel/35 p-3 sm:block">
                  <div className="mb-6 flex items-center gap-2 px-2 py-2"><span className="grid size-6 place-items-center rounded-lg bg-brand text-[10px] font-bold text-white">M</span><span className="text-[11px] font-bold">morphfolio</span></div>
                  {[["grid",t.projects],["user",t.profile],["layers",t.design],["globe",t.publish]].map(([key,label],i)=><div key={key} className={`mb-1 flex items-center gap-2 rounded-lg px-2 py-2.5 text-[10px] ${i===0?"bg-brand-soft font-semibold text-brand":"text-muted"}`}>{i===0?<Layers3 size={13}/>:i===1?<PenLine size={13}/>:i===2?<MonitorSmartphone size={13}/>:<ArrowUpRight size={13}/>}{label}</div>)}
                </aside>
                <div className="min-w-0 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] text-muted">{t.workspace} / {t.projects}</p><h2 className="mt-1 text-lg font-semibold tracking-tight">{t.projects}</h2></div><span className="rounded-full border border-positive/30 bg-positive/10 px-2.5 py-1 text-[9px] font-semibold text-positive">{t.updated}</span></div>
                  <div className="mt-5 rounded-xl border border-line bg-panel/40 p-3">
                    <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Github size={14}/><span className="text-[11px] font-semibold">GitHub</span></div><span className="text-[9px] text-positive">{t.connected}</span></div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full w-[78%] rounded-full bg-brand"/></div>
                  </div>
                  <div className="mt-5 flex items-center justify-between"><h3 className="text-xs font-semibold">{t.activity}</h3><span className="text-[9px] text-muted">3</span></div>
                  <div className="mt-2 space-y-2">
                    {[[t.projectOne,t.projectOneMeta,"A"],[t.projectTwo,t.projectTwoMeta,"B"],[t.projectThree,t.projectThreeMeta,"C"]].map(([name,meta,letter])=><div key={name} className="flex items-center gap-3 rounded-xl border border-line p-3"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-[10px] font-bold text-brand">{letter}</span><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold">{name}</p><p className="mt-0.5 text-[9px] text-muted">{meta}</p></div><span className="size-1.5 rounded-full bg-brand"/></div>)}
                  </div>
                  <p className="mt-3 flex items-center gap-2 text-[9px] text-muted"><Sparkles size={12} className="text-brand"/>{t.reviewed}</p>
                </div>
              </div>
              <div className="border-t border-line bg-panel/40 px-4 py-3 text-[9px] text-muted sm:px-5">{t.previewTag}</div>
            </div>
            <div className="absolute -bottom-7 -left-5 hidden max-w-[250px] rounded-2xl border border-line bg-background p-4 shadow-xl sm:block">
              <div className="flex items-center gap-2 text-[10px] font-semibold"><MonitorSmartphone size={13} className="text-brand"/>{t.preview}</div>
              <p className="mt-2 text-sm font-semibold leading-snug">{t.previewTitle}</p>
              <p className="mt-1 text-[10px] leading-5 text-muted">{t.previewText}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section-divider bg-panel/25 py-20 sm:py-24" aria-labelledby="portfolio-output-heading">
        <div className="shell grid items-center gap-10 lg:grid-cols-[.8fr_1.2fr]">
          <div className="max-w-xl">
            <p className="eyebrow">{t.outputEyebrow}</p>
            <h2 id="portfolio-output-heading" className="mt-4 text-3xl font-semibold tracking-[-.065em] sm:text-5xl">{t.outputTitle}</h2>
            <p className="mt-5 text-sm leading-7 text-muted sm:text-base">{t.outputIntro}</p>
            <ul className="mt-6 space-y-3 text-sm text-muted">
              <li className="flex items-start gap-3"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-brand" />{t.outputBullet1}</li>
              <li className="flex items-start gap-3"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-brand" />{t.outputBullet2}</li>
              <li className="flex items-start gap-3"><span className="mt-1 size-1.5 shrink-0 rounded-full bg-brand" />{t.outputBullet3}</li>
            </ul>
          </div>
          <div className="rounded-[26px] border border-line bg-background p-3 shadow-[0_25px_80px_rgba(22,22,20,.10)] sm:p-5">
            <div className="flex items-center justify-between border-b border-line px-2 pb-3">
              <span className="text-xs font-semibold tracking-tight">{t.outputExampleLabel}</span>
              <span className="rounded-full bg-brand-soft px-2.5 py-1 text-[10px] font-semibold text-brand">{t.outputPreviewBadge}</span>
            </div>
            <div className="grid gap-6 p-3 sm:grid-cols-[.8fr_1.2fr] sm:gap-8 sm:p-5">
              <div className="flex flex-col justify-between gap-6">
                <div>
                  <div className="grid size-12 place-items-center rounded-2xl bg-brand text-lg font-bold text-white">AM</div>
                  <p className="mt-5 text-[10px] font-semibold uppercase tracking-[.16em] text-brand">{t.outputRole}</p>
                  <h3 className="mt-2 text-2xl font-semibold tracking-[-.06em]">Alex Morgan<span className="text-brand">.</span></h3>
                  <p className="mt-3 text-xs leading-6 text-muted">{t.outputBio}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-[10px] text-muted">
                  <span className="rounded-full border border-line px-2.5 py-1.5">GitHub</span>
                  <span className="rounded-full border border-line px-2.5 py-1.5">LinkedIn</span>
                  <span className="rounded-full border border-line px-2.5 py-1.5">Contact</span>
                </div>
              </div>
              <div>
                <div className="mb-3 flex items-center justify-between"><h4 className="text-xs font-semibold">{t.outputWork}</h4><span className="text-[10px] text-muted">01 — 03</span></div>
                <div className="space-y-3">
                  <article className="rounded-xl border border-line p-3"><div className="flex items-center justify-between"><span className="text-[10px] font-semibold">01 / PRODUCT</span><ArrowUpRight size={13} className="text-muted"/></div><h5 className="mt-3 text-sm font-semibold">Signal Board</h5><p className="mt-1 text-[10px] leading-5 text-muted">{t.outputProjectOneDesc}</p><div className="mt-3 flex gap-1.5"><span className="rounded bg-panel px-2 py-1 text-[9px] text-muted">Next.js</span><span className="rounded bg-panel px-2 py-1 text-[9px] text-muted">TypeScript</span></div></article>
                  <article className="rounded-xl border border-line p-3"><div className="flex items-center justify-between"><span className="text-[10px] font-semibold">02 / OPEN SOURCE</span><ArrowUpRight size={13} className="text-muted"/></div><h5 className="mt-3 text-sm font-semibold">Developer Toolkit</h5><p className="mt-1 text-[10px] leading-5 text-muted">{t.outputProjectTwoDesc}</p><div className="mt-3 flex gap-1.5"><span className="rounded bg-panel px-2 py-1 text-[9px] text-muted">Python</span><span className="rounded bg-panel px-2 py-1 text-[9px] text-muted">FastAPI</span></div></article>
                </div>
              </div>
            </div>
            <p className="border-t border-line px-2 pt-3 text-[10px] text-muted">{t.outputFootnote}</p>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="section-divider py-20 sm:py-24">
        <div className="shell">
          <div className="max-w-2xl"><p className="eyebrow">{t.howEyebrow}</p><h2 className="mt-4 text-3xl font-semibold tracking-[-.065em] sm:text-5xl">{t.howTitle}</h2><p className="mt-5 text-sm leading-7 text-muted sm:text-base">{t.howIntro}</p></div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {steps.map((step,i)=><article key={step} className="relative rounded-2xl border border-line bg-background p-6 sm:p-7">
              <span className="text-xs font-bold tracking-widest text-brand">0{i+1}</span>
              <div className="mt-8 grid size-11 place-items-center rounded-xl bg-brand-soft text-brand">{i===0?<Github size={19}/>:i===1?<PenLine size={19}/>:<WandSparkles size={19}/>}</div>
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
            <article className="rounded-2xl border border-line bg-background p-6 sm:p-7"><div className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Github size={18}/></div><h3 className="mt-6 text-lg font-semibold tracking-tight">{t.feature1}</h3><p className="mt-2 text-sm leading-7 text-muted">{t.feature1Text}</p></article>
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
            <div className="rounded-2xl border border-line bg-panel/50 p-6"><div className="flex items-center gap-2 text-brand"><Code2 size={18}/><span className="text-sm font-semibold">{t.publishing}</span></div><p className="mt-3 text-sm leading-7 text-muted">{text.publishDetail}</p></div>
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
