# The day the ledger goes live

For James. Do these in order, on a day with an hour to spare. Nothing here deletes an old record.

## Before

1. Open Dredda on every device you use and wait until it shows nothing waiting to save. Record nothing more in the old app from here.
2. Make a full backup (Settings, Export) and keep it somewhere that is not this computer.
3. If that backup is newer than the one that was tried, try it again: `npm run ledger:try -- Audit/private/<the new zip> Audit/private/answers.json`. It should end with "0 differences with no reason, 0 questions". If there are questions, the move screen asks them too.

## Put it live

Do both at one sitting. Between them the app cannot save: the old app because the old collections are read only, the new one because its rules are not there yet.

1. Merge, without pushing: `git checkout main`, then `git merge build/ledger`.
2. The rules and indexes: `firebase deploy --only firestore:rules,firestore:indexes --project dredda-2bcb5`. This lets people use `ledgers`, and makes the old money collections read only.
3. The app: `git push`. If your host does not build on a push, deploy it the way you usually do.

## Move your records

1. Sign in on one device only. If the old app still shows, close it and open it again.
2. Press Download for a last backup, then choose `Audit/private/answers.json`. It should say nothing is left to answer.
3. Press Move my records and keep the page open. It took under half a minute in the rehearsal.
4. If it stops half way, open the app again. It clears what it wrote and starts from the beginning.
5. If it says the records do not match, nothing was opened and your old records are as they were. Save the report and stop there.

## After

1. Count two or three wallets and compare them with what Dredda says.
2. Open Budget for last month and this month, one debt and one investment.
3. Open Dredda on your other devices. Each finds the ledger by itself.
4. Other people with an account are asked to move the same way when they next sign in.

## To go back

Before the move: put the old rules back (`git checkout 5bacb2d -- firestore.rules`, deploy them, then restore the file) and deploy the version before.

After the move: the same, and the old app shows the old records as they were on the day. Anything recorded since is only in the ledger, so make a full backup first.
