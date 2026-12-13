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
  "VJCT-AGENT-006": { name: "Sales Development", brief: "Research potential UK enterprise and SME accounts with publicly evidenced SAP, Microsoft, AI or cloud needs. Use business contact roles and permitted public sources only; avoid personal/sensitive data. Prepare account briefs and outreach drafts only; never contact anyone." },
  "VJCT-AGENT-007": { name: "Sales and Marketing", brief: "Research competitors, UK market demand, positioning and content opportunities for VJCT. Draft practical website, LinkedIn and campaign ideas. Do not invent customer case studies, certifications, delivery history, performance figures or claims." },
  "VJCT-AGENT-008": { name: "Email and Business Communications", brief: "This agent is not yet connected to an authorised mailbox. Do not claim to have read emails. Research current best practices and prepare the mailbox integration readiness checklist; do not request/store passwords or send email." },
};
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
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    if (!anonKey) return json({ error: "Scheduler validation is not configured: SUPABASE_ANON_KEY is missing." }, 503);
    try {
      const validation = await fetch(url + "/rest/v1/rpc/validate_vjct_scheduler_secret", {
        method: "POST",
        headers: { apikey: anonKey, Authorization: "Bearer " + anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ p_candidate: schedulerSecret }),
      });
      if (!validation.ok || await validation.json() !== true) return json({ error: "Invalid scheduler authorisation" }, 401);
    } catch {
      return json({ error: "Scheduler authorisation could not be verified" }, 401);
    }
    let serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!serviceRoleKey) {
      try { serviceRoleKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || ""; } catch { /* No new secret key configured. */ }
    }
    if (!serviceRoleKey) return json({ error: "Scheduled agent execution is not configured: Supabase server secret key is missing." }, 503);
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
  if (body.action !== "run" || typeof body.agent_id !== "string" || !AGENTS[body.agent_id]) return json({ error: "Unknown agent or action" }, 400);
  const agentId = body.agent_id;
  const agent = AGENTS[agentId];
  // Respect the agent's enabled flag for scheduled runs. Manual Director runs remain available.
  if (scheduled) {
    const scheduleState = await rest(url, restKey, restToken, "agents?agent_id=eq." + encodeURIComponent(agentId) + "&select=enabled");
    if (!scheduleState?.[0]?.enabled) {
      return json({ ok: true, skipped: true, reason: "This agent schedule is paused." }, 200);
    }
  }
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  if (!openaiKey) return json({ error: "AI research is not configured: OPENAI_API_KEY is missing from Edge Function secrets." }, 503);
  let executionId: string | null = null;
  try {
    const created = await rest(url, restKey, restToken, "agent_executions", "POST", [{
      agent_id: agentId, status: "running", trigger_type: scheduled ? "scheduled" : "manual", started_at: new Date().toISOString(), ...(user?.id ? { requested_by: user.id } : {}),
    }]);
    executionId = created?.[0]?.id || null;
    const prompt = [
      "You are " + agent.name + " for VJ Cloud Tech Ltd (VJCT), a UK-based small technology consultancy.",
      "Company service areas to investigate: SAP cloud/SuccessFactors/payroll/integration; Microsoft cloud and business productivity; AI-enabled solutions; cloud infrastructure, security and software development.",
      "Do not claim a capability, certification, customer, partner authorisation, turnover, insurance cover, staffing level or delivery track record unless verified in evidence supplied here. Treat company marketing claims as unverified until evidenced.",
      "Perform fresh web research now. Prioritise current, source-backed opportunities and changes. For each finding provide title, organisation/buyer, country, published/updated date if available, deadline if applicable, value if stated, fit to VJCT, eligibility gaps, risks and direct source URLs.",
      "Separate VERIFIED FACTS, ANALYST ASSESSMENT and UNVERIFIED / NEEDS CHECKING. Never invent deadlines, values, source references or eligibility. Say explicitly when you find no suitable current opportunities.",
      "For procurement, do not give a definitive BID recommendation without tender documents and evidence of VJCT eligibility; use NEEDS REVIEW when evidence is incomplete.",
      "Output a concise management report with sections: Executive summary; Top findings (maximum 8); Risks and missing evidence; Recommended internal follow-ups; Sources. This is research only: do not contact organisations, send messages, submit bids, publish content or make commitments.",
      "Agent brief: " + agent.brief,
      "Research date: " + new Date().toISOString(),
    ].join("\n\n");
    const tool: Record<string, unknown> = { type: "web_search", search_context_size: "medium" };
    if (agent.domains?.length) tool.filters = { allowed_domains: agent.domains };
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: "Bearer " + openaiKey, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(110000),
      body: JSON.stringify({
        model: Deno.env.get("VJCT_AGENT_MODEL") || "gpt-4.1",
        tools: [tool],
        tool_choice: "required",
        max_tool_calls: 4,
        include: ["web_search_call.action.sources"],
        input: prompt,
      }),
    });
    if (!upstream.ok) {
      const providerBody = await upstream.text();
      let providerMessage = "";
      let providerCode = "";
      try {
        const parsed = JSON.parse(providerBody);
        providerMessage = String(parsed?.error?.message || parsed?.message || "");
        providerCode = String(parsed?.error?.code || parsed?.error?.type || "");
      } catch { providerMessage = providerBody.slice(0, 500); }
      if (upstream.status === 429) {
        const detail = (providerMessage + " " + providerCode).toLowerCase();
        if (detail.includes("insufficient_quota") || detail.includes("billing") || detail.includes("quota")) {
          throw new Error("OpenAI API quota/billing limit reached (HTTP 429). Add API credits or raise the API usage limit, then retry. " + providerMessage.slice(0, 240));
        }
        throw new Error("OpenAI API rate limit reached (HTTP 429). The agent will need to retry after the provider's rate limit resets. " + providerMessage.slice(0, 240));
      }
      throw new Error("AI research provider returned HTTP " + upstream.status + (providerMessage ? ": " + providerMessage.slice(0, 300) : ""));
    }
    const result = await upstream.json();
    const output = Array.isArray(result.output) ? result.output : [];
    const text = output.flatMap((item: any) => item.type === "message" ? (item.content || []).filter((c: any) => c.type === "output_text").map((c: any) => c.text || "") : []).join("\n").trim();
    if (!text) throw new Error("The research provider returned no report.");
    const citations = output.flatMap((item: any) => item.type === "message" ? (item.content || []).flatMap((c: any) => c.annotations || []).filter((a: any) => a.type === "url_citation").map((a: any) => ({ url: a.url, title: a.title })) : []);
    const finishedAt = new Date().toISOString();
    await rest(url, restKey, restToken, "reports", "POST", [{
      report_type: agentId === "VJCT-ORCHESTRATOR-001" ? "coordinator_daily" : "agent_research",
      title: agent.name + " — Research Report",
      content: { markdown: text, citations, model: result.model || "unknown" },
      verification_notes: ["Web research executed by Responses API web_search.", "All findings require human verification before commercial decisions."],
      generated_by_agent: agentId,
      generated_at: finishedAt,
      ...(user?.id ? { created_by: user.id } : {}),
    }]);
    await rest(url, restKey, restToken, "agent_executions?id=eq." + encodeURIComponent(executionId || "") , "PATCH", {
      status: "completed", completed_at: finishedAt, summary: text.slice(0, 1200),
      result: { markdown: text, citations }, items_found: citations.length, items_verified: 0, error_count: 0,
    });
    await rest(url, restKey, restToken, "agents?agent_id=eq." + encodeURIComponent(agentId), "PATCH", {
      status: "configured", last_execution_at: finishedAt,
    });
    await rest(url, restKey, restToken, "agent_logs", "POST", [{
      execution_id: executionId, agent_id: agentId, level: "info", event_type: "research_completed",
      message: "Web research completed. Findings are unverified until reviewed.", metadata: { citation_count: citations.length },
    }]);
    return json({ ok: true, execution_id: executionId, report: text, citations });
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
