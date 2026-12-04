import {boot} from './utils.js';
import {auth,db,functions} from './firebase-config.js';
import {collection,doc,getDoc,getDocs,addDoc,updateDoc,writeBatch,query,where,orderBy,serverTimestamp,httpsCallable} from './firebase-config.js';
import {$,esc,toast,confirmDialog,skeleton,empty,fmtDate,icons,debounce,errMsg} from './utils.js';
const uid=()=>auth.currentUser.uid;
export async function quizForm(root,id){
 const isNew=id==='new';let q={title:'',description:'',category:'',coverUrl:'',instructions:'',timeLimitMinutes:30,passingPercentage:50,showAnswers:true,status:'draft'};
 if(!isNew){const s=await getDoc(doc(db,'quizzes',id));if(!s.exists()||s.data().creatorUid!==uid()){root.innerHTML=empty('lock','Quiz not found');icons();return}q=s.data()}
 const i=(n,l,t='text',x='')=>`<label for="${n}">${l}</label><input id="${n}" name="${n}" type="${t}" value="${esc(q[n])}" ${x}>`;
 root.innerHTML=`<a href="my-quizzes.html">← My quizzes</a><h1>${isNew?'Create':'Edit'} quiz</h1><form class="card" style="max-width:640px" novalidate>${i('title','Title *','text','required maxlength=120')}<label for="description">Description</label><textarea id="description" name="description">${esc(q.description)}</textarea>
 ${i('category','Category','text','list=cats placeholder="e.g. Science"')}<datalist id="cats"><option>Science</option><option>Mathematics</option><option>Technology</option><option>History</option><option>Language</option><option>General</option></datalist>
 ${i('coverUrl','Cover image URL (optional)','url')}<label for="instructions">Instructions</label><textarea id="instructions" name="instructions">${esc(q.instructions)}</textarea>
 ${i('timeLimitMinutes','Time limit (minutes) *','number','min=1 max=600')}${i('passingPercentage','Passing percentage *','number','min=0 max=100')}
 <label class="row"><input type="checkbox" name="showAnswers" style="width:22px;min-height:22px" ${q.showAnswers?'checked':''}> Show correct answers & explanations after submission</label>
 <p class="err" role="alert"></p><div class="row"><button class="btn">${isNew?'Create & add questions':'Save changes'}</button><small class="mut" id="as"></small></div></form>`;
 const form=$('form',root),read=()=>{const f=new FormData(form);return{title:f.get('title').trim(),description:f.get('description').trim(),category:f.get('category').trim()||'General',coverUrl:f.get('coverUrl').trim(),instructions:f.get('instructions').trim(),timeLimitMinutes:+f.get('timeLimitMinutes'),passingPercentage:+f.get('passingPercentage'),showAnswers:!!f.get('showAnswers')}};
 const bad=d=>!d.title?'Title is required.':!(d.timeLimitMinutes>=1&&d.timeLimitMinutes<=600)?'Time limit must be 1–600 minutes.':!(d.passingPercentage>=0&&d.passingPercentage<=100)?'Passing percentage must be 0–100.':'';
 form.onsubmit=async e=>{e.preventDefault();const d=read(),m=bad(d);if(m)return $('.err',form).textContent=m;
  try{if(isNew){const r=await addDoc(collection(db,'quizzes'),{...d,creatorUid:uid(),creatorName:auth.currentUser.displayName||'User',status:'draft',totalMarks:0,questionCount:0,attemptCount:0,createdAt:serverTimestamp()});location.href='question-manager.html?id='+r.id}
   else{await updateDoc(doc(db,'quizzes',id),d);toast('Saved');location.href='my-quizzes.html'}}catch(x){$('.err',form).textContent=errMsg(x)}};
 if(!isNew&&q.status==='draft'){const auto=debounce(async()=>{const d=read();if(bad(d))return;try{await updateDoc(doc(db,'quizzes',id),d);$('#as').textContent='Draft autosaved '+new Date().toLocaleTimeString()}catch{}},1500);form.addEventListener('input',auto)}}

const pg=document.body.dataset.page,qid=new URLSearchParams(location.search).get('id');
if(pg==='create-quiz')boot({page:pg,render:r=>quizForm(r,'new')});
if(pg==='edit-quiz')boot({page:pg,render:(r,id)=>id?quizForm(r,id):location.replace('my-quizzes.html')});
