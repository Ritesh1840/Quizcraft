# QuizCraft – Online Quiz & Assessment Platform
Vanilla JS (ES modules) + Firebase Auth, Firestore, Cloud Functions. Multi-page, responsive, light/dark.

## Pages
index (landing) · login · register · forgot-password · dashboard (overview) · my-quizzes · create-quiz · edit-quiz · question-manager · available-quizzes · quiz-details · attempt-quiz · results (list of attempts, or one result with `?id=`) · analytics (list, or one quiz with `?id=`) · profile (profile + settings)

## Data model
- `users/{uid}`; `notifications/{id}` (written by functions only)
- `quizzes/{quizId}` public metadata (creatorUid, status, timeLimitMinutes, passingPercentage, showAnswers, totalMarks, questionCount, attemptCount)
  - `questions/{qid}` text, options[4], marks, order (no answers)
  - `answerKeys/{qid}` correctIndex, explanation (creator-only)
- `attempts/{id}` created and submitted only by functions; client may update only `answers`/`flagged` while in progress
- `results/{attemptId}` written only by functions; readable by participant and quiz creator

## Setup
1. Firebase Console: create a project, enable **Email/Password** auth and **Firestore**; upgrade to **Blaze** (needed for Cloud Functions).
2. Add a Web app and paste its config into `js/firebase-config.js`.
3. `npm i -g firebase-tools && firebase login && firebase use <project-id>`
4. `cd functions && npm install && cd ..`
5. `firebase deploy --only firestore,functions` (rules, indexes, functions)
6. Local test: `npx serve .` (ES modules need http://) or `firebase emulators:start`. Deploy site: `firebase deploy --only hosting`.
7. Add your domain (and `localhost`) under Authentication > Settings > Authorized domains.

## Callable functions
`publishQuiz`, `startAttempt` (returns questions without answers), `submitAttempt` (server-side grading, duplicate and expiry protection, creator notification).

## Testing checklist
- [ ] Register, log out, log in, reset password; opening `dashboard.html` logged out redirects to login
- [ ] Create quiz → add/edit/duplicate/reorder/delete questions → publish (fails with zero questions)
- [ ] Second account: quiz appears in Available; start, answer, refresh (answers persist), submit; second submit rejected
- [ ] Let the timer expire → auto-submit; creator cannot attempt own quiz
- [ ] Participant console: reading `quizzes/{id}/answerKeys` and writing `attempts` status are denied
- [ ] Creator analytics: charts, filters, leaderboard, CSV; another account cannot open that quiz's analytics
- [ ] Check at 360px, 768px, 1280px, in light and dark mode

## Notes
Participant email is not stored or shown. Leaderboard is visible to creators only (results are private by rule). Dashboards load up to 60 quizzes with client-side "show more".

## FREE PLAN (Spark) MODE - no Cloud Functions needed
This build grades in the browser and relies on `firestore.rules` for security (one attempt per user via id `uid_quizId`, answers locked after submit, answer keys readable only after submitting). Setup on a phone:
1. Firebase Console > Authentication > enable Email/Password. Firestore > Create database.
2. Firestore > **Rules** tab > paste the whole `firestore.rules` file > **Publish**.
3. Firestore > **Indexes** > create the 3 composite indexes (see index guide), or tap the link in the first error.
4. Paste your web config into `js/firebase-config.js` and host the folder (Firebase Hosting, or any static host).
Limitation: because grading runs in the participant's browser, a technically skilled user could forge their own score. For high-stakes exams, use the `functions/` folder on the Blaze plan (it is kept as an optional secure grader).
