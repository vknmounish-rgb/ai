(() => {
  const ADMIN_EMAIL = 'vjcloudtech@vjct.co.uk';
  const gate = document.getElementById('ccGate');
  const gateMessage = document.getElementById('ccGateMessage');
  const loginLink = document.getElementById('ccLoginLink');
  const app = document.getElementById('ccApp');
  const AGENTS = [
    ['UK','UK Government Tender Intelligence','Find a Tender, Contracts Finder, eligibility checks and bid recommendations.','Government procurement'],
    ['GL','Global Business Opportunities','International IT procurement, projects, partnerships and subcontracting.','Market intelligence'],
    ['MS','Microsoft Solutions','Microsoft 365, Azure, Power Platform, Power BI and licensing.','Microsoft practice'],
    ['SAP','SAP Enterprise Solutions','SuccessFactors, Employee Central Payroll, BTP, integration and SAP support.','SAP practice'],
    ['AI','Enterprise AI Solutions','AI automation, governance, security, implementation and POC research.','AI innovation'],
    ['SD','Sales Development','Customer research, qualified leads, decision-makers and outreach drafts.','Lead generation'],
    ['MK','Sales & Marketing','Market trends, competitor research, campaigns and content drafts.','Brand growth'],
    ['EM','Email & Business Communications','Zoho Mail classification, important messages and draft replies.','Communications']
  ];
  const VIEWS = [
    ['overview','MANAGEMENT','Management Overview','A central view of business opportunities, AI agents and operational priorities.','⌂'],
    ['agents','MANAGEMENT','AI Agent Management','Manage the eight specialist research and business operations agents.','✳'],
    ['uk-tenders','OPPORTUNITIES','UK Government Tenders','Tender intelligence from UK public procurement sources.','▤'],
    ['global','OPPORTUNITIES','Global Opportunities','International public and private sector project research.','◎'],
    ['microsoft','OPPORTUNITIES','Microsoft Opportunities','Microsoft cloud, productivity, data and licensing opportunities.','▦'],
    ['sap','OPPORTUNITIES','SAP Opportunities','SAP services, implementation, integration and support opportunities.','◇'],
    ['enterprise-ai','OPPORTUNITIES','Enterprise AI Opportunities','Enterprise AI market demand, implementation and product opportunities.','⌘'],
    ['sales','GROWTH & OPERATIONS','Sales Pipeline','Qualified prospects, customer needs, follow-ups and proposal drafts.','↗'],
    ['marketing','GROWTH & OPERATIONS','Marketing Management','Marketing strategy, campaigns, content drafts and performance.','◈'],
    ['email','GROWTH & OPERATIONS','Email Management','Authorised Zoho Mail monitoring, email priorities and draft responses.','✉'],
    ['tasks','GROWTH & OPERATIONS','Task Management','Research tasks, follow-ups, deadlines and operational actions.','✓'],
    ['reports','INTELLIGENCE','Reports & Analytics','Management reporting and agent performance insights.','▥'],
    ['notifications','INTELLIGENCE','Notifications','Important findings, deadline alerts and system messages.','♧'],
    ['settings','ADMINISTRATION','System Settings','Configure the platform, integrations, schedules and company profile.','⚙'],
    ['permissions','ADMINISTRATION','User & Permissions','Administrator access, role controls and platform auditability.','♙']
  ];

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function goLogin(message, show) {
    gateMessage.textContent = message;
    loginLink.hidden = !show;
    gate.hidden = false;
    app.hidden = true;
  }
  function openView(id) {
    const view = VIEWS.find((item) => item[0] === id);
    if (!view) return;
    document.querySelectorAll('.cc-view').forEach((node) => { node.hidden = node.id !== 'view-' + id; });
    document.querySelectorAll('.cc-nav-item').forEach((node) => node.classList.toggle('active', node.dataset.view === id));
    document.getElementById('ccPageTitle').textContent = view[2];
    document.getElementById('ccPageDescription').textContent = view[3];
    document.getElementById('ccSidebar').classList.remove('open');
    document.getElementById('ccMobileMenu').setAttribute('aria-expanded','false');
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function buildNav() {
    const nav = document.getElementById('ccNav');
    let lastGroup = '';
    VIEWS.forEach((item) => {
      if (item[1] !== lastGroup) {
        nav.appendChild(el('div','cc-nav-label',item[1]));
        lastGroup = item[1];
      }
      const button = el('button','cc-nav-item' + (item[0] === 'overview' ? ' active' : ''));
      button.type = 'button';
      button.dataset.view = item[0];
      const icon = el('span','cc-nav-icon',item[4]);
      button.append(icon,document.createTextNode(item[2]));
      if (item[0] === 'agents') button.appendChild(el('span','cc-nav-count','8'));
      button.addEventListener('click',() => openView(item[0]));
      nav.appendChild(button);
    });
  }
  function emptyPanel(icon, tag, title, description, foot) {
    return '<div class="cc-placeholder"><span class="cc-placeholder-icon">'+icon+'</span><span class="cc-tag">'+tag+'</span><h2>'+title+'</h2><p>'+description+'</p><div class="cc-placeholder-foot">'+foot+'</div></div>';
  }
  function agentCards() {
    return '<div class="cc-agent-grid">'+AGENTS.map((a,i) => '<article class="cc-agent-card"><div class="cc-agent-head"><span class="cc-symbol">'+a[0]+'</span><span class="cc-state">Not configured</span></div><h3>'+a[1]+'</h3><p>'+a[2]+'</p><div class="cc-agent-meta"><span>'+a[3]+'</span><span>Agent '+String(i+1).padStart(2,'0')+'</span></div><button class="cc-button cc-disabled" disabled>Configuration pending</button></article>').join('')+'</div>';
  }
  function miniAgents() {
    return '<div class="cc-agent-mini-grid">'+AGENTS.map((a) => '<div class="cc-agent-mini"><span class="cc-symbol">'+a[0]+'</span><div><strong>'+a[1]+'</strong><small>Not configured</small></div></div>').join('')+'</div>';
  }
  function overview() {
    return '<section class="cc-view" id="view-overview"><div class="cc-section-heading"><div><h2>Business at a glance</h2><p>Operational indicators will populate when the Command Centre database is connected.</p></div><span class="cc-tag">DATA CONNECTION PENDING</span></div><div class="cc-kpis">'+[
      ['AI agents','✳','Awaiting agent records'],
      ['New opportunities','⌕','Awaiting research records'],
      ['Qualified leads','↗','Awaiting sales records'],
      ['Pending approvals','✓','Awaiting approval records']
    ].map(k=>'<article class="cc-kpi"><div class="cc-kpi-top"><span>'+k[0]+'</span><span class="cc-kpi-icon">'+k[1]+'</span></div><strong>—</strong><small>'+k[2]+'</small></article>').join('')+'</div><div class="cc-grid"><article class="cc-panel"><div class="cc-panel-heading"><div><h2>Agent portfolio</h2><p>Eight specialist roles defined in the VJCT development brief.</p></div><button class="cc-text-link" data-open-view="agents">View agents →</button></div>'+miniAgents()+'</article><article class="cc-panel"><div class="cc-panel-heading"><div><h2>Director approvals</h2><p>External actions remain under director control.</p></div><span class="cc-lock">LOCKED</span></div><div class="cc-empty"><span class="cc-empty-icon">✓</span><strong>No approval records yet</strong><p>Agent proposals and draft actions will appear here for review. Nothing can be sent or submitted automatically.</p></div></article></div><div class="cc-grid"><article class="cc-panel"><div class="cc-panel-heading"><div><h2>Opportunity activity</h2><p>Research findings and qualification activity.</p></div><span class="cc-tag">NO DATA YET</span></div><div class="cc-chart-empty"><div class="cc-chart-bars">'+Array.from({length:12},()=>'<i></i>').join('')+'</div><span>Chart will appear when verified opportunity records exist.</span></div></article><article class="cc-panel"><div class="cc-panel-heading"><div><h2>Upcoming deadlines</h2><p>Procurement and follow-up dates.</p></div><button class="cc-text-link" data-open-view="tasks">View tasks →</button></div><div class="cc-empty"><span class="cc-empty-icon">◷</span><strong>No deadlines recorded</strong><p>Deadlines will appear after opportunities and tasks are connected.</p></div></article></div></section>';
  }
  function viewMarkup(v) {
    const id=v[0];
    if(id==='overview') return overview();
    if(id==='agents') return '<section class="cc-view" id="view-agents" hidden><div class="cc-section-heading"><div><h2>Specialist agent workspace</h2><p>Each agent will have its own instructions, permissions, sources, tasks, findings and execution history.</p></div><span class="cc-tag">SETUP NOT STARTED</span></div>'+agentCards()+'</section>';
    const text = {
      'uk-tenders':['▤','SOURCE CONNECTION PENDING','UK tender intelligence','Initial sources are Find a Tender and Contracts Finder, followed by other relevant procurement portals. Tender records will include buyer, reference, value, deadline, eligibility, source link and VJCT suitability recommendation.','No procurement records have been collected yet.'],
      'global':['◎','SOURCE CONNECTION PENDING','Global opportunity intelligence','Research international IT procurement, AI implementation projects, software licensing, technology partnerships and subcontracting opportunities.','No international opportunity records have been collected yet.'],
      'microsoft':['▦','AGENT NOT CONFIGURED','Microsoft opportunity pipeline','Planned coverage includes Microsoft 365, Azure migration, Power BI, Power Platform, SharePoint, licensing and partner opportunities.','No Microsoft opportunity records have been collected yet.'],
      'sap':['◇','AGENT NOT CONFIGURED','SAP enterprise opportunity pipeline','Planned coverage includes SuccessFactors, Employee Central Payroll, SAP BTP, Integration Suite, SAP Security and GRC, BASIS and ABAP support.','No SAP opportunity records have been collected yet.'],
      'enterprise-ai':['⌘','AGENT NOT CONFIGURED','Enterprise AI opportunity pipeline','Planned coverage includes AI automation, governance, compliance, security, implementation projects, POC opportunities and VJCT AI product research.','No enterprise AI opportunity records have been collected yet.'],
      'sales':['↗','CRM NOT CONNECTED','Sales development pipeline','Lead records will include organisation, contact role, business need, opportunity, source, lead score and follow-up status.','No sales leads have been imported or created.'],
      'marketing':['◈','ANALYTICS NOT CONNECTED','Marketing workspace','Plan campaigns, track a content calendar, review competitor research and prepare website and LinkedIn content drafts.','No marketing campaigns or performance data are connected.'],
      'email':['✉','ZOHO MAIL NOT CONNECTED','Business communications','The email agent is planned to categorise incoming mail, identify urgent messages, summarise conversations and prepare replies. Authorised Zoho connection will be required.','No mailbox is connected. No emails are being read.'],
      'tasks':['✓','TASK DATABASE PENDING','Tasks and deadlines','Tasks will be assigned to agents or the director, with priority, due date, status and links to related opportunities.','No tasks or deadlines have been recorded yet.'],
      'notifications':['♧','NOTIFICATIONS NOT CONFIGURED','Notification centre','Priority tender notices, agent errors, important email flags and approval requests will appear here.','There are no notifications to display.']
    };
    if(text[id]) return '<section class="cc-view" id="view-'+id+'" hidden>'+emptyPanel(...text[id])+'</section>';
    if(id==='reports'){
      const reports=['Daily Management Report','UK Tender Intelligence Report','Global Opportunities Report','Microsoft Pipeline Report','SAP Pipeline Report','Enterprise AI Market Report','Sales & Marketing Reports','Email Activity Report'];
      return '<section class="cc-view" id="view-reports" hidden><div class="cc-section-heading"><div><h2>Report library</h2><p>Report outputs will be generated from verified records and agent results.</p></div><span class="cc-tag">NO REPORTS GENERATED</span></div><div class="cc-report-list">'+reports.map((r,i)=>'<article class="cc-report"><span>'+String(i+1).padStart(2,'0')+'</span><div><strong>'+r+'</strong><small>Available after the relevant data source is connected</small></div><em>Not generated</em></article>').join('')+'</div></section>';
    }
    if(id==='settings'){
      const settings=[['AI provider','OpenAI · planned primary provider','Provider configuration will stay server-side and separate from agent instructions.','Not connected'],['Research schedule','03:00 Europe/London · planned default','Scheduling starts after the orchestrator and job queue are deployed.','Not scheduled'],['Procurement sources','Find a Tender · Contracts Finder','Initial UK tender data sources selected for Phase 2.','Not connected'],['Email integration','Zoho Mail','Mailbox access requires an authorised connection and scoped permissions.','Not connected']];
      return '<section class="cc-view" id="view-settings" hidden><div class="cc-settings-grid">'+settings.map(s=>'<article class="cc-setting"><span>'+s[0]+'</span><strong>'+s[1]+'</strong><small>'+s[2]+'</small><em>'+s[3]+'</em></article>').join('')+'</div></section>';
    }
    if(id==='permissions'){
      return '<section class="cc-view" id="view-permissions" hidden>'+emptyPanel('♙','ADMIN ACCESS ONLY','Administrator and permissions','The dashboard checks the signed-in account, exact administrator email and verified OneAuth MFA. Server-side authorisation, database policies and audit records must be completed before private company data or agent actions are connected.','Director approval is required for all external business actions.')+'<div class="cc-panel" style="margin-top:12px"><div class="cc-permission-row"><span>Authorised dashboard account</span><strong>vjcloudtech@vjct.co.uk</strong></div><div class="cc-permission-row"><span>Authenticator requirement</span><strong>Verified TOTP · AAL2</strong></div><div class="cc-permission-row"><span>Agent external actions</span><strong>Director approval required</strong></div></div></section>';
    }
    return '';
  }
  function buildViews() {
    const holder=document.getElementById('ccViews');
    holder.innerHTML=VIEWS.map(viewMarkup).join('');
    holder.querySelectorAll('[data-open-view]').forEach(button=>button.addEventListener('click',()=>openView(button.dataset.openView)));
  }

  document.getElementById('ccMobileMenu').addEventListener('click',()=>{
    const sidebar=document.getElementById('ccSidebar');
    const open=!sidebar.classList.contains('open');
    sidebar.classList.toggle('open',open);
    document.getElementById('ccMobileMenu').setAttribute('aria-expanded',String(open));
  });

  async function verifyAdmin() {
    const auth=window.VJSecureAuth;
    if(!auth || !auth.client){goLogin('The secure sign-in service is unavailable. Please try again later.',true);return;}
    try {
      const sessionResult=await auth.client.auth.getSession();
      if(sessionResult.error || !sessionResult.data.session){goLogin('Sign in with the authorised administrator account and complete OneAuth verification.',true);return;}
      const userResult=await auth.client.auth.getUser();
      const user=userResult.data && userResult.data.user;
      if(userResult.error || !user){await auth.client.auth.signOut();goLogin('Your session could not be verified. Please sign in again.',true);return;}
      if((user.email||'').toLowerCase()!==ADMIN_EMAIL){goLogin('Access denied. This workspace is reserved for the authorised VJ CloudTech administrator.',false);return;}
      const values=await Promise.all([auth.getAal(),auth.getVerifiedTotp()]);
      if(!values[0] || values[0].currentLevel!=='aal2' || !values[1]){goLogin('OneAuth verification is required. Please sign in again and enter your current authenticator code.',true);return;}
      buildNav();buildViews();gate.hidden=true;app.hidden=false;
    } catch(_) { goLogin('We could not verify your administrator session. Please sign in again.',true); }
  }
  if(window.VJSecureAuth && window.VJSecureAuth.client){
    window.VJSecureAuth.client.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT' || !session) window.location.replace('login.html');
    });
  }
  verifyAdmin();
})();