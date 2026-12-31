import { decodeHTMLAttribute } from "entities";
import type { PortfolioSnapshot, RenderedPortfolioSite } from "./types";
import { AI_AUTHORED_BASE_CSS, renderAiAuthoredDocument } from "./ai-authored-site.ts";

const CSS = `
:root{color-scheme:light;--ink:#171717;--muted:#66645f;--paper:#f8f7f4;--surface:#fff;--line:#e7e4dd;--accent:#a92c66;--accent-soft:#f5e9ef;--max:1080px;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--paper);color:var(--ink);font-size:16px;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}a:hover{color:var(--accent)}img{display:block;max-width:100%}.wrap{width:min(var(--max),calc(100% - 48px));margin-inline:auto}
.skip{position:absolute;left:16px;top:-80px;padding:10px 14px;background:var(--ink);color:white;border-radius:8px;z-index:5}.skip:focus{top:16px}
header{border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--paper) 90%,transparent)}.nav{min-height:76px;display:flex;align-items:center;justify-content:space-between;gap:24px}.brand{font-size:15px;font-weight:800;letter-spacing:-.04em}.brand span{color:var(--accent)}nav{display:flex;align-items:center;gap:22px;flex-wrap:wrap}nav a{font-size:12px;font-weight:650;color:var(--muted)}
main{padding:76px 0 100px}.hero{max-width:850px;padding:42px 0 76px}.eyebrow{text-transform:uppercase;letter-spacing:.17em;font-size:10px;font-weight:800;color:var(--accent)}h1{max-width:850px;margin:18px 0 22px;font-size:clamp(42px,7vw,78px);line-height:1.02;letter-spacing:-.075em;font-weight:760}h2{font-size:clamp(25px,3vw,36px);line-height:1.1;letter-spacing:-.05em;margin:0 0 24px}h3{font-size:17px;line-height:1.3;letter-spacing:-.025em;margin:0 0 6px}.lede{max-width:680px;font-size:clamp(17px,2vw,21px);line-height:1.6;color:var(--muted)}.meta{color:var(--muted);font-size:12px}
.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:30px}.button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border:1px solid var(--ink);border-radius:999px;font-size:12px;font-weight:750}.button.primary{background:var(--ink);color:white}.button.secondary{border-color:var(--line);background:var(--surface)}
.section{padding:56px 0;border-top:1px solid var(--line)}.section-head{display:flex;align-items:end;justify-content:space-between;gap:24px;margin-bottom:26px}.section-head p{max-width:480px;color:var(--muted);font-size:13px}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.card{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:24px;min-width:0}.project-image{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px;margin-bottom:18px;background:var(--accent-soft)}.project-title{display:flex;align-items:start;justify-content:space-between;gap:14px}.project-title a{font-size:12px;color:var(--accent);font-weight:750}.tags{display:flex;flex-wrap:wrap;gap:7px;margin-top:18px}.tag{padding:4px 9px;border:1px solid var(--line);border-radius:999px;color:var(--muted);font-size:10px}
.timeline{display:grid;grid-template-columns:180px minmax(0,1fr);gap:28px;padding:22px 0;border-top:1px solid var(--line)}.timeline:first-child{border-top:0;padding-top:0}.date{color:var(--muted);font-size:11px}.timeline p{margin:8px 0 0;color:var(--muted);font-size:13px}
.skill-groups{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.skill-group{padding:18px;border:1px solid var(--line);border-radius:14px;background:var(--surface)}.skill-group h3{font-size:12px;color:var(--muted);margin-bottom:14px}.skill-list{display:flex;flex-wrap:wrap;gap:7px}
.about-copy{max-width:720px;color:var(--muted);font-size:16px;white-space:pre-line}.contact{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:30px;border-radius:18px;background:var(--ink);color:#fff}.contact p{max-width:540px;color:#d1cec9;font-size:13px}.contact .button{border-color:#fff;color:#fff}
footer{border-top:1px solid var(--line);padding:26px 0;color:var(--muted);font-size:11px}.footer-inner{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}.socials{display:flex;flex-wrap:wrap;gap:16px}.socials a{font-size:12px;font-weight:650}
.empty{padding:28px;border:1px dashed var(--line);border-radius:14px;color:var(--muted);font-size:13px}
.discovery{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;margin:0 0 18px}
.discovery input{width:100%;min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:10px;background:var(--surface);font:inherit;font-size:13px;color:var(--ink)}
.discovery input:focus-visible,.discovery button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.discovery-filters{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 18px}
.discovery-filters button{border:1px solid var(--line);border-radius:999px;background:var(--surface);padding:7px 12px;font-size:11px;font-weight:700;color:var(--muted);cursor:pointer}
.discovery-filters button[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-soft);color:var(--accent)}
.discovery-empty{display:none;padding:22px;border:1px dashed var(--line);border-radius:14px;color:var(--muted);font-size:13px}
@media(max-width:700px){.discovery{grid-template-columns:1fr}}

.hero--centered{text-align:center;margin-inline:auto}.hero--centered .lede{margin-inline:auto}.hero--centered .actions{justify-content:center}.hero--split{max-width:none;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);align-items:center;gap:36px}.hero-profile{width:100%;max-height:420px;aspect-ratio:4/5;object-fit:cover;border-radius:22px;background:var(--accent-soft)}
@media(max-width:700px){.hero--split{display:flex;flex-direction:column-reverse;align-items:stretch;gap:24px}.hero-profile{max-height:300px;aspect-ratio:16/9}.wrap{width:calc(100% - 32px)}.nav{min-height:68px;align-items:flex-start;padding:18px 0;flex-direction:column;gap:12px}nav{gap:14px}main{padding:44px 0 68px}.hero{padding:26px 0 50px}.section{padding:40px 0}.grid,.skill-groups{grid-template-columns:1fr}.timeline{grid-template-columns:1fr;gap:6px}.contact{align-items:flex-start;flex-direction:column;padding:24px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;


const COPY = {
  en: { skip: "Skip to content", searchHint: "Search projects, technologies, or topics", filter: "Filter projects by category", all: "All", noMatch: "No projects match your search. Try another term or category.", noProjects: "Projects will appear here as this portfolio is completed.", lastSynced: "Last synced" },
  fr: { skip: "Aller au contenu", searchHint: "Rechercher des projets, technologies ou sujets", filter: "Filtrer les projets par catégorie", all: "Tous", noMatch: "Aucun projet ne correspond. Essayez un autre terme ou une autre catégorie.", noProjects: "Les projets apparaîtront ici au fur et à mesure de la création du portfolio.", lastSynced: "Dernière synchronisation" },
  es: { skip: "Saltar al contenido", searchHint: "Buscar proyectos, tecnologías o temas", filter: "Filtrar los proyectos por categoría", all: "Todos", noMatch: "Ningún proyecto coincide. Prueba otro término o categoría.", noProjects: "Los proyectos aparecerán aquí a medida que se complete este portafolio.", lastSynced: "Última sincronización" }
} as const;
function copy(locale: "en" | "fr" | "es" | undefined) { return COPY[locale || "en"]; }

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character] as string);
}

/** Neutralize only HTML raw-text end tags; preserve CSS comparison operators such as width < 700px. */
export function escapeCssForStyleElement(css: string): string {
  return css.replace(/<\/style/gi, "\\3C /style");
}

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch { return null; }
}

function dateRange(start: string | null, end: string | null, current = false) {
  const format = (value: string | null) => value ? escapeHtml(value.slice(0, 7)) : "";
  const left = format(start);
  const right = current ? "Present" : format(end);
  return left && right ? left + " — " + right : left || right || "Dates not specified";
}

function sectionHeading(title: string, intro = "") {
  return `<div class="section-head"><div><p class="eyebrow">Selected work</p><h2>${escapeHtml(title)}</h2></div>${intro ? `<p>${escapeHtml(intro)}</p>` : ""}</div>`;
}

function renderProjects(snapshot: PortfolioSnapshot, featuredOnly = false) {
  const items = (featuredOnly ? snapshot.projects.filter((item) => item.featured) : snapshot.projects)
    .slice().sort((a, b) => a.sortOrder - b.sortOrder);
  if (!items.length) return `<p class="empty">${escapeHtml(copy(snapshot.locale).noProjects)}</p>`;
  const categories = [...new Set(items.map((item) => item.category?.trim()).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b));
  const controls = `<div class="discovery" data-project-discovery><label><span class="sr-only">Search projects</span><input type="search" data-project-search placeholder="${escapeHtml(copy(snapshot.locale).searchHint)}" autocomplete="off"></label></div>
    <div class="discovery-filters" data-project-filters role="group" aria-label="${escapeHtml(copy(snapshot.locale).filter)}"><button type="button" data-category="all" aria-pressed="true">${escapeHtml(copy(snapshot.locale).all)}</button>${categories.map((category) => `<button type="button" data-category="${escapeHtml(category)}" aria-pressed="false">${escapeHtml(category)}</button>`).join("")}</div>`;
  const cards = items.map((item) => {
    const image = safeUrl(item.imageUrl);
    const demo = safeUrl(item.demoUrl);
    const source = safeUrl(item.sourceUrl);
    const title = escapeHtml(item.title);
    const searchText = [item.title, item.summary, item.description, item.category, ...item.technologies].filter(Boolean).join(" ").toLowerCase();
    return `<article class="card" data-project-card data-category="${escapeHtml(item.category || "")}" data-search="${escapeHtml(searchText)}">${image ? `<img class="project-image" src="${escapeHtml(image)}" alt="" loading="lazy">` : ""}
      <div class="project-title"><h3>${title}</h3>${demo ? `<a href="${escapeHtml(demo)}" target="_blank" rel="noopener noreferrer">Live ↗</a>` : ""}</div>
      ${item.category ? `<p class="meta">${escapeHtml(item.category)} · ${escapeHtml(item.status.replaceAll("_", " "))}</p>` : ""}
      <p>${escapeHtml(item.summary || item.description || "")}</p>
      ${item.technologies.length ? '<div class="tags">' + item.technologies.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("") + "</div>" : ""}
      ${source ? `<p class="meta"><a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">Source code ↗</a></p>` : ""}
    </article>`;
  }).join("");
  const legacyProjectStyle = snapshot.design && "projectStyle" in snapshot.design ? snapshot.design.projectStyle : "cards";
  return controls + '<div class="grid project-grid--' + legacyProjectStyle + '" data-project-grid>' + cards + '</div>' + `<p class="discovery-empty" data-project-empty role="status">${escapeHtml(copy(snapshot.locale).noMatch)}</p>`;
}

function renderExperience(snapshot: PortfolioSnapshot) {
  if (!snapshot.experiences.length) return '<p class="empty">Experience details have not been added yet.</p>';
  return snapshot.experiences.slice().sort((a,b)=>a.sortOrder-b.sortOrder).map((item) => `
    <article class="timeline"><p class="date">${dateRange(item.startDate,item.endDate,item.isCurrent)}${item.location ? "<br>" + escapeHtml(item.location) : ""}</p>
    <div><h3>${escapeHtml(item.role)}</h3><p class="meta">${escapeHtml(item.organization)}</p>${item.description ? `<p>${escapeHtml(item.description)}</p>` : ""}</div></article>`).join("");
}

function renderEducation(snapshot: PortfolioSnapshot) {
  if (!snapshot.educations.length) return '<p class="empty">Education details have not been added yet.</p>';
  return snapshot.educations.slice().sort((a,b)=>a.sortOrder-b.sortOrder).map((item) => {
    const link = safeUrl(item.credentialUrl);
    return `<article class="timeline"><p class="date">${dateRange(item.startDate,item.endDate)}</p><div><h3>${escapeHtml(item.qualification)}</h3><p class="meta">${escapeHtml(item.institution)}${item.fieldOfStudy ? " · " + escapeHtml(item.fieldOfStudy) : ""}</p>${item.description ? `<p>${escapeHtml(item.description)}</p>` : ""}${link ? `<p><a href="${escapeHtml(link)}" rel="noopener noreferrer">View credential ↗</a></p>` : ""}</div></article>`;
  }).join("");
}

function renderSkills(snapshot: PortfolioSnapshot) {
  const groups = new Map<string, string[]>();
  for (const skill of snapshot.skills.slice().sort((a,b)=>a.sortOrder-b.sortOrder)) {
    const list = groups.get(skill.category) ?? [];
    list.push(skill.name);
    groups.set(skill.category, list);
  }
  if (!groups.size) return '<p class="empty">Skills will appear here when added.</p>';
  return '<div class="skill-groups">' + [...groups.entries()].map(([category, names]) => `
    <div class="skill-group"><h3>${escapeHtml(category)}</h3><div class="skill-list">${names.map((name) => `<span class="tag">${escapeHtml(name)}</span>`).join("")}</div></div>`).join("") + "</div>";
}

function renderSocials(snapshot: PortfolioSnapshot) {
  const links = snapshot.socialLinks.map((item) => {
    const href = safeUrl(item.url);
    return href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label || item.platform)} ↗</a>` : "";
  }).filter(Boolean);
  return links.length ? '<div class="socials">' + links.join("") + "</div>" : "";
}

const DESIGN_THEMES = {
  editorial: { paper: "#f8f7f4", surface: "#ffffff", ink: "#171717", muted: "#66645f", line: "#e7e4dd", soft: "#f5e9ef", max: "1080px" },
  minimal: { paper: "#ffffff", surface: "#ffffff", ink: "#171717", muted: "#626262", line: "#e9e9e9", soft: "#f4f4f4", max: "1120px" },
  bold: { paper: "#f7f5f2", surface: "#ffffff", ink: "#171717", muted: "#5c5550", line: "#ded8d1", soft: "#fce7f2", max: "1200px" },
  technical: { paper: "#f3f7fb", surface: "#ffffff", ink: "#132238", muted: "#53657a", line: "#dbe5f0", soft: "#e5effa", max: "1160px" },
  warm: { paper: "#fbf4ec", surface: "#fffaf4", ink: "#30251f", muted: "#74665c", line: "#eadccf", soft: "#f7e7d7", max: "1080px" }
} as const;
const DESIGN_ACCENTS = {
  pink: { color: "#DF1377", soft: "#FCE7F2" }, blue: { color: "#2563EB", soft: "#DBEAFE" },
  teal: { color: "#0F766E", soft: "#CCFBF1" }, violet: { color: "#7C3AED", soft: "#EDE9FE" },
  amber: { color: "#B45309", soft: "#FEF3C7" }, coral: { color: "#E05A47", soft: "#FDE8E5" }
} as const;

function renderDesignStyles(snapshot: PortfolioSnapshot) {
  const design = snapshot.design;
  if (!design || !("theme" in design)) return "";
  const theme = DESIGN_THEMES[design.theme];
  const accent = DESIGN_ACCENTS[design.accent];
  const styleRules: Record<string, string> = {
    editorial: ".hero{max-width:900px;padding-top:64px}.section{padding-block:72px}.card{border-radius:4px}.project-image{border-radius:2px}.eyebrow{letter-spacing:.22em}",
    studio: "body{background:#efeee9}.nav{min-height:88px}.hero{max-width:1040px;padding:82px 0 100px}.hero h1{font-size:clamp(58px,9vw,112px);max-width:1000px;line-height:.94}.section{padding-block:76px}.card{border-radius:6px}.project-image{border-radius:4px}",
    brutalist: "body{background:#fff;color:#111}.nav,footer,.section,.card,.skill-group,.contact{border:2px solid #111;border-radius:0;box-shadow:5px 5px 0 #111}.hero h1{font-weight:950;text-transform:uppercase;letter-spacing:-.09em}.button{border-radius:0;border-width:2px}.card{box-shadow:6px 6px 0 #111}.tag{border-radius:0}.contact{background:#111;box-shadow:6px 6px 0 var(--accent)}",
    minimal: "body{background:#fff}.nav{border:0}.hero{max-width:760px;padding-block:100px 120px}.section{border-color:#eee;padding-block:84px}.card,.skill-group{border:0;background:#f7f7f7;border-radius:2px}.project-image{border-radius:2px}.button{border-radius:4px}",
    dark: "body{background:#101116;color:#f4f2ee;--paper:#101116;--surface:#191b23;--ink:#f4f2ee;--muted:#a6a8b3;--line:#30323c}.nav{background:#101116}.card,.skill-group{background:#191b23;border-color:#30323c}.contact{background:#242631;border:1px solid #3a3d49}.button.primary{background:var(--accent);border-color:var(--accent)}.button.secondary{background:#191b23;color:#f4f2ee;border-color:#3a3d49}",
    technical: "body{background:#f4f7fa}.hero{max-width:980px}.hero h1{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:clamp(38px,6vw,72px);letter-spacing:-.08em}.eyebrow,.meta,.tag{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}.card{border-radius:8px}.section{border-top-style:dashed}",
    playful: "body{background:#fbf8ff}.hero{padding-block:76px 96px}.hero h1{font-weight:850;letter-spacing:-.07em}.card,.skill-group{border-radius:24px;border:0;background:#fff;box-shadow:0 14px 38px rgba(62,39,92,.08)}.project-image{border-radius:16px}.button{border-radius:14px}.contact{border-radius:28px;background:linear-gradient(120deg,#24203a,#49325f)}",
    luxury: "body{background:#f6f1e8;color:#28231e;--paper:#f6f1e8;--surface:#fcfaf6;--ink:#28231e;--muted:#756b5e;--line:#ded4c5}.hero{max-width:940px;padding-block:100px 116px}.hero h1,h2,h3{font-family:Georgia,'Times New Roman',serif;font-weight:500;letter-spacing:-.045em}.hero h1{font-size:clamp(54px,8vw,100px);line-height:.98}.card,.skill-group{border-radius:2px;background:#fcfaf6}.button{border-radius:2px;text-transform:uppercase;letter-spacing:.12em;font-size:10px}"
  };
  const typeRules: Record<string, string> = {
    modern: "",
    editorial: "h1,h2,h3{font-family:Georgia,'Times New Roman',serif;font-weight:500;letter-spacing:-.055em}",
    geometric: "h1,h2,h3{font-family:Arial,sans-serif;font-weight:850;letter-spacing:-.075em}",
    mono: "h1,h2,h3,.eyebrow,.meta,.tag{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}"
  };
  const surfaceRules: Record<string, string> = {
    flat: ".card,.skill-group{border:0;box-shadow:none;background:transparent;padding-inline:0}.project-image{border-radius:0}",
    bordered: "",
    elevated: ".card,.skill-group{border:0;box-shadow:0 16px 40px rgba(20,20,30,.09)}",
    glass: ".card,.skill-group{background:color-mix(in srgb,var(--surface) 78%,transparent);backdrop-filter:blur(16px);border-color:color-mix(in srgb,var(--line) 65%,transparent)}"
  };
  const densityRules: Record<string, string> = {
    airy: "",
    balanced: "main{padding-top:56px}.section{padding-block:48px}.card{padding:20px}.grid{gap:12px}",
    compact: "main{padding-top:40px}.section{padding-block:34px}.hero{padding-block:32px 46px}.card{padding:16px}.grid{gap:10px}.timeline{padding-block:14px}"
  };
  const backgroundRules: Record<string, string> = {
    solid: "",
    gradient: "body{background:linear-gradient(145deg,var(--paper),var(--accent-soft) 150%)}",
    grid: "body{background-color:var(--paper);background-image:linear-gradient(to right,color-mix(in srgb,var(--line) 45%,transparent) 1px,transparent 1px),linear-gradient(to bottom,color-mix(in srgb,var(--line) 45%,transparent) 1px,transparent 1px);background-size:32px 32px}",
    glow: "body{background:radial-gradient(ellipse at 15% 0%,var(--accent-soft),transparent 42%),var(--paper)}"
  };
  const heroRules = ".hero--centered{text-align:center;margin-inline:auto}.hero--centered .lede{margin-inline:auto}.hero--centered .actions{justify-content:center}.hero--split,.hero--banner{max-width:none;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);align-items:center;gap:36px}.hero--banner{padding:48px;border-radius:24px;background:var(--surface);border:1px solid var(--line)}.hero--statement{max-width:1000px;padding-block:80px 100px}.hero-profile{width:100%;max-height:420px;aspect-ratio:4/5;object-fit:cover;border-radius:22px;background:var(--accent-soft)}@media(max-width:700px){.hero--split,.hero--banner{display:flex;flex-direction:column-reverse;align-items:stretch;gap:24px}.hero--banner{padding:24px}.hero-profile{max-height:300px;aspect-ratio:16/9}}";
  return "<style>:root{--paper:" + theme.paper + ";--surface:" + theme.surface + ";--ink:" + theme.ink + ";--muted:" + theme.muted + ";--line:" + theme.line + ";--accent:" + accent.color + ";--accent-soft:" + accent.soft + ";--max:" + theme.max + "}" +
    (styleRules[design.style || "editorial"] || styleRules.editorial) +
    (typeRules[design.typography || "modern"] || "") +
    (surfaceRules[design.surfaceStyle || "bordered"] || "") +
    (densityRules[design.density || "airy"] || "") +
    (backgroundRules[design.background || "solid"] || "") + heroRules + "</style>";
}

function renderSection(snapshot: PortfolioSnapshot, sectionType: string, config: Record<string, unknown>) {
  const heading = typeof config.heading === "string" && config.heading.length < 120 ? config.heading : "";
  const intro = typeof config.intro === "string" && config.intro.length < 500 ? config.intro : "";
  const legacyDesign = snapshot.design && "heroHeadline" in snapshot.design ? snapshot.design : undefined;
  switch (sectionType) {
    case "hero": {
      const profile = snapshot.profile;
      const name = profile?.displayName || snapshot.portfolio.name;
      const headline = legacyDesign?.heroHeadline || profile?.headline || "A portfolio of thoughtful work.";
      const bio = legacyDesign?.heroBiography || profile?.biography || "A selection of projects, experience and ideas.";
      const email = profile?.contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.contactEmail) ? profile.contactEmail : null;
      const avatar = safeUrl(profile?.avatarUrl);
      const heroStyle = legacyDesign?.heroStyle || (legacyDesign?.layout === "centered" ? "centered" : legacyDesign?.layout === "split" && avatar ? "split" : "statement");
      const layout = "hero--" + heroStyle;
      return `<section class="hero ${layout}"><div class="hero-copy"><p class="eyebrow">${escapeHtml(profile?.location || "Independent professional")}</p><h1>${escapeHtml(headline)}</h1><p class="lede">${escapeHtml(bio)}</p><div class="actions"><a class="button primary" href="#projects">Explore work</a>${email ? `<a class="button secondary" href="mailto:${escapeHtml(email)}">Get in touch</a>` : ""}</div><p class="meta" style="margin-top:22px">${escapeHtml(name)}</p></div>${avatar && layout === "hero--split" ? `<img class="hero-profile" src="${escapeHtml(avatar)}" alt="Portrait of ${escapeHtml(name)}">` : ""}</section>`;
    }
    case "about":
      return `<section class="section"><h2>${escapeHtml(heading || "A little about me")}</h2><p class="about-copy">${escapeHtml(legacyDesign?.heroBiography || snapshot.profile?.biography || intro || "Add a short introduction in your portfolio CMS.")}</p></section>`;
    case "featured_projects":
    case "projects_grid":
      return `<section class="section" id="projects">${sectionHeading(heading || (sectionType === "featured_projects" ? "Selected work" : "Projects"), intro)}${renderProjects(snapshot, sectionType === "featured_projects")}</section>`;
    case "experience":
      return `<section class="section"><h2>${escapeHtml(heading || "Experience")}</h2>${renderExperience(snapshot)}</section>`;
    case "education":
      return `<section class="section"><h2>${escapeHtml(heading || "Education")}</h2>${renderEducation(snapshot)}</section>`;
    case "skills":
      return `<section class="section"><h2>${escapeHtml(heading || "Skills & tools")}</h2>${renderSkills(snapshot)}</section>`;
    case "social_links":
      return `<section class="section"><h2>${escapeHtml(heading || "Find me elsewhere")}</h2>${renderSocials(snapshot)}</section>`;
    case "contact_cta": {
      const email = snapshot.profile?.contactEmail;
      return `<section class="section"><div class="contact"><div><p class="eyebrow">Next conversation</p><h2>${escapeHtml(heading || "Have a project in mind?")}</h2><p>${escapeHtml(intro || "Get in touch to discuss a collaboration or opportunity.")}</p></div>${email ? `<a class="button" href="mailto:${escapeHtml(email)}">Contact me ↗</a>` : ""}</div></section>`;
    }
    default:
      return "";
  }
}

function defaultSections(snapshot: PortfolioSnapshot, pageType: string) {
  const types = pageType === "home"
    ? ["hero", "featured_projects", "about", "experience", "skills", "contact_cta", "social_links"]
    : pageType === "projects" ? ["projects_grid"]
    : pageType === "about" ? ["about", "experience", "education", "skills"]
    : pageType === "resume" ? ["experience", "education", "skills", "projects_grid"]
    : pageType === "contact" ? ["contact_cta", "social_links"] : ["about", "projects_grid"];
  return types.map((type) => renderSection(snapshot, type, {})).join("");
}

function getMainLandmarkId(markup: string): string | null {
  const mainTag = markup.match(/<main\b([^>]*)>/i);
  const id = mainTag?.[1]?.match(/(?:^|\s)id\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim();
  return id ? decodeHTMLAttribute(id) || null : null;
}

function renderPage(
  snapshot: PortfolioSnapshot,
  page: PortfolioSnapshot["pages"][number],
  pages: PortfolioSnapshot["pages"],
  siteUrl?: string,
  generatedDesign?: Extract<NonNullable<PortfolioSnapshot["design"]>, { pages: unknown }> | null,
  generatedDocument?: { slug: string; title: string; description: string; markup: string; css: string } | null
) {
  const isHome = page.pageType === "home" || page.slug === "home";
  const profileName = snapshot.profile?.displayName || snapshot.portfolio.name;
  const generatedPage = generatedDesign?.pages.find((item) => item.slug === page.slug) ?? null;
  const title = generatedPage?.title || page.title || profileName;
  const nav = pages.map((item) => `<a href="${escapeHtml(item.slug === "home" || item.pageType === "home" ? "index.html" : item.slug + ".html")}" ${item.slug === page.slug ? 'aria-current="page"' : ""}>${escapeHtml(item.title)}</a>`).join("");
  const content = generatedDocument?.markup ?? (page.sections.length
    ? page.sections.slice().sort((a,b)=>a.sortOrder-b.sortOrder).map((section) => renderSection(snapshot, section.sectionType, section.config)).join("")
    : defaultSections(snapshot, page.pageType));
  const description = (isHome ? generatedDesign?.description : generatedPage?.description) || page.description || snapshot.profile?.headline || snapshot.profile?.biography || "A portfolio by " + profileName;
  const canonicalTitle = generatedDesign ? (isHome ? generatedDesign.title : title + " — " + generatedDesign.title) : isHome ? profileName : title + " — " + profileName;
  const pagePath = isHome ? "" : page.slug + ".html";
  const canonicalUrl = siteUrl ? new URL(pagePath, siteUrl.endsWith("/") ? siteUrl : siteUrl + "/").toString() : null;
  const socialImage = safeUrl(snapshot.profile?.avatarUrl);
  const socialLinks = snapshot.socialLinks.map((item) => safeUrl(item.url)).filter((url): url is string => Boolean(url));
  const syncedDate = snapshot.lastSyncedAt && Number.isFinite(Date.parse(snapshot.lastSyncedAt)) ? new Date(snapshot.lastSyncedAt) : null;
  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Person",
    name: profileName,
    description,
    ...(syncedDate ? { dateModified: syncedDate.toISOString() } : {}),
    ...(canonicalUrl ? { url: canonicalUrl } : {}),
    sameAs: socialLinks
  }).replace(/</g, "\\u003c");
  const styles = generatedDesign
    ? `<style>${escapeCssForStyleElement(AI_AUTHORED_BASE_CSS)}</style><style>${escapeCssForStyleElement(generatedDocument?.css ?? "")}</style>`
    : `<style>${CSS}</style>${renderDesignStyles(snapshot)}`;
  const mainLandmarkId = generatedDocument ? getMainLandmarkId(generatedDocument.markup) || "main" : "main";
  const body = generatedDesign
    ? `<body><a class="mf-skip-link" href="#${escapeHtml(encodeURIComponent(mainLandmarkId))}">${escapeHtml(copy(snapshot.locale).skip)}</a>${content}</body>`
    : `<body><a class="skip" href="#main">${escapeHtml(copy(snapshot.locale).skip)}</a><header><div class="wrap nav"><a class="brand" href="index.html">${escapeHtml(profileName)}<span>.</span></a><nav aria-label="Main navigation">${nav}</nav></div></header><main id="main" class="wrap">${content || '<p class="empty">This page is being prepared.</p>'}</main><footer><div class="wrap footer-inner"><span>© ${new Date().getUTCFullYear()} ${escapeHtml(profileName)}</span>${renderSocials(snapshot)}${syncedDate ? `<span>${escapeHtml(copy(snapshot.locale).lastSynced)}: <time datetime="${syncedDate.toISOString()}">${new Intl.DateTimeFormat(snapshot.locale || "en", { dateStyle: "medium", timeZone: "UTC" }).format(syncedDate)}</time></span>` : ""}<span>Made with MorphFolio</span></div></footer><script>
(function(){
  document.querySelectorAll('[data-project-discovery]').forEach(function(root){
    var scope=root.parentElement;
    var input=root.querySelector('[data-project-search]');
    var filters=scope.querySelector('[data-project-filters]');
    var cards=Array.prototype.slice.call(scope.querySelectorAll('[data-project-card]'));
    var empty=scope.querySelector('[data-project-empty]');
    if(!input||!filters||!cards.length)return;
    var active='all';
    function update(){
      var query=input.value.trim().toLowerCase();
      var visible=0;
      cards.forEach(function(card){
        var matchesCategory=active==='all'||card.getAttribute('data-category')===active;
        var matchesQuery=!query||(card.getAttribute('data-search')||'').indexOf(query)!==-1;
        var show=matchesCategory&&matchesQuery;
        card.hidden=!show;
        if(show)visible++;
      });
      if(empty)empty.style.display=visible?'none':'block';
    }
    input.addEventListener('input',update);
    filters.addEventListener('click',function(event){
      var button=event.target.closest('button[data-category]');
      if(!button)return;
      active=button.getAttribute('data-category')||'all';
      filters.querySelectorAll('button[data-category]').forEach(function(item){item.setAttribute('aria-pressed',item===button?'true':'false');});
      update();
    });
  });
})();
</script></body>`;
  return `<!doctype html><html lang="${snapshot.locale || "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${escapeHtml(description)}"><meta name="theme-color" content="#f8f7f4"><meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(canonicalTitle)}"><meta property="og:description" content="${escapeHtml(description)}">${canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}"><meta property="og:url" content="${escapeHtml(canonicalUrl)}">` : ""}${socialImage ? `<meta property="og:image" content="${escapeHtml(socialImage)}">` : ""}<meta name="twitter:card" content="${socialImage ? "summary_large_image" : "summary"}"><meta name="twitter:title" content="${escapeHtml(canonicalTitle)}"><meta name="twitter:description" content="${escapeHtml(description)}">${socialImage ? `<meta name="twitter:image" content="${escapeHtml(socialImage)}">` : ""}<script type="application/ld+json">${structuredData}</script><title>${escapeHtml(canonicalTitle)}</title>${styles}</head>${body}</html>`;
}

export function renderFolioEditorial(snapshot: PortfolioSnapshot, options: { siteUrl?: string } = {}): RenderedPortfolioSite {
  if (!snapshot || !snapshot.portfolio || !Array.isArray(snapshot.pages)) {
    throw new TypeError("A valid portfolio snapshot is required.");
  }
  const generatedDesign = snapshot.design && "pages" in snapshot.design ? snapshot.design : null;
  const generatedDocument = generatedDesign ? renderAiAuthoredDocument(snapshot, generatedDesign) : null;
  const pages = generatedDesign
    ? generatedDesign.pages.map((page, index) => ({
        title: page.title, slug: page.slug, pageType: page.slug === "home" ? "home" : "custom",
        description: page.description, sortOrder: index, sections: []
      }))
    : snapshot.pages.length ? snapshot.pages : [{
        title: "Home", slug: "home", pageType: "home", description: null, sortOrder: 0, sections: []
      }];
  const slugs = new Set<string>();
  for (const page of pages) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(page.slug)) throw new TypeError("Page slugs must be URL-safe.");
    if (slugs.has(page.slug)) throw new TypeError("Page slugs must be unique.");
    slugs.add(page.slug);
  }
  const siteUrl = options.siteUrl ? new URL(options.siteUrl).toString().replace(/\/$/, "") + "/" : undefined;
  if (siteUrl && !siteUrl.startsWith("https://")) throw new TypeError("The public site URL must use HTTPS.");
  const files: Record<string, string> = {};
  for (const page of pages) {
    const filename = page.pageType === "home" || page.slug === "home" ? "index.html" : page.slug + ".html";
    if (files[filename]) throw new TypeError("Only one home page can be rendered.");
    const generatedPage = generatedDocument?.pages.find((item) => item.slug === page.slug) ?? null;
    files[filename] = renderPage(snapshot, page, pages, siteUrl, generatedDesign, generatedPage && generatedDocument ? { ...generatedPage, css: generatedDocument.css } : null);
  }
  if (!files["index.html"]) {
    const home = { title: "Home", slug: "home", pageType: "home", description: null, sortOrder: -1, sections: [] };
    files["index.html"] = renderPage(snapshot, home, pages, siteUrl);
  }
  if (siteUrl) {
    const sitemapEntries = pages.map((page) => {
      const path = page.pageType === "home" || page.slug === "home" ? "" : page.slug + ".html";
      const url = new URL(path, siteUrl).toString();
      return `  <url><loc>${escapeHtml(url)}</loc></url>`;
    }).join("\n");
    files["sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`;
    files["robots.txt"] = `User-agent: *\nAllow: /\nSitemap: ${siteUrl}sitemap.xml\n`;
  }
  return { files, pageCount: Object.keys(files).length, templateId: generatedDesign ? "ai-authored" : "folio-editorial" };
}
