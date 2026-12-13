(() => {
 const ADMIN_EMAIL='vjcloudtech@vjct.co.uk';
 const gate=document.getElementById('ccGate');
 const gateMessage=document.getElementById('ccGateMessage');
 const loginLink=document.getElementById('ccLoginLink');
 const app=document.getElementById('ccApp');
 const dialog=document.getElementById('ccAgentDialog');
 const AGENTS=[
  {id:'uk',code:'UK',name:'UK Government Tender',subtitle:'Government Procurement Intelligence Manager',desc:'Find UK tenders, RFIs, RFPs and DPS opportunities. Monitor Find a Tender and Contracts Finder, extract deadlines and requirements, assess eligibility and prepare BID / NO-BID recommendations.',group:'UK procurement'},
  {id:'global',code:'GL',name:'Global Business Opportunities',subtitle:'International Market Intelligence Manager',desc:'Research international IT procurement, public sector opportunities, AI projects, software licensing, technology partnerships and subcontracting opportunities.',group:'International research'},
  {id:'microsoft',code:'MS',name:'Microsoft Solutions',subtitle:'Microsoft Business Development Specialist',desc:'Identify Microsoft 365, Azure, Power BI, Power Platform, SharePoint, software licensing and Microsoft partner opportunities.',group:'Microsoft practice'},
  {id:'sap',code:'SAP',name:'SAP Enterprise Solutions',subtitle:'SAP Practice & Business Development Manager',desc:'Find SAP SuccessFactors, Employee Central Payroll, SAP BTP, Integration Suite, Security, GRC, BASIS and ABAP projects.',group:'SAP practice'},
  {id:'ai',code:'AI',name:'Enterprise AI Solutions',subtitle:'Enterprise AI Product & Innovation Manager',desc:'Research AI automation, governance, compliance, AI security, implementation contracts, proof-of-concept projects and product opportunities.',group:'AI innovation'},
  {id:'sales',code:'SD',name:'Sales Development',subtitle:'B2B Sales & Lead Generation Manager',desc:'Research potential customers, identify decision-makers and business needs, qualify leads, prepare outreach drafts and track follow-up requirements.',group:'Lead generation'},
  {id:'marketing',code:'MK',name:'Sales & Marketing',subtitle:'Marketing & Brand Development Manager',desc:'Research markets and competitors, create campaign plans and draft LinkedIn, website and case-study content for review.',group:'Brand growth'},
  {id:'email',code:'EM',name:'Email & Business Communications',subtitle:'Business Communications & Operations Manager',desc:'Connect to authorised Zoho Mail, classify important messages, identify enquiries and tender invitations, summarise conversations and prepare draft replies.',group:'Communications'}
 ];
 const TOP_VIEWS=['overview','agents','opportunities','tasks','reports'];
 const VIEW_INFO={
  overview:['Overview','Your business intelligence and operational summary.'],
  agents:['AI agent management','Eight specialist agents for research, analysis and drafting.'],
  opportunities:['Business opportunities','Browse opportunity workspaces by service area.'],
  tasks:['Tasks','Track research tasks, follow-ups and deadlines.'],
  reports:['Reports','Management and agent reports.'],
  marketing:['Marketing management','Campaign planning, market research and content drafts.'],
  email:['Email management','Authorised mailbox summaries and draft responses.'],
  notifications:['Notifications','Important findings, agent errors and approval alerts.'],
  settings:['System settings','Provider, research source and schedule configuration.'],
  permissions:['User & permissions','Administrator access and approval boundaries.']
 };
 const OPPS=[
  ['uk-tenders','UK Government Tenders','Find a Tender and Contracts Finder are the first planned data sources.'],
  ['global','Global Opportunities','International public and private sector projects, partnerships and subcontracting.'],
  ['microsoft','Microsoft Opportunities','Microsoft cloud, productivity, data and licensing projects.'],
  ['sap','SAP Opportunities','SAP implementation, integration, payroll and support projects.'],
  ['enterprise-ai','Enterprise AI','AI automation, governance, compliance and implementation opportunities.'],
  ['sales-pipeline','Sales Pipeline','Qualified customer leads, decision-makers and follow-up status.']
 ];
 let activeView='overview',activeOpp='uk-tenders';

 function deny(message,showLogin){gateMessage.textContent=message;loginLink.hidden=!showLogin;gate.hidden=false;app.hidden=true;}
 function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
 function navActive(view){document.querySelectorAll('.cc-tab').forEach(b=>b.classList.toggle('active',b.dataset.view===view));}
 function switchView(view){
  if(!VIEW_INFO[view])return;
  activeView=view;
  const content=document.getElementById('ccViews');
  content.querySelectorAll('.cc-view').forEach(v=>v.hidden=v.dataset.view!==view);
  navActive(TOP_VIEWS.includes(view)?view:'');
  document.getElementById('ccMenuPopover').hidden=true;
  document.getElementById('ccMenuButton').setAttribute('aria-expanded','false');
  if(view==='opportunities')renderOpportunityContent();
  window.scrollTo({top:0,behavior:'smooth'});
 }
 function makeOverview(){
  const s=node('section','cc-view');s.dataset.view='overview';
  s.innerHTML='<div class="cc-view-heading"><div><h2>Business at a glance</h2><p>Management indicators will populate when live records are connected.</p></div><span class="cc-view-tag">DATA CONNECTION PENDING</span></div>'+
  '<div class="cc-kpis">'+[['AI agents','—','Eight roles defined'],['New opportunities','—','No live research yet'],['Qualified leads','—','CRM not connected'],['Pending approvals','—','Approval queue not connected']].map(a=>'<article class="cc-kpi"><span>'+a[0]+'</span><strong>'+a[1]+'</strong><small>'+a[2]+'</small></article>').join('')+'</div>'+
  '<article class="cc-panel"><div class="cc-panel-heading"><div><h3>Your eight AI agents</h3><p>Specialist roles included in the VJCT plan.</p></div><span class="cc-view-tag">NOT DEPLOYED</span></div><div class="cc-agent-mini-grid">'+AGENTS.map(a=>'<div class="cc-agent-mini"><span class="cc-agent-icon">'+a.code+'</span><div><strong>'+a.name+'</strong><small>Role defined · Not deployed</small></div></div>').join('')+'</div></article>'+
  '<div class="cc-grid-two" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:13px"><article class="cc-panel"><div class="cc-panel-heading"><div><h3>Director approvals</h3><p>External business actions remain under director control.</p></div></div><div class="cc-empty-state">No approval records yet. Agents will prepare drafts only until an authorised director approves an action.</div></article><article class="cc-panel"><div class="cc-panel-heading"><div><h3>Upcoming deadlines</h3><p>Procurement and follow-up dates.</p></div></div><div class="cc-empty-state">No deadlines recorded. Opportunities and tasks are not connected yet.</div></article></div>';
  return s;
 }
 function makeAgentView(){
  const s=node('section','cc-view');s.dataset.view='agents';
  s.innerHTML='<div class="cc-view-heading"><div><h2>AI agent management</h2><p>Search your eight specialist agents and inspect their responsibilities.</p></div><span class="cc-view-tag">8 ROLES DEFINED</span></div><div class="cc-agent-toolbar"><input id="ccAgentSearch" class="cc-search" type="search" placeholder="Search agents..." aria-label="Search agents"></div><div id="ccAgentList" class="cc-agent-list"></div>';
  s.querySelector('#ccAgentSearch').addEventListener('input',e=>renderAgentCards(e.target.value));
  renderAgentCardsInto(s.querySelector('#ccAgentList'),'');
  return s;
 }
 function renderAgentCardsInto(list,query){
  const q=String(query||'').trim().toLowerCase();
  const filtered=AGENTS.filter(a=>(a.name+' '+a.subtitle+' '+a.desc+' '+a.group).toLowerCase().includes(q));
  list.replaceChildren();
  if(!filtered.length){list.appendChild(node('div','cc-agent-empty','No agents match your search.'));return;}
  filtered.forEach(a=>{
   const card=node('article','cc-agent-card');
   const top=node('div','cc-agent-card-top');
   top.append(node('div','cc-agent-icon',a.code));
   const title=node('div','cc-agent-title');
   title.append(node('h3','',a.name),node('small','',a.subtitle));
   top.appendChild(title);top.append(node('span','cc-agent-state','Not deployed'));
   card.appendChild(top);card.append(node('p','',a.desc));
   const actions=node('div','cc-agent-actions');
   const button=node('button','cc-button cc-button-outline','Configure agent');
   button.type='button';button.addEventListener('click',()=>showAgentDialog(a));
   actions.appendChild(button);card.appendChild(actions);list.appendChild(card);
  });
 }
 function renderAgentCards(query){renderAgentCardsInto(document.getElementById('ccAgentList'),query);}
 function showAgentDialog(a){
  document.getElementById('ccDialogTitle').textContent=a.name;
  document.getElementById('ccDialogText').textContent=a.desc;
  dialog.showModal();
 }
 function makeOpportunityView(){
  const s=node('section','cc-view');s.dataset.view='opportunities';
  s.innerHTML='<div class="cc-view-heading"><div><h2>Business opportunities</h2><p>Choose a specialist pipeline to view its current connection status.</p></div><span class="cc-view-tag">NO LIVE RECORDS</span></div><div id="ccOpportunityTabs" class="cc-opportunity-tabs"></div><div id="ccOpportunityContent"></div>';
  const tabs=s.querySelector('#ccOpportunityTabs');
  OPPS.forEach((o,i)=>{
   const b=node('button','cc-subtab'+(i===0?' active':''),o[1]);b.type='button';
   b.addEventListener('click',()=>{activeOpp=o[0];tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));renderOpportunityContent();});
   tabs.appendChild(b);
  });
  renderOpportunityContent(s);
  return s;
 }
 function renderOpportunityContent(root){
  const holder=(root||document).querySelector('#ccOpportunityContent');if(!holder)return;
  const item=OPPS.find(o=>o[0]===activeOpp)||OPPS[0];
  holder.innerHTML='<article class="cc-opportunity-content"><span class="cc-view-tag">SOURCE CONNECTION PENDING</span><h3 style="margin-top:10px">'+item[1]+'</h3><p>'+item[2]+'</p><div class="cc-empty-state">No live opportunity records are connected yet. This section will display verified opportunities with source links, publication dates, values, deadlines and VJCT suitability assessments.</div></article>';
 }
 function makeTasksView(){
  const s=node('section','cc-view');s.dataset.view='tasks';
  s.innerHTML='<div class="cc-view-heading"><div><h2>Tasks and deadlines</h2><p>Agent research tasks, follow-ups and actions for management.</p></div><span class="cc-view-tag">TASK SERVICE PENDING</span></div><div class="cc-empty-state">No tasks have been recorded. Task creation and scheduling will be enabled after the database and secure job service are connected.</div>';
  return s;
 }
 function makeReportsView(){
  const s=node('section','cc-view');s.dataset.view='reports';
  const reports=['Daily Management Report','Weekly Business Development Report','UK Tender Intelligence Report','Global Opportunities Report','Microsoft Pipeline Report','SAP Pipeline Report','Enterprise AI Market Report','Sales Performance Report','Marketing Performance Report','Email Activity Report'];
  s.innerHTML='<div class="cc-view-heading"><div><h2>Reports and analytics</h2><p>Management reporting from verified source and activity records.</p></div><span class="cc-view-tag">NO REPORTS GENERATED</span></div><div class="cc-report-list">'+reports.map((x,i)=>'<div class="cc-report"><span class="cc-report-mark">'+String(i+1).padStart(2,'0')+'</span><div><strong>'+x+'</strong><small>Available when the relevant data source is connected</small></div><em>Not generated</em></div>').join('')+'</div>';
  return s;
 }
 function makeMoreView(id){
  const s=node('section','cc-view');s.dataset.view=id;
  const configs={
   email:['Email management','ZOHO MAIL NOT CONNECTED','The email agent will classify authorised incoming mail, flag urgent messages, summarise conversations and prepare draft replies. No mailbox is currently connected.'],
   marketing:['Marketing management','ANALYTICS NOT CONNECTED','Plan campaigns, monitor competitors and prepare LinkedIn and website content drafts. Publishing remains blocked until the director approves content.'],
   notifications:['Notifications','NOTIFICATIONS NOT CONFIGURED','Tender alerts, agent errors, approval requests and important email flags will appear here once live services are connected.'],
   settings:['System settings','INTEGRATIONS PENDING','OpenAI is the planned primary AI provider. Find a Tender and Contracts Finder are the first research sources. The default research schedule is 03:00 Europe/London. No integrations or schedules are active yet.'],
   permissions:['User & permissions','ADMIN ACCESS ONLY','This page requires the exact administrator account and completed OneAuth verification. All external business actions require explicit director approval.']
  };
  const c=configs[id];
  s.innerHTML='<div class="cc-view-heading"><div><h2>'+c[0]+'</h2><p>Command Centre administration workspace.</p></div><span class="cc-view-tag">'+c[1]+'</span></div><div class="cc-empty-state">'+c[2]+'</div>';
  if(id==='permissions'){
   const p=node('div','cc-permissions');
   [['Authorised account',ADMIN_EMAIL],['Authenticator','Verified TOTP · AAL2'],['External actions','Director approval required'],['Automatic tender submissions','Disabled']].forEach(x=>{const row=node('div','cc-permission-row');row.append(node('span','',x[0]),node('strong','',x[1]));p.appendChild(row);});
   s.appendChild(p);
  }
  if(id==='settings'){
   const box=node('div','cc-settings-grid');
   [['AI provider','OpenAI · planned primary provider','Not connected'],['Research schedule','03:00 Europe/London','Not scheduled'],['Procurement','Find a Tender · Contracts Finder','Not connected'],['Email','Zoho Mail','Not connected']].forEach(x=>{const card=node('article','cc-setting');card.append(node('span','',x[0]),node('strong','',x[1]),node('small','',x[2]));box.appendChild(card);});
   s.appendChild(box);
  }
  return s;
 }
 function buildViews(){
  const holder=document.getElementById('ccViews');
  [makeOverview(),makeAgentView(),makeOpportunityView(),makeTasksView(),makeReportsView(),makeMoreView('email'),makeMoreView('marketing'),makeMoreView('notifications'),makeMoreView('settings'),makeMoreView('permissions')].forEach(v=>{v.hidden=v.dataset.view!=='overview';holder.appendChild(v);});
 }
 function setHeaderDate(){
  const formatter=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/London'});
  document.getElementById('ccCurrentDate').textContent=formatter.format(new Date())+' · Management workspace';
 }
 document.querySelectorAll('.cc-tab').forEach(b=>b.addEventListener('click',()=>switchView(b.dataset.view)));
 document.getElementById('ccMenuButton').addEventListener('click',()=>{
  const pop=document.getElementById('ccMenuPopover');const open=pop.hidden;pop.hidden=!open;document.getElementById('ccMenuButton').setAttribute('aria-expanded',String(open));
 });
 document.getElementById('ccMenuPopover').querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>switchView(b.dataset.view)));
 document.getElementById('ccSignOut').addEventListener('click',async()=>{
  try{await window.VJSecureAuth.signOut();window.location.replace('login.html');}
  catch(_){deny('Could not sign out cleanly. Please close this tab and try again.',false);}
 });
 document.getElementById('ccDialogDone').addEventListener('click',()=>dialog.close());
 dialog.querySelector('.cc-dialog-close').addEventListener('click',()=>dialog.close());

 async function verifyAdmin(){
  const auth=window.VJSecureAuth;
  if(!auth||!auth.client){deny('The secure sign-in service is unavailable. Please try again later.',true);return;}
  try{
   const sessionResult=await auth.client.auth.getSession();
   if(sessionResult.error||!sessionResult.data.session){deny('Sign in with the authorised administrator account and complete OneAuth verification.',true);return;}
   const userResult=await auth.client.auth.getUser();const user=userResult.data&&userResult.data.user;
   if(userResult.error||!user){await auth.client.auth.signOut();deny('Your session could not be verified. Please sign in again.',true);return;}
   if((user.email||'').toLowerCase()!==ADMIN_EMAIL){deny('Access denied. This workspace is reserved for the authorised VJ CloudTech administrator.',false);return;}
   const [aal,factor]=await Promise.all([auth.getAal(),auth.getVerifiedTotp()]);
   if(!aal||aal.currentLevel!=='aal2'||!factor){deny('Complete the OneAuth verification challenge before opening the Command Centre.',true);return;}
   buildViews();setHeaderDate();gate.hidden=true;app.hidden=false;
  }catch(_){deny('We could not verify your administrator session. Please sign in again.',true);}
 }
 if(window.VJSecureAuth&&window.VJSecureAuth.client){
  window.VJSecureAuth.client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||!session)window.location.replace('login.html');});
 }
 verifyAdmin();
})();