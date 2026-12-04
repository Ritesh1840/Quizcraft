// Free-plan (Spark) version: no Cloud Functions. Security is enforced by firestore.rules.
import {auth,db,doc,getDoc,getDocs,collection,query,orderBy,setDoc,updateDoc,addDoc,increment,serverTimestamp,Timestamp} from './firebase-config.js';
const E=(code,msg)=>Object.assign(new Error(msg),{code});

export async function publishQuizLocal(quizId){
 const ref=doc(db,'quizzes',quizId),q=await getDoc(ref);
 if(!q.exists()||q.data().creatorUid!==auth.currentUser.uid)throw E('permission-denied','Not your quiz.');
 const [qs,ks]=await Promise.all([getDocs(collection(ref,'questions')),getDocs(collection(ref,'answerKeys'))]);
 if(qs.empty)throw E('failed-precondition','Add at least one question before publishing.');
 const km=new Map(ks.docs.map(k=>[k.id,k.data()]));let total=0;
 for(const d of qs.docs){const x=d.data(),k=km.get(d.id);
  if(!x.text?.trim()||x.options?.length!==4||x.options.some(o=>!String(o).trim()))throw E('failed-precondition','Every question needs text and four options.');
  if(!k||![0,1,2,3].includes(k.correctIndex))throw E('failed-precondition','Every question needs a correct answer.');
  if(!(x.marks>0))throw E('failed-precondition','Marks must be positive.');total+=x.marks}
 await updateDoc(ref,{status:'published',totalMarks:total,questionCount:qs.size,publishedAt:serverTimestamp()});
}

export async function startAttemptRemote(quizId){
 const uid=auth.currentUser.uid,qref=doc(db,'quizzes',quizId),aref=doc(db,'attempts',uid+'_'+quizId),qs=await getDoc(qref);
 if(!qs.exists()||qs.data().status!=='published')throw E('failed-precondition','Quiz is not available.');
 const q=qs.data();if(q.creatorUid===uid)throw E('failed-precondition','You cannot attempt your own quiz.');
 let a=await getDoc(aref);
 if(a.exists()&&a.data().status==='submitted')throw E('already-exists','You already attempted this quiz.');
 if(!a.exists()){
  await setDoc(aref,{uid,quizId,status:'in_progress',answers:{},flagged:[],startedAt:serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+q.timeLimitMinutes*60000)});
  updateDoc(qref,{attemptCount:increment(1)}).catch(()=>{});a=await getDoc(aref)}
 const at=a.data(),snap=await getDocs(query(collection(qref,'questions'),orderBy('order')));
 return {attemptId:aref.id,questions:snap.docs.map(d=>{const {text,options,marks,order}=d.data();return {id:d.id,text,options,marks,order}}),answers:at.answers||{},expiresAtMs:at.expiresAt.toMillis()};
}

export async function submitAttemptRemote(attemptId,answers){
 const uid=auth.currentUser.uid,aref=doc(db,'attempts',attemptId),as=await getDoc(aref);
 if(!as.exists()||as.data().uid!==uid)throw E('permission-denied','Not your attempt.');
 let a=as.data();
 if(a.status==='in_progress'){
  const expired=Date.now()>a.expiresAt.toMillis()+5000;
  await updateDoc(aref,{status:'submitted',answers:expired?a.answers:answers,submittedAt:serverTimestamp(),autoSubmitted:expired});
 }
 const rref=doc(db,'results',attemptId);let have=false;try{have=(await getDoc(rref)).exists()}catch{}
 if(have&&a.status==='submitted')throw E('already-exists','Already submitted.');
 if(have)return {resultId:attemptId};
 a=(await getDoc(aref)).data();
 const qref=doc(db,'quizzes',a.quizId);
 const [qd,qs,ks]=await Promise.all([getDoc(qref),getDocs(collection(qref,'questions')),getDocs(collection(qref,'answerKeys'))]);
 const quiz=qd.data(),km=new Map(ks.docs.map(k=>[k.id,k.data()]));
 let obtained=0,total=0,correct=0,incorrect=0,unanswered=0;
 const breakdown=qs.docs.map(d=>{const q=d.data(),k=km.get(d.id),sel=Number.isInteger(a.answers[d.id])?a.answers[d.id]:null;total+=q.marks;let status='unanswered';
  if(sel===null)unanswered++;else if(sel===k.correctIndex){status='correct';correct++;obtained+=q.marks}else{status='incorrect';incorrect++}
  return {questionId:d.id,selected:sel,status,marks:q.marks,...(quiz.showAnswers?{correctIndex:k.correctIndex,explanation:k.explanation||''}:{})}});
 const percentage=total?Math.round(obtained/total*10000)/100:0,sub=a.submittedAt.toMillis(),end=Math.min(sub,a.expiresAt.toMillis());
 const res={uid,quizId:a.quizId,creatorUid:quiz.creatorUid,quizTitle:quiz.title,participantName:auth.currentUser.displayName||'Anonymous',totalQuestions:qs.size,correct,incorrect,unanswered,totalMarks:total,obtainedMarks:obtained,percentage,passed:percentage>=quiz.passingPercentage,timeTakenSec:Math.max(0,Math.round((end-a.startedAt.toMillis())/1000)),submittedAt:serverTimestamp(),breakdown};
 await setDoc(rref,res);
 addDoc(collection(db,'notifications'),{uid:quiz.creatorUid,message:`${res.participantName} completed "${quiz.title}" (${percentage}%)`,read:false,createdAt:serverTimestamp()}).catch(()=>{});
 return {resultId:attemptId,obtained,total,percentage,passed:res.passed};
}
