# The day the ledger goes live

For James. Do these in order, on a day with an hour to spare. Nothing here deletes an old record.

## Before

1. Open Dredda on every device you use and wait until it shows nothing waiting to save. Record nothing more in the old app from here.
2. Make a full backup (Settings, Export) and keep it somewhere that is not this computer.
3. If that backup is newer than the one that was tried, try it again: `npm run ledger:try -- Audit/private/<the new zip> Audit/private/answers.json`. It should end with "0 differences with no reason, 0 questions". If there are questions, the move screen asks them too.

Everyone else's records move by themselves the first time they open the new app: one progress bar, no questions. Yours has answers of its own, so you move first, from your computer, **before** the push. If you push first, the app moves your records without your answers.

## Put it live

The old app goes on saving for everyone who has not moved, so nobody is stopped between these steps. Yours closes the moment your own move starts.

1. Merge, without pushing: `git checkout main`, then `git merge build/ledger`.
2. The rules and indexes: `firebase deploy --only firestore:rules,firestore:indexes --project dredda-2bcb5`. This lets people use `ledgers`, and closes a person's old money records once they have moved.
3. Your own records, with the new app running on your computer:
   1. `NEXT_PUBLIC_MOVE_ANSWERS=true npm run dev`, then open http://localhost:3000 and sign in with your own account.
   2. Choose `Audit/private/answers.json`. The bar starts by itself and takes under a minute.
   3. Look at two or three wallets, Budget, one debt and one investment. Then stop the app in the terminal (Ctrl C).
4. The app: `git push`. If your host does not build on a push, deploy it the way you usually do.

If step 3 says it did not finish, nothing was opened and your records are as they were. Save what was found, do not push, and go back (below).

## After

1. Count two or three wallets and compare them with what Dredda says.
2. Open Budget for last month and this month, one debt and one investment.
3. Open Dredda on your other devices. Each finds the ledger by itself.
4. Other people see "Updating Dredda" with a bar, once. What their old records left open is settled without changing a balance, and listed in Settings, Unexplained money, under Worth a look.

## Other people, with the app already installed

- They do nothing. The app fetches the new version by itself when it is opened online. Opened a first time it may still show the old one: the new one shows the next time it is opened.
- Until then the old app goes on working and saving, online and offline.
- On the new version they sign in or enter their PIN as usual, see "Updating Dredda" with one bar, and land on Home. What their phone recorded offline is sent first.
- Someone with two devices should open Dredda online on both before moving. What a second device recorded offline and never sent is refused once the first has moved.

## To go back

Before the move: put the old rules back (`git checkout 5bacb2d -- firestore.rules`, deploy them, then restore the file) and deploy the version before.

After the move: the same, and the old app shows the old records as they were on the day. Anything recorded since is only in the ledger, so make a full backup first.
