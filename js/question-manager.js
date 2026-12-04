import {boot} from './utils.js';
import {auth,db,functions} from './firebase-config.js';
import {collection,doc,getDoc,getDocs,addDoc,updateDoc,writeBatch,query,where,orderBy,serverTimestamp,httpsCallable} from './firebase-config.js';
import {$,esc,toast,confirmDialog,skeleton,empty,fmtDate,icons,debounce,errMsg} from './utils.js';
const uid=()=>auth.currentUser.uid;
export async function questions(root,id){
 root.innerHTML=skeleton();
 const qref=doc(db,'quizzes',id),snap=await getDoc(qref);
 if(!snap.exists()||snap.data().creatorUid!==uid()){root.innerHTML=empty('lock','Quiz not found');icons();return}
 const quiz=snap.data(),locked=quiz.status!=='draft';let list=[],edit=null,prev=false;
 const load=async()=>{const [qs,ks]=await Promise.all([getDocs(query(collection(qref,'questions'),orderBy('order'))),getDocs(collection(qref,'answerKeys'))]);const km=new Map(ks.docs.map(k=>[k.id,k.data()]));list=qs.docs.map(d=>({id:d.id,...d.data(),...km.get(d.id)}))};
 const refresh=async()=>{await load();draw();updateDoc(qref,{questionCount:list.length,totalMarks:list.reduce((s,q)=>s+q.marks,0)}).catch(()=>{})};
 const formHtml=()=>{const q=list.find(x=>x.id===edit)||{text:'',options:['','','',''],marks:1,correctIndex:0,explanation:''};
  return `<form id="qf" class="card" novalidate><h3>${edit?'Edit':'Add'} question</h3><label for="t">Question *</label><textarea id="t" name="t">${esc(q.text)}</textarea><p class="mut">Select the radio next to the correct option.</p>
  ${[0,1,2,3].map(i=>`<div class="opt"><input type="radio" name="c" value="${i}" ${q.correctIndex===i?'checked':''} aria-label="Option ${'ABCD'[i]} is correct"><input name="o${i}" placeholder="Option ${'ABCD'[i]}" value="${esc(q.options[i])}" aria-label="Option ${'ABCD'[i]}"></div>`).join('')}
  <label for="m">Marks</label><input id="m" name="m" type="number" min="0.5" step="0.5" value="${q.marks}"><label for="e">Explanation (optional)</label><textarea id="e" name="e">${esc(q.explanation||'')}</textarea>
  <p class="err" role="alert"></p><div class="row"><button class="btn">Save question</button>${edit?'<button type="button" class="btn ghost" id="cx">Cancel</button>':''}</div></form>`};
 function draw(){const total=list.reduce((s,q)=>s+q.marks,0);
  root.innerHTML=`<a href="my-quizzes.html">← My quizzes</a><div class="row between wrap"><div><h1>${esc(quiz.title)}</h1><p class="mut">${list.length} questions · ${total} marks · ${quiz.status}</p></div><button class="btn ghost" id="pv">${prev?'Back to editing':'Preview'}</button></div>
  ${locked?'<div class="card warn">Unpublish this quiz from My Quizzes to edit its questions.</div>':prev?'':formHtml()}
  <div id="ql">${list.map((q,n)=>`<div class="card" style="margin-top:.8rem"><b>${n+1}. ${esc(q.text)}</b> <span class="badge">${q.marks} marks</span>${q.options.map((o,i)=>`<div class="choice" style="cursor:default;margin:.3rem 0;padding:.4rem .8rem;min-height:0;${!prev&&i===q.correctIndex?'border-color:var(--ok)':''}">${'ABCD'[i]}. ${esc(o)}</div>`).join('')}${q.explanation&&!prev?`<p class="mut">Explanation: ${esc(q.explanation)}</p>`:''}
  ${locked||prev?'':`<div class="row wrap"><button class="btn sm ghost" data-a="edit" data-id="${q.id}">Edit</button><button class="btn sm ghost" data-a="dup" data-id="${q.id}">Duplicate</button><button class="btn sm ghost" data-a="up" data-id="${q.id}" ${n?'':'disabled'} aria-label="Move up">↑</button><button class="btn sm ghost" data-a="down" data-id="${q.id}" ${n<list.length-1?'':'disabled'} aria-label="Move down">↓</button><button class="btn sm danger" data-a="del" data-id="${q.id}">Delete</button></div>`}</div>`).join('')||empty('help-circle','No questions yet','Add your first question above.')}</div>`;
  icons();$('#pv').onclick=()=>{prev=!prev;draw()};$('#cx')?.addEventListener('click',()=>{edit=null;draw()});
  $('#qf')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),o=[0,1,2,3].map(i=>(f.get('o'+i)||'').trim()),t=f.get('t').trim(),m=+f.get('m'),c=f.get('c');
   const err=!t?'Question text is required.':o.some(x=>!x)?'All four options are required.':c===null?'Select the correct option.':!(m>0)?'Marks must be a positive number.':'';
   if(err)return $('.err',e.target).textContent=err;
   try{const qid=edit||doc(collection(qref,'questions')).id,b=writeBatch(db);
    b.set(doc(qref,'questions',qid),{text:t,options:o,marks:m,order:edit?list.find(x=>x.id===edit).order:Math.max(0,...list.map(x=>x.order))+1});
    b.set(doc(qref,'answerKeys',qid),{correctIndex:+c,explanation:(f.get('e')||'').trim()});await b.commit();edit=null;toast('Question saved');await refresh()}catch(x){toast(errMsg(x),'err')}});
  $('#ql').onclick=async e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,n=list.findIndex(x=>x.id===b.dataset.id),q=list[n];
   try{if(a==='edit'){edit=q.id;draw();scrollTo(0,0);return}
    if(a==='del'){if(!await confirmDialog('Delete question?','This cannot be undone.','Delete',true))return;const w=writeBatch(db);w.delete(doc(qref,'questions',q.id));w.delete(doc(qref,'answerKeys',q.id));await w.commit()}
    if(a==='dup'){const nid=doc(collection(qref,'questions')).id,w=writeBatch(db);w.set(doc(qref,'questions',nid),{text:q.text,options:q.options,marks:q.marks,order:Math.max(...list.map(x=>x.order))+1});w.set(doc(qref,'answerKeys',nid),{correctIndex:q.correctIndex,explanation:q.explanation||''});await w.commit()}
    if(a==='up'||a==='down'){const o=list[a==='up'?n-1:n+1],w=writeBatch(db);w.update(doc(qref,'questions',q.id),{order:o.order});w.update(doc(qref,'questions',o.id),{order:q.order});await w.commit()}
    await refresh()}catch(x){toast(errMsg(x),'err')}}}
 await load();draw();
}
const pg=document.body.dataset.page,qid=new URLSearchParams(location.search).get('id');
boot({page:'question-manager',render:(r,id)=>id?questions(r,id):location.replace('my-quizzes.html')});
