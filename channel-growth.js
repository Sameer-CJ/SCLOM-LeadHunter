const DEFAULT_PROFILE = {
  channel_url: "https://youtube.com/@naqvig72-sc",
  channel_handle: "@naqvig72-sc",
  niche: "Horror Stories",
  target_markets: ["Pakistan", "India", "Worldwide"],
  target_languages: ["Urdu", "Hindi", "English"],
  goals: ["Subscribers", "Views", "Watch Hours"],
  current_subscribers: 0,
  current_views: 0,
  current_watch_hours: 0
};
const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeLink = value => { try { const u = new URL(value); return ["https:","http:"].includes(u.protocol) ? u.href : ""; } catch { return ""; } };

export function initChannelGrowth({supabase,getContext}) {
  let profile = {...DEFAULT_PROFILE};
  let items = [];
  let busy = false;
  const notice = (text,error=false) => { const el=$("growthMessage"); if(el){el.textContent=text;el.classList.toggle("error",error);} };
  const userId = () => getContext()?.user?.id || null;

  async function load() {
    const uid=userId();
    if(!uid) return;
    notice("Loading your private channel workspace…");
    const [p,l]=await Promise.all([
      supabase.from("channel_growth_profiles").select("*").eq("user_id",uid).maybeSingle(),
      supabase.from("channel_growth_leads").select("*").eq("user_id",uid).order("created_at",{ascending:false})
    ]);
    if(p.error || l.error) {
      notice("Database setup required. Apply supabase/migrations/20261217_my_channel_growth.sql in Supabase SQL Editor, then reload this page.",true);
      return;
    }
    profile={...DEFAULT_PROFILE,...(p.data||{})};
    items=l.data||[];
    fillProfile();
    render();
    notice("Your channel workspace is ready. Lead records are private to your account.");
  }

  function fillProfile() {
    $("growthChannelUrl").value=profile.channel_url||DEFAULT_PROFILE.channel_url;
    $("growthHandle").value=profile.channel_handle||DEFAULT_PROFILE.channel_handle;
    $("growthNiche").value=profile.niche||"Horror Stories";
    $("growthMarkets").value=(profile.target_markets||DEFAULT_PROFILE.target_markets).join(", ");
    $("growthLanguages").value=(profile.target_languages||DEFAULT_PROFILE.target_languages).join(", ");
    $("growthSubscribers").value=profile.current_subscribers||0;
    $("growthViews").value=profile.current_views||0;
    $("growthHours").value=profile.current_watch_hours||0;
  }

  async function saveProfile(event) {
    event.preventDefault();
    const uid=userId(); if(!uid || busy) return;
    const channelUrl=safeLink($("growthChannelUrl").value.trim());
    if(!channelUrl){notice("Enter a valid YouTube channel URL.",true);return;}
    const next={
      user_id:uid,
      channel_url:channelUrl,
      channel_handle:$("growthHandle").value.trim().slice(0,80),
      niche:$("growthNiche").value.trim().slice(0,100)||"Horror Stories",
      target_markets:$("growthMarkets").value.split(",").map(x=>x.trim()).filter(Boolean).slice(0,12),
      target_languages:$("growthLanguages").value.split(",").map(x=>x.trim()).filter(Boolean).slice(0,8),
      goals:["Subscribers","Views","Watch Hours"],
      current_subscribers:Math.max(0,Number($("growthSubscribers").value)||0),
      current_views:Math.max(0,Number($("growthViews").value)||0),
      current_watch_hours:Math.max(0,Number($("growthHours").value)||0),
      updated_at:new Date().toISOString()
    };
    busy=true; notice("Saving channel profile…");
    const {error}=await supabase.from("channel_growth_profiles").upsert(next,{onConflict:"user_id"});
    busy=false;
    if(error){notice("Could not save profile: "+error.message,true);return;}
    profile={...DEFAULT_PROFILE,...next}; render(); notice("Channel profile and baseline analytics saved.");
  }

  async function addLead(event) {
    event.preventDefault();
    const uid=userId(); if(!uid || busy) return;
    const name=$("growthLeadName").value.trim();
    if(!name){notice("Enter a creator, page, community or sponsor name.",true);return;}
    const profileUrl=safeLink($("growthLeadUrl").value.trim());
    const contactUrl=safeLink($("growthLeadContact").value.trim());
    const row={
      user_id:uid,
      category:$("growthLeadCategory").value,
      name:name.slice(0,180),
      platform:$("growthLeadPlatform").value,
      country:$("growthLeadCountry").value.trim().slice(0,80),
      language:$("growthLeadLanguage").value.trim().slice(0,50),
      profile_url:profileUrl||null,
      contact_url:contactUrl||null,
      notes:$("growthLeadNotes").value.trim().slice(0,2000)||null,
      status:"New",
      score:0
    };
    busy=true; notice("Saving growth opportunity…");
    const {data,error}=await supabase.from("channel_growth_leads").insert(row).select("*").single();
    busy=false;
    if(error){notice("Could not save lead: "+error.message,true);return;}
    items.unshift(data); $("growthLeadForm").reset(); render(); notice("Growth opportunity saved.");
  }

  async function updateStatus(id,status) {
    const allowed=["New","Qualified","Contacted","Interested","Collaboration Confirmed","Not Relevant"];
    if(!allowed.includes(status)) return;
    const {data,error}=await supabase.from("channel_growth_leads").update({status,updated_at:new Date().toISOString()}).eq("id",id).select("*").single();
    if(error){notice("Could not update lead: "+error.message,true);return;}
    items=items.map(x=>x.id===id?data:x); render(); notice("Lead status updated.");
  }

  async function removeLead(id) {
    if(!confirm("Delete this saved growth opportunity?")) return;
    const {error}=await supabase.from("channel_growth_leads").delete().eq("id",id);
    if(error){notice("Could not delete lead: "+error.message,true);return;}
    items=items.filter(x=>x.id!==id); render(); notice("Growth opportunity deleted.");
  }

  function searchLinks() {
    const market=profile.target_markets?.join(" ")||"Pakistan India worldwide";
    const lang=profile.target_languages?.join(" ")||"Urdu Hindi English";
    const niche=profile.niche||"Horror Stories";
    const queries=[
      ["Horror YouTube creators",`site:youtube.com/@ horror stories ${market} ${lang}`],
      ["Horror storytelling collaborations",`horror story YouTubers collaboration ${market} ${lang}`],
      ["Horror promotion pages",`horror stories promotion pages Instagram Facebook ${market}`],
      ["Horror communities",`horror stories community ${market} ${lang}`],
      ["Horror voice-over artists",`Urdu Hindi horror story voice over artist ${market}`],
      ["Horror sponsors",`brands sponsoring horror storytelling YouTube creators ${market}`]
    ];
    $("growthDiscoveryLinks").innerHTML=queries.map(([label,q])=>`<a class="growth-search-link" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(q)}"><strong>${esc(label)}</strong><span>Open public search ↗</span></a>`).join("");
  }

  function render() {
    const total=items.length;
    const qualified=items.filter(x=>["Qualified","Interested","Collaboration Confirmed"].includes(x.status)).length;
    const contacted=items.filter(x=>["Contacted","Interested","Collaboration Confirmed"].includes(x.status)).length;
    const collabs=items.filter(x=>x.category==="Creator Collaboration").length;
    $("growthLeadTotal").textContent=total;
    $("growthQualified").textContent=qualified;
    $("growthContacted").textContent=contacted;
    $("growthCollabs").textContent=collabs;
    $("growthMetricSubs").textContent=Number(profile.current_subscribers||0).toLocaleString();
    $("growthMetricViews").textContent=Number(profile.current_views||0).toLocaleString();
    $("growthMetricHours").textContent=Number(profile.current_watch_hours||0).toLocaleString();
    $("growthChannelSummary").textContent=(profile.channel_handle||"Your channel")+" · "+(profile.niche||"Horror Stories")+" · "+(profile.target_markets||[]).join(", ");
    $("growthLeadList").innerHTML=items.map(item=>`
      <article class="growth-lead-card">
        <div class="growth-lead-top"><div><strong>${esc(item.name)}</strong><small>${esc(item.category)} · ${esc(item.platform)} · ${esc(item.country||"Country not specified")}</small></div><button type="button" class="growth-delete" data-growth-delete="${esc(item.id)}" aria-label="Delete lead">×</button></div>
        <p>${esc(item.notes||"No notes added.")}</p>
        <div class="growth-lead-bottom">${item.profile_url?'<a target="_blank" rel="noopener noreferrer" href="'+esc(item.profile_url)+'">Open profile ↗</a>':""}${item.contact_url?'<a target="_blank" rel="noopener noreferrer" href="'+esc(item.contact_url)+'">Contact page ↗</a>':""}
          <label>Status <select data-growth-status="${esc(item.id)}">${["New","Qualified","Contacted","Interested","Collaboration Confirmed","Not Relevant"].map(s=>'<option'+(item.status===s?' selected':'')+'>'+s+'</option>').join("")}</select></label>
        </div>
      </article>`).join("")||'<div class="growth-empty">No growth leads saved yet. Use the public discovery searches or add an opportunity you find.</div>';
  }

  searchLinks();
  let seoApproved=false;
  const seoFields=["seoFinalTitle","seoFinalDescription","seoFinalTags","seoFinalHashtags","seoThumbnail"];
  function setSeoApproval(value){
    seoApproved=value;
    $("seoCopyBtn").disabled=!value;
    $("seoApprovalMessage").textContent=value?"Approved by you. You can now copy the package and apply it manually in YouTube Studio.":"Nothing is approved yet. Review every field before approval.";
  }
  $("growthSeoBriefForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const brief={
      topic:$("seoTopic").value.trim(),keyword:$("seoKeyword").value.trim(),
      language:$("seoLanguage").value,format:$("seoFormat").value,
      summary:$("seoSummary").value.trim()
    };
    const prompt="Act as a careful YouTube SEO strategist for my horror-story channel @naqvig72-sc. Target viewers: Pakistan, India and worldwide Urdu/Hindi horror audiences. Create a truthful, non-spammy SEO package for this video.\nVideo topic: "+brief.topic+"\nPrimary keyword researched in vidIQ: "+brief.keyword+"\nLanguage: "+brief.language+"\nFormat: "+brief.format+"\nStory summary: "+brief.summary+"\nReturn: 3 natural title options (each max 100 characters), one compelling accurate description with a strong first two lines, a concise set of relevant tags, 3-5 relevant hashtags, 2 thumbnail text/concept ideas, and one opening hook. Do not keyword-stuff, invent story facts, promise views, or use misleading clickbait. Explain which title best matches the keyword and audience. Keep metadata appropriate to the actual story.";
    try{await navigator.clipboard.writeText(prompt);$("seoMessage").textContent="SEO brief copied. Paste it into ChatGPT, review the suggestions, then paste your chosen metadata into the fields below.";setSeoApproval(false);}
    catch{$("seoMessage").textContent="Clipboard access blocked. Select and copy this prompt from the brief using the copy-enabled text area if needed.";}
  });
  seoFields.forEach(id=>$(id).addEventListener("input",()=>setSeoApproval(false)));
  $("seoApproveBtn").addEventListener("click",()=>{
    if(!$("seoFinalTitle").value.trim()||!$("seoFinalDescription").value.trim()){
      $("seoApprovalMessage").textContent="Add at least a title and description before approval.";return;
    }
    if($("seoFinalTitle").value.trim().length>100){$("seoApprovalMessage").textContent="YouTube titles must be 100 characters or fewer.";return;}
    setSeoApproval(true);
  });
  $("seoCopyBtn").addEventListener("click",async()=>{
    if(!seoApproved)return;
    const packageText="TITLE\n"+$("seoFinalTitle").value.trim()+"\n\nDESCRIPTION\n"+$("seoFinalDescription").value.trim()+"\n\nTAGS\n"+$("seoFinalTags").value.trim()+"\n\nHASHTAGS\n"+$("seoFinalHashtags").value.trim()+"\n\nTHUMBNAIL CONCEPT\n"+$("seoThumbnail").value.trim();
    try{await navigator.clipboard.writeText(packageText);$("seoApprovalMessage").textContent="Approved SEO package copied. Open YouTube Studio and paste the fields into the matching video details.";}
    catch{$("seoApprovalMessage").textContent="Clipboard unavailable in this browser. Copy each reviewed field manually.";}
  });
  $("growthProfileForm").addEventListener("submit",saveProfile);
  $("growthLeadForm").addEventListener("submit",addLead);
  $("growthLeadList").addEventListener("change",e=>{const el=e.target.closest("[data-growth-status]");if(el)updateStatus(el.dataset.growthStatus,el.value);});
  $("growthLeadList").addEventListener("click",e=>{const el=e.target.closest("[data-growth-delete]");if(el)removeLead(el.dataset.growthDelete);});
  $("growthRefreshBtn").addEventListener("click",load);
  return {show:load,searchLinks};
}
