import {boot} from './utils.js';
import {auth,db} from './firebase-config.js';
import {collection,doc,getDoc,getDocs,query,where,orderBy} from './firebase-config.js';
import {$,esc,skeleton,empty,fmtDate,fmtDur,icons,toast} from './utils.js';
const uid=()=>auth.currentUser.uid;
const safe=v=>{v=String(v??'');return /^[=+\-@]/.test(v)?"'"+v:v};
export async function analytics(root,id){
 if(!id){root.innerHTML=`<h1>Analytics</h1>${skeleton()}`;
  const s=await getDocs(query(collection(db,'quizzes'),where('creatorUid','==',uid()),orderBy('createdAt','desc')));
  root.innerHTML=`<h1>Analytics</h1>${s.empty?empty('bar-chart-3','No quizzes yet','<a href="create-quiz.html">Create a quiz</a>'):`<div class="grid">${s.docs.map(d=>`<a class="card" href="analytics.html?id=${d.id}" style="color:inherit"><b>${esc(d.data().title)}</b><p class="mut">${d.data().attemptCount||0} attempts · ${d.data().status}</p></a>`).join('')}</div>`}`;icons();return}
 root.innerHTML=skeleton(4);
 const qs=await getDoc(doc(db,'quizzes',id));
 if(!qs.exists()||qs.data().creatorUid!==uid()){root.innerHTML=empty('lock','Quiz not found');icons();return}
 const [rs,ques]=await Promise.all([getDocs(query(collection(db,'results'),where('creatorUid','==',uid()),where('quizId','==',id))),getDocs(query(collection(db,'quizzes',id,'questions'),orderBy('order')))]);
 const rows=rs.docs.map(d=>({id:d.id,...d.data()})),n=rows.length,qids=ques.docs.map(d=>d.id);
 const sum=f=>rows.reduce((s,r)=>s+f(r),0),pc=rows.map(r=>r.percentage);
 const stat=(l,v)=>`<div class="card stat"><span class="mut">${l}</span><b>${v}</b></div>`;
 root.innerHTML=`<a href="my-quizzes.html">← My quizzes</a><h1>${esc(qs.data().title)} · Analytics</h1>
 ${n?`<div class="grid">${stat('Participants',new Set(rows.map(r=>r.uid)).size)}${stat('Completed attempts',n)}${stat('Average score',(sum(r=>r.percentage)/n).toFixed(1)+'%')}${stat('Highest',Math.max(...pc)+'%')}${stat('Lowest',Math.min(...pc)+'%')}${stat('Pass rate',Math.round(rows.filter(r=>r.passed).length/n*100)+'%')}${stat('Avg time',fmtDur(Math.round(sum(r=>r.timeTakenSec)/n)))}</div>
 <div class="charts"><div class="card"><h3>Score distribution</h3><canvas id="c1"></canvas></div><div class="card"><h3>Pass / fail</h3><canvas id="c2"></canvas></div><div class="card"><h3>Participation by day</h3><canvas id="c3"></canvas></div><div class="card"><h3>Question accuracy (%)</h3><canvas id="c4"></canvas></div></div>
 <div class="card" style="margin-top:1rem"><h3>Leaderboard</h3><div class="tw"><table class="stk"><thead><tr><th>Rank</th><th>Name</th><th>Score</th><th>%</th><th>Time</th><th>Submitted</th></tr></thead><tbody id="lb"></tbody></table></div></div>
 <div class="card" style="margin-top:1rem"><div class="row wrap"><h3 style="flex:1">Participants</h3><input id="s" placeholder="Search name…" aria-label="Search participants"><select id="f" aria-label="Filter"><option value="">All</option><option value="p">Passed</option><option value="f">Failed</option></select><button class="btn sm ghost" id="ex">Export CSV</button></div>
 <div class="tw"><table class="stk"><thead><tr><th data-k="participantName">Name</th><th data-k="obtainedMarks">Marks</th><th data-k="percentage">%</th><th data-k="correct">Correct</th><th data-k="incorrect">Incorrect</th><th data-k="submittedAt">Submitted</th><th data-k="timeTakenSec">Time</th><th>Status</th><th></th></tr></thead><tbody id="tb"></tbody></table></div></div>`
 :empty('users','No submissions yet','Share your quiz link to get participants.')}`;
 icons();if(!n)return;
 const ranked=[...rows].sort((a,b)=>b.obtainedMarks-a.obtainedMarks||a.timeTakenSec-b.timeTakenSec||a.submittedAt.toMillis()-b.submittedAt.toMillis());
 $('#lb').innerHTML=ranked.slice(0,10).map((r,k)=>`<tr><td data-l="Rank">${k+1}</td><td data-l="Name">${esc(r.participantName)}</td><td data-l="Score">${r.obtainedMarks}/${r.totalMarks}</td><td data-l="%">${r.percentage}%</td><td data-l="Time">${fmtDur(r.timeTakenSec)}</td><td data-l="Submitted">${fmtDate(r.submittedAt)}</td></tr>`).join('');
 let sk='submittedAt',dir=-1;const val=(r,k)=>k==='submittedAt'?r.submittedAt.toMillis():r[k];
 const view=()=>{const s=$('#s').value.toLowerCase(),f=$('#f').value;return rows.filter(r=>r.participantName.toLowerCase().includes(s)&&(!f||(f==='p')===r.passed)).sort((a,b)=>{const x=val(a,sk),y=val(b,sk);return(x>y?1:x<y?-1:0)*dir})};
 const draw=()=>{$('#tb').innerHTML=view().map(r=>`<tr><td data-l="Name">${esc(r.participantName)}</td><td data-l="Marks">${r.obtainedMarks}/${r.totalMarks}</td><td data-l="%">${r.percentage}%</td><td data-l="Correct">${r.correct}</td><td data-l="Incorrect">${r.incorrect}</td><td data-l="Submitted">${fmtDate(r.submittedAt)}</td><td data-l="Time">${fmtDur(r.timeTakenSec)}</td><td data-l="Status"><span class="badge ${r.passed?'pass':'fail'}">${r.passed?'Pass':'Fail'}</span></td><td><a href="results.html?id=${r.id}">View</a></td></tr>`).join('')||'<tr><td>No matches</td></tr>'};
 $('#s').oninput=draw;$('#f').onchange=draw;document.querySelectorAll('th[data-k]').forEach(t=>t.onclick=()=>{dir=sk===t.dataset.k?-dir:1;sk=t.dataset.k;draw()});draw();
 $('#ex').onclick=()=>{const h=['Name','Marks','Total','Percentage','Correct','Incorrect','Unanswered','Submitted','Time (s)','Status'],
  l=[h,...view().map(r=>[r.participantName,r.obtainedMarks,r.totalMarks,r.percentage,r.correct,r.incorrect,r.unanswered,r.submittedAt.toDate().toISOString(),r.timeTakenSec,r.passed?'Pass':'Fail'])];
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([l.map(r=>r.map(v=>`"${safe(v).replace(/"/g,'""')}"`).join(',')).join('\n')],{type:'text/csv'}));a.download='results.csv';a.click();toast('CSV exported')};
 const C=window.Chart,ch=[],mk=(i,c)=>ch.push(new C($(i),c)),op={responsive:true,plugins:{legend:{display:false}}};
 const bk=Array(5).fill(0);pc.forEach(p=>bk[Math.min(4,Math.floor(p/20))]++);
 mk('#c1',{type:'bar',data:{labels:['0-20','20-40','40-60','60-80','80-100'],datasets:[{data:bk,backgroundColor:'#4f46e5'}]},options:op});
 const p=rows.filter(r=>r.passed).length;mk('#c2',{type:'doughnut',data:{labels:['Pass','Fail'],datasets:[{data:[p,n-p],backgroundColor:['#16a34a','#dc2626']}]},options:{responsive:true}});
 const days={};rows.forEach(r=>{const k=r.submittedAt.toDate().toLocaleDateString();days[k]=(days[k]||0)+1});mk('#c3',{type:'line',data:{labels:Object.keys(days),datasets:[{data:Object.values(days),borderColor:'#4f46e5'}]},options:op});
 const acc=qids.map(q=>{const a=rows.map(r=>r.breakdown.find(b=>b.questionId===q)).filter(Boolean);return a.length?Math.round(a.filter(b=>b.status==='correct').length/a.length*100):0});
 mk('#c4',{type:'bar',data:{labels:qids.map((_,k)=>'Q'+(k+1)),datasets:[{data:acc,backgroundColor:'#0ea5e9'}]},options:{...op,scales:{y:{max:100}}}});
 window.__cleanup=()=>ch.forEach(c=>c.destroy())}
boot({page:'analytics',render:analytics});
