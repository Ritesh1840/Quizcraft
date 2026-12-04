import {boot} from './utils.js';
import {auth,db} from './firebase-config.js';
import {signInWithEmailAndPassword,createUserWithEmailAndPassword,updateProfile,sendPasswordResetEmail,doc,setDoc,updateDoc,serverTimestamp,signOut} from './firebase-config.js';
import {$,esc,toast,errMsg} from './utils.js';
const shell=(t,body)=>`<div class="authwrap"><form class="card auth" novalidate><h1>QuizCraft</h1><p class="mut">${t}</p>${body}<p class="err" role="alert"></p><button class="btn" style="width:100%">Continue</button></form></div>`;
const f=(id,l,type='text',x='')=>`<label for="${id}">${l}</label><input id="${id}" name="${id}" type="${type}" ${x} required>`;
function wire(root,fn){const form=$('form',root);form.onsubmit=async e=>{e.preventDefault();const b=$('.btn',form);$('.err',form).textContent='';
 try{if(!form.checkValidity())throw{message:'Please fill in all fields correctly.'};b.disabled=true;await fn(Object.fromEntries(new FormData(form)))}catch(x){$('.err',form).textContent=errMsg(x)}b.disabled=false}}
export function login(root){root.innerHTML=shell('Sign in to your account',f('email','Email','email','autocomplete=email')+f('password','Password','password','autocomplete=current-password')+'<p><a href="forgot-password.html">Forgot password?</a> · <a href="register.html">Create account</a></p>');
 wire(root,d=>signInWithEmailAndPassword(auth,d.email,d.password))}
export function register(root){root.innerHTML=shell('Create your account',f('name','Full name','text','minlength=2')+f('email','Email','email')+f('password','Password (min 6)','password','minlength=6')+f('confirm','Confirm password','password')+'<p><a href="login.html">Already registered? Sign in</a></p>');
 wire(root,async d=>{if(d.password!==d.confirm)throw{message:'Passwords do not match.'};
  window.__registering=true;let user;try{({user}=await createUserWithEmailAndPassword(auth,d.email,d.password));await updateProfile(user,{displayName:d.name.trim()});
  await setDoc(doc(db,'users',user.uid),{uid:user.uid,name:d.name.trim(),email:d.email,createdAt:serverTimestamp()});location.href='dashboard.html'}catch(e){window.__registering=false;throw e}})}
export function forgot(root){root.innerHTML=shell('We will email you a reset link',f('email','Email','email')+'<p><a href="login.html">Back to sign in</a></p>');
 wire(root,async d=>{await sendPasswordResetEmail(auth,d.email);toast('Reset email sent. Check your inbox.')})}
export const logout=()=>signOut(auth);
const pg=document.body.dataset.page,F={login,register,forgot};
if(F[pg])boot({page:pg,pub:true,render:F[pg]});
