import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://vjct.co.uk",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-vjct-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const headers = { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const ADMIN = "vjcloudtech@vjct.co.uk";
const AGENTS: Record<string, { name: string; brief: string; domains?: string[] }> = {
  "VJCT-ORCHESTRATOR-001": { name: "VJCT AI Coordinator", brief: "Coordinate the eight specialist workstreams. Review current verified VJCT records and perform a concise web scan for urgent company-relevant changes, market signals, deadlines and risks. Do not claim to have reviewed private records unless provided in this request." },
  "VJCT-AGENT-001": { name: "UK Government Tender Intelligence", brief: "Find current UK public procurement notices relevant to SAP, Microsoft, AI, cloud, cybersecurity, licensing, IT support and digital transformation. Check buyer, notice type, publication/update date, deadline, value, eligibility and source documents. Give cautious BID / NO-BID / NEEDS REVIEW recommendations only where evidence supports them.", domains: ["find-tender.service.gov.uk","contractsfinder.service.gov.uk","crowncommercial.gov.uk","sell2wales.gov.wales","publiccontractsscotland.gov.uk","etendersni.gov.uk","health-family.force.com","nhs.uk","gov.uk"] },
  "VJCT-AGENT-002": { name: "Global Business Opportunities", brief: "Research international public procurement and enterprise IT opportunities for UK supplier VJ Cloud Tech Ltd. Check geography, country eligibility, local registration, partnership and delivery constraints. Do not assume eligibility.", domains: ["ted.europa.eu","sam.gov","ungm.org","dgmarket.com","find-tender.service.gov.uk"] },
  "VJCT-AGENT-003": { name: "Microsoft Solutions", brief: "Find current Microsoft 365, Azure, Power Platform, Power BI, SharePoint, licensing, implementation, support, automation and Copilot opportunities. Verify partner-programme conditions and do not claim reseller or partner permissions unless supported by public evidence." },
  "VJCT-AGENT-004": { name: "SAP Enterprise Solutions", brief: "Find SAP SuccessFactors, Employee Central, Employee Central Payroll, SAP BTP, Integration Suite, CPI, Groovy, OData, SAP Security, GRC, BASIS, ABAP, implementation, testing and support opportunities. Distinguish job/contract listings from procurement tenders and avoid overstating VJCT capabilities." },
  "VJCT-AGENT-005": { name: "Enterprise AI Solutions", brief: "Research commercially realistic enterprise AI automation, governance, compliance, security, agentic workflows and proof-of-concept opportunities. Include buyer problem, likely budget signals, delivery complexity, competitors and pilot proposition." },
  "VJCT-AGENT-006": { name: "Sales Development", brief: "Build a UK B2B target-account pipeline, not a tender list. Research SMEs, local service providers, start-ups, hospitality businesses and suitable mid-market organisations with public evidence of a SAP, Microsoft, AI, cloud, HR/payroll, integration, cybersecurity or digital-modernisation need. Use company websites, public strategy documents, annual reports, technology and recruitment signals, and credible business news. Do not treat closed awards, contract notices or job adverts as leads. Use business contact roles and permitted public sources only; avoid personal or sensitive data. Prepare evidence-backed account briefs and outreach drafts only; never contact anyone." },
  "VJCT-AGENT-007": { name: "Sales and Marketing", brief: "Research competitors, UK market demand, positioning and content opportunities for VJCT. Draft practical website, LinkedIn and campaign ideas. Do not invent customer case studies, certifications, delivery history, performance figures or claims." },
  "VJCT-AGENT-008": { name: "Email and Business Communications", brief: "Review the authorised Zoho Mail messages supplied in the mailbox context. Classify genuine business enquiries, identify deadlines and follow-ups, summarise important messages, and prepare reply drafts for Director review. If no mailbox records are supplied, state that inbox sync is not yet available. Never send, forward, delete, archive, or mark messages as read." },
};
function normaliseAgentId(value: string): string {
  if (/^AGENT-00[1-8]$/.test(value)) return "VJCT-" + value;
  return value;
}
function parseStructuredData(source: string): {data:Record<string,unknown>|null;cleanText:string} {
  const openTag = "<VJCT_STRUCTURED_DATA>";
  const closeTag = "</VJCT_STRUCTURED_DATA>";
  let start = source.indexOf(openTag);
  let end = start >= 0 ? source.indexOf(closeTag, start + openTag.length) : -1;
  let block = "";
  let payload = "";
  if (start >= 0 && end > start) {
    block = source.slice(start, end + closeTag.length);
    payload = source.slice(start + openTag.length, end).trim();
  } else {
    const marker = String.fromCharCode(96).repeat(3) + "VJCT_STRUCTURED_DATA";
    const fence = String.fromCharCode(96).repeat(3);
    start = source.indexOf(marker);
    end = start >= 0 ? source.indexOf(fence, start + marker.length) : -1;
    if (start < 0 || end < 0) return { data:null, cleanText:source };
    block = source.slice(start, end + fence.length);
    payload = source.slice(start + marker.length, end).trim();
  }
  try { return { data:JSON.parse(payload), cleanText:source.replace(block,"").trim() }; }
  catch { return { data:null, cleanText:source.replace(block,"").trim() }; }
}
function json(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status, headers }); }
function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split(".")[1];
  if (!part) throw new Error("Invalid session token");
  return JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
}
async function rest(url: string, key: string, token: string, path: string, method = "GET", body?: unknown) {
  const response = await fetch(url + "/rest/v1/" + path, {
    method,
    headers: { apikey: key, ...(token ? { Authorization: "Bearer " + token } : {}), "Content-Type": "application/json", Prefer: "return=representation" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error("Database request failed (" + response.status + ")");
  return text ? JSON.parse(text) : null;
}


async function recordAiProviderUsage(
  url:string,key:string,token:string,provider:string,inputTokens:number,outputTokens:number,
  status:number,error:string|null,state:string,cooldownUntil:string|null
) {
  const now = Date.now();
  const minuteStart = new Date(Math.floor(now/60000)*60000);
  const dayStart = new Date(Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),new Date(now).getUTCDate()));
  for (const window of [
    {kind:"minute",start:minuteStart,end:new Date(minuteStart.getTime()+60000)},
    {kind:"day",start:dayStart,end:new Date(dayStart.getTime()+86400000)},
  ]) {
    try {
      await rest(url,key,token,"rpc/record_ai_provider_usage","POST",{
        p_provider_id:provider.toLowerCase(),
        p_window_kind:window.kind,
        p_window_started_at:window.start.toISOString(),
        p_window_ends_at:window.end.toISOString(),
        p_input_tokens:Math.max(0,Math.round(inputTokens||0)),
        p_output_tokens:Math.max(0,Math.round(outputTokens||0)),
        p_status:status,
        p_error:error,
        p_state:state,
        p_cooldown_until:cooldownUntil,
      });
    } catch (err) { console.warn("AI usage telemetry failed:",err instanceof Error?err.message:String(err)); }
  }
}

async function canUseGroqBudget(url:string,key:string,token:string,prompt:string,useBrowserSearch:boolean):Promise<boolean> {
  const now = Date.now();
  const minuteStart = new Date(Math.floor(now/60000)*60000).toISOString();
  const dayStart = new Date(Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),new Date(now).getUTCDate())).toISOString();
  try {
    const [minuteRows,dayRows] = await Promise.all([
      rest(url,key,token,"ai_provider_usage_windows?provider_id=eq.groq&window_kind=eq.minute&window_started_at=eq."+encodeURIComponent(minuteStart)+"&select=requests_used,input_tokens,output_tokens"),
      rest(url,key,token,"ai_provider_usage_windows?provider_id=eq.groq&window_kind=eq.day&window_started_at=eq."+encodeURIComponent(dayStart)+"&select=requests_used,input_tokens,output_tokens"),
    ]);
    const minute = Array.isArray(minuteRows)?minuteRows[0]||{}:{};
    const day = Array.isArray(dayRows)?dayRows[0]||{}:{};
    const estimatedInput = Math.ceil(prompt.length/4);
    const reserve = estimatedInput + (useBrowserSearch?2500:1800);
    const minuteUsed = Number(minute.input_tokens||0)+Number(minute.output_tokens||0);
    const dayUsed = Number(day.input_tokens||0)+Number(day.output_tokens||0);
    const dailySafetyCap = useBrowserSearch ? 120000 : 185000;
    return Number(minute.requests_used||0)<8 && minuteUsed+reserve<7600 && dayUsed+reserve<dailySafetyCap;
  } catch { return true; }
}

async function readProviderError(response: Response, provider: string): Promise<never> {
  const raw = await response.text();
  let detail = raw.slice(0, 500);
  try {
    const parsed = JSON.parse(raw);
    detail = String(parsed?.error?.message || parsed?.message || detail);
  } catch { /* Keep bounded raw response. */ }
  throw new Error(provider + " HTTP " + response.status + (detail ? ": " + detail.slice(0, 350) : ""));
}

function collectUrls(value: string, provider: string): Array<{url:string;title:string}> {
  const found: Array<{url:string;title:string}> = [];
  const add = (candidate: string, title?: string) => {
    const clean = String(candidate || "").replace(/[.,;:!?]+$/, "").replace(/[)\]}>]+$/, "");
    if (!/^https:\/\//i.test(clean)) return;
    // Search-engine result pages are not evidence links; keep direct source pages instead.
    if (/(?:exa\.ai\/search|google\.[^/]+\/search|bing\.com\/search|search\.brave\.com|duckduckgo\.com\/\?q=)/i.test(clean)) return;
    if (!found.some(item => item.url === clean)) {
      found.push({ url: clean, title: String(title || provider + " source").trim().slice(0,180) });
    }
  };
  // Preserve descriptive labels when the provider returns Markdown links.
  for (const match of value.matchAll(/\[([^\]]{2,180})\]\((https?:\/\/[^)\s]+)\)/g)) {
    add(match[2], match[1]);
  }
  // Also recover direct URLs from tool output when no Markdown label is available.
  const matches = value.match(/https?:\/\/[^\s<>)\]"']+/g) || [];
  for (const url of matches) add(url);
  return found;
}

function enrichCitations(text: string, citations: Array<{url:string;title:string}>): Array<{url:string;title:string;description?:string;action_taken?:string}> {
  const lines = text.split(/\r?\n/);
  return citations.map(citation => {
    const line = lines.find(item => item.includes(citation.url));
    if (!line) return citation;
    const evidence = line.match(/(?:Evidence|What it supports|Source information)\s*:\s*(.*?)(?=\s*(?:—|–|\|)\s*(?:How used|Use|How the agent used it)\s*:|$)/i)?.[1]?.trim();
    const action = line.match(/(?:How used|Use|How the agent used it)\s*:\s*(.*)$/i)?.[1]?.trim();
    return { ...citation, ...(evidence ? { description:evidence } : {}), ...(action ? { action_taken:action } : {}) };
  });
}




async function searchTavilyForAgent(agentId:string): Promise<Array<Record<string,unknown>>> {
  const apiKey = Deno.env.get("TAVILY_API_KEY") || "";
  if (!apiKey) return [];
  const queries: Record<string,string> = {
    "VJCT-AGENT-002":"UK and EU open SAP cloud HR payroll integration software and cybersecurity procurement opportunities 2026 2027",
    "VJCT-AGENT-003":"UK Microsoft 365 Azure Power Platform cloud migration and managed support opportunities SMEs public sector 2026",
    "VJCT-AGENT-004":"UK and EU SAP SuccessFactors payroll ERP integration implementation support tenders 2026 2027",
    "VJCT-AGENT-005":"UK SME AI automation software development cloud security and digital transformation opportunities 2026",
    "VJCT-AGENT-006":"UK SMEs hospitality local services recent SAP HR payroll cloud Microsoft 365 AI automation and cybersecurity needs 2026",
    "VJCT-AGENT-007":"UK SME technology consulting demand trends SAP cloud AI automation digital marketing 2026",
  };
  const query = queries[agentId];
  if (!query) return [];
  const response = await fetch("https://api.tavily.com/search", {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    signal:AbortSignal.timeout(15000),
    body:JSON.stringify({
      api_key:apiKey,
      query,
      search_depth:"basic",
      topic:"general",
      max_results:8,
      include_answer:false,
      include_raw_content:false,
      include_images:false,
    }),
  });
  if (!response.ok) throw new Error("Tavily search returned HTTP " + response.status);
  const payload = await response.json();
  const results = Array.isArray(payload.results) ? payload.results as Array<Record<string,unknown>> : [];
  return results.slice(0,5).map(item=>({
    title:String(item.title||""),
    url:String(item.url||""),
    content:String(item.content||"").slice(0,900),
    score:Number(item.score||0),
    published_date:item.published_date||null,
  })).filter(item=>String(item.url).startsWith("https://") && item.title);
}

async function searchTedOpenNotices(): Promise<Array<Record<string,unknown>>> {
  const endpoint = "https://api.ted.europa.eu/v3/notices/search";
  const response = await fetch(endpoint, {
    method:"POST",
    headers:{"Content-Type":"application/json","Accept":"application/json"},
    signal:AbortSignal.timeout(20000),
    body:JSON.stringify({
      query:"(classification-cpv=72* OR classification-cpv=48*) AND form-type=competition AND publication-date>=today(-180) SORT BY publication-date DESC",
      fields:["publication-number","notice-type","form-type","notice-title","buyer-name","buyer-country","classification-cpv","publication-date","deadline-receipt-tender-date-lot","estimated-value-proc","estimated-value-cur-proc"],
      limit:100,page:1,scope:"ACTIVE",checkQuerySyntax:false,paginationMode:"PAGE_NUMBER",
    }),
  });
  if (!response.ok) throw new Error("TED search returned HTTP " + response.status);
  const payload = await response.json();
  const notices = Array.isArray(payload.notices) ? payload.notices as Array<Record<string,unknown>> : [];
  const pickText = (value: unknown): string => {
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return String(value[0] || "");
    if (value && typeof value === "object") {
      const obj = value as Record<string,unknown>;
      if (typeof obj.eng === "string") return obj.eng;
      if (Array.isArray(obj.eng)) return String(obj.eng[0] || "");
      const first = Object.values(obj)[0];
      if (typeof first === "string") return first;
      if (Array.isArray(first)) return String(first[0] || "");
    }
    return "";
  };
  const parseTedDate = (value: unknown): Date | null => {
    const raw = String(value || "").trim();
    if (raw.length < 10) return null;
    const zone = raw.slice(10) || "Z";
    const parsed = new Date(raw.slice(0,10) + "T00:00:00" + zone);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  };
  const countryNames: Record<string,string> = {
    LTU:"Lithuania",POL:"Poland",DEU:"Germany",GRC:"Greece",ESP:"Spain",ITA:"Italy",
    BEL:"Belgium",ROU:"Romania",HUN:"Hungary",SWE:"Sweden",BGR:"Bulgaria",
    CZE:"Czechia",HRV:"Croatia",NOR:"Norway",FRA:"France",IRL:"Ireland",NLD:"Netherlands",CYP:"Cyprus",
  };
  const keywords = ["sap","erp","payroll","human resources","cloud","azure","microsoft","cyber","security","mfa","audit","software","it services","digital","platform","data","integration","support","network","firewall","application","development","system"];
  const candidates = notices.map(notice => {
    const id = String(notice["publication-number"] || "").trim();
    const title = pickText(notice["notice-title"]);
    const buyer = pickText(notice["buyer-name"]);
    const countryCode = String((notice["buyer-country"] as unknown[])?.[0] || "");
    const cpv = Array.isArray(notice["classification-cpv"]) ? (notice["classification-cpv"] as unknown[]).map(String) : [];
    const deadlines = Array.isArray(notice["deadline-receipt-tender-date-lot"]) ? notice["deadline-receipt-tender-date-lot"] as unknown[] : [];
    const futureDeadlines = deadlines.map(parseTedDate).filter((date): date is Date => Boolean(date && date.getTime() > Date.now())).sort((a,b)=>a.getTime()-b.getTime());
    const titleLower = title.toLowerCase();
    const score = keywords.reduce((total,keyword)=>total+(titleLower.includes(keyword)?(keyword==="sap"||keyword==="erp"||keyword==="cloud"||keyword==="azure"||keyword==="microsoft"?14:7):0),40);
    return {
      id,title,buyer,country:countryNames[countryCode] || countryCode,country_code:countryCode,cpv,
      notice_type:String(notice["notice-type"] || ""),form_type:String(notice["form-type"] || ""),
      published_at:parseTedDate(notice["publication-date"])?.toISOString() || null,
      deadline_at:futureDeadlines[0]?.toISOString() || null,
      value:Number(notice["estimated-value-proc"] || 0) || null,
      currency:String(notice["estimated-value-cur-proc"] || "") || null,
      score:Math.min(92,score),
    };
  }).filter(item => item.id && item.title && item.buyer && item.notice_type === "cn-standard" &&
    item.form_type === "competition" && item.deadline_at &&
    !/(cancelled|canceled|withdrawn|awarded|nutrauktas|terminated)/i.test(item.title) &&
    keywords.some(keyword => item.title.toLowerCase().includes(keyword)))
    .sort((a,b)=>Number(b.score)-Number(a.score) || new Date(String(a.deadline_at)).getTime()-new Date(String(b.deadline_at)).getTime())
    .slice(0,30);
  const verified: Array<Record<string,unknown>> = [];
  for (let offset=0; offset<candidates.length && verified.length<12; offset+=6) {
    const batch = candidates.slice(offset,offset+6);
    const checked = await Promise.all(batch.map(async candidate => {
      try {
        const sourceUrl = "https://ted.europa.eu/en/notice/" + candidate.id + "/html";
        const page = await fetch(sourceUrl, {
          headers:{"Accept":"text/html","User-Agent":"VJCT-Tender-Verification/1.0"},
          signal:AbortSignal.timeout(6000),
        });
        if (!page.ok) return null;
        const html = (await page.text()).slice(0,400000);
        const lower = html.toLowerCase();
        if (!lower.includes(String(candidate.id).toLowerCase())) return null;
        const gpaPos = lower.indexOf("government procurement agreement (gpa)");
        const gpaYes = gpaPos >= 0 && lower.slice(gpaPos,gpaPos+700).includes("indicator.true");
        const reservedPos = lower.indexOf("reserved participation");
        const notReserved = reservedPos >= 0 && lower.slice(reservedPos,reservedPos+700).includes("reserved-procurement.none");
        if (!gpaYes || !notReserved) return null;
        const smePos = lower.indexOf("suitable for small and medium-sized enterprises");
        const smeSuitable = smePos >= 0 ? lower.slice(smePos,smePos+500).includes("indicator.true") : null;
        const titleLower = String(candidate.title).toLowerCase();
        let category = "IT services";
        if (titleLower.includes("sap") || titleLower.includes("erp") || titleLower.includes("payroll")) category = "ERP and business systems";
        else if (titleLower.includes("cloud") || titleLower.includes("azure") || titleLower.includes("microsoft")) category = "Cloud services";
        else if (titleLower.includes("cyber") || titleLower.includes("security") || titleLower.includes("mfa") || titleLower.includes("firewall")) category = "Cybersecurity";
        else if (titleLower.includes("software") || titleLower.includes("platform") || titleLower.includes("development")) category = "Software and digital services";
        const description = "Official active TED competition notice. GPA coverage is marked yes and reserved participation is marked none on the notice. UK supplier access is therefore potentially available under the GPA, subject to the covered service/threshold, tender conditions, local-language requirements and qualification criteria. SME suitability: " + (smeSuitable === null ? "not stated" : smeSuitable ? "yes" : "no") + ". Review the full notice before deciding whether VJCT can meet the requirements.";
        return {
          ...candidate,
          source_name:"TED",
          source_url:sourceUrl,
          category,
          description,
          verification_status:"verified",
          verified_at:new Date().toISOString(),
          recommendation:"needs_review",
          sme_suitable:smeSuitable,
          eligibility_evidence:{gpa_covered:true,reserved_participation:false,sme_suitable:smeSuitable,uk_supplier_access:"potential under GPA; confirm notice scope and thresholds",notice_page_checked:true},
        };
      } catch { return null; }
    }));
    for (const item of checked) if (item) verified.push(item);
  }
  return verified.slice(0,12);
}

async function verifyLeadEvidence(
  organisation: string,
  serviceInterest: string,
  evidence: Array<Record<string,unknown>>,
  citations: Array<{url:string;title:string}>
): Promise<Array<Record<string,unknown>>> {
  const normaliseUrl = (value: string) => {
    let url = value.trim().split("#")[0].toLowerCase();
    while (url.endsWith("/")) url = url.slice(0,-1);
    return url;
  };
  const orgTokens = organisation.toLowerCase().replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(token => token.length > 2);
  const interest = serviceInterest.toLowerCase();
  const serviceTerms = ["successfactors","payroll","microsoft 365","microsoft","azure","cloud","cybersecurity","security","integration","software","digital","copilot","sap"]
    .filter(term => interest.includes(term) || ["cloud","digital","security","software","integration"].includes(term));
  const verified: Array<Record<string,unknown>> = [];
  for (const item of evidence.slice(0,3)) {
    const url = String(item.url || "").trim();
    if (!url.startsWith("https://") || !citations.some(c => normaliseUrl(c.url) === normaliseUrl(url))) continue;
    const publishedAt = String(item.published_at || "");
    const publishedDate = publishedAt ? new Date(publishedAt) : null;
    if (publishedAt && (!publishedDate || !Number.isFinite(publishedDate.getTime()) ||
        publishedDate.getTime() > Date.now() + 86400000 || publishedDate.getTime() < Date.now() - 365*86400000)) continue;
    try {
      const response = await fetch(url, {
        headers: { "User-Agent":"VJCT-Research-Verifier/1.0", "Accept":"text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) continue;
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/html") && !contentType.includes("text/plain")) continue;
      const html = (await response.text()).slice(0,350000);
      const plain = html.replace(/<[^>]*>/g," ").replaceAll("&amp;","&").replaceAll("&nbsp;"," ").toLowerCase();
      const hasOrganisation = orgTokens.length > 0 && orgTokens.every(token => plain.includes(token));
      const hasServiceSignal = serviceTerms.some(term => plain.includes(term));
      const hasPublishedYear = !publishedDate || html.includes(String(publishedDate.getUTCFullYear()));
      if (hasOrganisation && hasServiceSignal && hasPublishedYear) {
        verified.push({ ...item, published_at:publishedDate?.toISOString() || null, signal_type:item.signal_type || (publishedDate ? "recent_buying_trigger" : "general_fit"), verified_at:new Date().toISOString(), verification:publishedDate ? "source page opened; organisation, service signal and recent publication year matched" : "source page opened; organisation and service fit matched; no dated buying trigger was verified" });
        break;
      }
    } catch { /* unreachable, blocked or stale pages are not qualified leads */ }
  }
  return verified;
}
async function runGeminiResearch(prompt: string): Promise<{text:string;citations:Array<{url:string;title:string}>;model:string}> {
  const apiKey = Deno.env.get("GEMINI_API_KEY") || "";
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  const model = Deno.env.get("GEMINI_AGENT_MODEL") || "gemini-3.8-flash";
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(45000),
    body: JSON.stringify({
      model,
      input: prompt,
      tools: [{ type: "google_search" }]
    })
  });
  if (!response.ok) await readProviderError(response, "Gemini");
  const result = await response.json();
  let text = String(result.output_text || "").trim();
  const citations: Array<{url:string;title:string}> = [];
  for (const step of (Array.isArray(result.steps) ? result.steps : [])) {
    if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) {
      if (!text && block.type === "text" && block.text) text += String(block.text);
      for (const annotation of (Array.isArray(block.annotations) ? block.annotations : [])) {
        if (annotation.type === "url_citation" && annotation.url) {
          citations.push({ url: String(annotation.url), title: String(annotation.title || "Gemini source") });
        }
      }
    }
  }
  text = text.trim();
  if (!text) throw new Error("Gemini returned no completed research text.");
  for (const item of collectUrls(text, "Gemini")) {
    if (!citations.some(existing => existing.url === item.url)) citations.push(item);
  }
  return { text, citations, model: String(result.model || model), usage:{input_tokens:Number(result.usageMetadata?.promptTokenCount||0),output_tokens:Number(result.usageMetadata?.candidatesTokenCount||0)} };
}

async function runGroqResearch(prompt: string, useBrowserSearch = true): Promise<{text:string;citations:Array<{url:string;title:string}>;model:string}> {
  const apiKey = Deno.env.get("GROQ_API_KEY") || "";
  if (!apiKey) throw new Error("GROQ_API_KEY is not configured.");
  const model = Deno.env.get("GROQ_AGENT_MODEL") || "openai/gpt-oss-20b";
  let response: Response;
  for (let attempt = 0; attempt < 3; attempt++) {
    response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        ...(useBrowserSearch ? { tools: [{ type: "browser_search" }], tool_choice: "auto" } : {}),
        reasoning_effort: "low",
        temperature: 0.2,
        // Keep the reservation below Groq's 8,000 TPM free-tier ceiling.
        max_completion_tokens: useBrowserSearch ? 1400 : 1200,
        stream: false
      })
    });
    if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 2) break;
    const errorText = await response.clone().text();
    const retryHeader = Number(response.headers.get("retry-after") || 0);
    const retryBody = Number(errorText.match(/try again in\\s+([0-9.]+)s/i)?.[1] || 0);
    const waitSeconds = Math.min(60, Math.max(5, retryHeader || retryBody || (response.status >= 500 ? 5 : 15)));
    console.warn("Groq rate limit reached; retrying after", waitSeconds, "seconds.");
    await new Promise(resolve => setTimeout(resolve, waitSeconds * 1000));
  }
  if (!response.ok) await readProviderError(response, "Groq");
  const result = await response.json();
  const message = result?.choices?.[0]?.message;
  const text = String(message?.content || "").trim();
  if (!text) throw new Error("Groq returned no completed research text.");
  const citations: Array<{url:string;title:string}> = [];
  const executed = Array.isArray(message?.executed_tools) ? message.executed_tools : [];
  for (const tool of executed) {
    const output = String(tool?.output || "");
    for (const item of collectUrls(output, "Groq")) {
      if (!citations.some(existing => existing.url === item.url)) citations.push(item);
    }
  }
  for (const item of collectUrls(text, "Groq")) {
    if (!citations.some(existing => existing.url === item.url)) citations.push(item);
  }
  return { text, citations, model: String(result.model || model), usage:{input_tokens:Number(result.usage?.prompt_tokens||0),output_tokens:Number(result.usage?.completion_tokens||0)} };
}

async function runOpenAIResearch(prompt: string, domains?: string[]): Promise<{text:string;citations:Array<{url:string;title:string}>;model:string}> {
  const apiKey = Deno.env.get("OPENAI_API_KEY") || "";
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");
  const tool: Record<string, unknown> = { type: "web_search", search_context_size: "medium" };
  if (domains?.length) tool.filters = { allowed_domains: domains };
  const model = Deno.env.get("VJCT_AGENT_MODEL") || "gpt-4.1";
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(45000),
    body: JSON.stringify({
      model,
      tools: [tool],
      tool_choice: "required",
      max_tool_calls: 4,
      include: ["web_search_call.action.sources"],
      input: prompt
    })
  });
  if (!response.ok) await readProviderError(response, "OpenAI");
  const result = await response.json();
  const output = Array.isArray(result.output) ? result.output : [];
  const text = output.flatMap((item: any) => item.type === "message" ? (item.content || []).filter((c: any) => c.type === "output_text").map((c: any) => c.text || "") : []).join("\n").trim();
  if (!text) throw new Error("OpenAI returned no completed research text.");
  const citations = output.flatMap((item: any) => item.type === "message" ? (item.content || []).flatMap((c: any) => c.annotations || []).filter((a: any) => a.type === "url_citation").map((a: any) => ({ url: a.url, title: a.title })) : []);
  return { text, citations, model: String(result.model || model), usage:{input_tokens:Number(result.usage?.input_tokens||0),output_tokens:Number(result.usage?.output_tokens||0)} };
}

async function runCloudflareResearch(prompt: string): Promise<{text:string;citations:Array<{url:string;title:string}>;model:string;usage?:{input_tokens:number;output_tokens:number}}> {
  const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") || "";
  const apiToken = Deno.env.get("CLOUDFLARE_API_TOKEN") || "";
  if (!accountId || !apiToken) throw new Error("Cloudflare Workers AI credentials are not configured.");
  const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + accountId + "/ai/v1/chat/completions", {
    method:"POST",
    headers:{"Authorization":"Bearer "+apiToken,"Content-Type":"application/json"},
    signal:AbortSignal.timeout(45000),
    body:JSON.stringify({
      model:"@cf/openai/gpt-oss-20b",
      messages:[{role:"user",content:prompt}],
      max_tokens:1400,
      temperature:0.3,
      stream:false,
    }),
  });
  if (!response.ok) await readProviderError(response,"Cloudflare Workers AI");
  const result = await response.json();
  const text = String(result?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error("Cloudflare Workers AI returned no completed text.");
  return {text,citations:collectUrls(text,"Cloudflare"),model:String(result.model || "@cf/openai/gpt-oss-20b"),usage:{input_tokens:Number(result.usage?.prompt_tokens||0),output_tokens:Number(result.usage?.completion_tokens||0)}};
}

async function runCloudflareEmailDrafts(records: Array<Record<string,unknown>>): Promise<Array<Record<string,unknown>>> {
  const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") || "";
  const apiToken = Deno.env.get("CLOUDFLARE_API_TOKEN") || "";
  if (!accountId || !apiToken || !records.length) return [];
  const prompt = [
    "You are VJCT's mailbox reply-drafting assistant. Use only the supplied email records; do not use web search.",
    "Return only valid JSON with one key named email_drafts. Each item must contain source_email_id, to, subject and body.",
    "Create at most 3 replies only when a real response is clearly needed. Ignore no-reply, newsletters, bulk marketing, system messages and internal/admin messages.",
    "source_email_id must exactly match the record id and to must exactly match that same record's sender email address. Subject must start with Re: and preserve the original topic.",
    "Never claim VJCT has customers, a strong track record, certifications, staff, partner status or current projects unless the record proves it. Do not promise prices, deadlines, bids or outcomes. Ask for missing information.",
    "Do not use [Your Name] or other sign-off placeholders; sign as VJ Cloud Tech Team. If no safe reply is justified, return an empty email_drafts array. These are approval requests only; never send.",
    "Mailbox records: " + JSON.stringify(records),
  ].join(" ");
  const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + accountId + "/ai/v1/chat/completions", {
    method:"POST",
    headers:{"Authorization":"Bearer "+apiToken,"Content-Type":"application/json"},
    signal:AbortSignal.timeout(30000),
    body:JSON.stringify({
      model:"@cf/openai/gpt-oss-20b",
      messages:[{role:"user",content:prompt}],
      response_format:{type:"json_object"},
      max_tokens:1200,
      temperature:0.2,
      stream:false,
    }),
  });
  if (!response.ok) await readProviderError(response,"Cloudflare email drafting");
  const result = await response.json();
  const raw = String(result?.choices?.[0]?.message?.content || "{}");
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed.email_drafts) ? parsed.email_drafts.slice(0,3) : [];
}


async function runGroqEmailDrafts(records: Array<Record<string,unknown>>): Promise<Array<Record<string,unknown>>> {
  const apiKey = Deno.env.get("GROQ_API_KEY") || "";
  if (!apiKey || !records.length) return [];
  const prompt = [
    "You are VJCT's mailbox reply-drafting assistant. Use only the supplied email records; do not use web search.",
    "Return only valid JSON with one key named email_drafts. Each item must contain source_email_id, to, subject and body. Use an empty array when no safe reply is justified.",
    "Create at most 3 replies, and only where the supplied summary clearly shows a message that needs a response. Ignore no-reply, newsletter, bulk marketing, LinkedIn/security alerts, internal/admin messages and the Director's own messages.",
    "source_email_id must exactly match a supplied record id. to must exactly match that same record's sender email address. Never guess or construct addresses. Subject must start with Re: and preserve the original topic.",
    "Never claim VJCT has customers, a strong track record, certifications, staff, partner status, active projects or delivery capacity unless the supplied message itself establishes it. Do not promise prices, deadlines, bids or outcomes. Ask for missing information. Do not use [Your Name] or any sign-off placeholder; sign as VJ Cloud Tech Team. Do not imply an active vacancy or engagement unless the email explicitly establishes one. If no safe reply is justified, return an empty email_drafts array.",
    "These are approval requests only. No email is sent.",
    "Mailbox records: " + JSON.stringify(records),
  ].join(" ");
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      model: Deno.env.get("GROQ_AGENT_MODEL") || "openai/gpt-oss-20b",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      reasoning_effort: "low",
      temperature: 0.2,
      max_completion_tokens: 1200,
      stream: false,
    }),
  });
  if (!response.ok) await readProviderError(response, "Groq email drafting");
  const result = await response.json();
  const raw = String(result?.choices?.[0]?.message?.content || "{}");
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed.email_drafts) ? parsed.email_drafts.slice(0,3) : [];
}


Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && origin !== "https://vjct.co.uk" && origin !== "https://www.vjct.co.uk") return json({ error: "Origin not allowed" }, 403);
  if (origin === "https://www.vjct.co.uk") headers["Access-Control-Allow-Origin"] = origin;
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const key = req.headers.get("apikey") || "";
  const url = Deno.env.get("SUPABASE_URL");
  if (!url || !key) return json({ error: "Supabase configuration is missing" }, 503);

  let user: Record<string, unknown> | null = null;
  let scheduled = false;
  let restKey = key;
  let restToken = token;
  const schedulerSecret = req.headers.get("x-vjct-cron-secret");

  if (schedulerSecret) {
    // This RPC intentionally grants EXECUTE only to service_role. Using the
    // publishable/anon key here always fails with Postgres 42501.
    let serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!serviceRoleKey) {
      try {
        serviceRoleKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || "";
      } catch {
        /* No server secret key configured. */
      }
    }
    if (!serviceRoleKey) {
      return json({ error: "Scheduled agent execution is not configured: Supabase server secret key is missing." }, 503);
    }
    try {
      const validation = await fetch(url + "/rest/v1/rpc/validate_vjct_scheduler_secret", {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: "Bearer " + serviceRoleKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_candidate: schedulerSecret }),
      });
      if (!validation.ok) {
        console.error("Scheduler secret validation RPC failed with HTTP", validation.status);
        return json({ error: "Scheduler authorisation service is unavailable." }, 503);
      }
      if (await validation.json() !== true) {
        return json({ error: "Invalid scheduler authorisation." }, 401);
      }
    } catch (error) {
      console.error("Scheduler secret validation could not be completed:", error);
      return json({ error: "Scheduler authorisation could not be verified." }, 503);
    }
    scheduled = true;
    restKey = serviceRoleKey;
    restToken = serviceRoleKey.startsWith("sb_secret_") ? "" : serviceRoleKey;
  } else {
    if (!token) return json({ error: "Unauthorised" }, 401);
    try {
      const verify = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + token } });
      if (!verify.ok) return json({ error: "Unauthorised" }, 401);
      user = await verify.json();
      const claims = decodeJwtPayload(token);
      if (String(user.email || "").toLowerCase() !== ADMIN || claims.aal !== "aal2") return json({ error: "Director AAL2 access required" }, 403);
    } catch {
      return json({ error: "Session verification failed" }, 401);
    }
  }
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }
  if (body.action !== "run" || typeof body.agent_id !== "string") return json({ error: "Unknown agent or action" }, 400);
  const agentId = normaliseAgentId(body.agent_id);
  if (!AGENTS[agentId]) return json({ error: "Unknown agent or action" }, 400);
  const agent = AGENTS[agentId];
  let mailboxContext: Array<Record<string,unknown>> = [];
  let coordinatorContext: Array<Record<string,unknown>> = [];
  if (agentId === "VJCT-AGENT-008") {
    try {
      const mailboxRows = await rest(url, restKey, restToken, "email_records?provider=eq.zoho_mail&select=id,provider_message_id,sender,subject,received_at,summary,priority,category&order=received_at.desc&limit=10");
      if (Array.isArray(mailboxRows)) mailboxContext = mailboxRows.map((row: Record<string,unknown>) => ({
        id: String(row.id || ""),
        provider_message_id: String(row.provider_message_id || "").slice(0,180),
        sender: String(row.sender || "").slice(0,180),
        subject: String(row.subject || "").slice(0,240),
        received_at: row.received_at,
        summary: String(row.summary || "").slice(0,450),
        priority: row.priority,
        category: row.category,
      }));
    } catch (mailError) {
      console.warn("Zoho mailbox context could not be loaded:", mailError);
    }
  }
  if (agentId === "VJCT-ORCHESTRATOR-001") {
    try {
      const specialistIds = Object.keys(AGENTS).filter(id => id !== "VJCT-ORCHESTRATOR-001");
      const reports = await rest(
        url, restKey, restToken,
        "reports?generated_by_agent=in.(" + specialistIds.join(",") + ")&select=generated_by_agent,title,generated_at,content&order=generated_at.desc&limit=16",
      );
      if (Array.isArray(reports)) {
        const seen = new Set<string>();
        coordinatorContext = reports.filter((row: Record<string,unknown>) => {
          const id = String(row.generated_by_agent || "");
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        }).map((row: Record<string,unknown>) => {
          const content = row.content && typeof row.content === "object" ? row.content as Record<string,unknown> : {};
          const citations = Array.isArray(content.citations) ? content.citations.slice(0,4) : [];
          return {
            agent_id: row.generated_by_agent,
            report_title: row.title,
            generated_at: row.generated_at,
            summary: String(content.markdown || "").slice(0,2200),
            sources: citations,
          };
        });
      }
    } catch (reportError) {
      console.warn("Coordinator could not load specialist reports:", reportError);
    }
  }
  // Respect the agent's enabled flag for scheduled runs. Manual Director runs remain available.
  if (scheduled) {
    const scheduleState = await rest(url, restKey, restToken, "agents?agent_id=eq." + encodeURIComponent(agentId) + "&select=enabled");
    if (!scheduleState?.[0]?.enabled) {
      return json({ ok: true, skipped: true, reason: "This agent schedule is paused." }, 200);
    }
  }
  let executionId: string | null = null;
  try {
    const created = await rest(url, restKey, restToken, "agent_executions", "POST", [{
      agent_id: agentId, status: "running", trigger_type: scheduled ? "scheduled" : "manual", started_at: new Date().toISOString(), ...(user?.id ? { requested_by: user.id } : {}),
    }]);
    executionId = created?.[0]?.id || null;
  let tavilySearchContext: Array<Record<string,unknown>> = [];
  if (agentId !== "VJCT-AGENT-001" && agentId !== "VJCT-AGENT-008") {
    try { tavilySearchContext = await searchTavilyForAgent(agentId); }
    catch (searchError) { console.warn("Tavily search unavailable:", searchError instanceof Error ? searchError.message : String(searchError)); }
  }
  let tedTenderContext: Array<Record<string,unknown>> = [];
  if (agentId === "VJCT-AGENT-001") {
    try { tedTenderContext = await searchTedOpenNotices(); }
    catch (tedError) { console.warn("TED search unavailable:", tedError instanceof Error ? tedError.message : String(tedError)); }
  }
  const prompt = [
      "You are " + agent.name + " for VJ Cloud Tech Ltd (VJCT), a UK-based small technology consultancy.",
      "Research budget: use no more than 2 targeted web searches and no more than 8 sources. Prefer short search snippets, avoid full-page crawling and repeated queries, and stop once the target is met. Keep findings concise and evidence-led.",
      "Company service areas to investigate: SAP cloud/SuccessFactors/payroll/integration; Microsoft cloud and business productivity; AI-enabled solutions; cloud infrastructure, security and software development.",
      agentId === "VJCT-AGENT-001" ? "Official TED active competition notices already checked for future deadlines, GPA coverage marked yes and no reserved participation: " + JSON.stringify(tedTenderContext) : "",
      tavilySearchContext.length ? "Current web search snippets from Tavily. Treat each URL as a candidate source; verify claims against the snippet and do not invent facts: " + JSON.stringify(tavilySearchContext) : "",
      "Do not claim a capability, certification, customer, partner authorisation, turnover, insurance cover, staffing level or delivery track record unless verified in evidence supplied here. Treat company marketing claims as unverified until evidenced.",
      agentId === "VJCT-AGENT-008" ? "Do not perform web research or tender scanning. Review only the supplied authorised mailbox records. Identify message intent, urgency, action required, and any reply that is genuinely needed." : "Perform fresh web research now. Prioritise current, source-backed opportunities and changes. For each finding provide title, organisation/buyer, country, published/updated date if available, deadline if applicable, value if stated, fit to VJCT, eligibility gaps, risks and direct source URLs.",
      "Separate VERIFIED FACTS, ANALYST ASSESSMENT and UNVERIFIED / NEEDS CHECKING. Never invent deadlines, values, source references or eligibility. Say explicitly when you find no suitable current opportunities.",
      "For procurement, do not give a definitive BID recommendation without tender documents and evidence of VJCT eligibility; use NEEDS REVIEW when evidence is incomplete.",
      agentId === "VJCT-AGENT-001" ? "TENDER OUTPUT REQUIREMENT: Target at least 6 distinct, currently OPEN UK/EU procurement opportunities per run. Use the official TED notices supplied above as the verified EU source; they have active competition status, future closing dates, GPA coverage marked yes and reserved participation marked none. Do not invent or change their titles, buyers, IDs, dates or URLs. Search UK sources as well when browser research is available. Prioritise SAP/SuccessFactors/payroll, ERP, Microsoft/Azure/M365, cloud, AI, cybersecurity, software development, integration, IT support, data and digital transformation. For each include exact title, buyer, official source name, direct canonical notice URL, notice reference, publication date, closing date/time, value/currency, geography, GPA/UK eligibility evidence, SME suitability if stated, fit and recommendation (bid/no_bid/needs_review). The current date is the execution date: exclude every closed, expired, cancelled, awarded or pipeline-only notice. Never describe an expired notice as open. Use needs_review for large, complex or locally constrained contracts; do not claim VJCT qualifies without checking turnover, experience, insurance, certifications and language requirements. If fewer than six verified opportunities exist, report the shortfall honestly." : "",
      agentId === "VJCT-AGENT-006" ? "SALES OUTPUT REQUIREMENT: This is B2B target-account prospecting, NOT procurement or tender scanning. Use at most 2 targeted web searches and no more than 8 source results. Aim to identify 6–12 real UK prospect organisations per run, prioritising SMEs, start-ups, independent local service businesses, hospitality groups and suitable mid-market companies. Focus on organisations that could BUY VJCT services, not software vendors, consultancies, payroll providers or competitors; those may be mentioned separately as possible partners but must not be saved as sales leads. Exclude large enterprises unless there is a current public supplier request or explicit external-partner requirement. Do not require a formal procurement notice for every prospect: a credible service-fit signal is enough if it is evidenced, such as public technology hiring, cloud or Microsoft 365 migration, HR/payroll change, new sites or growth, acquisitions, security/compliance initiatives, digital modernisation, or published technology stack needs. Label each lead's evidence honestly as a confirmed buying trigger or a lower-confidence prospect signal; do not imply they are actively buying when they are not. Return up to 12 organisations with organisation_name, website, concise service_interest, cautious 0–100 qualification_score and at least one direct source in research_evidence with title, url, published_at (ISO8601 only if the source shows a date; otherwise null), signal_type as recent_buying_trigger or general_fit and evidence. Prefer recent buying triggers within the last 12 months, but include credible general-fit prospects when the official company page clearly supports the service fit. Never present a general-fit prospect as actively buying. Include a mix of SAP/SuccessFactors/payroll, Microsoft 365/Azure/Power Platform, AI automation, cloud migration, integration, cybersecurity, software and digital services where evidence supports the fit. Do not invent budgets, named contacts, personal email addresses or customer relationships. If fewer than six genuine prospects can be supported after broadening the search, return only the verified candidates and explain the shortfall. These are research leads, not contacted prospects." : "",
      "EMAIL OUTPUT REQUIREMENT: This agent is for Zoho mailbox intelligence, not tender scanning. Analyse only the supplied mailboxContext records. Identify message intent, urgency, actions and unanswered questions. Create at most 3 concise reply drafts only when a real reply is clearly needed. Each email_drafts item MUST include source_email_id copied exactly from one supplied record id, to copied exactly from that same record's sender email address, subject beginning with Re: and body. Never guess or alter recipient addresses. Do not reply to no-reply addresses, newsletters, bulk marketing, internal/system messages or messages where the supplied summary is insufficient. Do not claim VJCT has a strong track record, clients, certifications, staff, partner status or delivery capacity unless the message record explicitly establishes it. Do not promise a bid submission, deadline, price, capability or contract outcome. Ask for missing information where needed. These are pending approval requests only; never send an external email. If no safe reply is justified, return email_drafts: [].",
      "At the very end append exactly one machine-readable block: <VJCT_STRUCTURED_DATA>{\"opportunities\":[{\"title\":string,\"buyer_or_customer\":string,\"description\":string,\"country\":string,\"source_name\":string,\"source_url\":string,\"source_external_id\":string,\"published_at\":ISO8601|null,\"deadline_at\":ISO8601|null,\"contract_value_min\":number|null,\"contract_value_max\":number|null,\"currency\":string|null,\"suitability_score\":number|null,\"recommendation\":\"bid\"|\"no_bid\"|\"needs_review\"}],\"leads\":[{\"organisation_name\":string,\"website\":string|null,\"service_interest\":string,\"qualification_score\":number,\"research_evidence\":[{\"title\":string,\"url\":string,\"published_at\":ISO8601,\"evidence\":string}]}],\"email_drafts\":[{\"source_email_id\":string,\"to\":string,\"subject\":string,\"body\":string}]}</VJCT_STRUCTURED_DATA>. For agent 001 populate opportunities only; for agent 006 populate leads only; for agent 008 populate email_drafts only; for all other agents return all three arrays empty. Use [] when no verified record exists. Ensure valid JSON and no trailing commas.",
      agentId === "VJCT-AGENT-008" ? "Output a concise mailbox triage report with sections: Executive summary; Messages requiring action; Reply drafts submitted for Director approval; Risks and missing information. Do not include tender findings or invented external sources." : "Output a concise management report with sections: Executive summary; Top findings (maximum 8); Risks and missing evidence; Recommended internal follow-ups; Sources. In Sources, write one bullet per source in this exact pattern: [Source title](https://full-source-url) — Evidence: one sentence stating what the source supports — How used: one sentence stating exactly how this source informed a finding or check. Never invent source details or claim a page was reviewed if it was not. This is research only: do not contact organisations, send messages, submit bids, publish content or make commitments.",
      agent.domains?.length ? "Prefer authoritative evidence from these domains where relevant: " + agent.domains.join(", ") : "",
      agentId === "VJCT-AGENT-008"
        ? "AUTHORISED MAILBOX CONTEXT (up to 20 recent synchronised records): " + JSON.stringify(mailboxContext) + ". Analyse only these supplied records; never invent message contents or claim the mailbox was checked live."
        : "",
      agentId === "VJCT-ORCHESTRATOR-001"
        ? "SPECIALIST WORKSTREAM CONTEXT: Review the latest available report for each specialist supplied here: " + JSON.stringify(coordinatorContext) + ". Identify missing or stale workstreams, conflicts, urgent deadlines, duplicated opportunities, risks and internal follow-ups. Produce a concise management synthesis. Recommend assignments and owners, but do not claim to have run a specialist, changed a schedule, contacted anyone or completed an external action."
        : "",
      "Agent brief: " + agent.brief,
      "Current execution date and time (UTC): " + new Date().toISOString(),
      "Never rely on dates from cached snippets; open the primary source and verify its current status and deadline before saving a record.",
    ].filter(Boolean).join("\n\n");
    const providerErrors: string[] = [];
    let research: {text:string;citations:Array<{url:string;title:string}>;model:string} | null = null;
    let selectedProvider = "";
    const providers: Array<{name:string;run:()=>Promise<{text:string;citations:Array<{url:string;title:string}>;model:string}>}> = [];
    // Free-first routing: Cloudflare, Groq, Gemini. Paid OpenAI is disabled unless explicitly allowed.
    if (Deno.env.get("CLOUDFLARE_ACCOUNT_ID") && Deno.env.get("CLOUDFLARE_API_TOKEN")) providers.push({ name: "Cloudflare Workers AI", run: () => runCloudflareResearch(prompt) });
    if (Deno.env.get("GROQ_API_KEY")) providers.push({ name: "Groq", run: () => runGroqResearch(prompt, agentId !== "VJCT-AGENT-008" && agentId !== "VJCT-AGENT-001" && tavilySearchContext.length === 0) });
    if (Deno.env.get("GEMINI_API_KEY")) providers.push({ name: "Gemini", run: () => runGeminiResearch(prompt) });
    if (Deno.env.get("ALLOW_PAID_OPENAI") === "true" && Deno.env.get("OPENAI_API_KEY")) providers.push({ name: "OpenAI", run: () => runOpenAIResearch(prompt, agent.domains) });
    if (!providers.length) throw new Error("No AI provider keys are configured. Add Cloudflare Workers AI credentials or GROQ_API_KEY; TAVILY_API_KEY enables compact web search. Paid OpenAI is opt-in only.");
    for (const provider of providers) {
      const usesSearch = agentId !== "VJCT-AGENT-008" && agentId !== "VJCT-AGENT-001" && tavilySearchContext.length === 0;
      if (provider.name === "Groq" && !(await canUseGroqBudget(url,restKey,restToken,prompt,usesSearch))) {
        const reason = "Groq skipped by local quota guard; estimated request would exceed the safe free-tier token budget.";
        providerErrors.push(provider.name + ": " + reason);
        await recordAiProviderUsage(url,restKey,restToken,"groq",0,0,429,reason,"cooling_down",new Date(Date.now()+60000).toISOString());
        continue;
      }
      try {
        research = await provider.run();
        selectedProvider = provider.name;
        const usage = (research as any).usage || {};
        const inputTokens = Number(usage.input_tokens || Math.ceil(prompt.length/4));
        const outputTokens = Number(usage.output_tokens || Math.ceil(String(research.text||"").length/4));
        await recordAiProviderUsage(url,restKey,restToken,provider.name,inputTokens,outputTokens,200,null,"healthy",null);
        break;
      } catch (providerError) {
        const reason = providerError instanceof Error ? providerError.message : "Unknown provider error";
        providerErrors.push(provider.name + ": " + reason.slice(0, 350));
        const status = Number(reason.match(/HTTP (\d{3})/i)?.[1] || 500);
        const state = status === 429 ? "cooling_down" : status === 401 || status === 403 ? "invalid_key" : status === 402 ? "credits_exhausted" : "unavailable";
        await recordAiProviderUsage(url,restKey,restToken,provider.name,0,0,status,reason,state,status===429?new Date(Date.now()+60000).toISOString():null);
      }
    }
    if (!research) {
      const missingPrimary = Deno.env.get("OPENAI_API_KEY") ? "" : "OpenAI primary provider was skipped because OPENAI_API_KEY is not configured. ";
      throw new Error("All configured AI providers failed. " + missingPrimary + providerErrors.join(" | "));
    }
    const structuredResult = parseStructuredData(research.text);
    const structured = structuredResult.data || {};
    const text = structuredResult.cleanText;
    const citations = enrichCitations(text, research.citations);
    for (const item of tavilySearchContext) {
      if (!citations.some(c => c.url === item.url)) citations.push({url:String(item.url),title:String(item.title)});
    }
    if (agentId === "VJCT-AGENT-001") {
      for (const item of tedTenderContext) {
        if (!citations.some(c => c.url === item.source_url)) citations.push({ url:String(item.source_url), title:String(item.title) });
      }
    }
    const emailApprovalResults: Array<Record<string,unknown>> = [];
    let emailDrafts = Array.isArray(structured.email_drafts) ? structured.email_drafts as Array<Record<string,unknown>> : [];
    if (agentId === "VJCT-AGENT-008" && !emailDrafts.length) {
      try {
        emailDrafts = await runCloudflareEmailDrafts(mailboxContext);
        if (!emailDrafts.length) emailDrafts = await runGroqEmailDrafts(mailboxContext);
      } catch (draftError) {
        try { emailDrafts = await runGroqEmailDrafts(mailboxContext); }
        catch (fallbackError) { emailApprovalResults.push({ status:"draft_error", error:fallbackError instanceof Error ? fallbackError.message : draftError instanceof Error ? draftError.message : "Email draft generation failed." }); }
      }
    }
    if (agentId === "VJCT-AGENT-008" && emailDrafts.length) {
      for (const raw of emailDrafts.slice(0,3)) {
        const sourceEmailId = String(raw.source_email_id || "").trim();
        const sourceRecord = mailboxContext.find(row => String(row.id || "") === sourceEmailId);
        const sender = String(sourceRecord?.sender || "");
        const senderMatch = sender.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
        const to = String(raw.to || "").trim();
        const subject = String(raw.subject || "").trim();
        const body = String(raw.body || "").trim();
        if (!sourceRecord || !senderMatch || senderMatch[0].toLowerCase() !== to.toLowerCase() ||
            !subject.toLowerCase().startsWith("re:") || body.length < 20 || body.length > 8000) continue;
        const approvalHeaders: Record<string,string> = { "Content-Type":"application/json", apikey:key };
        if (schedulerSecret) approvalHeaders["x-vjct-cron-secret"] = schedulerSecret;
        else approvalHeaders["Authorization"] = "Bearer " + token;
        try {
          const approvalResponse = await fetch(url + "/functions/v1/email-approval", {
            method:"POST",
            headers:approvalHeaders,
            body:JSON.stringify({ action:"create", agent_id:agentId, source_email_id:sourceEmailId, email:{to,subject,body} }),
            signal:AbortSignal.timeout(20000),
          });
          const approvalData = await approvalResponse.json().catch(() => ({}));
          if (!approvalResponse.ok || approvalData.error) {
            emailApprovalResults.push({ source_email_id:sourceEmailId, status:"error", error:String(approvalData.error || "Approval request failed.") });
          } else {
            emailApprovalResults.push({ source_email_id:sourceEmailId, id:approvalData.id, status:approvalData.status || "pending", notification_sent:Boolean(approvalData.notification_sent), reused:Boolean(approvalData.reused), notification_provider:approvalData.notification_provider || null });
          }
        } catch (approvalError) {
          emailApprovalResults.push({ source_email_id:sourceEmailId, status:"error", error:approvalError instanceof Error ? approvalError.message : "Approval request failed." });
        }
      }
    }
    const result = { model: research.model, email_approvals: emailApprovalResults, tender_opportunities: tedTenderContext };

    const finishedAt = new Date().toISOString();
    let savedTenderCount = 0;
    if (agentId === "VJCT-AGENT-001") {
      for (const item of tedTenderContext) {
        const existing = await rest(url,restKey,restToken,"opportunities?source_name=eq.TED&source_external_id=eq."+encodeURIComponent(String(item.id))+"&select=id");
        if (Array.isArray(existing) && existing.length) continue;
        const row:Record<string,unknown> = {
          agent_id:agentId,
          title:String(item.title),
          buyer_or_customer:String(item.buyer),
          description:String(item.description),
          category:String(item.category || "public_tender"),
          country:String(item.country),
          source_name:"TED",
          source_url:String(item.source_url),
          source_external_id:String(item.id),
          source_fingerprint:"TED:"+String(item.id),
          published_at:item.published_at,
          deadline_at:item.deadline_at,
          contract_value_max:item.value,
          currency:item.currency,
          verification_status:"verified",
          verified_at:item.verified_at,
          suitability_score:item.score,
          recommendation:"needs_review",
          status:"new",
          evidence:item.eligibility_evidence,
        };
        if (user?.id) { row.owner_id=user.id; row.created_by=user.id; }
        await rest(url,restKey,restToken,"opportunities","POST",[row]);
        savedTenderCount += 1;
      }
    }
    const tenderSafeText = agentId === "VJCT-AGENT-001"
      ? text
        .replace(/six verified EU tender opportunities/gi, tedTenderContext.length + " verified EU tender opportunities")
        .replace(/all six are above the SME threshold/gi, "SME suitability is not stated for most notices; do not infer SME eligibility")
        .replace(/none are open-competitive UK tenders at present/gi, "the verified records in this run are EU-issued notices")
        .replace(/No UK-based competition is currently available/gi, "No UK-issued competition was verified in this run")
      : text;
    let reportText = agentId === "VJCT-AGENT-001" && tedTenderContext.length
      ? tenderSafeText + "\\n\\n## Verified active TED tender opportunities\\n" +
        tedTenderContext.map((item,index)=>"- **"+String(item.title)+"** — "+String(item.buyer)+", "+String(item.country)+"; closing date "+String(item.deadline_at).slice(0,10)+"; GPA covered, participation not reserved; SME suitability "+(item.sme_suitable===null?"not stated":item.sme_suitable?"yes":"no")+". [Official TED notice]("+String(item.source_url)+")").join("\\n") +
        "\\n\\nThese notices are active competitions with future deadlines. GPA coverage is marked yes and reserved participation none; UK supplier access still depends on the contract's covered service, threshold, lot rules and qualification requirements. Review each notice before deciding to bid."
      : text;
    let savedSalesLeadCount = 0;
    if (agentId === "VJCT-AGENT-006" && Array.isArray(structured.leads)) {
      for (const raw of structured.leads as Array<Record<string,unknown>>) {
        const organisation = String(raw.organisation_name || "").trim();
        const evidenceCandidates = Array.isArray(raw.research_evidence)
          ? raw.research_evidence as Array<Record<string,unknown>>
          : [];
        const serviceInterest = String(raw.service_interest || "Technology services");
        const evidence = await verifyLeadEvidence(organisation, serviceInterest, evidenceCandidates, citations);
        if (!organisation || !evidence.length) continue;
        const existing = await rest(url,restKey,restToken,"sales_leads?organisation_name=eq."+encodeURIComponent(organisation)+"&select=id");
        if (Array.isArray(existing) && existing.length) continue;
        const rawScore = Math.max(0,Math.min(100,Number(raw.qualification_score)||0));
        const score = evidence.some(item=>item.signal_type==="general_fit") ? Math.min(55,rawScore) : rawScore;
        const websiteCandidate = String(raw.website || "").trim();
        const website = /^https:\/\//i.test(websiteCandidate) ? websiteCandidate : null;
        const row:Record<string,unknown> = {
          organisation_name:organisation,website,
          service_interest:serviceInterest,
          qualification_score:score,pipeline_stage:"research",
          research_evidence:{sources:evidence,agent_id:agentId,verification_status:"source_verified",signal_type:evidence.some(item=>item.signal_type==="recent_buying_trigger")?"recent_buying_trigger":"general_fit"},
        };
        if (user?.id) { row.owner_id=user.id; row.created_by=user.id; }
        await rest(url,restKey,restToken,"sales_leads","POST",[row]);
        savedSalesLeadCount += 1;
      }
      reportText += "\\n\\n**Pipeline validation:** " + savedSalesLeadCount + " prospect(s) were saved after direct source-page verification. Candidates without a reachable source or a clear service-fit signal were not added. General-fit prospects are not labelled as actively buying.";
    }
    await rest(url, restKey, restToken, "reports", "POST", [{
      report_type: agentId === "VJCT-ORCHESTRATOR-001" ? "coordinator_daily" : "agent_research",
      title: agent.name + " — Research Report",
      content: { markdown: reportText, citations, model: result.model || "unknown", provider: selectedProvider, email_approvals: emailApprovalResults, tender_opportunities: tedTenderContext, sales_leads_saved:savedSalesLeadCount },
      verification_notes: ["Web research executed by " + selectedProvider + " with provider search grounding.", "All findings require human verification before commercial decisions."],
      generated_by_agent: agentId,
      generated_at: finishedAt,
      ...(user?.id ? { created_by: user.id } : {}),
    }]);
    await rest(url, restKey, restToken, "agent_executions?id=eq." + encodeURIComponent(executionId || "") , "PATCH", {
      status: "completed", completed_at: finishedAt, summary: reportText.slice(0, 1200),
      result: { markdown: reportText, citations, email_approvals: emailApprovalResults, tender_opportunities: tedTenderContext, sales_leads_saved:savedSalesLeadCount }, items_found: citations.length + emailApprovalResults.length + savedSalesLeadCount, items_verified:agentId==="VJCT-AGENT-001"?tedTenderContext.length:agentId==="VJCT-AGENT-006"?savedSalesLeadCount:0, error_count: emailApprovalResults.filter(item => item.status === "error").length,
    });
    await rest(url, restKey, restToken, "agents?agent_id=eq." + encodeURIComponent(agentId), "PATCH", {
      status: "configured", last_execution_at: finishedAt,
    });
    await rest(url, restKey, restToken, "agent_logs", "POST", [{
      execution_id: executionId, agent_id: agentId, level: "info", event_type: "research_completed",
      message: "Web research completed. Findings are unverified until reviewed.", metadata: { citation_count: citations.length, provider: selectedProvider, model: result.model || "unknown" },
    }]);
    return json({ ok: true, execution_id: executionId, report: reportText, citations, provider: selectedProvider, model: result.model || "unknown", tender_count:tedTenderContext.length, saved_tender_count:savedTenderCount, sales_leads_saved:savedSalesLeadCount, email_approvals:emailApprovalResults });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Research failed";
    if (executionId) {
      try {
        await rest(url, restKey, restToken, "agent_executions?id=eq." + encodeURIComponent(executionId), "PATCH", { status: "failed", completed_at: new Date().toISOString(), error_count: 1, summary: message });
        await rest(url, restKey, restToken, "agents?agent_id=eq." + encodeURIComponent(agentId), "PATCH", { status: "failed" });
        await rest(url, restKey, restToken, "agent_logs", "POST", [{ execution_id: executionId, agent_id: agentId, level: "error", event_type: "research_failed", message, metadata: {} }]);
      } catch { /* Preserve original failure. */ }
    }
    return json({ error: message }, 502);
  }
});
