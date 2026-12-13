(() => {
 const ADMIN_EMAIL = window.VJSecureAuth?.ADMIN_EMAIL || '';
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
  {id:'VJCT-AGENT-008',key:'email',name:'Email and Business Communications',short:'Email',desc:'Authorised mailbox classification and draft replies; mailbox not connected yet.'}
 ];
 const COORD={id:'VJCT-ORCHESTRATOR-001',name:'VJCT AI Coordinator',desc:'Coordinates specialist research and shared business intelligence.'};
 const VIEWS=[
  ['overview','Executive Overview'],['agents','All AI Agents'],['uk','UK Government Tenders'],['global','Global Opportunities'],
  ['microsoft','Microsoft Projects'],['sap','SAP Projects'],['ai','Enterprise AI Projects'],['sales','Sales Pipeline'],
  ['marketing','Sales and Marketing'],['email','Business Email Intelligence'],['approvals','Approval Centre'],
  ['reports','Reports and Analytics'],['activity','Agent Activity Logs'],['notifications','Notifications'],['settings','Settings and Integrations']
 ];
 const data={agents:[],executions:[],opportunities:[],approvals:[],leads:[],emails:[],reports:[],logs:[],campaigns:[],notifications:[],integrations:[],jobs:[]};
 let current='overview',busy=false;
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const safeExternalUrl=value=>{try{const url=new URL(String(value||''));return url.protocol==='https:'?url.href:'';}catch{return '';}};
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
 function lastExecution(agentId){return data.executions.find(e=>e.agent_id===agentId)||null;}
 function scheduleLabel(agent){
  if(!agent.enabled)return 'Paused';
  const match=String(agent.schedule_cron||'').match(/^(\d+)\s+(\d+)\s+\*\s+\*\s+\*$/);
  if(!match)return agent.schedule_cron||'Not set';
  return match[2].padStart(2,'0')+':'+match[1].padStart(2,'0')+' · '+(agent.timezone||'Europe/London');
 }
 function notify(message,type='info'){
  const el=$('ccNotice');if(!el)return;
  el.textContent=message;el.dataset.type=type;el.hidden=false;
 }
 function renderOverview(){
  const specialists=data.agents.filter(a=>a.agent_type==='specialist').sort((a,b)=>a.agent_id.localeCompare(b.agent_id));
  const coordinator=data.agents.find(a=>a.agent_type==='coordinator');
  const running=specialists.filter(a=>a.status==='running'||lastExecution(a.agent_id)?.status==='running').length;
  const paused=specialists.filter(a=>!a.enabled||a.status==='paused').length;
  const failed=specialists.filter(a=>lastExecution(a.agent_id)?.status==='failed'||a.status==='failed').length;
  const enabled=specialists.filter(a=>a.enabled).length;
  const verified=data.opportunities.filter(o=>o.verification_status==='verified').length;
  const high=data.opportunities.filter(o=>o.verification_status==='verified'&&Number(o.suitability_score)>=75).length;
  const pending=data.approvals.filter(a=>a.status==='pending').length;
  const upcoming=data.opportunities.filter(o=>o.deadline_at&&new Date(o.deadline_at)>new Date()).sort((a,b)=>new Date(a.deadline_at)-new Date(b.deadline_at)).slice(0,5);
  const recent=data.executions[0];
  const daily=specialists.map(a=>{
   const last=lastExecution(a.agent_id);
   const state=last?.status||a.status||'configured';
   const summary=last?.summary||(last?'No run summary recorded.':'No execution recorded yet.');
   return '<article class="cc-daily-item"><div class="cc-daily-top"><strong>'+esc(a.name)+'</strong>'+tag(state)+'</div><small>Schedule: '+esc(scheduleLabel(a))+'</small><small>Last update: '+date(last?.created_at||a.last_execution_at)+'</small><p>'+esc(summary)+'</p></article>';
  }).join('');
  const coordinatorCard=coordinator?'<article class="cc-daily-item cc-coordinator-item"><div class="cc-daily-top"><strong>'+esc(coordinator.name)+'</strong>'+tag(lastExecution(coordinator.agent_id)?.status||coordinator.status)+'</div><small>Coordinator schedule: '+esc(scheduleLabel(coordinator))+'</small><small>Last update: '+date(lastExecution(coordinator.agent_id)?.created_at||coordinator.last_execution_at)+'</small><p>'+esc(lastExecution(coordinator.agent_id)?.summary||'Coordinates the daily specialist reports.')+'</p></article>':'';
  return heading('Executive Overview','A live view of the eight specialist agents, their latest recorded updates and business activity.')+
   '<div class="cc-kpis">'+kpi('Specialist agents',specialists.length,'Eight defined workstreams')+kpi('Schedules enabled',enabled,'Daily schedule · Europe/London')+kpi('Currently running',running,'Based on latest execution state')+kpi('Latest failed runs',failed,'Most recent run per specialist')+
   kpi('Verified opportunities',verified,'Source-verified records only')+kpi('High-priority opportunities',high,'Verified score ≥ 75')+kpi('Pending approvals',pending,'Director review required')+kpi('Active sales leads',data.leads.filter(x=>!['won','lost','closed'].includes(x.pipeline_stage)).length,'Open pipeline records')+'</div>'+
   '<article class="cc-panel cc-daily-panel"><div class="cc-panel-heading"><div><h3>Daily agent updates</h3><p>Latest recorded result for each specialist. Scheduled times use UK local time.</p></div>'+tag(enabled+' of 8 enabled')+'</div><div class="cc-daily-grid">'+daily+coordinatorCard+'</div><p class="cc-daily-foot">A scheduled time is not a successful report. Failed runs and missing updates are shown here instead of being presented as completed work.</p></article>'+
   '<div class="cc-grid-two"><article class="cc-panel"><div class="cc-panel-heading"><div><h3>Upcoming deadlines</h3><p>From stored opportunity records</p></div></div>'+(upcoming.length?upcoming.map(o=>'<div class="cc-report"><div><strong>'+esc(o.title)+'</strong><small>'+esc(o.buyer_or_customer||'Buyer not recorded')+'</small></div><em>'+date(o.deadline_at)+'</em></div>').join(''):empty('No opportunity deadlines are recorded.'))+'</article>'+
   '<article class="cc-panel"><div class="cc-panel-heading"><div><h3>Latest execution</h3><p>Most recent real agent execution</p></div></div>'+(recent?'<strong>'+esc(recent.agent_id)+'</strong><p>'+tag(recent.status)+' · '+date(recent.created_at)+'</p><p>'+esc(recent.summary||'No execution summary yet.')+'</p>':empty('No agent executions have been recorded.'))+'</article></div>'+
   '<article class="cc-panel" style="margin-top:13px"><div class="cc-panel-heading"><div><h3>Specialist agents</h3><p>Current backend configuration</p></div>'+button('Manage agents','nav:agents')+'</div><div class="cc-agent-mini-grid">'+specialists.map(a=>'<div class="cc-agent-mini"><span class="cc-agent-icon">'+esc(a.agent_id.split('-').at(-1))+'</span><div><strong>'+esc(a.name)+'</strong><small>'+esc(lastExecution(a.agent_id)?.status||a.status)+' · '+(a.enabled?'Schedule enabled':'Schedule paused')+'</small></div></div>').join('')+'</div></article>';
 }
 function renderAgents(){
  const list=data.agents.filter(a=>a.agent_type==='specialist').sort((a,b)=>a.agent_id.localeCompare(b.agent_id));
  return heading('All AI Agents','Run a specialist manually, pause its schedule or inspect its real execution history.')+
   '<article class="cc-panel" style="margin-bottom:13px"><div class="cc-panel-heading"><div><h3>'+COORD.name+'</h3><p>'+COORD.desc+'</p></div>'+tag(data.agents.some(a=>a.agent_id===COORD.id)?'Configured':'Missing')+'</div>'+button('Run Coordinator','run:'+COORD.id)+'</article>'+
   '<div class="cc-agent-list">'+list.map(a=>{
    const last=data.executions.find(e=>e.agent_id===a.agent_id);
    return '<article class="cc-agent-card"><div class="cc-agent-card-top"><span class="cc-agent-icon">'+esc(a.agent_id.split('-').at(-1))+'</span><div class="cc-agent-title"><h3>'+esc(a.name)+'</h3><small>'+esc(a.agent_id)+'</small></div>'+tag(last?.status||a.status)+'</div><p>'+esc(a.description)+'</p><div class="cc-agent-meta"><span>Last run: '+date(last?.created_at||a.last_execution_at)+'</span><span>Daily schedule: '+esc(scheduleLabel(a))+'</span><span>Latest: '+esc(last?.status||'No runs yet')+'</span></div><div class="cc-agent-actions">'+button('Run now','run:'+a.agent_id)+button(a.enabled?'Pause schedule':'Resume schedule',a.enabled?'pause:'+a.agent_id:'resume:'+a.agent_id)+'</div></article>';
   }).join('')+'</div>';
 }
 function renderOpportunities(key){
  const idMap={uk:'VJCT-AGENT-001',global:'VJCT-AGENT-002',microsoft:'VJCT-AGENT-003',sap:'VJCT-AGENT-004',ai:'VJCT-AGENT-005'};
  const rows=data.opportunities.filter(o=>key==='ai'?o.agent_id===idMap[key]||o.category==='ai':o.agent_id===idMap[key]);
  return heading(VIEWS.find(v=>v[0]===key)[1],'Verified source-backed opportunities and their review status.')+
   (rows.length?'<div class="cc-report-list">'+rows.map(o=>'<article class="cc-report"><div><strong>'+esc(o.title)+'</strong><small>'+esc(o.buyer_or_customer||'Buyer not recorded')+' · '+esc(o.country||'Country unknown')+' · '+tag(o.verification_status)+'</small><small>Deadline: '+date(o.deadline_at)+' · Score: '+esc(o.suitability_score??'Not assessed')+'</small>'+(safeExternalUrl(o.source_url)?'<a href="'+esc(safeExternalUrl(o.source_url))+'" target="_blank" rel="noopener noreferrer">Open source notice</a>':'')+'<p>'+esc(o.description||'No description recorded.')+'</p></div></article>').join('')+'</div>':empty('No records for this specialist yet. Run the agent to research current sources; new findings remain unverified until reviewed.'))+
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
 function renderNotifications(){
  const unread=data.notifications.filter(n=>!n.read_at).length;
  return heading('Notifications','System notices and agent alerts stored in the VJCT database.')+
   '<article class="cc-panel"><div class="cc-panel-heading"><div><h3>Notification inbox</h3><p>'+unread+' unread notification'+(unread===1?'':'s')+'</p></div></div>'+
   (data.notifications.length?'<div class="cc-report-list">'+data.notifications.map(n=>'<article class="cc-report"><div><strong>'+esc(n.title)+'</strong><small>'+tag(n.severity)+' · '+esc(n.notification_type)+' · '+date(n.created_at)+'</small><p>'+esc(n.message||'No message detail.')+'</p></div>'+(n.read_at?'<small>Read '+date(n.read_at)+'</small>':button('Mark as read','read:'+n.id))+'</article>').join('')+'</div>':empty('No notifications have been recorded. New alerts will appear here.'))+'</article>';
 }
 function renderApprovals(){
  return heading('Approval Centre','Director-only review queue. Approval does not itself send or publish anything.')+(data.approvals.length?'<div class="cc-report-list">'+data.approvals.map(a=>'<article class="cc-report"><div><strong>'+esc(a.title)+'</strong><small>'+esc(a.action_type)+' · '+esc(a.status)+' · '+date(a.created_at)+'</small><p>'+esc(a.description||'No description provided.')+'</p><pre>'+esc(JSON.stringify(a.payload||{},null,2))+'</pre></div>'+(a.status==='pending'?'<div class="cc-agent-actions">'+button('Approve draft','approve:'+a.id)+button('Reject','reject:'+a.id)+'</div>':'')+'</article>').join('')+'</div>':empty('There are no approval requests. Agents cannot execute external actions directly.'));
 }
 function renderReports(){
  return heading('Reports and Analytics','Reports generated from agent executions and stored business records.')+(data.reports.length?'<div class="cc-report-list">'+data.reports.map(r=>'<article class="cc-report"><div><strong>'+esc(r.title)+'</strong><small>'+esc(r.report_type)+' · '+date(r.generated_at)+'</small><p>'+esc((r.content?.markdown||JSON.stringify(r.content||{})).slice(0,900))+'</p></div></article>').join('')+'</div>':empty('No reports have been generated yet.'));
 }
 function renderActivity(){
  return heading('Agent Activity Logs','Execution attempts and system events recorded by the backend.')+
   '<article class="cc-panel"><div class="cc-panel-heading"><div><h3>Agent event log</h3><p>Detailed backend events</p></div></div>'+
   (data.logs.length?'<div class="cc-report-list">'+data.logs.map(l=>'<article class="cc-report"><div><strong>'+esc(l.agent_id||'System')+' · '+esc(l.event_type)+'</strong><small>'+tag(l.level)+' · '+date(l.created_at)+'</small><p>'+esc(l.message||'No event detail.')+'</p></div></article>').join('')+'</div>':empty('No detailed agent log entries have been recorded.'))+'</article>'+
   '<article class="cc-panel" style="margin-top:13px"><div class="cc-panel-heading"><div><h3>Execution history</h3><p>Actual manual and scheduled runs</p></div></div>'+
   (data.executions.length?'<div class="cc-report-list">'+data.executions.map(e=>'<article class="cc-report"><div><strong>'+esc(e.agent_id)+' · '+esc(e.status)+'</strong><small>'+esc(e.trigger_type)+' · '+date(e.created_at)+'</small><p>'+esc(e.summary||'No summary')+'</p></div></article>').join('')+'</div>':empty('No execution history is available.'))+'</article>';
 }
 function renderSettings(){
  const specialists=data.agents.filter(a=>a.agent_type==='specialist').sort((a,b)=>a.agent_id.localeCompare(b.agent_id));
  const enabled=specialists.filter(a=>a.enabled).length;
  const coordinator=data.agents.find(a=>a.agent_type==='coordinator');
  return heading('Settings and Integrations','Connection and schedule information from the current VJCT configuration.')+
   '<div class="cc-settings-grid">'+
   [['AI research provider','OpenAI Responses API · web search','Recent attempts have returned HTTP 429. Check API usage, rate limits and billing before retrying.'],['Daily specialist schedule',enabled+' of 8 enabled','The specialist records are configured for 08:00–08:35 Europe/London. The coordinator is scheduled separately.'],['Business email','Not connected','Zoho Mail permissions are not connected. The email agent must not claim to have read or sent email.'],['Procurement research','Official-source web research','Research findings remain unverified until reviewed against the original notice and documents.'],['External actions','Director approval required','Agents prepare research and drafts only. They do not submit bids, publish content or send messages.']].map(x=>'<article class="cc-setting"><span>'+esc(x[0])+'</span><strong>'+esc(x[1])+'</strong><small>'+esc(x[2])+'</small></article>').join('')+'</div>'+
   '<article class="cc-panel" style="margin-top:13px"><h3>Daily schedule by agent</h3><div class="cc-report-list">'+specialists.map(a=>'<article class="cc-report"><div><strong>'+esc(a.name)+'</strong><small>'+esc(scheduleLabel(a))+' · '+(a.enabled?'Enabled':'Paused')+'</small><small>Last recorded run: '+date(lastExecution(a.agent_id)?.created_at||a.last_execution_at)+'</small></div></article>').join('')+(coordinator?'<article class="cc-report"><div><strong>'+esc(coordinator.name)+'</strong><small>'+esc(scheduleLabel(coordinator))+' · '+(coordinator.enabled?'Enabled':'Paused')+'</small></div></article>':'')+'</div><p class="cc-dialog-foot">Schedule settings are read from the agent records. Next-run timestamps are not currently populated in the dashboard database table.</p></article>'+
   '<article class="cc-panel" style="margin-top:13px"><div class="cc-panel-heading"><div><h3>Connected integrations</h3><p>Only registered integration records are shown. Secrets are never displayed.</p></div></div>'+(data.integrations.length?'<div class="cc-report-list">'+data.integrations.map(i=>'<article class="cc-report"><div><strong>'+esc(i.integration_name||i.provider)+'</strong><small>'+esc(i.provider)+' · '+esc(i.status)+'</small><small>Last checked: '+date(i.last_checked_at)+'</small></div></article>').join('')+'</div>':empty('No external integrations are registered. Zoho mailbox access is not connected.'))+'</article>'+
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
  else if(current==='notifications')html=renderNotifications();
  else if(current==='settings')html=renderSettings();
  $('ccViews').replaceChildren();
  const section=document.createElement('section');section.className='cc-view';section.dataset.view=current;section.innerHTML=html;$('ccViews').appendChild(section);
  document.querySelectorAll('.cc-menu-popover [data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===current));
 }
 async function runAgent(id,triggerButton){
  if(busy)return;busy=true;
  if(triggerButton){triggerButton.disabled=true;triggerButton.textContent='Running…';}
  notify('Research is running for '+id+'. Please keep this page open.','info');
  try{
   const {data:r,error}=await client().functions.invoke('vjct-agent-runner',{body:{action:'run',agent_id:id}});
   if(error)throw error;if(r?.error)throw new Error(r.error);
   if(r?.skipped){notify(r.reason||'This agent is paused and was not run.','info');}
   else{await refresh();if(current!=='reports')setView('reports');notify('Research completed and saved as a report. Findings remain unverified until Director review.','success');}
  }catch(e){notify('Agent run failed: '+(e.message||String(e)),'error');await refresh().catch(()=>{});}
  finally{busy=false;}
 }
 async function agentStatus(id,enabled){
  const status=enabled?'configured':'paused';
  const {data:updated,error}=await client().from('agents').update({enabled,status}).eq('agent_id',id).select('agent_id');
  if(error)throw error;
  if(!updated?.length)throw new Error('No agent schedule was changed. Refresh and try again.');
  await refresh();
  notify(enabled?'Agent schedule resumed.':'Agent schedule paused. Manual runs remain available.','success');
 }
 async function markNotificationRead(id){
  const {data:updated,error}=await client().from('notifications').update({read_at:new Date().toISOString()}).eq('id',id).is('read_at',null).select('id');
  if(error)throw error;
  if(!updated?.length)throw new Error('This notification was already read or could not be updated.');
  await refresh();
  notify('Notification marked as read.','success');
 }
 async function approval(id,decision){
  const {data:{user}}=await client().auth.getUser();
  const {data:updated,error}=await client().from('approval_requests').update({status:decision,reviewed_by:user.id,reviewed_at:new Date().toISOString()}).eq('id',id).eq('status','pending').select('id');
  if(error)throw error;
  if(!updated?.length)throw new Error('This approval was already reviewed or could not be updated.');
  await refresh();
  notify(decision==='approved'?'Draft approved. No external action was sent or published.':'Draft rejected.','success');
 }
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  const action=b.dataset.action;
  try{
   if(action.startsWith('nav:'))setView(action.slice(4));
   else if(action.startsWith('run:'))await runAgent(action.slice(4),b);
   else if(action.startsWith('pause:'))await agentStatus(action.slice(6),false);
   else if(action.startsWith('resume:'))await agentStatus(action.slice(7),true);
   else if(action.startsWith('approve:')){if(confirm('Approve this draft/action request? This will not send an email or publish content.'))await approval(action.slice(8),'approved');}
   else if(action.startsWith('reject:'))await approval(action.slice(7),'rejected');
   else if(action.startsWith('read:'))await markNotificationRead(action.slice(5));
  }catch(err){notify(err.message||String(err),'error');}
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