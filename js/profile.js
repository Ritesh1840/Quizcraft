import {boot} from './utils.js';
import {auth,db,updateProfile,doc,updateDoc} from './firebase-config.js';
import {$,esc,toast,errMsg} from './utils.js';
export function profile(root){const u=auth.currentUser,dark=document.documentElement.dataset.theme==='dark';
 root.innerHTML=`<h1>Profile & Settings</h1><form class="card" style="max-width:480px"><label for="name">Name</label><input id="name" name="name" value="${esc(u.displayName)}" required minlength="2"><label>Email</label><input value="${esc(u.email)}" disabled><p class="err"></p><button class="btn">Save profile</button></form>
 <div class="card row between" style="max-width:480px"><span>Dark mode</span><button class="btn ghost" id="th">${dark?'Switch to light':'Switch to dark'}</button></div>`;
 $('form',root).onsubmit=async e=>{e.preventDefault();const n=new FormData(e.target).get('name').trim();if(n.length<2)return $('.err',root).textContent='Name is too short.';
  try{await updateProfile(u,{displayName:n});await updateDoc(doc(db,'users',u.uid),{name:n});toast('Profile updated')}catch(x){toast(errMsg(x),'err')}};
 $('#th',root).onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=t;localStorage.theme=t;profile(root)}}
boot({page:'profile',render:profile});
