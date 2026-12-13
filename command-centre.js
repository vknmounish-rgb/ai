(() => {
 const ADMIN_EMAIL='vjcloudtech@vjct.co.uk';
 const gate=document.getElementById('ccGate'),gateMessage=document.getElementById('ccGateMessage'),loginLink=document.getElementById('ccLoginLink'),app=document.getElementById('ccApp');
 const client=()=>window.VJSecureAuth?.client;
 const AGENTS=[
  {id:'VJCT-AGENT-001',key:'uk',name:'UK Government Tender Intelligence',short:'UK Tenders',desc:'UK public procurement notices, eligibility and BID / NO-BID assessment.'},
  {id:'VJCT-AGENT-002',key:'global',name:'Global Business Opportunities',short:'Global',desc:'International procurement, partnerships and delivery opportunities.'},
  {id:'VJCT-AGENT-003',key:'microsoft',name:'Microsoft Solutions',short:'Microsoft',desc:'Azure, Microsoft 365, Power Platform, Power BI and licensing.'},
  {id:'VJCT-AGENT-004',key:'sap',name:'SAP Enterprise Solutions',short:'SAP',desc:'SuccessFactors, payroll, BTP, integration, security and support.'},
  {id:'VJCT-AGENT-005',key:'ai',name:'Enterprise AI Solutions',short:'Enterprise AI',desc:'AI automation, governance, compliance, security and pilot projects.'},
  {id:'VJCT-AGENT-006',key:'sales',name:'Sales Development',short:'Sales',desc:'Research target accounts, qualify leads and prepare outreach drafts.'},
  {id:'VJCT-AGENT-007',key:'marketing',name:'Sales and Marketing',short:'Marketing',desc:'Market research, competitor analysis and content drafts.'},
  {id:'VJCT-AGENT-008',key:'email',name:'Email and Business Communications',short:'Email',desc:'Read-only Zoho mailbox classification and draft replies; separate OAuth authorisation is pending.'}
 ];
 const COORD={id:'VJCT-ORCHESTRATOR-001',name:'VJCT AI Coordinator',desc:'Coordinates specialist research and shared business intelligence.'};
 const VIEWS=[
  ['overview','Executive Overview'],['agents','All AI Agents'],['uk','UK Government Tenders'],['global','Global Opportunities'],
  ['microsoft','Microsoft Projects'],['sap','SAP Projects'],['ai','Enterprise AI Projects'],['sales','Sales Pipeline'],
  ['marketing','Sales and Marketing'],['email','Business Email Intelligence'],['approvals','Approval Centre'],
  ['reports','Reports and Analytics'],['activity','Agent Activity Logs'],['settings','Settings and Integrations']
 ];
 const data={agents:[],executions:[],opportunities:[],approvals:[],leads:[],emails:[],reports:[],logs:[],campaigns:[],notifications:[],integrations:[],jobs:[]};
 let current='overview',busy=false,coordinatorProgress=null;
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const date=v=>v?new Date(v).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}):'—';
 const empty=(msg)=>'<div class="cc-empty-state">'+esc(msg)+'</div>';
 const tag=s=>'<span class="cc-view-tag">'+esc(String(s||'unknown').replaceAll('_',' ').toUpperCase())+'</span>';
 const button=(label,action,cls='cc-button cc-button-outline')=>'<button type="button" class="'+cls+'" data-action="'+esc(action)+'">'+esc(label)+'</button>';
 function deny(msg,show){gateMessage.textContent=msg;loginLink.hidden=!show;gate.hidden=false;app.hidden=true;}
 async function query(table,order='created_at.desc',limit=100){const {data:d,error}=await client().from(table).select('*').order(order.split('.')[0],{ascending:order.endsWith('.asc')}).limit(limit);if(error)throw error;return d||[];}
 async function refresh(){
  const tables=['agents','agent_executions','opportunities','approval_requests','sales_leads','email_records','reports','agent_logs','marketing_campaigns','notifications','integrations','scheduled_jobs'];
  const results=await Promise.all(tables.map(t=>query(t,t==='agents'?'agent_id.asc':t==='opportunities'?'deadline_at.asc':t==='reports'?'generated_at.desc':'created_at.desc')));
  tables.forEach((t,i)=>data[t]=results[i]);
  render();
 }
 function setView(view){
  if(!VIEWS.some(v=>v[0]===view))return;
  current=view;
  document.querySelectorAll('.cc-tab').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  $('ccMenuPopover').hidden=true;$('ccMenuButton').setAttribute('aria-expanded','false');
  render();
  window.scrollTo({top:0,behavior:'smooth'});
 }
 function heading(title,sub){return '<div class="cc-view-heading"><div><h2>'+esc(title)+'</h2><p>'+esc(sub)+'</p></div>'+tag('Live database')+'</div>';}
 function kpi(label,value,note){return '<article class="cc-kpi"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>';}
 function renderOverview(){
  const configured=data.agents.length, running=data.agents.filter(a=>a.status==='running').length, paused=data.agents.filter(a=>a.status==='paused'||!a.enabled).length, failed=data.agents.filter(a=>a.status==='failed').length;
  const verified=data.opportunities.filter(o=>o.verification_status==='verified').length, high=data.opportunities.filter(o=>o.verification_status==='verified'&&Number(o.suitability_score)>=75).length;
  const pending=data.approvals.filter(a=>a.status==='pending').length, upcoming=data.opportunities.filter(o=>o.deadline_at&&new Date(o.deadline_at)>new Date()).sort((a,b)=>new Date(a.deadline_at)-new Date(b.deadline_at)).slice(0,5);
  const latestByAgent=new Map();
  data.reports.filter(r=>r.report_type==='agent_research'&&r.generated_by_agent).forEach(r=>{if(!latestByAgent.has(r.generated_by_agent))latestByAgent.set(r.generated_by_agent,r);});
  const dailyRows=AGENTS.map(a=>({agent:a,report:latestByAgent.get(a.id)}));
  return heading('Executive Overview','Operational figures from the live VJCT database. No demo activity is included.')+
   '<div class="cc-kpis">'+kpi('Configured agents',configured,'Coordinator plus specialist agents')+kpi('Running agents',running,'Currently executing')+kpi('Paused / disabled',paused,'Not scheduled to run')+kpi('Failed agents',failed,'Require attention')+
   kpi('Verified opportunities',verified,'Source-verified records only')+kpi('High-priority opportunities',high,'Verified score ≥ 75')+kpi('Pending approvals',pending,'Director review required')+kpi('Active sales leads',data.leads.filter(x=>!['won','lost','closed'].includes(x.pipeline_stage)).length,'Open pipeline records')+'</div>'+
   '<div class="cc-grid-two"><article class="cc-panel"><div class="cc-panel-heading"><div><h3>Upcoming deadlines</h3><p>From stored opportunity records</p></div></div>'+(upcoming.length?upcoming.map(o=>'<div class="cc-report"><div><strong>'+esc(o.title)+'</strong><small>'+esc(o.buyer_or_customer||'Buyer not recorded')+'</small></div><em>'+date(o.deadline_at)+'</em></div>').join(''):empty('No opportunity deadlines are recorded.'))+'</article>'+
   '<article class="cc-panel"><div class="cc-panel-heading"><div><h3>Latest execution</h3><p>Actual agent execution history</p></div></div>'+(data.executions[0]?'<strong>'+esc(data.executions[0].agent_id)+'</strong><p>'+esc(data.executions[0].status)+' · '+date(data.executions[0].created_at)+'</p><p>'+esc(data.executions[0].summary||'No execution summary yet.')+'</p>':empty('No agent executions have been recorded.'))+'</article></div>'+
   '<article class="cc-panel cc-daily-updates" style="margin-top:13px"><div class="cc-panel-heading"><div><h3>Daily Agent Updates</h3><p>Automated daily runs from 8:00 AM UK time · manual runs are separate</p></div>'+button('Refresh updates','refresh')+'</div><div class="cc-daily-list">'+dailyRows.map(({agent,report})=>'<div class="cc-daily-row"><div class="cc-daily-agent"><strong>'+esc(agent.name)+'</strong><small>'+(report?'Updated '+date(report.generated_at):'Awaiting first scheduled report')+'</small></div><div class="cc-daily-summary">'+(report?esc((report.content?.markdown||'Report saved.').slice(0,320)):'No report yet')+'</div><div class="cc-daily-actions">'+(report?tag('Updated'):tag('Pending'))+button('Run now','run:'+agent.id)+'</div></div>').join('')+'</div></article>';
 }
 function renderAgents(){
  const list=[...data.agents].sort((a,b)=>a.agent_id.localeCompare(b.agent_id));
  const progress=coordinatorProgress;
  const progressHtml=progress?'<div class="cc-coordinator-progress" aria-live="polite"><p><strong>'+(progress.running?'Coordinator running':'Coordinator finished')+'</strong> · '+progress.completed.length+' completed · '+progress.failed.length+' failed · '+(8-progress.completed.length-progress.failed.length)+' remaining</p><ol>'+AGENTS.map(agent=>{const done=progress.completed.includes(agent.id),failed=progress.failed.find(x=>x.id===agent.id),active=progress.current===agent.id;const state=done?'Completed':failed?'Failed':active?'Running':'Waiting';const detail=failed?' — '+esc(failed.message):'';return '<li><span>'+esc(agent.name)+'</span><strong>'+state+'</strong>'+detail+'</li>';}).join('')+'</ol></div>':'';
  return heading('All AI Agents','Run one specialist or launch all eight from the VJCT AI Coordinator. Progress and individual results are recorded as each agent finishes.')+
   '<article class="cc-panel" style="margin-bottom:13px"><div class="cc-panel-heading"><div><h3>'+COORD.name+'</h3><p>'+COORD.desc+'</p></div>'+tag(data.agents.some(a=>a.agent_id===COORD.id)?'Configured':'Missing')+'</div>'+button(progress?.running?'Running all agents…':'Run all 8 agents','run-coordinator')+progressHtml+'</article>'+
   '<div class="cc-agent-list">'+list.map(a=>{
    const last=data.executions.find(e=>e.agent_id===a.agent_id);
    return '<article class="cc-agent-card"><div class="cc-agent-card-top"><span class="cc-agent-icon">'+esc(a.agent_id.split('-').at(-1))+'</span><div class="cc-agent-title"><h3>'+esc(a.name)+'</h3><small>'+esc(a.agent_id)+'</small></div>'+tag(a.status)+'</div><p>'+esc(a.description)+'</p><div class="cc-agent-meta"><span>Last run: '+date(a.last_execution_at)+'</span><span>Schedule: '+(a.enabled?esc(a.schedule_cron||'Not set'):'Disabled')+'</span><span>Latest: '+esc(last?.status||'No runs')+'</span></div><div class="cc-agent-actions">'+button('Run now','run:'+a.agent_id)+button(a.enabled?'Pause':'Enable',a.enabled?'pause:'+a.agent_id:'resume:'+a.agent_id)+'</div></article>';
   }).join('')+'</div>';
 }
 function renderOpportunities(key){
  const idMap={uk:'VJCT-AGENT-001',global:'VJCT-AGENT-002',microsoft:'VJCT-AGENT-003',sap:'VJCT-AGENT-004',ai:'VJCT-AGENT-005'};
  const rows=data.opportunities.filter(o=>key==='ai'?o.agent_id===idMap[key]||o.category==='ai':o.agent_id===idMap[key]);
  return heading(VIEWS.find(v=>v[0]===key)[1],'Verified source-backed opportunities and their review status.')+
   (rows.length?'<div class="cc-report-list">'+rows.map(o=>'<article class="cc-report"><div><strong>'+esc(o.title)+'</strong><small>'+esc(o.buyer_or_customer||'Buyer not recorded')+' · '+esc(o.country||'Country unknown')+' · '+tag(o.verification_status)+'</small><small>Deadline: '+date(o.deadline_at)+' · Score: '+esc(o.suitability_score??'Not assessed')+'</small>'+(o.source_url?'<a href="'+esc(o.source_url)+'" target="_blank" rel="noopener noreferrer">Open source notice</a>':'')+'<p>'+esc(o.description||'No description recorded.')+'</p></div></article>').join('')+'</div>':empty('No records for this specialist yet. Run the agent to research current sources; new findings remain unverified until reviewed.'))+
   '<div class="cc-agent-actions">'+button('Run this agent','run:'+idMap[key])+'</div>';
 }
 function renderSales(){
  return heading('Sales Pipeline','Customer accounts and qualified leads recorded in the database.')+(data.leads.length?'<div class="cc-report-list">'+data.leads.map(l=>'<article class="cc-report"><div><strong>'+esc(l.organisation_name)+'</strong><small>'+esc(l.service_interest||'Service interest not set')+' · '+esc(l.pipeline_stage)+'</small><small>Qualification: '+esc(l.qualification_score??'Not scored')+' · Follow-up: '+date(l.next_follow_up_at)+'</small></div></article>').join('')+'</div>':empty('No sales leads have been recorded yet. Run Sales Development to research potential accounts.'));
 }
 function renderMarketing(){
  return heading('Sales and Marketing','Campaign plans and content drafts. Publishing is not automated.')+(data.campaigns.length?'<div class="cc-report-list">'+data.campaigns.map(c=>'<article class="cc-report"><div><strong>'+esc(c.name)+'</strong><small>'+esc(c.channel)+' · '+esc(c.status)+'</small><p>'+esc(c.content_draft||c.objective||'No draft content.')+'</p></div></article>').join('')+'</div>':empty('No marketing campaigns are recorded. Run Sales and Marketing to create a research report; drafts require Director approval.'));
 }
 function renderEmail(){
  return heading('Business Email Intelligence','Mailbox records and prepared actions. No mailbox content is fabricated.')+(data.emails.length?'<div class="cc-report-list">'+data.emails.map(e=>'<article class="cc-report"><div><strong>'+esc(e.subject||'(No subject)')+'</strong><small>'+esc(e.sender||'Unknown sender')+' · '+date(e.received_at)+'</small><small>'+esc(e.category||'Uncategorised')+' · '+esc(e.priority)+'</small><p>'+esc(e.summary||'No summary available.')+'</p></div></article>').join('')+'</div>':empty('No mailbox is connected and no email records exist. Connect an authorised mailbox integration before enabling inbox monitoring.'))+
  '<p class="cc-dialog-foot">Email agent research does not read a mailbox. Incoming email access and outgoing send permissions are not enabled.</p>';
 }
 function renderApprovals(){
  return heading('Approval Centre','Director-only review queue. Approval does not itself send or publish anything.')+(data.approvals.length?'<div class="cc-report-list">'+data.approvals.map(a=>'<article class="cc-report"><div><strong>'+esc(a.title)+'</strong><small>'+esc(a.action_type)+' · '+esc(a.status)+' · '+date(a.created_at)+'</small><p>'+esc(a.description||'No description provided.')+'</p><pre>'+esc(JSON.stringify(a.payload||{},null,2))+'</pre></div>'+(a.status==='pending'?'<div class="cc-agent-actions">'+button('Approve draft','approve:'+a.id)+button('Reject','reject:'+a.id)+'</div>':'')+'</article>').join('')+'</div>':empty('There are no approval requests. Agents cannot execute external actions directly.'));
 }
 function renderReports(){
  return heading('Reports and Analytics','Reports generated from agent executions and stored business records.')+(data.reports.length?'<div class="cc-report-list">'+data.reports.map(r=>'<article class="cc-report"><div><strong>'+esc(r.title)+'</strong><small>'+esc(r.report_type)+' · '+date(r.generated_at)+'</small><p>'+esc((r.content?.markdown||JSON.stringify(r.content||{})).slice(0,900))+'</p></div></article>').join('')+'</div>':empty('No reports have been generated yet.'));
 }
 function renderActivity(){
  return heading('Agent Activity Logs','Execution history and system events from the backend.')+(data.executions.length?'<div class="cc-report-list">'+data.executions.map(e=>'<article class="cc-report"><div><strong>'+esc(e.agent_id)+' · '+esc(e.status)+'</strong><small>'+esc(e.trigger_type)+' · '+date(e.created_at)+'</small><p>'+esc(e.summary||'No summary')+'</p></div></article>').join('')+'</div>':empty('No execution history is available.'));
 }
 function renderSettings(){
  return heading('Settings and Integrations','Connection state is based on integration records. Secrets are never displayed here.')+
  '<div class="cc-settings-grid">'+[['OpenAI web research','Responses API · web_search', 'Requires OPENAI_API_KEY in Edge Function secrets'],['Procurement portals','Find a Tender, Contracts Finder and official portals','Web research runs are on-demand until scheduler is enabled'],['Business email','Zoho Mail or another authorised provider','Not connected · no mailbox permissions granted'],['Private documents','Supabase private storage bucket','Director-only bucket created'],['Daily schedule','08:00 daily · Europe/London','Scheduler trigger and trusted server-side authorisation are not configured yet']].map(x=>'<article class="cc-setting"><span>'+esc(x[0])+'</span><strong>'+esc(x[1])+'</strong><small>'+esc(x[2])+'</small></article>').join('')+'</div>'+
  '<article class="cc-panel" style="margin-top:13px"><h3>Agent schedule records</h3>'+ (data.jobs.length?data.jobs.map(j=>'<p>'+esc(j.job_name)+' · '+esc(j.cron_expression)+' · '+(j.enabled?'Enabled':'Disabled')+'</p>').join(''):empty('No active scheduled jobs. Daily automation is not yet enabled.'))+'</article>'+
  '<article class="cc-panel" style="margin-top:13px"><h3>Company capability evidence</h3>'+empty('No verified company capability evidence has been entered. Agents must not claim certifications, partner rights, insurance or delivery history without evidence.')+'</article>';
 }
 function render(){
  const view=VIEWS.find(v=>v[0]===current);let html='';
  if(current==='overview')html=renderOverview();
  else if(current==='agents')html=renderAgents();
  else if(['uk','global','microsoft','sap','ai'].includes(current))html=renderOpportunities(current);
  else if(current==='sales')html=renderSales();
  else if(current==='marketing')html=renderMarketing();
  else if(current==='email')html=renderEmail();
  else if(current==='approvals')html=renderApprovals();
  else if(current==='reports')html=renderReports();
  else if(current==='activity')html=renderActivity();
  else if(current==='settings')html=renderSettings();
  $('ccViews').replaceChildren();
  const section=document.createElement('section');section.className='cc-view';section.dataset.view=current;section.innerHTML=html;$('ccViews').appendChild(section);
  document.querySelectorAll('.cc-menu-popover [data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===current));
 }
 async function runAgent(id){
  if(busy)return;busy=true;
  try{
   const {data:r,error}=await client().functions.invoke('vjct-agent-runner',{body:{action:'run',agent_id:id}});
   if(error)throw error;if(r?.error)throw new Error(r.error);
   alert('Research completed and saved as a report. Findings are unverified until Director review.');
   await refresh();
   if(current!=='reports')setView('reports');
  }catch(e){
   let message=e?.message||String(e);
   try{if(e?.context?.clone){const response=e.context.clone();const payload=await response.json();if(payload?.error)message=payload.error;}}catch{}
   alert('Agent run failed: '+message);await refresh().catch(()=>{});
  }
  finally{busy=false;}
 }
 async function runCoordinator(){
  if(busy)return;
  busy=true;
  coordinatorProgress={running:true,current:null,completed:[],failed:[]};
  current='agents';render();
  for(const agent of AGENTS){
   coordinatorProgress.current=agent.id;
   render();
   try{
    const {data:r,error}=await client().functions.invoke('vjct-agent-runner',{body:{action:'run',agent_id:agent.id,trigger_type:'coordinator'}});
    if(error)throw error;
    if(r?.error)throw new Error(r.error);
    coordinatorProgress.completed.push(agent.id);
   }catch(e){
    coordinatorProgress.failed.push({id:agent.id,message:(e?.message||String(e)).slice(0,220)});
   }
   await refresh().catch(()=>{});
  }
  coordinatorProgress.current=null;
  coordinatorProgress.running=false;
  render();
  const ok=coordinatorProgress.completed.length,failed=coordinatorProgress.failed.length;
  busy=false;
  alert('Coordinator run finished. '+ok+' of 8 agents completed; '+failed+' failed. Open the progress list for each result. Reports and execution history have been refreshed.');
 }
 async function agentStatus(id,enabled){
  const status=enabled?'configured':'paused';
  const {error}=await client().from('agents').update({enabled,status}).eq('agent_id',id);
  if(error)throw error;
  await refresh();
 }
 async function approval(id,decision){
  const {data:{user}}=await client().auth.getUser();
  const {error}=await client().from('approval_requests').update({status:decision,reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq('id',id).eq('status','pending');
  if(error)throw error;
  await refresh();
 }
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  const action=b.dataset.action;
  try{
   if(action==='refresh')await refresh();
   else if(action.startsWith('nav:'))setView(action.slice(4));
   else if(action.startsWith('run:'))await runAgent(action.slice(4));
   else if(action.startsWith('pause:'))await agentStatus(action.slice(6),false);
   else if(action.startsWith('resume:'))await agentStatus(action.slice(7),true);
   else if(action.startsWith('approve:')){if(confirm('Approve this draft/action request? This will not send an email or publish content.'))await approval(action.slice(8),'approved');}
   else if(action.startsWith('reject:'))await approval(action.slice(7),'rejected');
  }catch(err){alert(err.message||String(err));}
 });
 function buildNavigation(){
  const holder=$('ccMenuPopover');
  holder.querySelectorAll('[data-view]').forEach(x=>x.remove());
  const back=holder.querySelector('a');
  VIEWS.slice(1).forEach(([id,label])=>{const b=document.createElement('button');b.type='button';b.dataset.view=id;b.textContent=label;b.addEventListener('click',()=>setView(id));holder.insertBefore(b,back);});
  document.querySelectorAll('.cc-tab').forEach(b=>b.addEventListener('click',()=>setView(b.dataset.view)));
  $('ccMenuButton').addEventListener('click',()=>{const open=holder.hidden;holder.hidden=!open;$('ccMenuButton').setAttribute('aria-expanded',String(open));});
  $('ccSignOut').addEventListener('click',async()=>{await window.VJSecureAuth.signOut();window.location.replace('login.html');});
 }
 async function verify(){
  if(!client()){deny('Secure sign-in is unavailable. Please try again later.',true);return;}
  try{
   const {data:{session}}=await client().auth.getSession();
   if(!session){deny('Sign in with the authorised Director account and complete OneAuth verification.',true);return;}
   const {data:{user},error}=await client().auth.getUser();
   if(error||!user||String(user.email||'').toLowerCase()!==ADMIN_EMAIL){deny('Access denied. This workspace is reserved for '+ADMIN_EMAIL+'.',false);return;}
   const [aal,factors]=await Promise.all([window.VJSecureAuth.getAal(),window.VJSecureAuth.getVerifiedTotp()]);
   if(aal.currentLevel!=='aal2'||!factors){deny('Complete OneAuth verification before opening the Command Centre.',true);return;}
   buildNavigation();
   $('ccCurrentDate').textContent=new Intl.DateTimeFormat('en-GB',{dateStyle:'full',timeZone:'Europe/London'}).format(new Date())+' · Management workspace';
   await refresh();
   gate.hidden=true;app.hidden=false;
   client().auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')window.location.replace('login.html');});
  }catch(e){deny('We could not load secure Command Centre data: '+(e.message||'Please sign in again.'),true);}
 }
 verify();
})();