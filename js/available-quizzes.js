import {boot} from './utils.js';
import {auth,db,functions} from './firebase-config.js';
import {collection,doc,getDoc,getDocs,updateDoc,query,where,orderBy,limit,serverTimestamp,httpsCallable} from './firebase-config.js';
import {$,$$,esc,toast,confirmDialog,skeleton,empty,fmtDate,fmtDur,icons,debounce,errMsg} from './utils.js';
import {link} from './dashboard.js';
const uid=()=>auth.currentUser.uid;
const meta=q=>`${esc(q.category||'General')} · by ${esc(q.creatorName)} · ${q.questionCount} questions · ${q.totalMarks} marks · ${q.timeLimitMinutes} min · pass ${q.passingPercentage}% · ${q.attemptCount||0} attempts`;

export async function available(root){
 root.innerHTML=`<h1>Available Quizzes</h1><div class="row wrap"><input id="s" placeholder="Search quizzes…" aria-label="Search"><select id="c" aria-label="Category"><option value="">All categories</option></select><select id="o" aria-label="Sort"><option value="createdAt">Newest</option><option value="attemptCount">Most popular</option></select></div><div id="list">${skeleton()}</div>`;
 let all=[];
 const draw=()=>{const s=$('#s').value.toLowerCase(),c=$('#c').value,l=all.filter(q=>(!c||q.category===c)&&(q.title+q.description).toLowerCase().includes(s));
  $('#list').innerHTML=l.length?`<div class="grid">${l.map(q=>`<div class="card"><b>${esc(q.title)}</b><p>${esc(q.description).slice(0,120)}</p><p class="mut">${meta(q)}</p><div class="row"><a class="btn sm ghost" href="quiz-details.html?id=${q.id}">Details</a>${q.creatorUid===uid()?'<span class="badge">Your quiz</span>':`<a class="btn sm" href="quiz-details.html?id=${q.id}">Start</a>`}</div></div>`).join('')}</div>`:empty('search-x','No quizzes available','Try a different search or check back later.');icons()};
 const load=async()=>{const s=await getDocs(query(collection(db,'quizzes'),where('status','==','published'),orderBy($('#o').value,'desc'),limit(60)));
  all=s.docs.map(d=>({id:d.id,...d.data()}));const cur=$('#c').value;$('#c').innerHTML='<option value="">All categories</option>'+[...new Set(all.map(q=>q.category))].map(c=>`<option ${c===cur?'selected':''}>${esc(c)}</option>`).join('');draw()};
 $('#s').oninput=draw;$('#c').onchange=draw;$('#o').onchange=load;await load()}

export async function details(root,id){
 root.innerHTML=skeleton(1);let q;
 try{const s=await getDoc(doc(db,'quizzes',id));if(!s.exists())throw 0;q=s.data()}catch{root.innerHTML=empty('lock','Quiz unavailable','It may be unpublished or removed. <a href="available-quizzes.html">Browse quizzes</a>');icons();return}
 const mine=q.creatorUid===uid();let att=null;
 if(!mine){const a=await getDocs(query(collection(db,'attempts'),where('uid','==',uid()),where('quizId','==',id)));if(a.docs[0])att={id:a.docs[0].id,...a.docs[0].data()}}
 const act=mine?'<p class="mut">You created this quiz, so you cannot attempt it.</p>':q.status!=='published'?'<p class="mut">This quiz is not currently available.</p>':att?.status==='submitted'?`<a class="btn" href="results.html?id=${att.id}">View result</a>`:`<a class="btn" href="attempt-quiz.html?id=${id}">${att?'Resume attempt':'Start quiz'}</a>`;
 root.innerHTML=`<a href="available-quizzes.html">← Available quizzes</a><div class="card" style="max-width:700px;margin-top:.8rem">${q.coverUrl?`<img src="${esc(q.coverUrl)}" alt="" style="max-width:100%;border-radius:8px">`:''}<h1>${esc(q.title)}</h1><p>${esc(q.description)}</p><p class="mut">${meta(q)}</p>${q.instructions?`<h3>Instructions</h3><p>${esc(q.instructions)}</p>`:''}<div class="row wrap">${act}<button class="btn ghost" id="cp">Copy link</button></div></div>`;
 $('#cp').onclick=()=>navigator.clipboard.writeText(link(id)).then(()=>toast('Link copied'))}

const pg=document.body.dataset.page,qid=new URLSearchParams(location.search).get('id');
if(pg==='available-quizzes')boot({page:pg,render:available});
if(pg==='quiz-details')boot({page:pg,render:(r,id)=>id?details(r,id):location.replace('available-quizzes.html')});
