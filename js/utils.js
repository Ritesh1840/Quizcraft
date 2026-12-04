import {auth,db,onAuthStateChanged,signOut,collection,getDocs,query,where,writeBatch} from './firebase-config.js';
export const $=(s,r=document)=>r.querySelector(s);
export const $$=(s,r=document)=>[...r.querySelectorAll(s)];
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const icons=()=>window.lucide&&window.lucide.createIcons();
export const skeleton=(n=3)=>`<div class="grid">${'<div class="card sk"></div>'.repeat(n)}</div>`;
export const empty=(i,t,s='')=>`<div class="empty"><i data-lucide="${i}"></i><h3>${esc(t)}</h3><p>${s}</p></div>`;
export const fmtDate=t=>t?.toDate?t.toDate().toLocaleString([],{dateStyle:'medium',timeStyle:'short'}):'—';
export const fmtDur=s=>`${Math.floor(s/60)}m ${String(s%60).padStart(2,'0')}s`;
export const debounce=(f,ms)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>f(...a),ms)}};
export function toast(msg,type='ok'){const t=document.createElement('div');t.className='toast '+type;t.textContent=msg;t.setAttribute('role','status');$('#toasts').append(t);setTimeout(()=>t.remove(),3500)}
export function confirmDialog(title,body,ok='Confirm',danger=false){return new Promise(res=>{const d=document.createElement('dialog');
 d.innerHTML=`<h3>${esc(title)}</h3><p>${body}</p><div class="row end"><button class="btn ghost" value="n">Cancel</button><button class="btn ${danger?'danger':''}" value="y">${esc(ok)}</button></div>`;
 d.addEventListener('click',e=>{const v=e.target.value;if(v){d.close();d.remove();res(v==='y')}});
 d.addEventListener('cancel',()=>{d.remove();res(false)});document.body.append(d);d.showModal()})}
export const errMsg=e=>({'auth/invalid-credential':'Wrong email or password.','auth/email-already-in-use':'Email already registered.','auth/weak-password':'Password must be at least 6 characters.','auth/network-request-failed':'Network error. Check your connection.','unavailable':'You appear to be offline.'}[e.code]||e.message||'Something went wrong.');

document.documentElement.dataset.theme=localStorage.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
const NAV=[['dashboard.html','Overview','layout-dashboard'],['my-quizzes.html','My Quizzes','file-text'],['available-quizzes.html','Available Quizzes','compass'],['results.html','Attempted','check-circle'],['analytics.html','Analytics','bar-chart-3'],['profile.html','Profile & Settings','user']];
const GROUP={'create-quiz':'my-quizzes','edit-quiz':'my-quizzes','question-manager':'my-quizzes','quiz-details':'available-quizzes','attempt-quiz':'available-quizzes'};
const shell=(u,page,focus)=>{const g=GROUP[page]||page;return `<div class="shell ${focus?'focus':''}"><div id="bd"></div><aside id="sb"><a class="brand" href="dashboard.html"><i data-lucide="graduation-cap"></i>QuizCraft</a><nav aria-label="Main">${NAV.map(([h,l,i])=>`<a href="${h}" class="${h.startsWith(g)?'on':''}"><i data-lucide="${i}"></i>${l}</a>`).join('')}</nav><div class="me"><b>${esc(u.displayName||'User')}</b><small>${esc(u.email)}</small></div><button class="btn ghost" id="lo"><i data-lucide="log-out"></i>Log out</button></aside><div class="main"><header><button class="btn ghost icon" id="mb" aria-label="Open menu"><i data-lucide="menu"></i></button><a class="brand sm" href="dashboard.html">QuizCraft</a><span style="flex:1"></span><button class="btn ghost icon" id="th" aria-label="Toggle dark mode"><i data-lucide="moon"></i></button><div class="bellw"><button class="btn ghost icon" id="bell" aria-label="Notifications"><i data-lucide="bell"></i><em id="bc" hidden></em></button><div id="np" class="card" hidden></div></div></header><main id="view">${skeleton(2)}</main></div></div>`};
async function wire(){const sh=$('.shell');$('#mb').onclick=()=>sh.classList.toggle('open');$('#bd').onclick=()=>sh.classList.remove('open');$('#lo').onclick=()=>signOut(auth);
 $('#th').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=t;localStorage.theme=t};
 let notes=[];try{notes=(await getDocs(query(collection(db,'notifications'),where('uid','==',auth.currentUser.uid)))).docs.map(d=>({ref:d.ref,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)).slice(0,10)}catch{}
 const un=notes.filter(n=>!n.read).length;if(un){$('#bc').hidden=false;$('#bc').textContent=un}
 $('#bell').onclick=()=>{const p=$('#np');p.hidden=!p.hidden;if(p.hidden)return;
  p.innerHTML=notes.length?notes.map(n=>`<p class="${n.read?'':'unread'}">${esc(n.message)}<small>${fmtDate(n.createdAt)}</small></p>`).join(''):'<p class="mut">No notifications yet.</p>';
  const f=notes.filter(n=>!n.read);if(f.length){const b=writeBatch(db);f.forEach(n=>{b.update(n.ref,{read:true});n.read=true});b.commit().catch(()=>{});$('#bc').hidden=true}}}
export function boot({page,pub=false,focus=false,render}){
 const app=$('#app');addEventListener('offline',()=>toast('You are offline.','err'));addEventListener('online',()=>toast('Back online.'));
 onAuthStateChanged(auth,async user=>{
  const file=location.pathname.split('/').pop()||'index.html';
  if(!pub&&!user)return location.replace('login.html?next='+encodeURIComponent(file+location.search));
  if(pub&&user){if(window.__registering)return;const n=new URLSearchParams(location.search).get('next');return location.replace(/^[\w-]+\.html(\?[\w=&%-]*)?$/.test(n||'')?n:'dashboard.html')}
  let root=app;if(user){app.innerHTML=shell(user,page,focus);root=$('#view');wire()}else app.innerHTML='';
  try{await render(root,new URLSearchParams(location.search).get('id'))}catch(e){root.innerHTML=empty('alert-triangle','Something went wrong',esc(errMsg(e)))}
  icons()})}
