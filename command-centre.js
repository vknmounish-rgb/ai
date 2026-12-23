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
  {id:'VJCT-AGENT-008',key:'email',name:'Email and Business Communications',short:'Email',desc:'Zoho mailbox triage and draft replies; the website OAuth link must be completed before inbox sync.'}
 ];
 const COORD={id:'VJCT-ORCHESTRATOR-001',name:'VJCT AI Coordinator',desc:'Coordinates specialist research and shared business intelligence.'};
 const VIEWS=[
  ['overview','Executive Overview'],['agents','All AI Agents'],['tasks','Action Checklist'],
  ['microsoft','Microsoft Projects'],['sap','SAP Projects'],['ai','Enterprise AI Projects'],['sales','Sales Pipeline'],
  ['marketing','Sales and Marketing'],['email','Business Email Intelligence'],['approvals','Approval Centre'],
  ['reports','Reports and Analytics'],['settings','Settings and Integrations']
 ];
 // Keep the primary navigation focused on the workspace areas used every day.
 // Specialist project/pipeline views remain available internally but are not
 // exposed as duplicate top-level tabs.
 const NAV_VIEWS=[
  ['overview','Overview'],['agents','Agents'],['tasks','Action Checklist'],
  ['email','Business Email Intelligence'],['approvals','Approval Centre'],
  ['reports','Reports'],['settings','Settings & Integrations']
 ];
 const data={agents:[],executions:[],opportunities:[],approvals:[],leads:[],emails:[],reports:[],campaigns:[],notifications:[],integrations:[],jobs:[],checklistExports:[]};
 let current='overview',busy=false,loadingData=false,loadErrors=[];
 let checklist=[];
 function renderTasks(){
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const todayRows=checklist.filter(t=>t.checklist_date===today);
  const rows=todayRows.map(t=>{const status=t.web_status||'Need to Start';return '<article class="cc-checklist-item"><div class="cc-checklist-main"><div class="cc-checklist-title-row"><strong>'+esc(t.tender_name)+'</strong></div><div class="cc-checklist-meta"><span>Tender number: '+esc(t.tender_number||'Not recorded')+'</span><span>Send to: '+esc(t.tender_email||'Buyer email needed')+'</span></div></div><div class="cc-checklist-actions"><label class="cc-checklist-status-label">Web status<select class="cc-select" data-checklist-status="'+esc(t.id)+'"><option value="Need to Start" '+(status==='Need to Start'?'selected':'')+'>Need to Start</option><option value="Pending" '+(status==='Pending'?'selected':'')+'>Pending</option><option value="Submitted" '+(status==='Submitted'?'selected':'')+'>Submitted</option><option value="Draft Mail" '+(status==='Draft Mail'?'selected':'')+'>Draft Mail</option></select></label><button type="button" class="cc-button cc-button-outline" data-draft-tender="'+esc(t.id)+'">Draft</button></div></article>';}).join('');
  const history=data.checklistExports.map(x=>'<article class="cc-report"><div><strong>'+esc(x.export_date)+' — Daily tender checklist</strong><small>'+esc(x.row_count)+' tender(s) · Generated '+date(x.created_at)+'</small><button type="button" class="cc-button cc-button-outline" data-action="download-checklist:'+esc(x.storage_path)+'">Download Excel ↗</button></div></article>').join('');
  return heading('Daily Tender Checklist','Track tender progress on the website. Use the same progress statuses as the daily Excel workbook; each workbook captures the status at generation time.')+
   '<div class="cc-checklist-summary"><strong>'+todayRows.filter(t=>(t.web_status||'Need to Start')==='Need to Start').length+' need to start</strong><span>'+todayRows.filter(t=>t.web_status==='Pending').length+' pending · '+todayRows.filter(t=>t.web_status==='Submitted').length+' submitted · '+todayRows.filter(t=>t.web_status==='Draft Mail').length+' draft mail · '+todayRows.length+' total today</span></div>'+
   '<div class="cc-batch-toolbar"><button type="button" class="cc-button cc-primary" data-action="export-checklist">Generate today’s Excel</button><span>Daily workbook is generated automatically at 09:00 UK time. Website progress is included the next time the workbook is generated.</span></div>'+
   (rows?'<div class="cc-checklist-list">'+rows+'</div>':empty('No live UK tenders have been added to today’s checklist yet. The list will populate when Tender Intelligence finds eligible notices.'))+
   '<section class="cc-panel"><div class="cc-panel-heading"><div><h3>Daily Excel history</h3><p>Private workbooks saved by date in VJCT storage.</p></div></div>'+(history?'<div class="cc-report-list">'+history+'</div>':empty('No daily Excel workbook has been generated yet.'))+'</section>';
 }
 const runState={active:false,total:0,completed:0,currentId:'',results:[]};
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const date=v=>v?new Date(v).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}):'—';
 const empty=(msg)=>'<div class="cc-empty-state">'+esc(msg)+'</div>';
 const tag=s=>'<span class="cc-view-tag">'+esc(String(s||'unknown').replaceAll('_',' ').toUpperCase())+'</span>';
 const button=(label,action,cls='cc-button cc-button-outline')=>'<button type="button" class="'+cls+'" data-action="'+esc(action)+'"'+(busy&&action.startsWith('run:')?' disabled aria-disabled="true"':'')+'>'+esc(label)+'</button>';
 const runAllButton=()=>'<button type="button" class="cc-button cc-primary cc-run-all" data-action="run-all"'+(busy?' disabled aria-disabled="true"':'')+'>'+(busy?'Running agents…':'▶ Run all 8 agents')+'</button>';
 const agentName=id=>AGENTS.find(a=>a.id===id)?.name||(id===COORD.id?COORD.name:id);
 function inlineMarkdown(value){
  return value.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
   .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*(.+?)\*/g,'<em>$1</em>');
 }
 function formatMarkdown(source){
  const lines=esc(source||'').replace(/\r/g,'').split('\n');
  let out='',paragraph=[],listType='',codeLines=[],inCode=false;
  const flush=()=>{if(paragraph.length){out+='<p>'+inlineMarkdown(paragraph.join(' '))+'</p>';paragraph=[];}};
  const closeList=()=>{if(listType){out+='</'+listType+'>';listType='';}};
  const cells=line=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(cell=>cell.trim());
  for(let i=0;i<lines.length;i++){
   const t=lines[i].trim();
   if(t.startsWith(String.fromCharCode(96).repeat(3))){
    flush();closeList();
    if(inCode){out+='<pre><code>'+codeLines.join('\n')+'</code></pre>';codeLines=[];inCode=false;}
    else inCode=true;
    continue;
   }
   if(inCode){codeLines.push(lines[i]);continue;}
   if(!t){flush();closeList();continue;}
   if(t.includes('|')&&i+1<lines.length&&/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i+1])){
    flush();closeList();
    const headers=cells(t),rows=[];
    i+=2;
    while(i<lines.length&&lines[i].trim().includes('|')&&lines[i].trim()){rows.push(cells(lines[i]));i++;}
    i--;
    out+='<div class="cc-markdown-table-wrap"><table><thead><tr>'+headers.map(cell=>'<th>'+inlineMarkdown(cell)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+headers.map((_,index)=>'<td>'+inlineMarkdown(row[index]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    continue;
   }
   if(/^#{1,4}\s/.test(t)){flush();closeList();const level=Math.min(4,(t.match(/^#+/)||[''])[0].length);out+='<h'+level+'>'+inlineMarkdown(t.replace(/^#{1,4}\s*/,''))+'</h'+level+'>';continue;}
   if(/^&gt;\s?/.test(t)){flush();closeList();out+='<blockquote><p>'+inlineMarkdown(t.replace(/^&gt;\s?/,''))+'</p></blockquote>';continue;}
   const ordered=/^\d+[.)]\s/.test(t),bullet=/^[-*•]\s/.test(t);
   if(ordered||bullet){flush();const nextType=ordered?'ol':'ul';if(listType!==nextType){closeList();out+='<'+nextType+'>';listType=nextType;}out+='<li>'+inlineMarkdown(t.replace(ordered?/^\d+[.)]\s*/:/^[-*•]\s*/,''))+'</li>';continue;}
   if(/^---+$/.test(t)){flush();closeList();out+='<hr>';continue;}
   closeList();paragraph.push(t);
  }
  if(inCode)out+='<pre><code>'+codeLines.join('\n')+'</code></pre>';
  flush();closeList();
  return out||'<p>No report content was saved.</p>';
 }
 function plainSummary(source,max=260){
  return String(source||'').replace(/^#{1,6}\s*/gm,'').replace(/\*\*/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\s+/g,' ').trim().slice(0,max);
 }
 function renderRunPanel(){
  const percent=runState.total?Math.round(runState.completed/runState.total*100):0;
  return '<section class="cc-run-panel" aria-live="polite"><div class="cc-run-panel-top"><div><span class="cc-run-kicker">'+(runState.active?'LIVE EXECUTION':'LATEST RUN')+'</span><h3>'+(runState.active?'Research is running': 'Run results')+'</h3><p>'+(runState.active?'Please keep this page open. The daily schedule continues independently.':runState.results.length+' agent result(s) recorded.')+'</p></div>'+(runState.active?'<span class="cc-spinner" role="status" aria-label="Loading"></span>':button('Dismiss','clear-run-status'))+'</div>'+
   '<div class="cc-progress-track"><span style="width:'+percent+'%"></span></div><div class="cc-progress-label"><strong>'+runState.completed+' of '+runState.total+' completed</strong><span>'+percent+'%</span></div>'+
   (runState.active?'<p class="cc-current-agent">Currently running: <strong>'+esc(agentName(runState.currentId))+'</strong></p>':'')+
   (runState.results.length?'<div class="cc-run-results">'+runState.results.map(r=>'<div class="cc-run-result"><span class="'+(r.ok?'cc-result-ok':'cc-result-fail')+'">'+(r.ok?'✓':'!')+'</span><span><strong>'+esc(agentName(r.id))+'</strong><small>'+esc(r.ok?'Run completed':r.message||'Run failed')+'</small></span></div>').join('')+'</div>':'')+'</section>';
 }
 function deny(msg,show){gateMessage.textContent=msg;loginLink.hidden=!show;gate.hidden=false;app.hidden=true;}
 async function query(table,order='created_at.desc',limit=100){const {data:d,error}=await client().from(table).select('*').order(order.split('.')[0],{ascending:order.endsWith('.asc')}).limit(limit);if(error)throw error;return d||[];}
 async function refresh(){
  loadingData=true;render();$('ccViews')?.setAttribute('aria-busy','true');
  try{
   const tables=['agents','agent_executions','opportunities','approval_requests','sales_leads','email_records','reports','marketing_campaigns','notifications','integrations','scheduled_jobs','tender_checklist_items','tender_checklist_exports'];
   const results=await Promise.allSettled(tables.map(t=>query(t,t==='agents'?'agent_id.asc':t==='opportunities'?'deadline_at.asc':t==='reports'?'generated_at.desc':'created_at.desc')));
   const stateKeyByTable={
    agents:'agents',agent_executions:'executions',opportunities:'opportunities',
    approval_requests:'approvals',sales_leads:'leads',email_records:'emails',
    reports:'reports',marketing_campaigns:'campaigns',
    notifications:'notifications',integrations:'integrations',scheduled_jobs:'jobs',tender_checklist_items:'checklist',tender_checklist_exports:'checklistExports'
   };
   loadErrors=[];
   tables.forEach((table,i)=>{
    const result=results[i];
    if(result.status==='fulfilled')data[stateKeyByTable[table]]=result.value;
    else loadErrors.push(table+': '+(result.reason?.message||String(result.reason)));
   });
   const londonToday=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   checklist=(data.checklist||[]).filter(item=>item.checklist_date===londonToday);
  }finally{
   loadingData=false;$('ccViews')?.removeAttribute('aria-busy');render();
  }
 }
 function setView(view){
  if(!VIEWS.some(v=>v[0]===view))return;
  current=view;
  document.querySelectorAll('.cc-tab').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  render();
  window.scrollTo({top:0,behavior:'smooth'});
 }
 function heading(title,sub){return '<div class="cc-view-heading"><div><h2>'+esc(title)+'</h2><p>'+esc(sub)+'</p></div>'+tag('Live database')+'</div>';}
 function kpi(label,value,note){return '<article class="cc-kpi"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></article>';}
 function renderOverview(){
  const specialists=data.agents.filter(a=>AGENTS.some(agent=>agent.id===a.agent_id));
  const configured=specialists.filter(a=>a.enabled).length;
  const running=specialists.filter(a=>a.status==='running').length;
  const paused=specialists.filter(a=>a.status==='paused'||!a.enabled).length;
  const failed=specialists.filter(a=>a.status==='failed').length;
  const verified=data.opportunities.filter(o=>o.verification_status==='verified').length;
  const high=data.opportunities.filter(o=>o.verification_status==='verified'&&Number(o.suitability_score)>=75).length;
  const pending=data.approvals.filter(a=>a.status==='pending').length;
  const activeLeads=data.leads.filter(x=>!['won','lost','closed'].includes(x.pipeline_stage)).length;
  return heading('Executive Overview','A clear view of VJCT operations, agent health and business activity.')+
   '<div class="cc-overview-intro"><div><span class="cc-section-kicker">MANAGEMENT SNAPSHOT</span><h3>Good to see you.</h3><p>Monitor delivery, review research and move directly to the work that needs attention.</p></div><div class="cc-overview-live"><span class="cc-live-dot"></span>Connected to live data</div></div>'+
   '<div class="cc-kpi-section"><div class="cc-section-heading"><div><h3>Operational performance</h3><p>Latest figures from the VJCT workspace</p></div><span class="cc-section-note">LIVE DATABASE</span></div>'+
   '<div class="cc-kpis">'+
   kpi('Enabled specialists',configured,'Of '+specialists.length+' specialist records')+
   kpi('Running agents',running,'Currently executing')+
   kpi('Paused / disabled',paused,'Not scheduled to run')+
   kpi('Failed agents',failed,'Require attention')+
   kpi('Verified opportunities',verified,'Source-verified records only')+
   kpi('High-priority opportunities',high,'Verified score ≥ 75')+
   kpi('Pending approvals',pending,'Director review required')+
   kpi('Active sales leads',activeLeads,'Open pipeline records')+
   '</div></div>'+
   '<section class="cc-checklist-overview"><div class="cc-checklist-overview-head"><div><span class="cc-section-kicker">FOLLOW-UP MANAGEMENT</span><h3>Action Checklist</h3><p>Track work generated by agent runs and update each item as it progresses.</p></div><button type="button" class="cc-button cc-primary" data-action="nav:tasks">Open checklist →</button></div><div class="cc-checklist-overview-stats"><div><strong>'+checklist.filter(t=>(t.web_status||'Need to Start')==='Need to Start').length+'</strong><span>Need to Start</span></div><div><strong>'+checklist.filter(t=>t.web_status==='Pending').length+'</strong><span>Pending</span></div><div><strong>'+checklist.filter(t=>t.web_status==='Submitted').length+'</strong><span>Submitted</span></div><div><strong>'+checklist.filter(t=>t.web_status==='Draft Mail').length+'</strong><span>Draft Mail</span></div></div>'+(checklist.length?'<div class="cc-checklist-overview-list">'+checklist.slice(0,5).map(t=>'<div class="cc-checklist-overview-row"><span class="cc-task-status-dot '+(t.web_status==='Submitted'?'is-done':'is-progress')+'"></span><span class="cc-task-overview-title">'+esc(t.tender_name)+'</span><span class="cc-task-overview-state">'+esc(t.web_status||'Need to Start')+'</span></div>').join('')+'</div>':'<p class="cc-checklist-overview-empty">No tender checklist items have been created for today yet.</p>')+'</section>'+
   '<div class="cc-section-heading cc-shortcut-heading"><div><h3>Workspace shortcuts</h3><p>Continue directly to the key areas of your Command Centre.</p></div></div>'+
   '<div class="cc-shortcut-grid">'+
   '<button type="button" class="cc-shortcut-card" data-action="nav:agents"><span class="cc-shortcut-icon">01</span><span class="cc-shortcut-copy"><strong>AI agent operations</strong><small>Run specialists, manage availability and monitor execution.</small></span><span class="cc-shortcut-arrow" aria-hidden="true">→</span></button>'+
   '<button type="button" class="cc-shortcut-card" data-action="nav:reports"><span class="cc-shortcut-icon">02</span><span class="cc-shortcut-copy"><strong>Research and reports</strong><small>Review findings, source links and completed research.</small></span><span class="cc-shortcut-arrow" aria-hidden="true">→</span></button>'+
   '</div>';
 }
 function renderAgents(){
  const list=[...data.agents].sort((a,b)=>a.agent_id.localeCompare(b.agent_id));
  return heading('All AI Agents','Run one specialist or start all eight in a single batch. Scheduled runs remain independent.')+'<div class="cc-batch-toolbar">'+runAllButton()+'<span>Runs specialists one by one to reduce provider rate-limit errors.</span></div>'+
   '<article class="cc-panel" style="margin-bottom:13px"><div class="cc-panel-heading"><div><h3>'+COORD.name+'</h3><p>'+COORD.desc+'</p></div>'+tag(data.agents.some(a=>a.agent_id===COORD.id)?'Configured':'Missing')+'</div>'+button('Run Coordinator','run:'+COORD.id)+'</article>'+
   '<div class="cc-agent-list">'+list.map(a=>{
    const last=data.executions.find(e=>e.agent_id===a.agent_id);
    return '<article class="cc-agent-card"><div class="cc-agent-card-top"><span class="cc-agent-icon">'+esc(a.agent_id.split('-').at(-1))+'</span><div class="cc-agent-title"><h3>'+esc(a.name)+'</h3><small>'+esc(a.agent_id)+'</small></div>'+tag(a.status)+'</div><p>'+esc(a.description)+'</p><div class="cc-agent-meta"><span>Last run: '+date(a.last_execution_at)+'</span><span>Schedule: '+(a.enabled?esc(a.schedule_cron||'Not set'):'Disabled')+'</span><span>Latest: '+esc(last?.status||'No runs')+'</span></div><div class="cc-agent-actions">'+button('Run now','run:'+a.agent_id)+button(a.enabled?'Pause':'Enable',a.enabled?'pause:'+a.agent_id:'resume:'+a.agent_id)+'</div></article>';
   }).join('')+'</div>';
 }
 function renderOpportunities(key){
  const idMap={uk:'VJCT-AGENT-001',global:'VJCT-AGENT-002',microsoft:'VJCT-AGENT-003',sap:'VJCT-AGENT-004',ai:'VJCT-AGENT-005'};
  const rows=data.opportunities.filter(o=>key==='ai'?o.agent_id===idMap[key]||o.category==='ai':o.agent_id===idMap[key]);
  return heading(VIEWS.find(v=>v[0]===key)[1],'Verified source-backed opportunities and their review status.')+
   (rows.length?'<div class="cc-report-list">'+rows.map(o=>'<article class="cc-report"><div><strong>'+esc(o.title)+'</strong><small>'+esc(o.buyer_or_customer||'Buyer not recorded')+' · '+esc(o.country||'Country unknown')+' · '+tag(o.verification_status)+'</small><small>Recommendation: '+esc(String(o.recommendation||'needs_review').replaceAll('_',' ').toUpperCase())+' · Deadline: '+date(o.deadline_at)+' · Score: '+esc(o.suitability_score??'Not assessed')+'</small>'+(o.source_external_id?'<small>Notice reference: '+esc(o.source_external_id)+'</small>':'')+(o.source_url&&/^https:\/\//i.test(o.source_url)?'<a href="'+esc(o.source_url)+'" target="_blank" rel="noopener noreferrer">'+esc(o.source_name||'Official source notice')+' — open notice ↗</a>':'<small>No verified direct source URL saved.</small>')+'<p>'+esc(o.description||'No description recorded.')+'</p></div></article>').join('')+'</div>':empty('No records for this specialist yet. Run the agent to research current sources; new findings remain unverified until reviewed.'))+
   '<div class="cc-agent-actions">'+button('Run this agent','run:'+idMap[key])+'</div>';
 }
 function renderSales(){
  return heading('Sales Pipeline','Evidence-backed target accounts with company websites and research source links.')+(data.leads.length?'<div class="cc-report-list">'+data.leads.map(l=>{
   const sources=Array.isArray(l.research_evidence?.sources)?l.research_evidence.sources:[];
   const website=l.website&&/^https:\/\//i.test(l.website)?'<a href="'+esc(l.website)+'" target="_blank" rel="noopener noreferrer">Company website ↗</a>':'';
   const evidence=sources.filter(s=>/^https:\/\//i.test(String(s.url||''))).map(s=>'<a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.title||'Research source')+' ↗</a>').join(' · ');
   return '<article class="cc-report"><div><strong>'+esc(l.organisation_name)+'</strong><small>'+esc(l.service_interest||'Service interest not set')+' · '+esc(l.pipeline_stage)+'</small><small>Qualification: '+esc(l.qualification_score??'Not scored')+' · Follow-up: '+date(l.next_follow_up_at)+'</small>'+(website?'<p>'+website+'</p>':'')+(evidence?'<p>Evidence: '+evidence+'</p>':'<small>No source links saved.</small>')+'</div></article>';
  }).join('')+'</div>':empty('No evidence-backed sales leads have been recorded yet. Run Sales Development to research potential accounts; records without source URLs are rejected.'));
 }
 function renderMarketing(){
  return heading('Sales and Marketing','Campaign plans and content drafts. Publishing is not automated.')+(data.campaigns.length?'<div class="cc-report-list">'+data.campaigns.map(c=>'<article class="cc-report"><div><strong>'+esc(c.name)+'</strong><small>'+esc(c.channel)+' · '+esc(c.status)+'</small><p>'+esc(c.content_draft||c.objective||'No draft content.')+'</p></div></article>').join('')+'</div>':empty('No marketing campaigns are recorded. Run Sales and Marketing to create a research report; drafts require Director approval.'));
 }
 function renderEmail(){
  const zoho=data.integrations.find(item=>item.provider==='zoho_mail');
  const zohoConnected=zoho&&zoho.status==='connected';
  const zohoNeedsReconnect=zoho&&zoho.status==='error';
  const zohoCanSend=Array.isArray(zoho?.scopes)&&zoho.scopes.includes('ZohoMail.messages.CREATE');
  const connectionPanel=zohoConnected
   ?'<div class="cc-batch-toolbar"><button type="button" class="cc-button cc-primary" data-action="zoho-sync">Sync Zoho inbox</button><span>Last sync: '+date(zoho.last_checked_at)+' · '+(zohoCanSend?'Director-approved sending enabled':'Read-only access; reconnect to enable approved sending')+'</span></div>'+(zohoCanSend?'':'<div class="cc-notice cc-notice-warning"><strong>Zoho sending permission is missing.</strong><p>The current connection only has read permissions. Reconnect Zoho Mail to grant ZohoMail.messages.CREATE. Recipient emails will remain unsent until this permission is granted and the Director approves them.</p><button type="button" class="cc-button cc-primary" data-action="zoho-connect">Reconnect Zoho Mail</button></div>')
   :'<div class="cc-notice cc-notice-warning"><strong>'+(zohoNeedsReconnect?'Zoho Mail needs to be reconnected.':'Zoho Mail is not connected to this website.')+'</strong><p>'+(zohoNeedsReconnect?'The previous refresh token was rejected. Reconnect the company mailbox to restore inbox intelligence.':'Connect the company mailbox from this page or Settings & Integrations to enable inbox intelligence.')+'</p><button type="button" class="cc-button cc-primary" data-action="zoho-connect">'+(zohoNeedsReconnect?'Reconnect Zoho Mail':'Connect Zoho Mail')+'</button></div>';
  return heading('Business Email Intelligence','Recent messages synchronised from the separately authorised VJCT Zoho mailbox.')+
   connectionPanel+
   (data.emails.length?'<div class="cc-report-list">'+data.emails.map(e=>'<article class="cc-report"><div><strong>'+esc(e.subject||'(No subject)')+'</strong><small>'+esc(e.sender||'Unknown sender')+' · '+date(e.received_at)+'</small><small>'+esc(e.category||'Uncategorised')+' · '+esc(e.priority)+'</small><p>'+esc(e.summary||'No preview supplied by Zoho.')+'</p></div></article>').join('')+'</div>':empty('No mailbox records have been synchronised yet. After authorising Zoho, sync the inbox to import recent message details.'))+
   '<p class="cc-dialog-foot">Messages are imported for analysis only. The system does not send, forward, delete, archive or mark messages as read. Drafts and external actions remain subject to Director approval.</p>';
 }
 function renderApprovals(){
  return heading('Approval Centre','Director-only review queue. Email requests open the secure review page; they are never sent from this summary.')+(data.approvals.length?'<div class="cc-report-list">'+data.approvals.map(a=>{
   const isEmail=a.action_type==='outgoing_email',mail=a.payload?.email||{};
   const detail=isEmail?'<p><strong>To:</strong> '+esc(mail.to||'Recipient missing')+' · <strong>Subject:</strong> '+esc(mail.subject||a.title)+'</p><p>Open the dedicated page to review the complete message before approving or denying it.</p>':'<p>'+esc(a.description||'No description provided.')+'</p><pre>'+esc(JSON.stringify(a.payload||{},null,2))+'</pre>';
   const action=isEmail?button('Review email & send','approve:'+a.id):button('Approve request','approve:'+a.id);
   return '<article class="cc-report"><div><strong>'+esc(a.title)+'</strong><small>'+esc(a.action_type)+' · '+esc(a.status)+' · '+date(a.created_at)+'</small>'+detail+'</div>'+(a.status==='pending'?'<div class="cc-agent-actions">'+action+button('Reject','reject:'+a.id)+'</div>':'')+'</article>';
  }).join('')+'</div>':empty('There are no approval requests. Agents cannot execute external actions directly.'));
 }
 function renderReports(){
  return heading('Reports and Analytics','Readable research reports with clear sections, source links and provider details.')+
   '<div class="cc-workflow-slot" data-workflow-slot></div>'+
   '<div class="cc-report-guide"><strong>How to read these reports</strong><span>Start with Executive Summary, review Top Findings, then check Risks and Recommended Follow-ups. Source links are provided at the end. Treat research as unverified until reviewed.</span></div>'+
   (data.reports.length?'<div class="cc-report-list cc-readable-reports">'+data.reports.map((r,i)=>{
    const content=r.content||{},markdown=String(content.markdown||JSON.stringify(content,null,2));
    const sources=Array.isArray(content.citations)?content.citations:[];
    return '<article class="cc-readable-report"><div class="cc-readable-report-head"><div><span class="cc-report-type">'+esc(String(r.report_type||'research').replaceAll('_',' '))+'</span><h3>'+esc(r.title||'Research report')+'</h3><p>'+esc(agentName(r.generated_by_agent||''))+' · '+date(r.generated_at)+'</p></div>'+tag('Needs review')+'</div>'+
     '<div class="cc-report-meta">'+(content.provider?'<span>Provider: <strong>'+esc(content.provider)+'</strong></span>':'')+(content.model?'<span>Model: <strong>'+esc(content.model)+'</strong></span>':'')+'</div>'+
     '<details class="cc-report-details" '+(i===0?'open':'')+'><summary>'+(i===0?'Read full report':'Open full report')+'</summary><div class="cc-markdown">'+formatMarkdown(markdown)+'</div>'+
     (sources.length?'<section class="cc-report-sources"><h4>Sources · '+sources.length+'</h4><div class="cc-source-list">'+sources.map(s=>{const u=String(s.url||s.source_url||'');if(!/^https:\/\//i.test(u))return '';const title=s.title||s.name||u;const description=s.description||s.snippet||s.summary||s.what_it_contains||'';const action=s.action_taken||s.how_used||s.used_for||s.relevance||'';return '<article class="cc-source-item"><div><a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(title)+'</a><small>'+esc(u)+'</small></div>'+(description?'<p><strong>Source information:</strong> '+esc(description)+'</p>':'<p><strong>Source information:</strong> No source description was saved with this citation.</p>')+(action?'<p><strong>How the agent used it:</strong> '+esc(action)+'</p>':'<p><strong>How the agent used it:</strong> No source-specific action note was returned. Check the findings in the report above.</p>')+'</article>';}).join('')+'</div></section>':'<section class="cc-report-sources"><h4>Sources</h4><p>No source links were saved with this report. Treat its findings as unverified until the sources are added.</p></section>')+'</details></article>';
   }).join('')+'</div>':empty('No reports have been generated yet. Run one agent or use Run all agents to create a complete research set.'));
 }
 function renderSettings(){
  const scheduleRows=data.jobs.length?data.jobs.map(job=>'<article class="cc-setting"><strong>'+esc(job.job_name)+'</strong><small>'+esc(job.last_status||'System-managed schedule')+'</small><small>Reference record: '+(job.enabled?'Enabled':'Disabled')+' · Timezone: '+esc(job.timezone||'Europe/London')+'</small></article>').join(''):empty('No scheduled-job records were returned by the database.');
  const agentRows=data.agents.filter(a=>AGENTS.some(def=>def.id===a.agent_id)).map(agent=>'<article class="cc-setting" data-agent-card="'+esc(agent.agent_id)+'"><strong>'+esc(agent.name)+'</strong><small>'+esc(agent.agent_id)+'</small><small>Scheduled window: daily, staggered between 08:00 and 08:35 UK time · '+esc(agent.timezone||'Europe/London')+'</small><label style="display:flex;align-items:center;gap:9px;margin-top:12px;color:#354960;font-size:.8rem"><input type="checkbox" data-agent-field="enabled" '+(agent.enabled?'checked':'')+'> Allow scheduled runs</label><div style="margin-top:12px">'+button('Save availability','save-agent:'+agent.agent_id,'cc-button cc-primary')+'</div></article>').join('');
  const zoho=data.integrations.find(item=>item.provider==='zoho_mail');
  const zohoConnected=zoho&&zoho.status==='connected';
  const zohoNeedsReconnect=zoho&&zoho.status==='error';
  const zohoCard='<article class="cc-panel" style="margin-top:13px"><div class="cc-panel-heading"><div><h3>Zoho Mail</h3><p>Secure website OAuth connection. All outgoing email requires Director approval.</p></div>'+tag(zohoConnected?(zohoCanSend?'Connected · send enabled':'Connected · read-only'):zohoNeedsReconnect?'Reconnect required':'Not connected')+'</div>'+(zohoConnected?'<p>Mailbox: '+esc(zoho.configuration?.mailbox||'Authorised Zoho account')+'</p><p>Last checked: '+date(zoho.last_checked_at)+'</p>'+(zohoCanSend?'<p>Approved outgoing email permission is available.</p>':'<div class="cc-notice cc-notice-warning"><strong>Sending permission missing.</strong><p>Reconnect and grant ZohoMail.messages.CREATE to send Director-approved emails.</p><button type="button" class="cc-button cc-primary" data-action="zoho-connect">Reconnect Zoho Mail ↗</button></div>'):'<p>'+(zohoNeedsReconnect?'Zoho rejected the saved refresh token. Reconnect the company mailbox to restore inbox synchronisation and email intelligence.':'Connect the company mailbox to enable inbox synchronisation and email intelligence.')+'</p><button type="button" class="cc-button cc-primary" data-action="zoho-connect">'+(zohoNeedsReconnect?'Reconnect Zoho Mail ↗':'Connect Zoho Mail ↗')+'</button>')+'</article>';
  return heading('Settings and Integrations','Manage whether each specialist may run automatically and inspect connected services.')+
   '<div class="cc-kpis">'+kpi('Integration records',data.integrations.length,'Rows returned from the database')+kpi('Scheduled jobs',data.jobs.length,'System-managed cron schedules')+'</div>'+
   zohoCard+
   '<article class="cc-panel" style="margin-top:13px"><div class="cc-panel-heading"><div><h3>Automated schedules</h3><p>Execution times are controlled by Supabase Cron and follow Europe/London daylight-saving changes. These records are informational; editing them does not change the actual scheduler.</p></div></div><div class="cc-settings-grid">'+scheduleRows+'</div></article>'+
   '<article class="cc-panel" style="margin-top:13px"><div class="cc-panel-heading"><div><h3>AI agent availability</h3><p>Pause or enable scheduled runs. Manual Director runs remain available. Run times are managed centrally and are not editable here.</p></div></div><div class="cc-settings-grid">'+(agentRows||empty('No agent records found.'))+'</div></article>'+
   '<article class="cc-panel" style="margin-top:13px"><h3>Company capability evidence</h3>'+empty('No verified company capability evidence has been entered here. Agents must not claim certifications, partner rights, insurance or delivery history without evidence.')+'</article>';
 }
 function render(){
  const view=VIEWS.find(v=>v[0]===current);let html='';
  if(current==='overview')html=renderOverview();
  else if(current==='agents')html=renderAgents();
  else if(current==='tasks')html=renderTasks();
  else if(['uk','global','microsoft','sap','ai'].includes(current))html=renderOpportunities(current);
  else if(current==='sales')html=renderSales();
  else if(current==='marketing')html=renderMarketing();
  else if(current==='email')html=renderEmail();
  else if(current==='approvals')html=renderApprovals();
  else if(current==='reports')html=renderReports();
  else if(current==='settings')html=renderSettings();
  if(loadErrors.length)html='<div class="cc-notice cc-notice-warning" role="status"><strong>Some Command Centre data could not be loaded.</strong><p>'+esc(loadErrors.join(' · '))+'</p>Other sections remain available; use Refresh after checking access.</div>'+html;
  if(runState.active||runState.results.length)html=renderRunPanel()+html;
  $('ccViews').replaceChildren();
  const section=document.createElement('section');section.className='cc-view'+(loadingData?' is-loading-data':'');section.dataset.view=current;section.innerHTML=html;$('ccViews').appendChild(section);
  window.dispatchEvent(new CustomEvent('cc:view-rendered',{detail:{view:current}}));
 }
 async function invokeAgent(id){
  const {data:r,error}=await client().functions.invoke('vjct-agent-runner',{body:{action:'run',agent_id:id}});
  if(error){
   let message=error.message||String(error);
   try{if(error.context?.clone){const payload=await error.context.clone().json();if(payload?.error)message=payload.error;}}catch{}
   throw new Error(message);
  }
  if(r?.error)throw new Error(r.error);
  if(r?.skipped)throw new Error(r.reason||'Agent was skipped.');
  return r;
 }
 async function runAgent(id){
  if(busy)return;busy=true;runState.active=true;runState.total=1;runState.completed=0;runState.currentId=id;runState.results=[];render();
  try{
   if(id==='VJCT-AGENT-008'&&data.integrations.some(item=>item.provider==='zoho_mail'&&item.status==='connected'))await syncZohoMail();
   await invokeAgent(id);runState.completed=1;runState.results.push({id,ok:true});
   await refresh().catch(()=>{});if(id==='VJCT-AGENT-001'){try{await generateDailyTenderChecklist();}catch(e){alert('Tender research completed, but the daily Excel checklist could not be generated: '+(e.message||String(e)));}}if(current!=='overview')setView('overview');
  }catch(e){
   runState.completed=1;runState.results.push({id,ok:false,message:e?.message||String(e)});
   await refresh().catch(()=>{});
  }finally{
   busy=false;runState.active=false;runState.currentId='';render();
  }
 }
 async function runAllAgents(){
  if(busy)return;
  busy=true;runState.active=true;runState.total=AGENTS.length;runState.completed=0;runState.currentId='';runState.results=[];render();
  for(const agent of AGENTS){
   runState.currentId=agent.id;render();
   try{
    if(agent.id==='VJCT-AGENT-008'&&data.integrations.some(item=>item.provider==='zoho_mail'&&item.status==='connected'))await syncZohoMail();
    await invokeAgent(agent.id);
    runState.results.push({id:agent.id,ok:true});
   }catch(e){
    runState.results.push({id:agent.id,ok:false,message:e?.message||String(e)});
   }
   runState.completed+=1;render();
   await refresh().catch(()=>{});if(agent.id==='VJCT-AGENT-001'&&runState.results[runState.results.length-1].ok){try{await generateDailyTenderChecklist();}catch(e){alert('Tender research completed, but the daily Excel checklist could not be generated: '+(e.message||String(e)));}}
   // Groq's free organisation quota is 8,000 TPM. Leave a full minute between
   // agents so the next run starts in a fresh token window instead of failing 429.
   if(runState.completed<runState.total)await new Promise(resolve=>window.setTimeout(resolve,60000));
  }
  runState.active=false;runState.currentId='';busy=false;
  if(current!=='overview')setView('overview');else render();
 }
 async function agentStatus(id,enabled){
  const status=enabled?'configured':'paused';
  const {error}=await client().from('agents').update({enabled,status}).eq('agent_id',id);
  if(error)throw error;
  await refresh();
 }
 async function saveAgentSettings(id){
  const card=document.querySelector('[data-agent-card="'+CSS.escape(id)+'"]');if(!card)throw new Error('Agent editor not found.');
  const enabled=card.querySelector('[data-agent-field="enabled"]').checked;
  const status=enabled?'configured':'paused';
  const {error}=await client().from('agents').update({enabled,status,updated_at:new Date().toISOString()}).eq('agent_id',id);
  if(error)throw error;await refresh();alert('Agent availability saved. Scheduled times remain system-managed.');
 }
 async function approval(id,decision){
  const request=data.approvals.find(item=>item.id===id);
  if(request?.action_type==='outgoing_email'){
   const action=decision==='approved'?'approve':'deny';
   window.location.assign('email-approval.html?id='+encodeURIComponent(id)+'&action='+action);
   return;
  }
  const {data:authData,error:authError}=await client().auth.getUser();
  if(authError||!authData?.user)throw new Error('Your Director session has expired. Sign in again.');
  const {data:updated,error}=await client().from('approval_requests').update({status:decision,reviewed_by:authData.user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',id).eq('status','pending').select('id');
  if(error)throw error;
  if(!updated?.length)throw new Error('This request was already actioned or is no longer pending.');
  await refresh();
 }
 document.addEventListener('change',async e=>{
  const select=e.target.closest('[data-checklist-status]');if(!select)return;
  const {error}=await client().from('tender_checklist_items').update({web_status:select.value,updated_at:new Date().toISOString()}).eq('id',select.dataset.checklistStatus);
  if(error){alert('Could not save web checklist status: '+error.message);return;}
  await refresh();
 });
 async function syncZohoMail(){
  const {data:result,error}=await client().functions.invoke('zoho-mail-sync',{body:{}});
  if(error){
   let details=null;try{if(error.context?.clone)details=await error.context.clone().json();}catch{}
   await refresh().catch(()=>{});
   throw new Error(details?.error||error.message||'Zoho inbox synchronisation failed.');
  }
  if(result?.error)throw new Error(result.error);
  await refresh();
  return result;
 }
 async function connectZohoMail(){
  const {data:result,error}=await client().functions.invoke('zoho-mail-oauth',{body:{action:'start'}});
  if(error){
   let details=null;
   try{if(error.context?.clone)details=await error.context.clone().json();}catch{}
   if(details?.redirect_uri){
    alert((details.error||'Zoho setup is incomplete.')+'\n\nIn Supabase Edge Function Secrets, add ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET.\nRegister this exact redirect URI in Zoho API Console:\n'+details.redirect_uri);
    return;
   }
   throw new Error(details?.error||error.message||'Zoho connection could not be started.');
  }
  if(result?.error)throw new Error(result.error);
  if(!result?.authorization_url)throw new Error('Zoho did not return an authorisation URL.');
  window.location.assign(result.authorization_url);
 }
 async function generateDailyTenderChecklist(){
  const {data:result,error}=await client().functions.invoke('tender-checklist-export',{body:{}});
  if(error)throw new Error(error.message||'Could not generate the Excel workbook.');
  if(result?.error)throw new Error(result.error);
  await refresh();
  return result;
 }
 async function downloadChecklist(path){
  const {data:result,error}=await client().storage.from('vjct-tender-checklists').createSignedUrl(path,3600);
  if(error)throw error;
  if(!result?.signedUrl)throw new Error('Could not create a secure download link.');
  window.open(result.signedUrl,'_blank','noopener');
 }
 document.addEventListener('click',async e=>{
  const draft=e.target.closest('[data-draft-tender]');
  if(draft){
   const item=checklist.find(t=>t.id===draft.dataset.draftTender);
   if(!item)return;
   (async()=>{
    draft.disabled=true;draft.textContent='Preparing…';
    try{
     let recipient=String(item.tender_email||'').trim();
     if(!recipient){recipient=String(window.prompt('Enter the buyer email address for this tender:')||'').trim();if(!recipient){draft.disabled=false;draft.textContent='Draft';return;}
      if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recipient))throw new Error('Enter a valid buyer email address.');
      const saved=await client().from('tender_checklist_items').update({tender_email:recipient,updated_at:new Date().toISOString()}).eq('id',item.id);
      if(saved.error)throw saved.error;item.tender_email=recipient;
     }
     const tenderNumber=String(item.tender_number||'Not recorded');
     const subject='Tender enquiry – '+(item.tender_number?item.tender_number+' – ':'')+item.tender_name;
     const body='Dear '+(item.buyer_name||'Procurement Team')+',\\n\\nWe are reviewing the tender opportunity "'+item.tender_name+'"'+(item.tender_number?' (Tender number: '+item.tender_number+')':'')+' and would appreciate your guidance on the following point(s):\\n\\n[Add your specific clarification question or message here.]\\n\\nTender notice: '+(item.source_url||'Not recorded')+'\\nTender number: '+tenderNumber+'\\nSubmission deadline: '+(item.deadline_at?date(item.deadline_at):'Not recorded')+'\\n\\nThank you for your time.\\n\\nKind regards,\\nVJ CloudTech';
     const {data:result,error}=await client().functions.invoke('email-approval',{body:{action:'create',email:{to:recipient,subject,body}}});
     if(error){let message=error.message||'Could not create draft';try{if(error.context?.clone){const d=await error.context.clone().json();message=d.error||message;}}catch{}throw new Error(message);}
     if(result?.error)throw new Error(result.error);
     if(result?.notification_sent){alert('Tender email is drafted. An approval notification has been sent to vjcloudtech@vjct.co.uk. Please review and approve it before sending.');}
     else{alert('Tender email draft saved, but the approval notification could not be sent: '+(result?.notification_error||'Reconnect Zoho Mail.'));}
     await refresh();
    }catch(err){alert(err.message||String(err));}
    finally{draft.disabled=false;draft.textContent='Draft';}
   })();
   return;
  }
  const b=e.target.closest('[data-action]');if(!b)return;
  const action=b.dataset.action;
  try{
   if(action==='refresh')await refresh();
   else if(action==='run-all')await runAllAgents();
   else if(action==='clear-run-status'){runState.results=[];render();}
   else if(action==='zoho-connect')await connectZohoMail();
   else if(action.startsWith('save-agent:'))await saveAgentSettings(action.slice(11));
   else if(action==='zoho-sync'){const result=await syncZohoMail();alert('Zoho inbox sync completed. '+result.synced+' message(s) imported.');}
   else if(action==='export-checklist'){b.disabled=true;const result=await generateDailyTenderChecklist();alert('Excel checklist generated for '+result.date+' with '+result.row_count+' tender(s).');}
   else if(action.startsWith('download-checklist:'))await downloadChecklist(action.slice(19));
   else if(action.startsWith('nav:'))setView(action.slice(4));
   else if(action.startsWith('run:'))await runAgent(action.slice(4));
   else if(action.startsWith('pause:'))await agentStatus(action.slice(6),false);
   else if(action.startsWith('resume:'))await agentStatus(action.slice(7),true);
   else if(action.startsWith('approve:')){if(confirm('Open this request for review? Email requests will open the full email review page; nothing is sent from this screen.'))await approval(action.slice(8),'approved');}
   else if(action.startsWith('reject:'))await approval(action.slice(7),'rejected');
  }catch(err){alert(err.message||String(err));}
 });
 function buildNavigation(){
  const tabBar=document.querySelector('.cc-tabs');
  if(tabBar){
   const allowed=new Set(NAV_VIEWS.map(([view])=>view));
   // Remove redundant specialist links that previously appeared beside Agents.
   tabBar.querySelectorAll('.cc-tab[data-view]').forEach(tab=>{
    if(!allowed.has(tab.dataset.view))tab.remove();
   });
   NAV_VIEWS.forEach(([view,label])=>{
    let tab=tabBar.querySelector('[data-view="'+view+'"]');
    if(!tab){
     tab=document.createElement('button');
     tab.type='button';
     tab.className='cc-tab';
     tab.dataset.view=view;
     tabBar.appendChild(tab);
    }
    if(view==='settings'){
     tab.classList.add('cc-tab-settings');
     tab.setAttribute('aria-label','Settings & Integrations');
     tab.title='Settings & Integrations';
     tab.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 8.1a3.9 3.9 0 1 0 0 7.8 3.9 3.9 0 0 0 0-7.8Z"/><path d="m19.4 13.5 1.1.9-1.1 1.9-1.4-.5a7.8 7.8 0 0 1-1.3.8l-.2 1.5h-2.2l-.4-1.5a7.8 7.8 0 0 1-1.5 0l-.7 1.3-2-.9.3-1.5a7.8 7.8 0 0 1-1-1.2l-1.5.1-.6-2.1 1.3-.8a7.8 7.8 0 0 1-.1-1.5l-1.3-.7.8-2 1.5.3a7.8 7.8 0 0 1 1.2-1l-.1-1.5 2.1-.6.8 1.3a7.8 7.8 0 0 1 1.5-.1l.7-1.3 2 .8-.3 1.5a7.8 7.8 0 0 1 1 1.2l1.5-.1.6 2.1-1.3.8a7.8 7.8 0 0 1 .1 1.5Z"/></svg><span class="cc-visually-hidden">Settings & Integrations</span>';
    }else{
     tab.classList.remove('cc-tab-settings');
     tab.removeAttribute('aria-label');
     tab.removeAttribute('title');
     tab.textContent=label;
    }
   });
  }
  document.querySelectorAll('.cc-tab').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
  const signOut=$('ccSignOut');
  if(signOut)signOut.addEventListener('click',async()=>{await window.VJSecureAuth.signOut();window.location.replace('login.html');});
 }
 function showZohoCallbackNotice(){
  const params=new URLSearchParams(window.location.search);
  const status=params.get('zoho');
  if(!status)return;
  const message=params.get('message')||'';
  const notice=document.createElement('div');
  notice.className='cc-notice'+(status==='connected'?'':' cc-notice-warning');
  const title=document.createElement('strong');
  title.textContent=status==='connected'?'Zoho Mail connected':'Zoho Mail connection needs attention';
  const detail=document.createElement('p');
  detail.textContent=message||(status==='connected'?'Mailbox authorisation completed.':'Reconnect Zoho Mail from Settings.');
  notice.append(title,detail);
  $('ccViews').prepend(notice);
  params.delete('zoho');params.delete('message');
  const remaining=params.toString();
  window.history.replaceState(null,'',window.location.pathname+(remaining?'?'+remaining:''));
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
   showZohoCallbackNotice();
   client().auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT')window.location.replace('login.html');});
  }catch(e){deny('We could not load secure Command Centre data: '+(e.message||'Please sign in again.'),true);}
 }
 verify();
})();