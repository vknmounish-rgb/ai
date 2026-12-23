(() => {
  const gate=document.getElementById("vjctaiGate");
  const app=document.getElementById("vjctaiApp");
  const gateMessage=document.getElementById("vjctaiGateMessage");
  const login=document.getElementById("vjctaiLogin");
  const messagesEl=document.getElementById("vjctaiMessages");
  const input=document.getElementById("vjctaiInput");
  const send=document.getElementById("vjctaiSend");
  const providerList=document.getElementById("vjctaiProviders");
  const endpoint=(window.VJ_SUPABASE_URL||"").replace(/\/$/,"")+"/functions/v1/vjct-ai-router";
  let token="";
  let history=[];
  let sending=false;

  const $=id=>document.getElementById(id);
  function bubble(text,role,meta){
    const wrap=document.createElement("div");wrap.className="vjctai-message "+role;
    const span=document.createElement("span");span.className="bubble";span.textContent=String(text||"");
    wrap.appendChild(span);
    if(meta){const note=document.createElement("small");note.textContent=meta;note.style.cssText="display:block;margin-top:6px;color:#7b8da2;font-size:9px";span.appendChild(note);}
    messagesEl.appendChild(wrap);messagesEl.scrollTop=messagesEl.scrollHeight;return span;
  }
  function setGate(message,showLogin){
    gateMessage.textContent=message;login.hidden=!showLogin;gate.hidden=false;app.hidden=true;
  }
  async function api(body){
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","apikey":window.VJ_SUPABASE_ANON_KEY,"Authorization":"Bearer "+token},body:JSON.stringify(body)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok){const error=new Error(result.error||"VJCT AI request failed.");error.status=response.status;error.data=result;throw error;}
    return result;
  }
  function stateLabel(state,configured){
    if(!configured)return "KEY NEEDED";
    return String(state||"READY").replaceAll("_"," ").toUpperCase();
  }
  function renderProviders(data){
    const providers=data.providers||[];
    providerList.replaceChildren();
    providers.forEach(p=>{
      const card=document.createElement("div");card.className="vjctai-provider "+(p.state||"");
      const left=document.createElement("div");
      const title=document.createElement("strong");title.textContent=p.label;left.appendChild(title);
      const detail=document.createElement("small");detail.textContent=p.model+" · "+(p.access==="recurring_free"?"Recurring free":p.access==="limited_free"?"Limited free":"Trial credit")+" · "+(p.limit_note||"Quota varies by account");left.appendChild(detail);
      const state=document.createElement("span");state.className="state";state.textContent=p.consent_required?"CONSENT REQUIRED":stateLabel(p.state,p.configured);
      const meta=document.createElement("div");meta.className="meta";
      const window=p.usage&&p.usage[0];
      meta.textContent=(p.configured?"Connected":(p.consent_required?"Review terms; then set "+(p.consent_env||"consent flag")+"=true":"Add "+(p.env_key||"provider key")) )+(window?" · "+window.requests_used+" requests · "+(Number(window.input_tokens||0)+Number(window.output_tokens||0)).toLocaleString()+" tokens logged":"")+(p.cooldown_until?" · Retry after "+new Date(p.cooldown_until).toLocaleString("en-GB"):"");
      card.append(left,state,meta);providerList.appendChild(card);
    });
    const active=providers.filter(p=>p.configured&&["ready","healthy"].includes(p.state)).length;
    $("vjctaiModelStatus").textContent=active+" provider(s) currently ready · "+providers.filter(p=>p.configured).length+" configured";
  }
  async function refreshStatus(){
    providerList.innerHTML='<div class="vjctai-loading">Refreshing quota and provider status…</div>';
    try{const data=await api({action:"status"});renderProviders(data);}
    catch(error){providerList.textContent=error.message;}
  }
  async function sendMessage(){
    if(sending)return;
    const message=input.value.trim();if(!message)return;
    if(message.length>5000){bubble("Please keep each message under 5,000 characters.","assistant");return;}
    sending=true;send.disabled=true;input.disabled=true;
    bubble(message,"user");input.value="";
    const pending=bubble("Checking the provider pool and preparing your answer…","assistant");
    const messages=[...history,{role:"user",content:message}].slice(-12);
    try{
      const result=await api({action:"chat",messages});
      pending.textContent=result.reply;
      history=[...messages,{role:"assistant",content:result.reply}].slice(-12);
      $("vjctaiUsage").textContent=(result.cached?"Cached":"Via "+(result.provider_label||result.provider))+" · "+(result.usage?((result.usage.input+result.usage.output).toLocaleString()+" tokens"):"usage not reported");
      const meta=(result.cached?"Cached response":("Provider: "+result.provider_label+" · Model: "+result.model))+(result.fallbacks?.length?" · "+result.fallbacks.length+" fallback(s)":"");
      const note=document.createElement("small");note.textContent=meta;note.style.cssText="display:block;margin-top:8px;color:#7b8da2;font-size:9px";pending.appendChild(note);
      if(result.eval&&!result.eval.pass)bubble("Answer quality checks need review: "+result.eval.flags.join(", "),"assistant");
      refreshStatus();
    }catch(error){
      const retry=error.data?.retry_at?" Earliest known retry: "+new Date(error.data.retry_at).toLocaleString("en-GB")+".":"";
      pending.textContent=(error.message||"VJCT AI is temporarily unavailable.")+retry;
      $("vjctaiUsage").textContent=error.status===429?"Provider pool exhausted":"Request failed";
      if(error.data?.fallbacks?.length)bubble("Provider failover log:\n"+error.data.fallbacks.join("\n"),"assistant");
    }finally{
      sending=false;send.disabled=false;input.disabled=false;input.focus();messagesEl.scrollTop=messagesEl.scrollHeight;
    }
  }
  async function boot(){
    if(!window.VJSecureAuth?.requireAdminAal2){setGate("Secure authentication is unavailable. Return to the login page and try again.",true);return;}
    try{
      await window.VJSecureAuth.requireAdminAal2();
      const session=await window.VJSecureAuth.client.auth.getSession();
      token=session?.data?.session?.access_token||"";
      if(!token)throw new Error("Your session has expired. Sign in again.");
      gate.hidden=true;app.hidden=false;
      await refreshStatus();
    }catch(error){setGate(error.message||"Administrator access could not be verified.",true);}
  }
  send.addEventListener("click",sendMessage);
  input.addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();sendMessage();}});
  $("vjctaiRefresh").addEventListener("click",refreshStatus);
  $("vjctaiClear").addEventListener("click",()=>{history=[];messagesEl.replaceChildren();bubble("Conversation cleared. What would you like to work on?","assistant");$("vjctaiUsage").textContent="Ready";});
  document.querySelectorAll("[data-prompt]").forEach(button=>button.addEventListener("click",()=>{input.value=button.dataset.prompt;input.focus();}));
  $("vjctaiSignOut").addEventListener("click",async()=>{try{await window.VJSecureAuth.signOut();}finally{location.href="../login.html";}});
  boot();
})();
