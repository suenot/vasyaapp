# Copy notes

Meanings, shortlisted variants and why the winner won, for UI texts.

## Settings > Accounts (v0.28.0, 2026-12-16)

One page lists every account of every network (Telegram, WhatsApp, email, later social networks). It replaces the old Messengers page, which showed only WhatsApp and email.

**Meanings the reader needs**
1. Every account, of every network, is here. Kept: it answers "where is my Telegram account".
2. From here you can open one, add one or remove one. Kept: these are the three actions on the page.
3. Removing works on this device only; the account itself stays with the network. Kept, but only in the remove confirmation, where it matters.
4. Accounts are grouped by network. Dropped from the text: the group headings already show it.

**Section title variants:** Accounts; Your accounts; Accounts and networks; Connected accounts; Networks; Messengers and networks; Profiles; Sign-ins; Logins; Linked accounts.
Winner: "Accounts". It is the shortest, it matches the existing "Add account" button and the account circles, and it still fits when social networks are added. "Messengers" no longer fit because email is not a messenger.

**Description variants**
- "All your accounts in one place. Open one, add a new one or remove one you no longer use." (winner: meanings 1 and 2, nothing else)
- "Telegram, WhatsApp and email accounts on this device." (lists networks, so it goes stale when a network is added)
- "Switch between accounts, add new ones and remove old ones." (misses meaning 1)

**Row action:** Open / Switch / Go to chats / Use. Winner: "Open", because the button opens that account's chats. **Current account badge:** Current / Active / Open now. Winner: "Current"; "Active" reads like an online status.

**Remove confirmation (Telegram):** "Log out of {name} on this device?". It carries meaning 3; the WhatsApp and email confirmations keep their existing texts, which say that saved messages are removed.

**Empty state:** "No accounts yet." The "Add account" button sits right below it.

Translations: all 32 locales, with the register each locale already uses (du/je/tú forms, "você" in pt, "профил" in bg).

## Settings > version line (v0.29.0, 2026-12-17)

Two small lines at the foot of the Settings sidebar, under the remove button: the app build and, in the web version, the server build.

**Meanings the reader needs**
1. Which build is this. Kept: a screenshot or a bug report must map to a release and its changelog entry.
2. Which server build the web client talks to. Kept, web only: the desktop app runs the engine inside itself, so a second number there would mean nothing.
3. Whether an update is available. Dropped: there is no update check yet, and a line that promises one would lie.

**Variants:** "Vasyapp 0.29.0"; "Version 0.29.0"; "v0.29.0"; "Vasyapp v0.29.0 (build 0.29.0)"; "About: Vasyapp 0.29.0"; "App 0.29.0 / Server 0.2.3"; "Vasyapp 0.29.0 · vasya-server 0.2.3" on one line; "Client 0.29.0, server 0.2.3"; "0.29.0"; "Build 0.29.0".
Winner: "Vasyapp 0.29.0" and, below it, "vasya-server 0.2.3". Product names plus numbers are the same in every language, so there is no i18n key and no translation can drift; the names match the changelogs and the release tags, so the line can be searched for as is. "Version" would need 32 translations and says nothing the number does not; a bare "0.29.0" does not say whose version it is once the server line is added; one line with both overflows the 280 px sidebar in long scripts.

**Form:** 11 px, muted, selectable (so it can be copied into a report), written left to right even in Arabic, Hebrew and Persian, aligned to the start side of the sidebar.

## README demo GIF caption (2026-12-21)

One line under the animated GIF at the top of the README. The GIF is recorded from the hero demo on vasya.app, in English only.

**Meanings the reader needs**
1. Telegram, WhatsApp and email sit in one window. Kept: it is the first thing the GIF shows.
2. The agent reads the open chat and drafts a reply, and you are the one who sends it. Kept: it is what sets the app apart, and the second half answers "does the AI write for me".
3. This is a recording of a demo you can click yourself. Kept, with the link.
4. The chats are invented. Kept, as three words: a reader may wonder whose messages these are.
5. The first chat shows a voice message with its transcript. Dropped: the GIF shows it, and the features list covers it.

**Lead variants:** "Telegram, WhatsApp and email in one window, with an agent that drafts your replies."; "One window for every chat, and an agent that reads the open one."; "Your chats from Telegram, WhatsApp and email, with your agent beside them."; "The agent reads the open chat and drafts a reply; you press Enter."; "Read, reply, switch networks: all in one window."; "Every messenger in one window. Your agent drafts, you send."; "One inbox for Telegram, WhatsApp and email. The agent drafts, you decide."; "See it in motion: accounts, chats and the agent dock."; "What a morning in VasyaApp looks like."; "A voice note, a draft from the agent, three networks: the app at work."
Winner: "Telegram, WhatsApp and email in one window. The agent beside the chat reads it and drafts a reply; you send it." It names what the GIF shows in the order it shows it and carries meanings 1 and 2. "One inbox" misleads (email has its own inbox). "What a morning looks like" and "the app at work" are frames the reader did not need.

**Second sentence variants**
- "Recorded from the clickable demo on vasya.app, with invented chats." (winner: meanings 3 and 4 in one line)
- "Try the same demo on vasya.app." (misses meaning 4)
- "The chats are invented; the demo on vasya.app is clickable." (same meanings, reads as two afterthoughts)

## Adding a mailbox without its password (v1.22.0, 2026-12-23)

Two blocks above the password form in Settings > Accounts > Add account > Email. Each shows only when the engine can do it.

**Meanings the reader needs**
1. These are mailboxes you have already set up in Mail, so there is nothing to type. Kept: it is the reason to pick this way.
2. It means the Mac where Vasya runs, not the computer in front of you. Kept: with a server on another Mac the list would otherwise surprise.
3. macOS will ask for permission, once. Kept: the system question comes right after the click, and an unexplained one gets refused.
4. For Google: the sign-in happens in the browser, and the app password from the form below is not needed. Kept.
5. Mail keeps the sign-in and Vasya stores no password. Dropped from the text: "No password" says what matters here, the rest is in the README.
6. Mail has to stay installed, and letters leave through its queue. Dropped here: it does not change the choice; it is in the README.

**Block titles:** Mail on this Mac; From the Mail app; macOS Mail; Apple Mail; Mail.app; Your Mail accounts; Already on this Mac; Import from Mail; Mailboxes in Mail; Mac Mail.
Winner: "Apple Mail". It is a name, so it needs no translation and cannot be read as "any mail"; "this Mac" is wrong when the server is elsewhere; "Import" promises a copy. The second title is "Gmail" for the same reason. The same names mark the accounts in the list ("Apple Mail", "Google").

**Apple Mail text**
- "Mailboxes already set up in Apple Mail on the Mac where Vasya runs. No password: macOS asks once for permission." (winner: meanings 1 to 3)
- "Use the accounts you already have in Mail. macOS will ask you to allow it." (misses meaning 2)
- "Vasya reads and sends through Mail, which keeps your sign-in." (explains how it works, not why to pick it)

**Google text**
- "Google asks for access in your browser. No app password needed." (winner)
- "Sign in on Google's page. Vasya never sees your password." (true, but the reader compares it with the app password below)
- "The easiest way to add Gmail." (says nothing)

**Buttons:** "Show mailboxes" (not "Connect": nothing is added yet), "Add" and "Added", "Sign in with Google" (Google's own wording), "Open the page again" while waiting, because a browser can block the first page. The form below gets the heading "With a password".

Translations: all 32 locales, with the register each locale already uses.

## Install button and its dialog (v1.25.0, 2026-12-23)

An icon at the bottom of the rail and one short dialog, seen before macOS asks for a password.

**Meanings the reader needs**
1. A password window of macOS is about to open, once. Kept: an unexpected password window looks like an attack.
2. What the password gives: browsers trust this one address on this Mac. Kept.
3. Vasyapp does not see the password. Kept: it is the first doubt.
4. The browser was started before the address was trusted and has to be quit. Kept, only in that state.
5. How certificates and authorities work. Dropped: it does not change the choice; it is in the deploy README.

**Button variants:** "Install app"; "Install Vasyapp"; "Install"; "Add to Dock"; "Get the app"; "Open as an app"; "Install page as app"; "Use as an app"; "Make it an app"; "Add to desktop". Winner: "Install app", the words Chrome uses for the same action. "Add to Dock" is Safari's name for something else; "Get the app" suggests a download.

**Trust text variants:** "Trust this address to install"; "Your Mac password is needed to install"; "One password and the app is ready"; "macOS will ask for your Mac password once. After that your browsers trust Vasyapp's address on this Mac. Vasyapp does not see the password." Winner: the last one, which carries meanings 1 to 3 in that order; the others leave out who asks or why.

**Last 30 days of the certificate, installed app:** "Renew the address certificate", because "Install app" is wrong in an app that is already installed.

## YouTube comments (v1.31.0, 2026-12-24)

A channel's comments sit in the same app as private chats. The reader has just left a private conversation and can take a comment thread for one more.

**Meanings the reader needs**
1. What you write here is read by everyone. Kept, and said twice: in the note before sign-in and beside the field where the reply is written.
2. This list holds comments, not messages to you. Kept: the heading of the list.
3. Whose comments: those under the videos of the channel you choose at sign-in. Kept: one Google login can have several channels.
4. A comment cannot be taken back from the people who have already read it. Dropped: true, but meaning 1 already makes the reader careful.
5. Vasya checks for new comments every three minutes. Dropped here: it does not change what the reader does.

**Heading of the list:** "Public comments" (winner: meanings 1 and 2 in two words); "Comments"; "YouTube comments"; "Public"; "Comments on your videos"; "Under your videos"; "Public threads"; "Open to everyone"; "Channel comments"; "Discussion". "Comments" alone leaves out meaning 1; "Public" alone does not say what is in the list. The same two words stand under YouTube in the add-account menu, where the other networks say "Messages of your personal account".

**Line above the field:** "Everyone can read your replies" (winner: says who, in everyday words); "Replies are public"; "Your reply will be public"; "This is a public thread"; "Visible to everyone on YouTube"; "You are replying in public"; "Not a private chat"; "Anyone can see this"; "Posted publicly as your channel"; "Public reply". "Replies are public" is shorter, but "public" is the word people skip.

**Field:** "Write a public reply..." in place of "Write a message...": it is read at the moment of typing.

**Note before sign-in:** "Sign in with Google and choose your channel. You will see the comments under its videos here. Your replies are public: everyone can read them." (winner: what to do, what appears, what to be careful with). "Answer your viewers without leaving Vasya." says none of the three.

Translations: all 32 locales, with the register each locale already uses.

## Facebook note before sign-in (v1.32.0, 2026-12-24)

One line under the network's name, read just before a browser window opens.

**Meanings the reader needs**
1. Facebook can ask for a PIN in the middle of the sign-in, and the window waits for the answer. Kept: people who never used the PIN think that something broke.
2. The PIN can be skipped. Kept: otherwise a forgotten PIN looks like the end of the road.
3. A chat opened here is marked as read on Facebook. Kept, in the words the note for X already uses.
4. Without the PIN, older encrypted messages have no text. Dropped here: Facebook's own dialog says so at the moment of the choice.
5. Message requests are not listed. Dropped here: it matters later and to few; it is in the README.

**Variants for 1 and 2:** "Facebook may also ask for the PIN of your encrypted chats in that window; you can continue without it." (winner: when, what for, and the way out); "Facebook also asks for your chat PIN in that window."; "Have your Messenger PIN at hand."; "You may need your Messenger PIN."; "If Facebook asks for a PIN, enter it or skip it."; "The PIN is optional."; "Facebook can ask to restore encrypted chats."; "Restore your encrypted chats with a PIN, or skip it."; "Enter the PIN to see older encrypted messages."; "A PIN brings back your encrypted chats." The second one is wrong for accounts without a PIN; the short ones do not say which PIN.

Translations: all 32 locales, with the register each locale already uses.

## Posts (v1.34.0, 2026-12-27)

The window where a post is written, and the lines that say what became of it.

**Meanings the reader needs**
1. A post goes out under a certain account, and others see it. Kept, as a question before the last click: a message has one reader, a post has many.
2. Publishing takes minutes, and the window is not needed for it. Kept: otherwise people wait, or think that something hangs.
3. Published, with a link. Kept.
4. Not published, and why. Kept, with the network's own reason; the draft stays.
5. The network did not confirm. Kept, apart from "not published": here a second try can publish the post twice.
6. The browser that does the work, its limits and its log. Dropped: nothing for the reader to do.

**Menu item and title:** "New Post" (winner: in line with "New Group" and "New Channel" beside it); "Publish"; "Write a Post"; "Create Post"; "Post"; "Share"; "New Publication"; "Post to Networks"; "Compose"; "Publish a Post". "Share" reads as forwarding, "Compose" as an email.

**Question before publishing:** "Publish on {network} as {account}?" (winner: where and under whose name, meaning 1); "Publish this post?"; "Ready to publish?"; "Post now?"; "Send to {network}?"; "Publish as {account}?"; "This will be public. Continue?"; "Are you sure?"; "Confirm publishing"; "Publish for everyone?". Under it, only for a public post: "Everyone will see this post."

**Not confirmed:** says that the network did not confirm, that the post may be there, and to look at the profile before publishing again. "Something went wrong" and "Unknown status" leave out the one thing to do.

Translations: all 32 locales, with the register each locale already uses.
