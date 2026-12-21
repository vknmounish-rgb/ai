(()=> {
 const openLink='<a href="email-approval.html" class="cc-button cc-primary" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none">Draft & manage outgoing emails ↗</a>';
 window.addEventListener('cc:view-rendered',event=>{
  if(!['email','approvals','tasks'].includes(event.detail?.view))return;
  const root=document.querySelector('#ccViews .cc-view');if(!root||root.querySelector('[data-email-approval-launch]'))return;
  const box=document.createElement('section');box.className='cc-panel';box.dataset.emailApprovalLaunch='true';box.style.marginBottom='14px';
  box.innerHTML='<div class="cc-panel-heading"><div><h3>Tender & business email approvals</h3><p>Prepare tender and business emails, then approve, deny or edit them before anything is sent.</p></div></div>'+openLink;
  root.prepend(box);
 });
})();