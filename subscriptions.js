export function initLeadSubscriptions({supabase,getContext}){
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let businesses=[],subscriptions=[],requests=[],allLeads=[];
  const isAdmin=()=>getContext()?.profile?.role==="admin";
  const statusPill=s=>'<span class="ls-status">'+esc(s)+'</span>';
  async function load(){
    const [b,s,r,l]=await Promise.all([
      supabase.from("client_businesses").select("*").order("created_at",{ascending:false}),
      supabase.from("lead_subscriptions").select("*").order("created_at",{ascending:false}),
      supabase.from("lead_requests").select("*").order("created_at",{ascending:false}),
      isAdmin()?supabase.from("leads").select("id,business_name,workspace,status,client_business_id,subscription_id,quota_counted").is("subscription_id",null).limit(300):Promise.resolve({data:[]})
    ]);
    const err=[b,s,r].find(x=>x.error);
    if(err)throw err.error;
    businesses=b.data||[];subscriptions=s.data||[];requests=r.data||[];allLeads=l.data||[];
  }
  function render(){
    const root=$("leadSubscriptionView");if(!root)return;
    const admin=isAdmin(),ctx=getContext(),user=ctx?.user;
    const ownBusinesses=businesses.filter(x=>admin||x.owner_user_id===user?.id);
    const ownSubs=subscriptions.filter(x=>admin||x.client_user_id===user?.id);
    const ownRequests=requests.filter(x=>admin||x.client_user_id===user?.id);
    const active=ownSubs.find(x=>x.status==="Active");
    root.innerHTML=`
      <div class="ls-heading"><div><span class="ls-kicker">LEADHUNTER SAAS</span><h2>Lead subscriptions</h2><p>Manage business profiles, lead quotas and targeted lead requests.</p></div><span class="ls-status">${admin?"ADMIN CONTROL":"CLIENT WORKSPACE"}</span></div>
      <div class="ls-stats">
        <article><small>Businesses</small><strong>${ownBusinesses.length}</strong></article>
        <article><small>Active subscriptions</small><strong>${ownSubs.filter(x=>x.status==="Active").length}</strong></article>
        <article><small>Leads remaining</small><strong>${ownSubs.filter(x=>x.status==="Active").reduce((n,x)=>n+Math.max(0,x.lead_limit-x.leads_delivered),0)}</strong></article>
        <article><small>Requests</small><strong>${ownRequests.length}</strong></article>
      </div>
      ${!admin?`
      <section class="ls-card">
        <h3>1. Add your business profile</h3><p>Admin approval is required before your profile can be used for lead discovery.</p>
        <form id="lsBusinessForm" class="ls-form">
          <label>Business name<input name="business_name" required maxlength="160" placeholder="Your company name"></label>
          <label>Website<input name="website" type="url" placeholder="https://example.com"></label>
          <label>Industry<input name="industry" required maxlength="160" placeholder="e.g. Textile manufacturing"></label>
          <label>Products / services<input name="products_services" required maxlength="2000" placeholder="What do you sell or provide?"></label>
          <label>Target countries<input name="target_countries" required placeholder="USA, UK, Canada"></label>
          <label>Buyer types<input name="buyer_types" placeholder="Wholesalers, retailers, importers"></label>
          <label class="ls-wide">Additional requirements<textarea name="notes" rows="3" maxlength="3000" placeholder="Ideal customer, company size, keywords, exclusions..."></textarea></label>
          <button class="primary ls-wide" type="submit">Submit business for approval</button><p id="lsBusinessMsg" class="ls-msg ls-wide" role="status"></p>
        </form>
      </section>
      <section class="ls-card">
        <h3>2. Request a lead package</h3><p>Choose your lead quota. Duration is 30 days. Pricing and payment are confirmed by the LeadHunter team before activation.</p>
        <form id="lsPackageForm" class="ls-form">
          <label>Package<select name="package_name"><option value="Starter 100">Starter · 100 leads</option><option value="Growth 250">Growth · 250 leads</option><option value="Business 500">Business · 500 leads</option><option value="Custom">Custom package · discuss with admin</option></select></label>
          <label>Lead quota<select name="lead_limit"><option value="100">100 leads</option><option value="250">250 leads</option><option value="500">500 leads</option></select></label>
          <label>Payment / transaction reference<input name="payment_reference" maxlength="180" placeholder="Enter after payment (optional)"></label>
          <p class="ls-note ls-wide">No payment is verified automatically. Your subscription remains Pending Payment until the admin confirms the amount and payment.</p>
          <button class="primary ls-wide" type="submit">Submit package request</button><p id="lsPackageMsg" class="ls-msg ls-wide" role="status"></p>
        </form>
      </section>
      <section class="ls-card">
        <h3>3. Request leads for an approved business</h3>
        <form id="lsRequestForm" class="ls-form">
          <label>Business<select name="business_id" required><option value="">Select business</option>${ownBusinesses.filter(x=>x.status==="Active").map(x=>`<option value="${esc(x.id)}">${esc(x.business_name)}</option>`).join("")}</select></label>
          <label>Active subscription<select name="subscription_id"><option value="">Select active subscription</option>${ownSubs.filter(x=>x.status==="Active").map(x=>`<option value="${esc(x.id)}">${esc(x.package_name)} · ${x.lead_limit-x.leads_delivered} remaining</option>`).join("")}</select></label>
          <label>Number of leads<input name="requested_leads" type="number" min="1" max="100000" required value="50"></label>
          <label>Target countries<input name="countries" placeholder="USA, UK"></label>
          <label>Buyer types<input name="buyers" placeholder="Importers, distributors"></label>
          <label>Platforms<input name="platforms" placeholder="Google, LinkedIn, websites"></label>
          <label class="ls-wide">Specific targeting instructions<textarea name="instructions" rows="3" maxlength="3000" placeholder="Buyer intent, product needs, company size, required contact details..."></textarea></label>
          <button class="primary ls-wide" type="submit" ${ownBusinesses.every(x=>x.status!=="Active")?"disabled":""}>Submit lead request</button><p id="lsRequestMsg" class="ls-msg ls-wide" role="status"></p>
        </form>
      </section>`:`
      <section class="ls-card"><h3>Admin overview</h3><p>Verify payments manually, approve business profiles and review client lead requests. Activate a subscription only after confirming payment.</p>
      <div class="ls-admin-grid">
        <div><strong>Pending business reviews</strong><b>${businesses.filter(x=>x.status==="Pending Review").length}</b></div>
        <div><strong>Pending payments</strong><b>${subscriptions.filter(x=>["Pending Payment","Pending Activation"].includes(x.status)).length}</b></div>
        <div><strong>Submitted requests</strong><b>${requests.filter(x=>x.status==="Submitted").length}</b></div>
      </div></section>`}
      <section class="ls-card"><h3>${admin?"Client business profiles":"Your business profiles"}</h3>
        ${ownBusinesses.length?ownBusinesses.map(b=>`<article class="ls-row"><div><strong>${esc(b.business_name)}</strong><small>${esc(b.industry)} · ${esc(b.website||"No website")} · ${esc((b.target_countries||[]).join(", "))}</small></div><div>${statusPill(b.status)} ${admin&&b.status==="Pending Review"?`<button data-business-status="Active" data-id="${esc(b.id)}">Approve</button><button data-business-status="Paused" data-id="${esc(b.id)}">Pause</button>`:""} ${admin&&b.status==="Active"?`<button data-business-status="Paused" data-id="${esc(b.id)}">Pause</button>`:""}</div></article>`).join(""):'<p class="ls-empty">No business profiles yet.</p>'}
      </section>
      <section class="ls-card"><h3>${admin?"All subscriptions":"Your subscriptions"}</h3>
        ${ownSubs.length?ownSubs.map(s=>`<article class="ls-row"><div><strong>${esc(s.package_name)} · ${s.leads_delivered}/${s.lead_limit} leads</strong><small>${esc(s.client_user_id)} · ${esc(s.payment_reference||"No payment reference")} · ${s.expires_at?"Expires "+new Date(s.expires_at).toLocaleDateString():"Not activated"} · ${esc(s.currency)} ${Number(s.amount||0).toLocaleString()}</small></div><div>${statusPill(s.status)} ${admin&&["Pending Payment","Pending Activation"].includes(s.status)?`<button data-sub-activate="${esc(s.id)}">Verify & Activate</button>`:""}</div></article>`).join(""):'<p class="ls-empty">No subscriptions found.</p>'}
      </section>
      ${admin?'<section class="ls-card"><h3>Set subscription price</h3><form id="lsPriceForm" class="ls-form"><label>Pending subscription<select name="subscription_id" required><option value="">Choose subscription</option>'+subscriptions.filter(x=>["Pending Payment","Pending Activation"].includes(x.status)).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.package_name)+' · '+esc(x.client_user_id)+'</option>').join("")+'</select></label><label>Agreed amount<input name="amount" type="number" min="1" step="0.01" required placeholder="Enter agreed price"></label><button class="primary ls-wide" type="submit">Save subscription price</button></form></section>':""}
      <section class="ls-card"><h3>${admin?"All lead requests":"Your lead requests"}</h3>
        ${ownRequests.length?ownRequests.map(q=>{const b=businesses.find(x=>x.id===q.business_id);return `<article class="ls-row"><div><strong>${esc(b?.business_name||"Business")} · ${q.requested_leads} requested</strong><small>${esc(JSON.stringify(q.targeting||{}))}</small></div><div>${statusPill(q.status)} ${admin&&q.status==="Submitted"?`<button data-request-status="Approved" data-id="${esc(q.id)}">Approve</button><button data-request-status="Rejected" data-id="${esc(q.id)}">Reject</button>`:""} ${admin&&q.status==="Approved"?`<button data-run-discovery="${esc(q.id)}">Run targeted discovery</button>`:""}</div></article>`}).join(""):'<p class="ls-empty">No lead requests submitted yet.</p>'}
      </section>
      ${admin?`<section class="ls-card"><h3>Deliver a verified lead</h3><p>Only assign a reviewed, unique lead to an active subscription.</p><form id="lsDeliverForm" class="ls-form">
        <label>Lead<select name="lead_id" required><option value="">Choose an unassigned lead</option>${allLeads.map(l=>`<option value="${esc(l.id)}">${esc(l.business_name)} · ${esc(l.workspace)} · ${esc(l.status)}</option>`).join("")}</select></label>
        <label>Client subscription<select name="subscription_id" required><option value="">Choose active subscription</option>${subscriptions.filter(x=>x.status==="Active").map(x=>`<option value="${esc(x.id)}">${esc(x.package_name)} · ${x.lead_limit-x.leads_delivered} remaining</option>`).join("")}</select></label>
        <label>Client business<select name="business_id" required><option value="">Choose client business</option>${businesses.filter(x=>x.status==="Active").map(x=>`<option value="${esc(x.id)}">${esc(x.business_name)}</option>`).join("")}</select></label>
        <button class="primary ls-wide" type="submit">Deliver lead & count quota</button><p id="lsDeliverMsg" class="ls-msg ls-wide" role="status"></p>
      </form></section>`:""}
    `;
    bindForms();
  }
  function bindForms(){
    $("lsBusinessForm")?.addEventListener("submit",async e=>{
      e.preventDefault();const f=new FormData(e.currentTarget),ctx=getContext();
      const row={owner_user_id:ctx.user.id,business_name:String(f.get("business_name")).trim(),website:String(f.get("website")).trim(),industry:String(f.get("industry")).trim(),products_services:String(f.get("products_services")).trim(),target_countries:String(f.get("target_countries")).split(",").map(x=>x.trim()).filter(Boolean),buyer_types:String(f.get("buyer_types")||"").split(",").map(x=>x.trim()).filter(Boolean),notes:String(f.get("notes")||"").trim()};
      const {error}=await supabase.from("client_businesses").insert(row);
      if(error){$("lsBusinessMsg").textContent=error.message;return;}
      await show(); 
    });
    $("lsPackageForm")?.addEventListener("submit",async e=>{
      e.preventDefault();const f=new FormData(e.currentTarget),limit=Number(f.get("lead_limit"));
      const {error}=await supabase.from("lead_subscriptions").insert({client_user_id:getContext().user.id,package_name:String(f.get("package_name")),lead_limit:limit,duration_days:30,amount:0,currency:"PKR",payment_reference:String(f.get("payment_reference")||"").trim(),status:"Pending Payment"});
      if(error){$("lsPackageMsg").textContent=error.message;return;}
      await show();
    });
    $("lsRequestForm")?.addEventListener("submit",async e=>{
      e.preventDefault();const f=new FormData(e.currentTarget),sid=String(f.get("subscription_id")),sub=subscriptions.find(x=>x.id===sid&&x.client_user_id===getContext().user.id&&x.status==="Active"),count=Number(f.get("requested_leads"));if(!sub){$("lsRequestMsg").textContent="Choose an active subscription first.";return;}if(count<1||count>(sub.lead_limit-sub.leads_delivered)){$("lsRequestMsg").textContent="Requested leads exceed your remaining quota.";return;}
      const {error}=await supabase.from("lead_requests").insert({business_id:String(f.get("business_id")),client_user_id:getContext().user.id,subscription_id:sid,requested_leads:count,targeting:{countries:String(f.get("countries")||""),buyers:String(f.get("buyers")||""),platforms:String(f.get("platforms")||""),instructions:String(f.get("instructions")||"")},status:"Submitted"});
      if(error){$("lsRequestMsg").textContent=error.message;return;}
      await show();
    });
    $("lsDeliverForm")?.addEventListener("submit",async e=>{
      e.preventDefault();const f=new FormData(e.currentTarget);
      const {error}=await supabase.rpc("admin_deliver_lead",{p_lead_id:String(f.get("lead_id")),p_subscription_id:String(f.get("subscription_id")),p_business_id:String(f.get("business_id"))});
      if(error){$("lsDeliverMsg").textContent=error.message;return;}
      await show();
    });

  }
  $("leadSubscriptionView")?.addEventListener("submit",async e=>{
    const form=e.target.closest("#lsPriceForm");if(!form||!isAdmin())return;
    e.preventDefault();const f=new FormData(form),amount=Number(f.get("amount")),id=String(f.get("subscription_id"));
    if(!Number.isFinite(amount)||amount<=0){alert("Enter an amount greater than zero.");return;}
    const {error}=await supabase.from("lead_subscriptions").update({amount}).eq("id",id);
    if(error){alert(error.message);return;}await show();
  });
  $("leadSubscriptionView")?.addEventListener("click",async e=>{
    const b=e.target.closest("button");if(!b||!isAdmin())return;
    if(b.dataset.businessStatus){
      const {error}=await supabase.from("client_businesses").update({status:b.dataset.businessStatus}).eq("id",b.dataset.id);
      if(error){alert(error.message);return;}await show();
    }
    if(b.dataset.subActivate){
      if(!confirm("Confirm you have received and verified this client's payment?"))return;
      const {error}=await supabase.rpc("admin_activate_lead_subscription",{p_subscription_id:b.dataset.subActivate});
      if(error){alert(error.message);return;}await show();
    }
    if(b.dataset.requestStatus){
      const {error}=await supabase.from("lead_requests").update({status:b.dataset.requestStatus}).eq("id",b.dataset.id);
      if(error){alert(error.message);return;}await show();
    }
    if(b.dataset.runDiscovery){
      if(!confirm("Run targeted web discovery for this approved client request?"))return;
      b.disabled=true;b.textContent="Searching…";
      const {data,error}=await supabase.functions.invoke("client-lead-discovery",{body:{request_id:b.dataset.runDiscovery}});
      if(error){alert(error.message||"Discovery function failed.");await show();return;}
      alert("Discovery finished. "+(data?.inserted_count??0)+" new leads saved for admin review. "+(data?.duplicate_count??0)+" duplicates skipped.");
      await show();
    }
  });
  async function show(){
    const root=$("leadSubscriptionView");if(!root)return;
    root.innerHTML='<section class="ls-card">Loading subscription workspace…</section>';
    try{await load();render();}catch(e){root.innerHTML='<section class="ls-card"><h3>Could not load subscriptions</h3><p>'+esc(e.message)+'</p><p>Confirm that the LeadHunter subscription SQL migration was run successfully.</p></section>';}
  }
  return {show};
}
