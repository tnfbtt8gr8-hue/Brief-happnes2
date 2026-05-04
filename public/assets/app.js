const STORE_KEY = 'atw_v61_state';
const USER_KEY = 'atw_v61_user';
const MAX_TEAM = 4;
let addMode = 'email';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2,7)}`;
const now = () => new Date().toISOString();

let authConfig = { demoFallback:true };
let user = null;
let activeTab = 'project';
let state = defaultState();

function defaultState(){
  return {
    workspace: { id:'ws_local', name:'', purpose:'', createdAt:null, updatedAt:null },
    team: [],
    project: null,
    objects: [],
    links: [],
    collectionPlan: [],
    incomingItems: [],
    evidenceLinks: [],
    assessment: null,
    savedViews: [],
    bobSuggestions: [],
    audit: []
  };
}
function save(){ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
function load(){
  try { state = JSON.parse(localStorage.getItem(STORE_KEY) || 'null') || defaultState(); }
  catch { state = defaultState(); }
}
function saveUser(){ localStorage.setItem(USER_KEY, JSON.stringify(user)); }
function loadUser(){
  try { user = JSON.parse(localStorage.getItem(USER_KEY) || 'null'); }
  catch { user = null; }
}
function log(action, target, detail=''){
  state.audit.unshift({ id:uid('log'), at:now(), user:user?.email || 'unknown', action, target, detail });
  state.audit = state.audit.slice(0,300);
  save();
}
function ensureOwner(){
  if (!user) return;
  if (!state.team.length) {
    state.team.push({ id:uid('tm'), memberType:'human', email:user.email, displayName:user.email, role:'Owner', status:'active', userId:user.id, joinedAt:now() });
    log('created', 'team', 'Owner initialized');
  }
}
function isOwner(){ return state.team.find((m)=>m.email===user?.email)?.role === 'Owner'; }

async function loadAuthConfig(){
  try { authConfig = await fetch('/api/auth/config').then((r)=>r.json()); }
  catch { authConfig = { demoFallback:true }; }
  const msg = authConfig.demoFallback ? 'OAuth keys are not configured. Use local demo login, or add SUPABASE_URL and SUPABASE_ANON_KEY in Vercel.' : 'Supabase OAuth is configured. Google and LinkedIn buttons will start provider login.';
  $('authProviderNotice').textContent = msg;
}
async function socialLogin(provider){
  if (!authConfig.supabaseUrl || !authConfig.supabaseAnonKey || !window.supabase) {
    $('authProviderNotice').textContent = 'OAuth is not configured yet. Use demo login or add Supabase environment variables.';
    return;
  }
  const client = window.supabase.createClient(authConfig.supabaseUrl, authConfig.supabaseAnonKey);
  const { error } = await client.auth.signInWithOAuth({ provider, options:{ redirectTo: `${location.origin}/dashboard` } });
  if (error) $('authProviderNotice').textContent = error.message;
}
async function hydrateSupabaseSession(){
  if (!authConfig.supabaseUrl || !authConfig.supabaseAnonKey || !window.supabase) return false;
  const client = window.supabase.createClient(authConfig.supabaseUrl, authConfig.supabaseAnonKey);
  const { data } = await client.auth.getSession();
  if (data?.session?.user) {
    const su = data.session.user;
    user = { id:su.id, email:su.email || 'oauth-user', provider:'supabase', name:su.user_metadata?.name || su.email };
    saveUser();
    return true;
  }
  return false;
}
function demoLogin(){
  const email = $('demoEmail').value.trim() || 'owner@example.com';
  user = { id:`demo_${email}`, email, provider:'demo', name:email.split('@')[0] };
  saveUser();
  startWorkspace();
}
function logout(){ localStorage.removeItem(USER_KEY); user=null; renderAuthGate(); }
function renderAuthGate(){
  $('authScreen').classList.toggle('hidden', !!user);
  $('workspaceScreen').classList.toggle('hidden', !user);
  if (user) startWorkspace();
}
function startWorkspace(){
  ensureOwner();
  $('currentUserChip').textContent = `${user.email} · ${state.team.find((m)=>m.email===user.email)?.role || 'User'}`;
  renderAll();
}

function setTab(tab){
  activeTab = tab;
  document.querySelectorAll('.tab').forEach((b)=>b.classList.toggle('active', b.dataset.tab===tab));
  document.querySelectorAll('.tab-panel').forEach((p)=>p.classList.toggle('active', p.id===`${tab}Tab`));
}


const BOB_TYPES = {
  builder: {
    name: 'BuilderBob',
    html: 'BuilderBo<s>t</s>b',
    role: 'Model Builder',
    short: 'Builds the requirements model from the core question.',
    description: 'BuilderBob helps turn a question or tasking into a structured model by suggesting CCIRs, PIRs, indicators, SIRs and NAIs. He is useful when the team is starting from a blank project or when the model has logical gaps.'
  },
  evidence: {
    name: 'EvidenceBob',
    html: 'EvidenceBo<s>t</s>b',
    role: 'Evidence & Collection',
    short: 'Finds information gaps and weak evidence links.',
    description: 'EvidenceBob looks for unanswered SIRs, incoming items without links, pending evidence suggestions and weak collection-plan coverage. He helps the team decide what to collect, link or review next.'
  },
  challenge: {
    name: 'ChallengeBob',
    html: 'ChallengeBo<s>t</s>b',
    role: 'Assessment Challenge',
    short: 'Challenges confidence and warning logic.',
    description: 'ChallengeBob acts as a structured challenge function. He looks for overconfident assessments, unsupported warning levels, alternative explanations and missing change drivers.'
  }
};
function bobType(type){ return BOB_TYPES[type] || BOB_TYPES.builder; }
function bobDisplay(member){
  if (member.memberType !== 'bob') return esc(member.displayName || member.email || 'Human member');
  return bobType(member.bobType).html;
}
function bobPlain(member){
  if (member.memberType !== 'bob') return member.displayName || member.email || 'Human member';
  return bobType(member.bobType).name;
}
function activeBobs(){ return state.team.filter((m)=>m.memberType==='bob'); }
function canBobDraft(member){ return ['Balanced','Autonomous draft'].includes(member.mode); }
function setAddMode(mode){
  addMode = mode;
  $('humanInviteForm').classList.toggle('hidden', mode !== 'email');
  $('bobInviteForm').classList.toggle('hidden', mode !== 'bob');
  $('addEmailModeBtn').classList.toggle('active', mode === 'email');
  $('addBobModeBtn').classList.toggle('active', mode === 'bob');
  renderBobDescription();
}
function renderBobDescription(){
  if (!$('bobDescription')) return;
  const type = $('bobType')?.value || 'builder';
  const mode = $('bobMode')?.value || 'Conservative';
  const b = bobType(type);
  const permissions = mode === 'Conservative'
    ? 'Permissions: suggests only. A human must create, edit, link or approve.'
    : mode === 'Balanced'
      ? 'Permissions: can prepare drafts and suggested links, but a human must apply them.'
      : 'Permissions: can create autonomous draft objects or draft links for human review; final approval stays with the team.';
  $('bobDescription').innerHTML = `<b>${b.html}</b><br>${esc(b.description)}<br><span class="muted small">${esc(permissions)}</span>`;
}
function makeBobSuggestion(bob, type, target, title, recommendation, reason, draft={}){
  return { id:uid('bobrec'), bobMemberId:bob.id, bobType:bob.bobType, bobName:bobPlain(bob), mode:bob.mode, type, target, title, recommendation, reason, draft, confidence:draft.confidence || 'Medium', status:'open', createdAt:now(), createdBy:bobPlain(bob) };
}
function generateBobSuggestions(){
  const bobs = activeBobs();
  const suggestions = [];
  const objectsByType = (t)=>state.objects.filter((o)=>o.type===t);
  const children = (id, type)=>childrenOf(id).filter((o)=>!type || o.type===type);
  bobs.forEach((bob)=>{
    if (bob.bobType === 'builder') {
      if (!state.project || !state.project.coreQuestion) {
        suggestions.push(makeBobSuggestion(bob,'model gap','Project','Define the core question first','Create or refine the core question / tasking before building CCIRs or PIRs.','Everything downstream depends on a clear question, need or tasking.'));
      }
      if (state.project && !objectsByType('ccir').length) {
        suggestions.push(makeBobSuggestion(bob,'model gap','CCIR','Add the first critical information requirement','Create at least one CCIR / Critical Information Requirement linked to the decision or warning this project supports.','A core question without critical information requirements is not yet actionable.', { objectType:'ccir', title:'Critical information requirement', description:'What critical information must the team know to answer the core question?' }));
      }
      objectsByType('ccir').forEach((ccir)=>{
        if (!children(ccir.id,'pir').length) suggestions.push(makeBobSuggestion(bob,'model gap',ccir.id,`Add PIRs under ${ccir.title}`,'Create one or more PIRs that break this critical requirement into answerable information requirements.','A CCIR without PIRs is too broad for evidence linking.', { objectType:'pir', parentId:ccir.id, title:'Priority information requirement', description:'What must we know to answer this CCIR?' }));
      });
      objectsByType('pir').forEach((pir)=>{
        if (!children(pir.id,'indicator').length) suggestions.push(makeBobSuggestion(bob,'model gap',pir.id,`Add indicators under ${pir.title}`,'Add observable indicators that could confirm or refute this PIR.','A PIR without indicators is difficult to test against incoming information.', { objectType:'indicator', parentId:pir.id, title:'Observable indicator', description:'What observable sign would support or refute this PIR?' }));
      });
      objectsByType('indicator').forEach((ind)=>{
        if (!children(ind.id,'sir').length) suggestions.push(makeBobSuggestion(bob,'model gap',ind.id,`Add SIRs under ${ind.title}`,'Add specific information requirements that define exactly what the team needs to collect or receive.','Indicators become operationally useful when they are broken into specific information requirements.', { objectType:'sir', parentId:ind.id, title:'Specific information requirement', description:'What exact information would confirm this indicator?' }));
      });
      objectsByType('sir').forEach((sir)=>{
        if (!children(sir.id,'nai').length) suggestions.push(makeBobSuggestion(bob,'model gap',sir.id,`Consider an NAI for ${sir.title}`,'If this requirement has a geographic dimension, add an NAI / Area of Interest.','Geographic areas make the requirement easier to monitor, filter and link to incoming information.', { objectType:'nai', parentId:sir.id, title:'Area of interest', description:'Where should this information be observed or monitored?' }));
      });
    }
    if (bob.bobType === 'evidence') {
      state.incomingItems.forEach((it)=>{
        const links = state.evidenceLinks.filter((l)=>l.itemId===it.id);
        if (!links.length) suggestions.push(makeBobSuggestion(bob,'evidence gap',it.id,`Review unlinked item: ${it.title}`,'This incoming item has no model links. Review it manually or add matching keywords to relevant model objects.','Unlinked information does not support the assessment trace.'));
      });
      objectsByType('sir').forEach((sir)=>{
        const accepted = state.evidenceLinks.some((l)=>l.objectId===sir.id && l.status==='accepted');
        if (!accepted) suggestions.push(makeBobSuggestion(bob,'collection gap',sir.id,`SIR unanswered: ${sir.title}`,'Collect, ingest or link information against this SIR, or mark it as not relevant.','Unanswered SIRs are information gaps that reduce assessment confidence.'));
      });
      const pending = state.evidenceLinks.filter((l)=>l.status==='system-suggested').length;
      if (pending) suggestions.push(makeBobSuggestion(bob,'review queue','Evidence links',`${pending} evidence links need review`,'Accept or reject system-suggested evidence links so the assessment trace reflects team judgement.','Pending links do not yet count as accepted evidence.'));
    }
    if (bob.bobType === 'challenge') {
      const accepted = state.evidenceLinks.filter((l)=>l.status==='accepted').length;
      const unanswered = objectsByType('sir').filter((sir)=>!state.evidenceLinks.some((l)=>l.objectId===sir.id && l.status==='accepted')).length;
      if (state.assessment && ['High','Critical'].includes(state.assessment.level) && accepted < 3) suggestions.push(makeBobSuggestion(bob,'assessment challenge','Assessment','Challenge high warning level','The current assessment is high or critical, but accepted evidence is limited. Review whether confidence or level should be adjusted.','Strong warning levels should be backed by traceable accepted evidence.'));
      if (state.assessment && state.assessment.confidence === 'High' && unanswered > 0) suggestions.push(makeBobSuggestion(bob,'assessment challenge','Assessment','Challenge high confidence','High confidence is set while some SIRs remain unanswered. Explain why unanswered gaps do not affect the conclusion, or reduce confidence.','Unanswered requirements can hide alternative explanations.'));
      if (state.assessment && !state.assessment.changeDrivers) suggestions.push(makeBobSuggestion(bob,'assessment challenge','Assessment','Add change drivers','Define what would change the assessment.','A good warning or assessment should state the triggers that would raise, lower or invalidate the judgement.'));
      if (!state.assessment) suggestions.push(makeBobSuggestion(bob,'assessment challenge','Assessment','Create an initial assessment','Write an initial Not assessed / Monitoring judgement even if the model is incomplete.','A baseline assessment makes future changes auditable.'));
    }
  });
  state.bobSuggestions = suggestions.concat(state.bobSuggestions.filter((s)=>s.status!=='open')).slice(0,200);
  log('ran','Bobs',`${suggestions.length} open suggestions generated`);
  save();
  renderAll();
  setTab('bob');
}
function applyBobDraft(suggestionId){
  const s = state.bobSuggestions.find((x)=>x.id===suggestionId);
  if (!s) return;
  if (!s.draft?.objectType) { setTab(s.target==='Assessment'?'assessment':s.type.includes('evidence')?'incoming':'model'); return; }
  setTab('model');
  $('objectType').value = s.draft.objectType;
  renderParentOptions();
  if (s.draft.parentId) $('parentObject').value = s.draft.parentId;
  $('objectTitle').value = s.draft.title || '';
  $('objectDescription').value = s.draft.description || '';
  $('objectPriority').value = s.draft.priority || 'Medium';
  $('objectKeywords').value = s.draft.keywords || '';
  $('objectLtiov').value = s.draft.ltiov || '';
  s.status = 'draft-used';
  s.reviewedBy = user.email;
  s.reviewedAt = now();
  log('used draft','Bob suggestion',s.title);
  save();
  renderBobSuggestions();
}

function renderAll(){
  renderWorkspace(); renderTeam(); renderProject(); renderParentOptions(); renderModelTree(); renderCollectionPlan(); renderIncoming(); renderAssessment(); renderSavedViews(); renderBobSuggestions(); renderAudit();
}
function renderWorkspace(){
  $('workspaceName').value = state.workspace.name || '';
  $('workspacePurpose').value = state.workspace.purpose || '';
}
function renderTeam(){
  const count = state.team.length;
  const teamHtml = state.team.map((m)=>{
    const isBob = m.memberType === 'bob';
    const meta = isBob ? `${bobType(m.bobType).role} · ${m.mode}` : `${m.role} · ${m.status}`;
    const desc = isBob ? `<div class="member-desc">${esc(bobType(m.bobType).description)}</div>` : '';
    const remove = m.role==='Owner' ? '' : `<button class="button ghost" data-remove-member="${esc(m.id)}">Remove</button>`;
    return `<div class="member ${isBob?'bob-member':''}"><div><b>${bobDisplay(m)}</b><br><span class="muted small">${esc(meta)}</span>${desc}</div>${remove}</div>`;
  }).join('') || '<div class="empty-state">No team yet. The first logged-in user becomes Owner.</div>';
  $('teamList').innerHTML = `<div class="team-count"><span>${count}/${MAX_TEAM} team slots used</span><span class="muted small">Humans and Bobs share the same 4-member team limit.</span></div>${teamHtml}`;
  document.querySelectorAll('[data-remove-member]').forEach((b)=>b.addEventListener('click',()=>{
    if (!isOwner()) return alert('Only Owner can remove team members.');
    const member = state.team.find((m)=>m.id===b.dataset.removeMember);
    state.team = state.team.filter((m)=>m.id!==b.dataset.removeMember);
    state.bobSuggestions = state.bobSuggestions.filter((s)=>s.bobMemberId!==b.dataset.removeMember);
    log('removed','team member',bobPlain(member||{})); save(); renderAll();
  }));
  renderBobDescription();
}
function renderProject(){
  const p = state.project;
  $('projectName').value = p?.name || '';
  $('projectType').value = p?.type || 'Warning';
  $('coreQuestion').value = p?.coreQuestion || '';
  $('supportedDecision').value = p?.supportedDecision || '';
  if (!p) {
    $('projectSummary').innerHTML = '<div class="empty-state">No project yet. Start by creating a core question or tasking.</div>';
    return;
  }
  const counts = ['ccir','pir','indicator','sir','nai'].map((t)=>[t, state.objects.filter((o)=>o.type===t).length]);
  $('projectSummary').innerHTML = `
    <article class="summary-card"><span class="muted">Project</span><strong>${esc(p.name)}</strong><small>${esc(p.type)}</small></article>
    <article class="summary-card"><span class="muted">Core question</span><p>${esc(p.coreQuestion)}</p></article>
    <article class="summary-card"><span class="muted">Model objects</span><strong>${state.objects.length}</strong><small>${counts.map(([t,n])=>`${t.toUpperCase()}: ${n}`).join(' · ')}</small></article>
    <article class="summary-card"><span class="muted">Incoming / evidence</span><strong>${state.incomingItems.length}/${state.evidenceLinks.length}</strong><small>items / links</small></article>`;
}
function parentAllowed(type, parent){
  if (!parent) return ['ccir','nai'].includes(type);
  const pt = parent.type;
  return (type==='pir' && pt==='ccir') || (type==='indicator' && pt==='pir') || (type==='sir' && ['pir','indicator'].includes(pt)) || (type==='nai' && ['sir','pir'].includes(pt));
}
function renderParentOptions(){
  const type = $('objectType')?.value || 'ccir';
  const opts = ['<option value="">No parent / top level</option>'].concat(state.objects.filter((o)=>parentAllowed(type,o)).map((o)=>`<option value="${esc(o.id)}">${esc(label(o))}</option>`));
  $('parentObject').innerHTML = opts.join('');
}
function label(o){ return `${o.type.toUpperCase()} · ${o.title}`; }
function childrenOf(id){ return state.links.filter((l)=>l.from===id).map((l)=>state.objects.find((o)=>o.id===l.to)).filter(Boolean); }
function renderObject(o, depth=0){
  const kids = childrenOf(o.id);
  return `<div class="obj ${esc(o.type)}" style="margin-left:${depth*14}px"><div class="obj-head"><div><b>${esc(label(o))}</b><br><span class="muted small">${esc(o.description||'')}</span></div><button class="button ghost" data-delete-object="${esc(o.id)}">Delete</button></div><div class="obj-meta"><span class="pill">Priority: ${esc(o.priority||'Medium')}</span>${o.ltiov?`<span class="pill">LTIOV: ${esc(o.ltiov)}</span>`:''}${o.keywords?.length?`<span class="pill">Keywords: ${esc(o.keywords.join(', '))}</span>`:''}</div></div>${kids.map((k)=>renderObject(k,depth+1)).join('')}`;
}
function renderModelTree(){
  const roots = state.objects.filter((o)=>!state.links.some((l)=>l.to===o.id));
  $('modelTree').innerHTML = roots.length ? roots.map((o)=>renderObject(o)).join('') : '<div class="empty-state">No model objects yet. Add CCIR / PIR / Indicator / SIR / NAI objects from the form.</div>';
  document.querySelectorAll('[data-delete-object]').forEach((b)=>b.addEventListener('click',()=>{
    const id = b.dataset.deleteObject; const obj = state.objects.find((o)=>o.id===id);
    if (!confirm(`Delete ${obj?.title || id}?`)) return;
    state.objects = state.objects.filter((o)=>o.id!==id); state.links = state.links.filter((l)=>l.from!==id && l.to!==id); state.evidenceLinks = state.evidenceLinks.filter((l)=>l.objectId!==id); log('deleted','model object',obj?.title || id); save(); renderAll();
  }));
}
function renderCollectionPlan(){
  const sirs = state.objects.filter((o)=>o.type==='sir');
  if (!sirs.length) { $('collectionPlan').innerHTML = '<div class="empty-state">No SIRs yet. Collection plan appears automatically when you create specific information requirements.</div>'; return; }
  const rows = sirs.map((sir)=>{
    const parents = state.links.filter((l)=>l.to===sir.id).map((l)=>state.objects.find((o)=>o.id===l.from)).filter(Boolean);
    const nais = childrenOf(sir.id).filter((o)=>o.type==='nai');
    const ev = state.evidenceLinks.filter((l)=>l.objectId===sir.id).length;
    return `<tr><td><b>${esc(sir.title)}</b><br><span class="muted">${esc(sir.description)}</span></td><td>${parents.map((p)=>esc(label(p))).join('<br>') || '-'}</td><td>${nais.map((n)=>esc(n.title)).join('<br>') || '-'}</td><td>${esc(sir.ltiov||'-')}</td><td>${ev ? `<span class="pill">${ev} evidence links</span>` : '<span class="pill">unanswered</span>'}</td></tr>`;
  }).join('');
  $('collectionPlan').innerHTML = `<table class="table"><thead><tr><th>SIR</th><th>Parent logic</th><th>NAI / area</th><th>LTIOV</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function autoLink(item){
  const text = `${item.title} ${item.source} ${item.content}`.toLowerCase();
  const matches = [];
  state.objects.forEach((o)=>{
    const words = [o.title, ...(o.keywords||[])].filter(Boolean).map((x)=>String(x).toLowerCase());
    const score = words.reduce((n,w)=>n + (w && text.includes(w) ? 1 : 0),0);
    if (score) matches.push({ id:uid('ev'), itemId:item.id, objectId:o.id, score, status:'system-suggested', createdBy:user.email, createdAt:now() });
  });
  state.evidenceLinks.push(...matches);
  return matches.length;
}
function renderIncoming(){
  if (!state.incomingItems.length) { $('incomingList').innerHTML = '<div class="empty-state">No incoming information yet. Add a note, feed item, report excerpt or observation.</div>'; return; }
  $('incomingList').innerHTML = state.incomingItems.map((it)=>{
    const links = state.evidenceLinks.filter((l)=>l.itemId===it.id).map((l)=>({ ...l, obj: state.objects.find((o)=>o.id===l.objectId) })).filter((x)=>x.obj);
    return `<div class="incoming-item"><b>${esc(it.title)}</b><br><span class="muted small">${esc(it.source)} · ${new Date(it.createdAt).toLocaleString()} · by ${esc(it.createdBy)}</span><p>${esc(it.content)}</p><div>${links.length ? links.map((l)=>`<span class="pill">${esc(label(l.obj))} · score ${l.score}</span>`).join(' ') : '<span class="pill">no model links</span>'}</div><div class="incoming-actions"><button class="button secondary" data-accept="${esc(it.id)}">Accept links</button><button class="button ghost" data-reject="${esc(it.id)}">Reject links</button></div></div>`;
  }).join('');
  document.querySelectorAll('[data-accept]').forEach((b)=>b.addEventListener('click',()=>{ state.evidenceLinks.filter((l)=>l.itemId===b.dataset.accept).forEach((l)=>l.status='accepted'); log('accepted','evidence links',b.dataset.accept); save(); renderIncoming(); renderAssessment(); }));
  document.querySelectorAll('[data-reject]').forEach((b)=>b.addEventListener('click',()=>{ state.evidenceLinks.filter((l)=>l.itemId===b.dataset.reject).forEach((l)=>l.status='rejected'); log('rejected','evidence links',b.dataset.reject); save(); renderIncoming(); renderAssessment(); }));
}
function renderAssessment(){
  const a = state.assessment;
  $('assessmentLevel').value = a?.level || 'Not assessed';
  $('assessmentConfidence').value = a?.confidence || 'Medium';
  $('assessmentJudgement').value = a?.judgement || '';
  $('assessmentChange').value = a?.changeDrivers || '';
  const accepted = state.evidenceLinks.filter((l)=>l.status==='accepted').length;
  const suggested = state.evidenceLinks.filter((l)=>l.status==='system-suggested').length;
  const unansweredSirs = state.objects.filter((o)=>o.type==='sir' && !state.evidenceLinks.some((l)=>l.objectId===o.id && l.status==='accepted')).length;
  $('assessmentTrace').innerHTML = `<div class="summary-grid"><article class="summary-card"><span class="muted">Current level</span><strong class="level-${esc(a?.level||'Not assessed')}">${esc(a?.level || 'Not assessed')}</strong><small>${esc(a?.confidence || 'No confidence set')}</small></article><article class="summary-card"><span class="muted">Accepted evidence</span><strong>${accepted}</strong><small>${suggested} system suggestions pending</small></article><article class="summary-card"><span class="muted">Unanswered SIRs</span><strong>${unansweredSirs}</strong><small>collection gaps</small></article><article class="summary-card"><span class="muted">Last update</span><strong>${a ? new Date(a.updatedAt).toLocaleDateString() : '-'}</strong><small>${a?.updatedBy || ''}</small></article></div>${a?.judgement?`<p><b>Key judgement:</b> ${esc(a.judgement)}</p>`:'<div class="empty-state">No assessment saved yet.</div>'}`;
}
function renderSavedViews(){
  const mine = state.savedViews.filter((v)=>v.userId===user?.id);
  $('viewsList').innerHTML = mine.length ? mine.map((v)=>`<div class="member"><div><b>${esc(v.name)}</b><br><span class="muted small">${new Date(v.createdAt).toLocaleString()} · tab ${esc(v.state.activeTab)}</span></div><button class="button secondary" data-load-view="${esc(v.id)}">Load</button></div>`).join('') : '<div class="empty-state">No personal views saved yet.</div>';
  document.querySelectorAll('[data-load-view]').forEach((b)=>b.addEventListener('click',()=>{ const v=mine.find((x)=>x.id===b.dataset.loadView); if(v) setTab(v.state.activeTab); }));
}
function renderBobSuggestions(){
  if (!$('bobSuggestions')) return;
  const bobs = activeBobs();
  $('bobTeamSummary').innerHTML = bobs.length ? `<div class="bob-team-list">${bobs.map((b)=>`<div class="bob-mini"><b>${bobType(b.bobType).html}</b><span>${esc(b.mode)}</span><small>${esc(bobType(b.bobType).short)}</small></div>`).join('')}</div>` : '<div class="empty-state">No Bobs in the team yet. Add Bob from the Team panel.</div>';
  const list = state.bobSuggestions || [];
  $('bobSuggestions').innerHTML = list.length ? list.map((r)=>`<div class="incoming-item bob-suggestion ${esc(r.status)}"><div class="suggestion-head"><div><b>${esc(r.title)}</b><br><span class="muted small">${esc(r.bobName)} · ${esc(r.mode)} · ${new Date(r.createdAt).toLocaleString()}</span></div><span class="pill">${esc(r.status)}</span></div><p>${esc(r.recommendation)}</p><p class="muted"><b>Reason:</b> ${esc(r.reason)}</p><div class="incoming-actions"><button class="button secondary" data-use-bob="${esc(r.id)}">Use / open</button><button class="button primary" data-accept-bob="${esc(r.id)}">Accept</button><button class="button ghost" data-reject-bob="${esc(r.id)}">Reject</button></div></div>`).join('') : '<div class="empty-state">No Bob suggestions yet. Add one or more Bobs to the team, then ask them for suggestions.</div>';
  document.querySelectorAll('[data-use-bob]').forEach((b)=>b.addEventListener('click',()=>applyBobDraft(b.dataset.useBob)));
  document.querySelectorAll('[data-accept-bob]').forEach((b)=>b.addEventListener('click',()=>{ const r=state.bobSuggestions.find((x)=>x.id===b.dataset.acceptBob); if(r){ r.status='accepted'; r.reviewedBy=user.email; r.reviewedAt=now(); log('accepted','Bob suggestion',r.title); save(); renderBobSuggestions(); renderAudit(); }}));
  document.querySelectorAll('[data-reject-bob]').forEach((b)=>b.addEventListener('click',()=>{ const r=state.bobSuggestions.find((x)=>x.id===b.dataset.rejectBob); if(r){ r.status='rejected'; r.reviewedBy=user.email; r.reviewedAt=now(); log('rejected','Bob suggestion',r.title); save(); renderBobSuggestions(); renderAudit(); }}));
}

function renderAudit(){
  $('auditLog').innerHTML = state.audit.length ? state.audit.map((a)=>`<div class="audit-entry"><span>${new Date(a.at).toLocaleString()}</span><span>${esc(a.user)}</span><span><b>${esc(a.action)}</b> ${esc(a.target)} ${a.detail?`· ${esc(a.detail)}`:''}</span></div>`).join('') : '<div class="empty-state">Audit log is empty.</div>';
}

function wire(){
  $('googleLoginBtn').addEventListener('click',()=>socialLogin('google'));
  $('linkedinLoginBtn').addEventListener('click',()=>socialLogin('linkedin_oidc'));
  $('demoLoginBtn').addEventListener('click', demoLogin);
  $('logoutBtn').addEventListener('click', logout);
  document.querySelectorAll('.tab').forEach((b)=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
  $('saveWorkspaceBtn').addEventListener('click',()=>{ state.workspace.name=$('workspaceName').value.trim(); state.workspace.purpose=$('workspacePurpose').value.trim(); state.workspace.updatedAt=now(); if(!state.workspace.createdAt) state.workspace.createdAt=now(); log('saved','workspace',state.workspace.name); save(); renderAll(); });
  $('addEmailModeBtn').addEventListener('click',()=>setAddMode('email'));
  $('addBobModeBtn').addEventListener('click',()=>setAddMode('bob'));
  $('bobType').addEventListener('change', renderBobDescription);
  $('bobMode').addEventListener('change', renderBobDescription);
  $('inviteBtn').addEventListener('click',()=>{ if(!isOwner()) return alert('Only Owner can add members.'); if(state.team.length>=MAX_TEAM) return alert('Team limit is 4 members total. Humans and Bobs share the same 4 slots.'); const email=$('inviteEmail').value.trim(); if(!email) return; if(state.team.some((m)=>m.email===email)) return alert('Already in team.'); state.team.push({ id:uid('tm'), memberType:'human', email, displayName:email, role:$('inviteRole').value, status:'invited/local', joinedAt:now() }); $('inviteEmail').value=''; log('added','human team member',email); save(); renderAll(); });
  $('addBobBtn').addEventListener('click',()=>{ if(!isOwner()) return alert('Only Owner can add Bobs.'); if(state.team.length>=MAX_TEAM) return alert('Team limit is 4 members total. Remove a member before adding a Bob.'); const type=$('bobType').value; const mode=$('bobMode').value; const b=bobType(type); if(state.team.some((m)=>m.memberType==='bob' && m.bobType===type)) return alert(`${b.name} is already in the team.`); state.team.push({ id:uid('bob'), memberType:'bob', bobType:type, displayName:b.name, email:`${type}@bob.local`, role:b.role, mode, permissions:mode, status:'active', joinedAt:now(), description:b.description }); log('added','Bob team member',`${b.name} · ${mode}`); save(); renderAll(); });
  $('createProjectBtn').addEventListener('click',()=>{ state.project={ id: state.project?.id || uid('prj'), name:$('projectName').value.trim() || 'Untitled project', type:$('projectType').value, coreQuestion:$('coreQuestion').value.trim(), supportedDecision:$('supportedDecision').value.trim(), updatedBy:user.email, updatedAt:now(), createdAt:state.project?.createdAt || now() }; log('saved','project',state.project.name); save(); renderAll(); });
  $('objectType').addEventListener('change', renderParentOptions);
  $('addObjectBtn').addEventListener('click',()=>{ const type=$('objectType').value; const title=$('objectTitle').value.trim(); if(!title) return alert('Add a title.'); const parent=$('parentObject').value; const obj={ id:uid(type), type, title, description:$('objectDescription').value.trim(), priority:$('objectPriority').value, keywords:$('objectKeywords').value.split(',').map((x)=>x.trim()).filter(Boolean), ltiov:$('objectLtiov').value.trim(), createdBy:user.email, createdAt:now(), updatedAt:now() }; state.objects.push(obj); if(parent) state.links.push({ id:uid('lnk'), from:parent, to:obj.id, type:'has-child', createdAt:now(), createdBy:user.email }); log('added','model object',label(obj)); ['objectTitle','objectDescription','objectKeywords','objectLtiov'].forEach((id)=>$(id).value=''); save(); renderAll(); });
  $('addIncomingBtn').addEventListener('click',()=>{ const title=$('incomingTitle').value.trim(); const content=$('incomingContent').value.trim(); if(!title || !content) return alert('Add title and content.'); const item={ id:uid('inc'), title, source:$('incomingSource').value.trim() || 'manual entry', content, createdBy:user.email, createdAt:now() }; state.incomingItems.unshift(item); const matches=autoLink(item); log('added','incoming information',`${title}; ${matches} system links`); ['incomingTitle','incomingSource','incomingContent'].forEach((id)=>$(id).value=''); save(); renderAll(); setTab('incoming'); });
  $('saveAssessmentBtn').addEventListener('click',()=>{ state.assessment={ id:state.assessment?.id || uid('assess'), level:$('assessmentLevel').value, confidence:$('assessmentConfidence').value, judgement:$('assessmentJudgement').value.trim(), changeDrivers:$('assessmentChange').value.trim(), updatedBy:user.email, updatedAt:now() }; log('saved','assessment',state.assessment.level); save(); renderAssessment(); renderAudit(); });
  $('saveViewBtn').addEventListener('click',()=>{ const name=prompt('Name this personal view:', `My ${activeTab} view`); if(!name) return; state.savedViews.unshift({ id:uid('view'), userId:user.id, userEmail:user.email, name, state:{ activeTab }, createdAt:now() }); log('saved','personal view',name); save(); renderSavedViews(); });
  $('runBobsBtn').addEventListener('click',()=>generateBobSuggestions());
  $('exportBtn').addEventListener('click',()=>{ const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='analyst-team-workspace-export.json'; a.click(); URL.revokeObjectURL(a.href); });
}

(async function init(){
  await loadAuthConfig();
  wire();
  load(); loadUser();
  if(!user) await hydrateSupabaseSession();
  renderAuthGate();
})();
