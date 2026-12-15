const esc=(value)=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeLink=(value)=>{try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)?u.href:"";}catch{return "";}};
const money=(amount,currency)=>new Intl.NumberFormat(undefined,{style:"currency",currency:currency||"PKR",maximumFractionDigits:0}).format(Number(amount)||0);
const dateText=(value)=>value?new Date(value+"T00:00:00").toLocaleDateString():"Not set";
const statusClass=(s)=>String(s||"").toLowerCase().replace(/[^a-z]+/g,"-");
export function initCorporateProjects({supabase,getContext}){
  const root=document.getElementById("corporateProjectsView");
  if(!root)return;
  let projects=[],deliverables=[],reports=[],clients=[];
  const adminForm=()=>document.getElementById("corporateProjectForm");
  const setMessage=(text,error=false)=>{const el=document.getElementById("corporateMessage");if(el){el.textContent=text;el.classList.toggle("is-error",error);}};
  const isAdmin=()=>getContext()?.profile?.role==="admin";
  async function loadClients(){
    if(!isAdmin())return;
    const {data,error}=await supabase.from("profiles").select("id,email,role,active").eq("active",true).order("email");
    if(error){setMessage("Client accounts could not be loaded: "+error.message,true);return;}
    clients=(data||[]).filter(x=>x.role!=="admin");
    const select=document.getElementById("corporateClientUser");
    if(select)select.innerHTML='<option value="">Select an active client</option>'+clients.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.email)+'</option>').join("");
  }
  async function load(){
    const context=getContext();
    if(!context?.user)return;
    setMessage("Loading projects…");
    const {data:projectRows,error}=await supabase.from("client_projects").select("*").order("created_at",{ascending:false});
    if(error){setMessage("Projects could not be loaded: "+error.message+" — confirm the Corporate Services SQL migration was run.",true);return;}
    projects=projectRows||[];
    const ids=projects.map(x=>x.id);
    deliverables=[];reports=[];
    if(ids.length){
      const [d,r]=await Promise.all([
        supabase.from("project_deliverables").select("*").in("project_id",ids).order("created_at",{ascending:false}),
        supabase.from("project_report_notes").select("*").in("project_id",ids).order("report_period_end",{ascending:false})
      ]);
      if(d.error){setMessage("Deliverables could not be loaded: "+d.error.message,true);return;}
      if(r.error){setMessage("Reports could not be loaded: "+r.error.message,true);return;}
      deliverables=d.data||[];reports=r.data||[];
    }
    const {data:a,error:approvalError}=await supabase.from("project_approvals").select("*").order("created_at",{ascending:false}).limit(300);
    if(approvalError){setMessage("Approval history could not be loaded: "+approvalError.message,true);return;}
    render(a||[]);
    setMessage(projects.length?"Projects synced.":"No projects have been assigned yet.");
  }
  function render(approvals=[]){
    const admin=isAdmin();
    const form=adminForm();if(form)form.hidden=!admin;
    const list=document.getElementById("corporateProjectList");
    if(!list)return;
    if(!projects.length){list.innerHTML='<div class="corp-empty"><strong>No projects yet</strong><p>'+(admin?"Create a project and assign it to an active client account.":"Your projects will appear here once the LeadHunter team assigns them.")+'</p></div>';return;}
    list.innerHTML=projects.map(p=>{
      const items=deliverables.filter(d=>d.project_id===p.id);
      const done=items.filter(d=>["Approved","Published / Delivered"].includes(d.status)).length;
      const review=items.filter(d=>d.status==="In Review").length;
      const pct=items.length?Math.round(done/items.length*100):0;
      const reportRows=reports.filter(r=>r.project_id===p.id);
      const projectApprovals=approvals.filter(a=>items.some(d=>d.id===a.deliverable_id));
      return '<article class="corp-project-card" data-project="'+esc(p.id)+'">'+
        '<div class="corp-project-head"><div><span class="corp-eyebrow">'+esc(p.business_name)+'</span><h3>'+esc(p.project_name)+'</h3><p>'+esc((p.service_scope||[]).join(" · ")||"Services to be confirmed")+'</p></div><span class="corp-status '+statusClass(p.project_status)+'">'+esc(p.project_status)+'</span></div>'+
        '<div class="corp-project-stats"><div><strong>'+items.length+'</strong><small>Deliverables</small></div><div><strong>'+done+'</strong><small>Approved / delivered</small></div><div><strong>'+review+'</strong><small>Awaiting review</small></div><div><strong>'+pct+'%</strong><small>Completion</small></div></div>'+
        '<div class="corp-progress"><span style="width:'+pct+'%"></span></div>'+
        '<div class="corp-project-meta"><span>Billing: '+esc(p.billing_model)+'</span><span>Due: '+dateText(p.due_on)+'</span><span>Payment: '+esc(p.payment_status)+'</span><strong>'+money(p.agreed_amount,p.currency)+'</strong></div>'+
        (p.internal_notes&&admin?'<p class="corp-internal-note">Internal: '+esc(p.internal_notes)+'</p>':"")+
        '<div class="corp-deliverables"><div class="corp-subhead"><h4>Content & deliverables</h4>'+(admin?'<button type="button" data-add-deliverable="'+esc(p.id)+'">+ Add deliverable</button>':"")+'</div>'+
        (items.length?items.map(d=>renderDeliverable(d,admin,approvals)).join(""):'<p class="corp-muted">No deliverables added yet.</p>')+'</div>'+
        (reportRows.length?'<div class="corp-reports"><h4>Performance reports</h4>'+reportRows.map(r=>'<article><strong>'+dateText(r.report_period_start)+' – '+dateText(r.report_period_end)+'</strong><p>'+esc(r.summary)+'</p></article>').join("")+'</div>':'')+
        (admin?'<div class="corp-admin-tools"><button type="button" data-add-report="'+esc(p.id)+'">Add report note</button></div>':"")+
        (projectApprovals.length?'<details class="corp-history"><summary>Approval history ('+projectApprovals.length+')</summary>'+projectApprovals.map(a=>'<p><strong>'+esc(a.decision)+'</strong> · '+esc(a.feedback||"No comment")+' <small>'+new Date(a.created_at).toLocaleString()+'</small></p>').join("")+'</details>':"")+
        '</article>';
    }).join("");
  }
  function renderDeliverable(d,admin,approvals){
    const preview=safeLink(d.preview_url),final=safeLink(d.final_url),published=safeLink(d.published_url);
    const latest=approvals.find(a=>a.deliverable_id===d.id);
    return '<article class="corp-deliverable" data-deliverable="'+esc(d.id)+'"><div class="corp-deliverable-head"><div><strong>'+esc(d.title)+'</strong><small>'+esc(d.deliverable_type)+' · '+esc(d.platform)+' · Due '+dateText(d.due_on)+'</small></div><span class="corp-status '+statusClass(d.status)+'">'+esc(d.status)+'</span></div>'+
      (d.caption_or_copy?'<p class="corp-copy">'+esc(d.caption_or_copy)+'</p>':"")+
      '<div class="corp-links">'+(preview?'<a href="'+esc(preview)+'" target="_blank" rel="noopener noreferrer">Open preview ↗</a>':"")+(final?'<a href="'+esc(final)+'" target="_blank" rel="noopener noreferrer">Final file ↗</a>':"")+(published?'<a href="'+esc(published)+'" target="_blank" rel="noopener noreferrer">Published post ↗</a>':"")+'</div>'+
      '<div class="corp-metrics"><span>Views <b>'+(d.views??"—")+'</b></span><span>Reach <b>'+(d.reach??"—")+'</b></span><span>Engagements <b>'+(d.engagements??"—")+'</b></span><span>Clicks <b>'+(d.clicks??"—")+'</b></span></div>'+
      '<small class="corp-source">Metrics: '+esc(d.metrics_source||"Not reported")+'</small>'+
      (latest&&!admin?'<p class="corp-feedback">Latest response: '+esc(latest.decision)+' — '+esc(latest.feedback||"No feedback")+'</p>':"")+
      (!admin&&d.status==="In Review"&&(!latest||latest.decision==="Revision Requested")?'<form class="corp-approval-form" data-approval-form="'+esc(d.id)+'"><label>Feedback (required for revision)<textarea name="feedback" maxlength="3000" rows="2" placeholder="Add a note for the team…"></textarea></label><div><button type="submit" data-decision="Approved">Approve</button><button type="submit" class="corp-revision" data-decision="Revision Requested">Request revision</button></div></form>':"")+
      (admin?'<div class="corp-admin-tools"><button type="button" data-edit-deliverable="'+esc(d.id)+'">Update status / links / metrics</button></div>':"")+
      '</article>';
  }
  adminForm()?.addEventListener("submit",async e=>{
    e.preventDefault();if(!isAdmin())return;
    const f=e.currentTarget,fd=new FormData(f);
    const client=clients.find(x=>x.id===fd.get("client_user_id"));
    if(!client){setMessage("Select a client account first.",true);return;}
    const scope=String(fd.get("service_scope")||"").split(",").map(x=>x.trim()).filter(Boolean);
    const payload={client_user_id:client.id,business_name:String(fd.get("business_name")||"").trim(),project_name:String(fd.get("project_name")||"").trim(),service_scope:scope,billing_model:fd.get("billing_model"),deliverable_target:Number(fd.get("deliverable_target")||0),starts_on:fd.get("starts_on")||null,due_on:fd.get("due_on")||null,project_status:fd.get("project_status"),agreed_amount:Number(fd.get("agreed_amount")||0),currency:fd.get("currency"),advance_amount:Number(fd.get("advance_amount")||0),payment_status:fd.get("payment_status"),internal_notes:String(fd.get("internal_notes")||"").trim()};
    const {error}=await supabase.from("client_projects").insert(payload);
    if(error){setMessage("Could not create project: "+error.message,true);return;}
    f.reset();setMessage("Project created and assigned to "+client.email+".");await load();
  });
  root.addEventListener("click",async e=>{
    const add=e.target.closest("[data-add-deliverable]");
    if(add&&isAdmin()){
      const project=projects.find(x=>x.id===add.dataset.addDeliverable);if(!project)return;
      const title=prompt("Deliverable title (e.g. Instagram Reel 01):");if(!title?.trim())return;
      const type=prompt("Type: Video, Reel, Short, Graphic, Poster, Brand Asset, Campaign or Other","Reel")||"Reel";
      const platform=prompt("Platform: Instagram, Facebook, YouTube, TikTok, LinkedIn or Other","Instagram")||"Instagram";
      const allowedTypes=["Video","Reel","Short","Graphic","Poster","Brand Asset","Campaign","Other"];
      const allowedPlatforms=["Instagram","Facebook","YouTube","TikTok","LinkedIn","Other"];
      if(!allowedTypes.includes(type)||!allowedPlatforms.includes(platform)){setMessage("Choose a valid deliverable type and platform.",true);return;}
      const due=prompt("Due date (YYYY-MM-DD), optional:","");
      const {error}=await supabase.from("project_deliverables").insert({project_id:project.id,title:title.trim(),deliverable_type:type,platform,due_on:/^\\d{4}-\\d{2}-\\d{2}$/.test(due||"")?due||null:null});
      if(error){setMessage("Could not add deliverable: "+error.message,true);return;}await load();return;
    }
    const edit=e.target.closest("[data-edit-deliverable]");
    if(edit&&isAdmin()){
      const d=deliverables.find(x=>x.id===edit.dataset.editDeliverable);if(!d)return;
      const status=prompt("Status: Pending, In Production, In Review, Revision Requested, Approved, Published / Delivered",d.status);if(status===null)return;
      if(!["Pending","In Production","In Review","Revision Requested","Approved","Published / Delivered"].includes(status)){setMessage("Invalid deliverable status.",true);return;}
      const preview=prompt("Preview URL (https://...) — leave blank to clear:",d.preview_url||"");if(preview===null)return;
      const final=prompt("Final file URL (https://...) — leave blank to clear:",d.final_url||"");if(final===null)return;
      const views=prompt("Views (blank = not reported):",d.views??"");if(views===null)return;
      const reach=prompt("Reach (blank = not reported):",d.reach??"");if(reach===null)return;
      const engagements=prompt("Engagements (blank = not reported):",d.engagements??"");if(engagements===null)return;
      const clicks=prompt("Clicks (blank = not reported):",d.clicks??"");if(clicks===null)return;
      const source=prompt("Metrics source: Not reported, Platform analytics, Client supplied, Manually verified",d.metrics_source||"Not reported");if(source===null)return;
      const numbers=[views,reach,engagements,clicks].filter(x=>x!=="");
      if(numbers.some(x=>!/^\\d+$/.test(x))||!["Not reported","Platform analytics","Client supplied","Manually verified"].includes(source)){setMessage("Enter non-negative whole-number metrics and a valid source.",true);return;}
      const {error}=await supabase.from("project_deliverables").update({status,preview_url:safeLink(preview),final_url:safeLink(final),views:views===""?null:Number(views),reach:reach===""?null:Number(reach),engagements:engagements===""?null:Number(engagements),clicks:clicks===""?null:Number(clicks),metrics_source:source,metrics_updated_at:source==="Not reported"?null:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",d.id);
      if(error){setMessage("Could not update deliverable: "+error.message,true);return;}await load();return;
    }
    const report=e.target.closest("[data-add-report]");
    if(report&&isAdmin()){
      const projectId=report.dataset.addReport;
      const start=prompt("Report period start (YYYY-MM-DD):");if(!start)return;
      const end=prompt("Report period end (YYYY-MM-DD):");if(!end)return;
      const summary=prompt("Report summary — include verified performance, work completed and next steps:");if(summary===null)return;
      const {error}=await supabase.from("project_report_notes").insert({project_id:projectId,report_period_start:start,report_period_end:end,summary,created_by:getContext().user.id});
      if(error){setMessage("Could not save report: "+error.message,true);return;}await load();return;
    }
  });
  root.addEventListener("submit",async e=>{
    const form=e.target.closest("[data-approval-form]");if(!form)return;
    e.preventDefault();if(isAdmin())return;
    const decision=e.submitter?.dataset.decision;if(!["Approved","Revision Requested"].includes(decision))return;
    const feedback=String(new FormData(form).get("feedback")||"").trim();
    if(decision==="Revision Requested"&&!feedback){setMessage("Please explain what needs to be revised.",true);return;}
    const button=e.submitter;button.disabled=true;
    const {error}=await supabase.from("project_approvals").insert({deliverable_id:form.dataset.approvalForm,client_user_id:getContext().user.id,decision,feedback});
    if(error){button.disabled=false;setMessage("Your response could not be saved: "+error.message,true);return;}
    setMessage("Your "+decision.toLowerCase()+" response has been submitted.");await load();
  });
  return {show:async()=>{if(isAdmin())await loadClients();await load();}};
}
