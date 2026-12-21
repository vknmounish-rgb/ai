(() => {
  'use strict';
  const ADMIN_EMAIL = 'vjcloudtech@vjct.co.uk';
  const AGENTS = [
    { id:'VJCT-AGENT-001', name:'UK Government Tender Intelligence', short:'UK Tenders', detail:'Find a Tender, Contracts Finder, eligibility checks and bid / no-bid research.' },
    { id:'VJCT-AGENT-002', name:'Global Business Opportunities', short:'Global', detail:'International procurement, partner research and delivery opportunities.' },
    { id:'VJCT-AGENT-003', name:'Microsoft Solutions', short:'Microsoft', detail:'Azure, Microsoft 365, Power Platform, Power BI and licensing opportunities.' },
    { id:'VJCT-AGENT-004', name:'SAP Enterprise Solutions', short:'SAP', detail:'SAP SuccessFactors, payroll, BTP, integrations, security and support.' },
    { id:'VJCT-AGENT-005', name:'Enterprise AI Solutions', short:'Enterprise AI', detail:'AI automation, governance, compliance, security and pilot projects.' },
    { id:'VJCT-AGENT-006', name:'Sales Development', short:'Sales', detail:'Target-account research, lead qualification and outreach drafts.' },
    { id:'VJCT-AGENT-007', name:'Sales and Marketing', short:'Marketing', detail:'Market research, competitor analysis and content drafts.' },
    { id:'VJCT-AGENT-008', name:'Email and Business Communications', short:'Email', detail:'Business communications research and draft preparation. Mailbox access remains separately authorised.' }
  ];
  const mount = document.getElementById('ccWorkflowMount');
  if (!mount) return;
  const client = () => window.VJSecureAuth?.client;
  let selected = AGENTS[0].id;
  let agentRows = [];
  let executionRows = [];
  let channel = null;
  let refreshPending = false;
  let refreshing = false;
  let firstLoad = true;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const statusLabel = value => String(value || 'not reported').replaceAll('_',' ');
  const statusClass = value => {
    const v = String(value || '').toLowerCase();
    if (v === 'running' || v === 'processing') return 'is-running';
    if (v === 'completed' || v === 'success' || v === 'configured') return 'is-complete';
    if (v === 'failed' || v === 'error') return 'is-failed';
    if (v === 'paused' || v === 'disabled') return 'is-paused';
    return 'is-idle';
  };
  function latestExecution(id) {
    return executionRows.find(row => row.agent_id === id) || null;
  }
  function positions() {
    return [
      {x:50,y:7}, {x:14,y:27}, {x:38,y:27}, {x:62,y:27}, {x:86,y:27},
      {x:14,y:43}, {x:38,y:43}, {x:62,y:43}, {x:86,y:43}
    ];
  }
  function render() {
    const appVisible = document.getElementById('ccApp') && !document.getElementById('ccApp').hidden;
    const target = document.querySelector('[data-workflow-slot]');
    if (!appVisible || !target) { mount.hidden = true; return; }
    if (mount.parentElement !== target) target.appendChild(mount);
    mount.hidden = false;
    const rows = AGENTS.map(agent => {
      const row = agentRows.find(item => item.agent_id === agent.id) || {};
      const run = latestExecution(agent.id);
      const dbStatus = String(row.status || '').toLowerCase();
      const executionStatus = String(run?.status || '').toLowerCase();
      const liveStatus = ['running','processing'].includes(dbStatus) ? dbStatus : (['running','processing'].includes(executionStatus) ? executionStatus : (['completed','success','failed','error'].includes(executionStatus) ? executionStatus : (row.enabled === false ? 'paused' : (dbStatus || 'not reported'))));
      return { ...agent, status: liveStatus, enabled: row.enabled !== false, lastRun: row.last_execution_at || run?.completed_at || run?.created_at || null, lastResult: run?.status || 'No execution recorded' };
    });
    const active = rows.filter(row => String(row.status).toLowerCase() === 'running').length;
    const done = rows.filter(row => ['completed','success'].includes(String(row.status).toLowerCase())).length;
    const failed = rows.filter(row => ['failed','error'].includes(String(row.status).toLowerCase())).length;
    const coordinatorRun = latestExecution('VJCT-ORCHESTRATOR-001');
    const coordinatorStatus = coordinatorRun?.status || 'not reported';
    const recentRuns = executionRows.length;
    const foundTotal = executionRows.reduce((sum,row)=>sum+(Number(row.items_found)||0),0);
    const verifiedTotal = executionRows.reduce((sum,row)=>sum+(Number(row.items_verified)||0),0);
    const errorTotal = executionRows.reduce((sum,row)=>sum+(Number(row.error_count)||0),0);
    const completedRuns = executionRows.filter(row=>['completed','success'].includes(String(row.status||'').toLowerCase())).length;
    const groups = [
      {title:'Research & opportunity intelligence',subtitle:'Procurement, markets and sales pipeline',ids:['VJCT-AGENT-001','VJCT-AGENT-002','VJCT-AGENT-006']},
      {title:'Enterprise technology solutions',subtitle:'Microsoft, SAP and enterprise AI',ids:['VJCT-AGENT-003','VJCT-AGENT-004','VJCT-AGENT-005']},
      {title:'Growth & business communications',subtitle:'Marketing and approved communications',ids:['VJCT-AGENT-007','VJCT-AGENT-008']}
    ];
    const points = positions();
    const selectedAgent = rows.find(row => row.id === selected) || rows[0];
    const coord = {x:50,y:7};
    const links = points.slice(1).map((p,i) => {
      const agent = rows[i];
      const running = String(agent.status).toLowerCase() === 'running';
      const y1 = 15, mid = Math.round((y1 + p.y) / 2);
      return '<path class="cc-flow-link '+(running?'is-active':'')+'" d="M 50 '+y1+' C 50 '+mid+', '+p.x+' '+mid+', '+p.x+' '+p.y+'"></path>';
    }).join('');
    const nodes = rows.map((agent,i) => {
      const p = points[i+1];
      const run = latestExecution(agent.id);
      return '<button type="button" class="cc-flow-node '+statusClass(agent.status)+(selected===agent.id?' is-selected':'')+'" data-flow-agent="'+agent.id+'" style="--node-x:'+p.x+'%;--node-y:'+p.y+'%" aria-pressed="'+(selected===agent.id)+'">'+
        '<span class="cc-flow-node-icon">'+String(i+1).padStart(2,'0')+'</span>'+
        '<span class="cc-flow-node-copy"><strong>'+esc(agent.short)+'</strong><small>'+esc(statusLabel(agent.status))+'</small></span>'+
        '<span class="cc-flow-node-light" aria-hidden="true"></span></button>';
    }).join('');
    mount.innerHTML =
      '<section class="cc-workflow-panel" aria-labelledby="ccWorkflowTitle">'+
        '<div class="cc-workflow-heading"><div><span class="cc-workflow-eyebrow">LIVE SYSTEM MAP</span><h2 id="ccWorkflowTitle">VJCT AI orchestration</h2><p>Coordinator connections and specialist status from the live database.</p></div><div class="cc-workflow-actions"><button type="button" class="cc-button cc-primary" data-action="run-all">Run all 8 agents</button><button type="button" class="cc-workflow-refresh" data-flow-refresh '+(refreshing?'disabled aria-busy="true"':'')+'><span class="cc-mini-spinner" '+(refreshing?'':'hidden')+'></span>'+(refreshing?'Updating…':'Refresh status')+'</button></div></div>'+
        '<div class="cc-workflow-stats"><span><i class="cc-stat-dot is-running"></i><strong>'+active+'</strong> Running</span><span><i class="cc-stat-dot is-complete"></i><strong>'+done+'</strong> Completed</span><span><i class="cc-stat-dot is-failed"></i><strong>'+failed+'</strong> Failed</span><span><i class="cc-stat-dot is-idle"></i><strong>'+rows.length+'</strong> Specialists</span><span class="cc-workflow-live-note">Auto-refresh · 20 seconds</span></div>'+
        '<div class="cc-flow-stage"><div class="cc-flow-grid" aria-hidden="true"></div><svg class="cc-flow-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+links+'</svg>'+
          '<div class="cc-flow-online"><strong>'+rows.filter(row=>row.enabled).length+' SPECIALIST AGENTS ENABLED</strong><span>VJCT AI TEAM · LIVE DATABASE STATUS</span></div>'+
          '<div class="cc-flow-coordinator '+statusClass(coordinatorStatus)+'"><span class="cc-flow-coordinator-mark">VJ</span><span><strong>VJCT AI Coordinator</strong><small>Orchestration layer · '+esc(statusLabel(coordinatorStatus))+'</small></span><span class="cc-flow-core-pulse"></span></div>'+nodes+
          '<div class="cc-flow-toolband"><span>SHARED RESEARCH & BUSINESS CONTEXT</span><div><b>Opportunity data</b><b>Agent execution history</b><b>Verified findings</b><b>Approval boundaries</b></div></div>'+
          '<div class="cc-flow-workspace"><span class="cc-flow-workspace-mark">VJ</span><span><strong>VJCT AI WORKSPACE</strong><small>Shared orchestration · research · reporting · review</small></span><span class="cc-flow-workspace-live">ACTIVE WORKSPACE</span></div>'+
          '<div class="cc-flow-departments">'+groups.map(group=>'<section class="cc-flow-department"><header><strong>'+esc(group.title)+'</strong><small>'+esc(group.subtitle)+'</small></header><div>'+group.ids.map(id=>{const agent=rows.find(row=>row.id===id);return agent?'<button type="button" class="cc-flow-dept-agent '+statusClass(agent.status)+(selected===agent.id?' is-selected':'')+'" data-flow-agent="'+agent.id+'"><span>'+esc(agent.short)+'</span><i class="cc-stat-dot '+statusClass(agent.status)+'"></i></button>':'';}).join('')+'</div></section>').join('')+'</div>'+
        '</div>'+
        '<div class="cc-flow-numerics"><article><small>EXECUTIONS IN LATEST 100</small><strong>'+recentRuns+'</strong><span>'+completedRuns+' completed</span></article><article><small>ITEMS FOUND</small><strong>'+foundTotal.toLocaleString('en-GB')+'</strong><span>Across retrieved executions</span></article><article><small>ITEMS VERIFIED</small><strong>'+verifiedTotal.toLocaleString('en-GB')+'</strong><span>Recorded verification count</span></article><article><small>REPORTED ERRORS</small><strong>'+errorTotal.toLocaleString('en-GB')+'</strong><span>Across retrieved executions</span></article></div>'+
        '<div class="cc-flow-detail"><div><span class="cc-flow-detail-kicker">SELECTED SPECIALIST</span><h3>'+esc(selectedAgent.name)+'</h3><p>'+esc(selectedAgent.detail)+'</p><div class="cc-flow-detail-meta"><span class="cc-status-pill '+statusClass(selectedAgent.status)+'">'+esc(statusLabel(selectedAgent.status))+'</span><span>Last execution: '+esc(selectedAgent.lastRun ? new Date(selectedAgent.lastRun).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}) : 'Not recorded')+'</span><span>Latest result: '+esc(selectedAgent.lastResult)+'</span></div></div><button type="button" class="cc-button cc-primary cc-flow-run" data-action="run:'+selectedAgent.id+'" '+(selectedAgent.enabled?'':'disabled')+'>Run specialist</button></div>'+
        '<p class="cc-flow-footnote">Connections show the Coordinator&#39;s routing structure. Node states use the latest saved execution plus agent configuration. Animated activity is shown only for live running states; no simulated task traffic is displayed.</p>'+
      '</section>';
  }
  async function refresh() {
    const db = client();
    if (!db) return;
    refreshing = true;
    if (!firstLoad) render();
    try {
      const [{data: agents, error: agentError},{data: executions, error: executionError}] = await Promise.all([
        db.from('agents').select('agent_id,status,enabled,last_execution_at'),
        db.from('agent_executions').select('agent_id,status,trigger_type,started_at,completed_at,created_at,items_found,items_verified,error_count,summary').order('created_at',{ascending:false}).limit(100)
      ]);
      if (agentError) throw agentError;
      if (executionError) throw executionError;
      agentRows = agents || [];
      executionRows = executions || [];
    } finally {
      refreshing = false;
      firstLoad = false;
      render();
    }
  }
  mount.addEventListener('click', event => {
    const node = event.target.closest('[data-flow-agent]');
    if (node) { selected = node.dataset.flowAgent; render(); return; }
    if (event.target.closest('[data-flow-refresh]')) refresh().catch(error => {
      const note = mount.querySelector('.cc-workflow-heading p');
      if (note) note.textContent = 'Could not refresh live status: ' + (error.message || 'Unknown error');
    });
  });
  const observer = new MutationObserver(() => {
    if (refreshPending) return;
    refreshPending = true;
    requestAnimationFrame(() => { refreshPending = false; if (!document.getElementById('ccApp')?.hidden) render(); });
  });
  observer.observe(document.getElementById('ccApp'), { attributes:true, attributeFilter:['hidden'] });
  window.addEventListener('cc:view-rendered', () => render());
  async function start() {
    const auth = window.VJSecureAuth;
    if (!auth?.client) return;
    const {data:{user}} = await auth.client.auth.getUser();
    if (!user || String(user.email || '').toLowerCase() !== ADMIN_EMAIL) return;
    try { await refresh(); } catch (error) {
      mount.hidden = false;
      mount.innerHTML = '<section class="cc-workflow-panel"><h2>VJCT AI orchestration</h2><p class="cc-flow-error">Live workflow status is unavailable: '+esc(error.message || 'Database connection failed')+'</p></section>';
    }
    channel = auth.client.channel('vjct-command-centre-workflow')
      .on('postgres_changes',{event:'*',schema:'public',table:'agents'},()=>refresh().catch(()=>{}))
      .on('postgres_changes',{event:'*',schema:'public',table:'agent_executions'},()=>refresh().catch(()=>{}))
      .subscribe();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',start,{once:true}); else start();
  const pollHandle = window.setInterval(() => {
    if (!document.hidden && !document.getElementById('ccApp')?.hidden) refresh().catch(() => {});
  }, 20000);
  window.addEventListener('beforeunload',()=>{ window.clearInterval(pollHandle); if(channel) client()?.removeChannel(channel); });
})();