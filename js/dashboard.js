import {boot} from './utils.js';
import {publishQuizLocal} from './quiz-submission.js';
import {auth,db,functions} from './firebase-config.js';
import {collection,doc,getDoc,getDocs,addDoc,updateDoc,writeBatch,query,where,orderBy,serverTimestamp,httpsCallable} from './firebase-config.js';
import {$,esc,toast,confirmDialog,skeleton,empty,fmtDate,icons,debounce,errMsg} from './utils.js';
const uid=()=>auth.currentUser.uid;
export const link=id=>new URL('quiz-details.html?id='+id,location.href).href;
const myQ=()=>getDocs(query(collection(db,'quizzes'),where('creatorUid','==',uid()),orderBy('createdAt','desc'))).then(s=>s.docs.map(d=>({id:d.id,...d.data()})));
const stat=(l,v)=>`<div class="card stat"><span class="mut">${l}</span><b>${v}</b></div>`;
const byTime=(a,b)=>(b.submittedAt?.toMillis?.()||0)-(a.submittedAt?.toMillis?.()||0);

export async function dashboard(root){
 root.innerHTML=`<h1>Overview</h1>${skeleton(4)}`;
 const rq=f=>getDocs(query(collection(db,'results'),where(f,'==',uid()))).then(s=>s.docs.map(d=>({id:d.id,...d.data()})));
 const [qs,got,took]=await Promise.all([myQ(),rq('creatorUid'),rq('uid')]);
 const avg=got.length?(got.reduce((s,r)=>s+r.percentage,0)/got.length).toFixed(1)+'%':'—';
 root.innerHTML=`<h1>Overview</h1><div class="grid">${stat('Quizzes created',qs.length)}${stat('Published',qs.filter(q=>q.status==='published').length)}${stat('Drafts',qs.filter(q=>q.status==='draft').length)}${stat('Attempts on my quizzes',got.length)}${stat('Average participant score',avg)}</div>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))"><div class="card"><h3>Recent quizzes</h3>${qs.slice(0,5).map(q=>`<div class="row between"><a href="question-manager.html?id=${q.id}">${esc(q.title)}</a><span class="badge ${q.status}">${q.status}</span></div>`).join('')||empty('file-plus','No quizzes yet','<a href="create-quiz.html">Create your first quiz</a>')}</div>
 <div class="card"><h3>Recent activity</h3>${[...got.map(r=>({...r,t:`${esc(r.participantName)} completed ${esc(r.quizTitle)} (${r.percentage}%)`})),...took.map(r=>({...r,t:`You completed ${esc(r.quizTitle)} (${r.percentage}%)`}))].sort(byTime).slice(0,6).map(r=>`<p class="row between"><span>${r.t}</span><small class="mut">${fmtDate(r.submittedAt)}</small></p>`).join('')||empty('activity','No activity yet')}</div></div>`;
}

async function duplicate(q){const {id,...d}=q;
 const ref=await addDoc(collection(db,'quizzes'),{...d,title:d.title+' (Copy)',status:'draft',attemptCount:0,createdAt:serverTimestamp(),creatorUid:uid()});
 const [qs,ks]=await Promise.all([getDocs(collection(db,'quizzes',id,'questions')),getDocs(collection(db,'quizzes',id,'answerKeys'))]);
 const km=new Map(ks.docs.map(k=>[k.id,k.data()])),b=writeBatch(db);
 qs.docs.forEach(x=>{const n=doc(collection(ref,'questions')).id;b.set(doc(ref,'questions',n),x.data());b.set(doc(ref,'answerKeys',n),km.get(x.id)||{correctIndex:0,explanation:''})});await b.commit()}
async function removeQuiz(id){const b=writeBatch(db);
 for(const c of ['questions','answerKeys'])(await getDocs(collection(db,'quizzes',id,c))).docs.forEach(d=>b.delete(d.ref));
 b.delete(doc(db,'quizzes',id));await b.commit()}

export async function myQuizzes(root){
 root.innerHTML=`<div class="row between"><h1>My Quizzes</h1><a class="btn" href="create-quiz.html"><i data-lucide="plus"></i>New quiz</a></div>
 <div class="row wrap"><input id="s" placeholder="Search…" aria-label="Search quizzes"><select id="f" aria-label="Filter"><option value="">All statuses</option><option>draft</option><option>published</option><option>closed</option></select><select id="o" aria-label="Sort"><option value="new">Newest</option><option value="pop">Most attempts</option><option value="az">A–Z</option></select></div><div id="list">${skeleton()}</div>`;
 let all=await myQ(),shown=10;
 const card=q=>`<div class="card"><div class="row between"><b>${esc(q.title)}</b><span class="badge ${q.status}">${q.status}</span></div><p class="mut">${esc(q.category||'General')} · ${q.questionCount||0} questions · ${q.totalMarks||0} marks · ${q.attemptCount||0} attempts</p><div class="row wrap">
  <a class="btn sm ghost" href="edit-quiz.html?id=${q.id}">Edit</a><a class="btn sm ghost" href="question-manager.html?id=${q.id}">Questions</a>
  ${q.status==='draft'?`<button class="btn sm" data-act="pub" data-id="${q.id}">Publish</button>`:''}${q.status==='published'?`<button class="btn sm ghost" data-act="unpub" data-id="${q.id}">Unpublish</button><button class="btn sm ghost" data-act="close" data-id="${q.id}">Close</button><button class="btn sm ghost" data-act="copy" data-id="${q.id}">Copy link</button>`:''}
  <a class="btn sm ghost" href="analytics.html?id=${q.id}">Analytics</a><button class="btn sm ghost" data-act="dup" data-id="${q.id}">Duplicate</button><button class="btn sm danger" data-act="del" data-id="${q.id}">Delete</button></div></div>`;
 const draw=()=>{const s=$('#s').value.toLowerCase(),fl=$('#f').value,o=$('#o').value;
  let l=all.filter(q=>(!fl||q.status===fl)&&(q.title+(q.category||'')).toLowerCase().includes(s));
  if(o==='pop')l.sort((a,b)=>(b.attemptCount||0)-(a.attemptCount||0));if(o==='az')l.sort((a,b)=>a.title.localeCompare(b.title));
  $('#list').innerHTML=l.length?`<div class="grid">${l.slice(0,shown).map(card).join('')}</div>${l.length>shown?'<button class="btn ghost" id="more">Show more</button>':''}`:empty('inbox','No quizzes found','Create a quiz or adjust your filters.');
  icons();$('#more')?.addEventListener('click',()=>{shown+=10;draw()})};
 ['s','f','o'].forEach(i=>$('#'+i).addEventListener('input',()=>{shown=10;draw()}));draw();
 $('#list').onclick=async e=>{const b=e.target.closest('[data-act]');if(!b)return;const {act,id}=b.dataset,q=all.find(x=>x.id===id);b.disabled=true;
  try{if(act==='pub'){await publishQuizLocal(id);toast('Quiz published')}
   else if(act==='unpub'||act==='close'){await updateDoc(doc(db,'quizzes',id),{status:act==='close'?'closed':'draft'});toast('Quiz updated')}
   else if(act==='copy'){await navigator.clipboard.writeText(link(id));b.disabled=false;return toast('Link copied')}
   else if(act==='dup'){await duplicate(q);toast('Quiz duplicated')}
   else if(act==='del'){if(!await confirmDialog('Delete quiz?','This permanently removes the quiz and its questions.','Delete',true)){b.disabled=false;return}await removeQuiz(id);toast('Quiz deleted')}
   all=await myQ();draw()}catch(x){toast(errMsg(x),'err');b.disabled=false}}}

const pg=document.body.dataset.page,qid=new URLSearchParams(location.search).get('id');
if(pg==='dashboard')boot({page:pg,render:dashboard});
if(pg==='my-quizzes')boot({page:pg,render:myQuizzes});
