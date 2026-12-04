import {boot} from './utils.js';
import {startAttemptRemote,submitAttemptRemote} from './quiz-submission.js';
import {auth,db,functions} from './firebase-config.js';
import {collection,doc,getDoc,getDocs,updateDoc,query,where,orderBy,limit,serverTimestamp,httpsCallable} from './firebase-config.js';
import {$,$$,esc,toast,confirmDialog,skeleton,empty,fmtDate,fmtDur,icons,debounce,errMsg} from './utils.js';
const uid=()=>auth.currentUser.uid;
export async function attempt(root,quizId){
 root.innerHTML=skeleton(2);let d;
 try{d=await startAttemptRemote(quizId)}catch(e){root.innerHTML=empty('alert-triangle',errMsg(e),`<a href="quiz-details.html?id=${quizId}">Back to quiz</a>`);icons();return}
 const {attemptId,questions}=d,ans={...d.answers},flag=new Set(),end=d.expiresAtMs;let i=0,busy=false,warned=false;
 const save=debounce(()=>updateDoc(doc(db,'attempts',attemptId),{answers:ans,flagged:[...flag],lastSavedAt:serverTimestamp()}).catch(()=>toast('Could not save progress. Check your connection.','err')),500);
 const submit=async auto=>{if(busy)return;
  if(!auto){const n=Object.keys(ans).length;if(!await confirmDialog('Submit quiz?',`Total questions: <b>${questions.length}</b><br>Answered: <b>${n}</b><br>Unanswered: <b>${questions.length-n}</b><br>You cannot change answers after submitting.`,'Submit'))return}
  busy=true;clearInterval(tk);
  try{await submitAttemptRemote(attemptId,ans);if(auto)toast('Time is up. Quiz submitted automatically.');window.__cleanup=null;location.href='results.html?id='+attemptId}
  catch(e){busy=false;toast(errMsg(e),'err');if(/already-exists/.test(e.code))location.href='results.html?id='+attemptId;else tk=setInterval(tick,1000)}};
 function paint(){const q=questions[i],n=Object.keys(ans).length;
  root.innerHTML=`<div class="row between"><b>Question ${i+1} of ${questions.length}</b><span class="timer" id="tm" aria-live="off"></span></div><div class="bar"><i style="width:${n/questions.length*100}%"></i></div><p class="mut">${n} answered · ${questions.length-n} remaining</p>
  <div class="attempt"><div class="card"><h3>${esc(q.text)}</h3><p class="mut">${q.marks} marks</p>${q.options.map((o,k)=>`<button class="choice ${ans[q.id]===k?'sel':''}" data-k="${k}" role="radio" aria-checked="${ans[q.id]===k}">${'ABCD'[k]}. ${esc(o)}</button>`).join('')}
   <div class="row wrap"><button class="btn ghost" id="pr" ${i?'':'disabled'}>Previous</button><button class="btn ghost" id="fl">${flag.has(q.id)?'Unmark review':'Mark for review'}</button>${i<questions.length-1?'<button class="btn" id="nx">Next</button>':'<button class="btn" id="sb">Submit</button>'}</div></div>
  <div class="card"><h3>Questions</h3><div class="qnav">${questions.map((x,k)=>`<button data-n="${k}" class="${ans[x.id]!==undefined?'done':''} ${flag.has(x.id)?'flag':''} ${k===i?'cur':''}" aria-label="Question ${k+1}${ans[x.id]!==undefined?' answered':' unanswered'}">${k+1}</button>`).join('')}</div><p class="mut">Filled = answered · Orange outline = marked</p><button class="btn" id="sb2" style="width:100%">Submit quiz</button></div></div>`;
  $$('.choice',root).forEach(b=>b.onclick=()=>{ans[q.id]=+b.dataset.k;save();paint()});$$('[data-n]',root).forEach(b=>b.onclick=()=>{i=+b.dataset.n;paint()});
  $('#pr',root).onclick=()=>{i--;paint()};$('#nx',root)&&($('#nx',root).onclick=()=>{i++;paint()});$('#fl',root).onclick=()=>{flag.has(q.id)?flag.delete(q.id):flag.add(q.id);save();paint()};
  $('#sb',root)&&($('#sb',root).onclick=()=>submit(false));$('#sb2',root).onclick=()=>submit(false);tick()}
 function tick(){const s=Math.max(0,Math.round((end-Date.now())/1000)),t=$('#tm');
  if(t){t.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;t.classList.toggle('low',s<=60)}
  if(s<=60&&s>0&&!warned){warned=true;toast('Less than one minute remaining!','err')}
  if(s<=0)submit(true)}
 let tk=setInterval(tick,1000);window.__cleanup=()=>clearInterval(tk);
 const off=()=>toast('You are offline. Answers will sync when you reconnect.','err');window.addEventListener('offline',off);
 const c=window.__cleanup;window.__cleanup=()=>{c();window.removeEventListener('offline',off)};paint()}

const pg=document.body.dataset.page,qid=new URLSearchParams(location.search).get('id');
boot({page:'attempt-quiz',focus:true,render:(r,id)=>id?attempt(r,id):location.replace('available-quizzes.html')});
