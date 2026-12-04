import {boot} from './utils.js';
import {auth,db,functions} from './firebase-config.js';
import {collection,doc,getDoc,getDocs,updateDoc,query,where,orderBy,limit,serverTimestamp,httpsCallable} from './firebase-config.js';
import {$,$$,esc,toast,confirmDialog,skeleton,empty,fmtDate,fmtDur,icons,debounce,errMsg} from './utils.js';
const uid=()=>auth.currentUser.uid;
export async function result(root,id){
 root.innerHTML=skeleton(2);let r;
 try{const s=await getDoc(doc(db,'results',id));if(!s.exists())throw 0;r=s.data()}catch{root.innerHTML=empty('lock','Result not found');icons();return}
 let qm=new Map();try{(await getDocs(query(collection(db,'quizzes',r.quizId,'questions'),orderBy('order')))).docs.forEach(d=>qm.set(d.id,d.data()))}catch{}
 const col=r.passed?'var(--ok)':'var(--bad)',row=(l,v)=>`<div class="card stat"><span class="mut">${l}</span><b>${v}</b></div>`;
 root.innerHTML=`<a href="results.html">← Attempted quizzes</a><h1>${esc(r.quizTitle)}</h1><p class="mut">${esc(r.participantName)} · submitted ${fmtDate(r.submittedAt)}</p>
 <div class="card" style="text-align:center"><div class="ring" style="background:conic-gradient(${col} ${r.percentage}%,var(--bd) 0)"><span>${r.percentage}%</span></div><p><span class="badge ${r.passed?'pass':'fail'}">${r.passed?'PASSED':'FAILED'}</span></p><p>${r.obtainedMarks} / ${r.totalMarks} marks</p></div>
 <div class="grid" style="margin-top:1rem">${row('Correct',r.correct)}${row('Incorrect',r.incorrect)}${row('Unanswered',r.unanswered)}${row('Questions',r.totalQuestions)}${row('Time taken',fmtDur(r.timeTakenSec))}</div>
 <div class="card"><h3>Answer summary</h3><div class="bar" style="display:flex"><i style="width:${r.correct/r.totalQuestions*100}%;background:var(--ok)"></i><i style="width:${r.incorrect/r.totalQuestions*100}%;background:var(--bad)"></i></div></div>
 <h3 style="margin-top:1rem">Question breakdown</h3>${r.breakdown.map((b,n)=>{const q=qm.get(b.questionId);const hasKey=b.correctIndex!==undefined;
  return `<div class="card" style="margin-bottom:.8rem"><div class="row between"><b>${n+1}. ${esc(q?.text||'Question')}</b><span class="badge ${b.status}">${b.status}</span></div>${q?q.options.map((o,k)=>`<div class="choice ${hasKey&&k===b.correctIndex?'ok':b.selected===k?'no':''} ${b.selected===k?'sel':''}" style="cursor:default;margin:.3rem 0;min-height:0;padding:.4rem .8rem">${'ABCD'[k]}. ${esc(o)}${b.selected===k?' (your answer)':''}${hasKey&&k===b.correctIndex?' ✓':''}</div>`).join(''):''}${b.explanation?`<p class="mut">Explanation: ${esc(b.explanation)}</p>`:''}${hasKey?'':'<p class="mut">The quiz creator has hidden correct answers.</p>'}</div>`}).join('')}`;icons()}

export async function attempted(root){
 root.innerHTML=`<h1>Attempted Quizzes</h1>${skeleton()}`;
 const s=await getDocs(query(collection(db,'results'),where('uid','==',uid()))),l=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.submittedAt?.toMillis()||0)-(a.submittedAt?.toMillis()||0));
 root.innerHTML=`<h1>Attempted Quizzes</h1>${l.length?`<div class="grid">${l.map(r=>`<div class="card"><b>${esc(r.quizTitle)}</b><p class="mut">${fmtDate(r.submittedAt)} · ${r.obtainedMarks}/${r.totalMarks} · ${r.percentage}%</p><div class="row between"><span class="badge ${r.passed?'pass':'fail'}">${r.passed?'Pass':'Fail'}</span><a class="btn sm ghost" href="results.html?id=${r.id}">View result</a></div></div>`).join('')}</div>`:empty('clipboard-list','No attempts yet','<a href="available-quizzes.html">Find a quiz to take</a>')}`;icons()}
const pg=document.body.dataset.page,qid=new URLSearchParams(location.search).get('id');
boot({page:'results',render:(r,id)=>id?result(r,id):attempted(r)});
