# Named lists

A list can have a name, such as `/groceries`, `/shopping` or `/presents`. Save it on one
device, load it on another, and share it with other people. Choose **Lists** at the top of
the page; once a list has a name, the button shows it, with • when there are changes you
have not saved.

Names are kept on [hashbin.org](https://hashbin.org), on your own account, and are private
to that account and the people you invite. Todo reaches it through
[devicebasedauth.org](https://devicebasedauth.org), which keeps the keys: this app never
sees them.

## Save and load

1. Choose **Lists**, type a name, and choose **Save** or **Load**.
2. The first time, connect the device: review what Todo may do, then approve it on
   devicebasedauth.org. Your account there needs to be linked to your HashBin account, with
   some money on it. Approve each device once.
3. A new name shows its price before it is bought.

Nothing is saved or loaded by itself. **Load** replaces what is in the editor; if a named
list has unsaved changes it asks first, and Back returns to what you had.

| What | Cost |
| --- | --- |
| A new name | 12¢ for 12 months, shown first |
| Saving a new version | 1¢ for a list of ordinary size; over 2¢ it asks first |
| Loading, looking, inviting | Free |

Todo can spend at most $1 a day and $5 a month; you can set less when you approve it. Each
saved version is kept for 24 months. HashBin allows 60 changes of names a day on an account.

## When someone else saved first

Every save says which version it started from. If the name holds a newer one, HashBin
refuses the save, so a version you have not seen is never overwritten.

- **Different tasks changed:** both sets of changes are combined and saved, and a message
  says who saved the other version and what came in.
- **The same task changed, or the two do not fit together:** nothing is saved. A message
  shows both versions and you choose **Keep mine**, **Keep theirs**, **Edit by hand…** or
  **Not now**.

Lists are combined line by line, then read again as tasks. The result is used only if it
has exactly the tasks both sides ended up with and no new problems: not two tasks with one
name, or a task waiting for one the other side deleted. Where you both chose different
settings, such as the view, yours is kept; two different formats are a clash.

A list that was never loaded from the name, saved over one that exists, always asks.

## Other people

1. The owner opens **Share, people and earlier versions**, chooses **Show people and
   versions**, then **Invite someone…**.
2. Send the link and the code separately. Together they admit one account, once, within 7
   days. The code is never in the link, because links end up in histories and logs. Five
   wrong codes end the invitation.
3. The other person opens the link, types the code and the name the others will see beside
   their changes, and chooses **Join**. They can call the list something else on their
   account.

Everyone saves from their own account and pays for their own saves. The owner pays for the
name, can remove anyone, and their account's daily limit covers everyone's changes. Someone
removed can no longer load or save it, but keeps what they loaded.

A saved version has an address made from its content. Anyone who has that address can read
that version, so do not put secrets in a list.

Earlier versions (up to 20) are listed in the same place. Putting one in the editor changes
nothing until you save it.

## Links

`#n1.groceries` opens the dialog with `/groceries` filled in, on whichever account the
reader has. `#n1.groceries~<invitation>` is an invitation. Opening either contacts nothing
until **Load** or **Join** is chosen.

## The shared address

`curtcox.github.io` also serves other apps by the same author. Browsers treat them as one
site, so they could use the approval you give Todo; the approval says so. The spending
limits apply to all of it.
