const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
admin.initializeApp();
const db = admin.firestore();
const { FieldValue, Timestamp } = admin.firestore;
const GRACE_MS = 5000;

function requireAuth(req) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in required.');
  return req.auth.uid;
}

/** Publish: validates the quiz has valid questions + answer keys, then recomputes totals. */
exports.publishQuiz = onCall(async (req) => {
  const uid = requireAuth(req);
  const ref = db.doc(`quizzes/${req.data.quizId}`);
  const quiz = await ref.get();
  if (!quiz.exists || quiz.data().creatorUid !== uid) throw new HttpsError('permission-denied', 'Not your quiz.');
  const [qs, keys] = await Promise.all([ref.collection('questions').get(), ref.collection('answerKeys').get()]);
  if (qs.empty) throw new HttpsError('failed-precondition', 'Add at least one question.');
  const keyMap = new Map(keys.docs.map(d => [d.id, d.data()]));
  let total = 0;
  for (const q of qs.docs) {
    const d = q.data(), k = keyMap.get(q.id);
    if (!d.text?.trim() || !Array.isArray(d.options) || d.options.length !== 4 || d.options.some(o => !String(o).trim()))
      throw new HttpsError('failed-precondition', 'Every question needs text and four options.');
    if (!k || ![0, 1, 2, 3].includes(k.correctIndex)) throw new HttpsError('failed-precondition', 'Every question needs a correct answer.');
    if (!(d.marks > 0)) throw new HttpsError('failed-precondition', 'Marks must be positive.');
    total += d.marks;
  }
  await ref.update({ status: 'published', totalMarks: total, questionCount: qs.size, publishedAt: FieldValue.serverTimestamp() });
  return { totalMarks: total, questionCount: qs.size };
});

/** Start (or resume) an attempt. Returns questions WITHOUT answer keys. */
exports.startAttempt = onCall(async (req) => {
  const uid = requireAuth(req);
  const { quizId } = req.data;
  const quizRef = db.doc(`quizzes/${quizId}`);
  const quiz = await quizRef.get();
  if (!quiz.exists || quiz.data().status !== 'published') throw new HttpsError('failed-precondition', 'Quiz is not available.');
  const q = quiz.data();
  if (q.creatorUid === uid) throw new HttpsError('failed-precondition', 'You cannot attempt your own quiz.');

  const existing = await db.collection('attempts').where('uid', '==', uid).where('quizId', '==', quizId).get();
  const now = Date.now();
  const open = existing.docs.find(d => d.data().status === 'in_progress' && d.data().expiresAt.toMillis() + GRACE_MS > now);
  const attemptId = open ? open.id : await (async () => {
    if (existing.docs.some(d => d.data().status === 'submitted')) throw new HttpsError('already-exists', 'You already attempted this quiz.');
    const ref = db.collection('attempts').doc();
    await ref.set({
      uid, quizId, status: 'in_progress', answers: {}, flagged: [],
      startedAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(now + q.timeLimitMinutes * 60000),
    });
    await quizRef.update({ attemptCount: FieldValue.increment(1) });
    return ref.id;
  })();

  const snap = await quizRef.collection('questions').orderBy('order').get();
  const questions = snap.docs.map(d => { const { text, options, marks, order } = d.data(); return { id: d.id, text, options, marks, order }; });
  const attempt = (await db.doc(`attempts/${attemptId}`).get()).data();
  return { attemptId, questions, answers: attempt.answers, expiresAtMs: attempt.expiresAt.toMillis() };
});

/** Grade on the server. Idempotent via transaction. Also used for auto-submit on timeout. */
exports.submitAttempt = onCall(async (req) => {
  const uid = requireAuth(req);
  const attemptRef = db.doc(`attempts/${req.data.attemptId}`);
  return db.runTransaction(async (tx) => {
    const aSnap = await tx.get(attemptRef);
    if (!aSnap.exists) throw new HttpsError('not-found', 'Attempt not found.');
    const a = aSnap.data();
    if (a.uid !== uid) throw new HttpsError('permission-denied', 'Not your attempt.');
    if (a.status === 'submitted') throw new HttpsError('already-exists', 'Already submitted.');

    const expired = Date.now() > a.expiresAt.toMillis() + GRACE_MS;
    // After expiry, grade only what was already autosaved; ignore late client payload.
    const answers = expired ? a.answers : { ...a.answers, ...(req.data.answers || {}) };

    const quizRef = db.doc(`quizzes/${a.quizId}`);
    const [quizSnap, keys, qs] = await Promise.all([
      tx.get(quizRef), tx.get(quizRef.collection('answerKeys')), tx.get(quizRef.collection('questions')),
    ]);
    const quiz = quizSnap.data();
    const keyMap = new Map(keys.docs.map(d => [d.id, d.data()]));
    let obtained = 0, total = 0, correct = 0, incorrect = 0, unanswered = 0;
    const breakdown = qs.docs.map(d => {
      const q = d.data(), k = keyMap.get(d.id);
      const sel = Number.isInteger(answers[d.id]) ? answers[d.id] : null;
      total += q.marks;
      let status = 'unanswered';
      if (sel === null) unanswered++;
      else if (sel === k.correctIndex) { status = 'correct'; correct++; obtained += q.marks; }
      else { status = 'incorrect'; incorrect++; }
      return { questionId: d.id, selected: sel, status, marks: q.marks,
               ...(quiz.showAnswers ? { correctIndex: k.correctIndex, explanation: k.explanation || '' } : {}) };
    });
    const percentage = total ? Math.round((obtained / total) * 10000) / 100 : 0;
    const submittedMs = Math.min(Date.now(), a.expiresAt.toMillis());
    const userSnap = await tx.get(db.doc(`users/${uid}`));

    tx.update(attemptRef, { status: 'submitted', answers, submittedAt: FieldValue.serverTimestamp(), autoSubmitted: expired });
    tx.set(db.doc(`results/${attemptRef.id}`), {
      uid, quizId: a.quizId, creatorUid: quiz.creatorUid, quizTitle: quiz.title,
      participantName: userSnap.data()?.name || 'Anonymous',
      totalQuestions: qs.size, correct, incorrect, unanswered,
      totalMarks: total, obtainedMarks: obtained, percentage,
      passed: percentage >= quiz.passingPercentage,
      timeTakenSec: Math.round((submittedMs - a.startedAt.toMillis()) / 1000),
      submittedAt: FieldValue.serverTimestamp(), breakdown,
    });
    tx.set(db.collection('notifications').doc(),{uid:quiz.creatorUid,message:`${userSnap.data()?.name||'Someone'} completed "${quiz.title}" (${percentage}%)`,read:false,createdAt:FieldValue.serverTimestamp()});
    return { resultId: attemptRef.id, obtained, total, percentage, passed: percentage >= quiz.passingPercentage };
  });
});
