# Blinkton, a pixel-art village for your Orca bots

**English** | [한국어](README.ko.md)

Every bot in your [Orca](https://www.onorca.dev) gets a window in the side panel. The light is on while it works, it knocks on the glass when it waits for you, and it leaves a note when it is done. When it rests, it goes out and sits in the village. Notes that are cleared make the village grow, every place gets a regular, flowers bloom and animals drop by.

| Village | Notes | Mail | Guest album | One bot |
|---|---|---|---|---|
| ![Bots at work, others resting outside, and the village tree after 100 days](images/village.en.png) | ![Who waits, and what is done](images/notes.en.png) | ![Requests on their way](images/mail.en.png) | ![Animals that dropped by](images/album.en.png) | ![The last 14 days of a bot](images/bot.en.png) |

## Install

You need Orca 1.4.321 or later.

```
orca plugin install electronicguy97/blinkton
```

Orca stops the first time and lists the access Blinkton asks for. Read it, then run the command Orca prints, the one ending in `--approve`. [Why it needs that much](#why-it-needs-full-access) is explained below.

## First steps

1. Open the panel: click the Blinkton icon in the right sidebar, or run `orca plugin open electronicguy97.blinkton`.
2. Choose English or Korean at the top. You can change it later under **Setup**.
3. Press a window. Orca opens that bot's chat, or its workspace when it can't tell which chat to open.

There is nothing to set up. Your bots move in on their own.

Coming from 0.2? Everything stays, and the regulars you chose are at day 1 of their posts. Coming from 0.1? Bots, looks, teams, notes and everything that was built come along. The alley and the town are one village now. The village tree counts from the day you first opened 0.3. Coming from 0.1 or 0.2 it begins at day 1, because the days before were not recorded.

## The four tabs

- **Village**: one road with houses, and with the places your notes built between them. Bots that ask each other a lot end up in one house; press the sign on its roof to see why, or to change it. Who waits longest for you stands on top. A cup on the sill means the light has been on for 30 minutes or more. With more than six bots there is a search: type a name, press Enter to go to its window, and Enter again to open its chat.
- **Notes**: who has waited for you the longest, and what is done. **Next** takes you from door to door.
- **Mail**: which request or answer is on its way, who asks whom most, and the way of a letter through the village.
- **Setup**: language, looks, nicknames, teams and the sky. Press a bot to see its last 14 days: on which days work finished, failed or was stopped, and when it began to wait for you. Bots without a record for 14 days are listed apart, so you can move out the ones you no longer use. That only hides them here, and you can bring them back.

## Things to do in the village

- **Clear notes.** Opening a chat from Blinkton clears its notes. A failed or stopped one goes only with its own chat; when Orca can no longer tell which chat that was, clear it by hand. Two days after it came, the mail dog takes the note of a finished job along by itself; failed and stopped ones stay until you look. Either way the village grows by the same amount, one new place a day at most. From the second place on you choose which of two comes next.
- **Look at the notice board** on the square when a bird sits on it: something is new. The daily paper made of numbers is there too.
- **Plant flowers.** A flower blooms when the date has changed twice, and never wilts. Pick it and put it on a sill or at a place.
- **Meet twelve animals.** Who comes depends on flowers, places, the sky and whether everybody is resting, never on how much was done. None leaves before you have seen it, and each leaves something behind for you to put out.
- **Watch the places get their regulars.** Once a day the village gives a place to a bot, in the order they moved in, and puts up a post for it: a pennant on the first day, then its job sign, a thing from its room, its name and a lantern, the last on day 28. Only days count, also those when Blinkton is closed, never work. Press a place to choose its regular yourself, or to keep it without one. What a regular brought comes back when you choose it again.
- **Let the village tree grow.** It stands behind the flower bed and needs nothing but time: a sapling on day 1, a young tree on day 14, blossoms on day 45, a swing on day 90, a birdhouse on day 180 and lanterns on day 365. It also grows on days you don't open Blinkton, and what it has once, it keeps. Press it, or look at the notice board, to see how it stands now, from day 14 on beside the first day.
- **Let them sit together.** Bots that finished work together sit side by side when there is room.

There are no points, no streaks and no ranking, nothing is lost on days you don't come, and all of it works without a single bot.

## What it reads

| What | How it is used |
|---|---|
| Names of your bots and workspaces, and whether an agent works, waits or is done | Shown as they are. Names are never translated or changed. Orca's list of agents also holds chat titles and tasks. They arrive with it and are not used. |
| `SOUL.md` in a bot's own folder, or else its `CLAUDE.md` or `AGENTS.md` | Once, when the bot is new, to choose a look. It searches for words about a job and a mood, then drops the text. It reads at most the first 32 KB, and only in `.orca/bots` of your own user folder on this computer. A bot folder that is a link to another place is not read; a link in place of `.orca` or `bots` itself is followed. If there is no file yet, it looks again for five minutes while the panel is open. |
| The last 200 messages between your bots | The `orca` command prints them whole, with titles and texts. Blinkton keeps sender, receiver, kind and time, and drops the rest at once. It reads them when a bot does something, and every five minutes while an answer is awaited and you see the panel. |

An agent in a project gets a window when it first works. Its look comes from the workspace name and the kind of agent, and no file of the project is opened. If your Orca has no bots at all, agents that are already done get a window too.

A look stays as it is when `SOUL.md` changes. **Remake from SOUL**, on the bot's page under Setup, reads it again.

## What it saves

One file on your computer, in Orca's own storage for plugins: names, Orca's ids of workspaces, agents and chat panes (an id may contain the path of a folder), looks, nicknames, teams, notes (when something ended, how, and for which bot, with a short mark for each work so it is counted once), who asked whom how often and when they last did, daily counts for the last 14 days, which bot was the regular of which place and for how many days, the day a bot moved in, Orca's ids of the last questions, chats and runs (to match an answer with its question), flowers, guests and what stands where, and your choice of language and sky. It also keeps the days and times it counts with: when you last opened the village, when a regular was chosen, began and ended, when a place last got a regular by itself, the day you first opened 0.3 or later (quiet bots are looked for from then on, and the village tree counts from it), when a place was last finished, the last day before your computer's clock went back and the day it went back to, when a note was found that came while nobody looked, when an agent's state began, when the last message it counted was sent, when guests came, and when a damaged village was last repaired. The notes you put away last stay there too, with the time. The village as it was before the last changes is kept beside it, as well as what could once not be read, as long as there is room, and the village of 0.1 stays as it was. Titles and texts of messages, and the text of `SOUL.md`, are never saved, logged or shown.

Nothing leaves your computer. There is no network request, no account, no tracking and no model call.

## Why it needs Full access

Only the `orca` command knows who writes to whom, and Orca lets a plugin run a command only with Full access. Be clear about what that means: a plugin with Full access can do anything you can do on your computer. Orca does not hold it back, so you have to trust the code. It is short, has no dependencies and is not minified.

What Blinkton does with it:

- runs `orca orchestration inbox` and `orca agent list`, which only read
- runs `orca bot chats open` when you press a bot or a note
- reads the three guide files named above, in the folders of your bots

It also asks for four permissions: agent status, reading workspaces, changing workspaces (used only to bring a workspace to the front: for an agent that is not a bot, or when a bot's chat is not known or doesn't open) and its own storage.

All of it is in [`worker/`](worker).

## Known limits

- A request without an answer stays on screen for three hours, then its line goes away.
- Orca hands over the last 200 messages. While you cannot see the panel, each panel reads them at most once an hour (one or two `orca` commands), so on a very busy day some older messages are not counted.
- Words in `SOUL.md` are understood in English and Korean. In any other language the look comes from the name.
- It was made and tried on Windows. macOS and Linux are covered by tests of paths and commands only; nobody has run it there yet.
- Work that ends while the panel is closed becomes a note the next time you open it, but only in a chat that Blinkton already knew before and that Orca still lists. However often that chat ended, you get one note, for the last time, and it does not say whether the work succeeded. A chat that began and ended while the panel was closed gets no note.
- A note opens the exact chat. If Orca can no longer tell which chat it was, the bot's workspace opens instead.
- Orca can keep Blinkton open in several workspaces. All of them show one village: what you do in one appears in the others when you come back to them, or within a minute.
- Going back from 0.2 to 0.1 opens the village as it was just before it moved to 0.2. What you did in 0.2 does not show in 0.1, and what you do in 0.1 after going back does not show in 0.2.
- 0.2 opens a village of 0.3 or 0.4 and keeps what it doesn't know. It shows no posts and no village tree. If you choose another regular there, its days begin when you are back.
- The village tree goes by the clock of your computer. If that was ahead when you first opened 0.3 or later, the tree stays a sapling until that day has come.
- The last 14 days hold only what Blinkton knew. What a bot did while it was closed may be missing, so a bot listed without a record may have worked.
- The village gives out places only after Orca has handed over its whole list of workspaces.
- If Orca reports a failure late, a minute or more after it happened, in a chat Blinkton sees for the first time, it gets no note.
- For an agent that is not a bot, a note opens its project folder. If several chats run there, you may see another one, but the note you pressed still counts as read.
- If saving your village fails with an error, the panel says so and tries again every minute while it is open. What changed since the last save may be lost when you close it.
- If the saved village is damaged, Blinkton opens the newest save it can still read, or begins a new village, and says so. What could not be read stays in storage as long as there is room, but Blinkton cannot repair it.
- When Blinkton is open in several workspaces and you close one just after a change, that change may be lost if another one saves at the same moment.

## Remove

```
orca plugin uninstall electronicguy97.blinkton
```

This deletes your village too: looks, nicknames, teams, notes and everything that was built. To keep a copy, first copy the folder `plugins-data/electronicguy97.blinkton` out of Orca's folder:

- Windows: `%APPDATA%\orca`
- macOS: `~/Library/Application Support/orca`
- Linux: `~/.config/orca`

To have it back later, install Blinkton again, turn it off (`orca plugin disable electronicguy97.blinkton`), put the `storage.json` of your copy in that folder, and turn it on again.

## Work on it

```
node tests/serve.mjs    # the panel with made-up bots, in a browser
node tests/run.mjs      # all tests, on Windows with Chrome or Edge and Node.js 22 or later
```

The tests also run the code of the versions before, so they need the tags v0.1.0 and v0.2.0: `git fetch --tags`. A ZIP does not have them.

- `worker/`: the part with Full access
- `panel/village.mjs`: who lives here, what they do, which notes there are
- `panel/rules.mjs`: what makes the village grow; `garden.mjs`, `guests.mjs`, `stays.mjs` and `outings.mjs` beside it: flowers, animals, regulars and who sits where
- `panel/store.mjs`: how it is saved
- `panel/pages/`: the tabs
- `panel/words.mjs`: every text on the screen, in both languages
- `panel/art/`: the pictures, drawn by code
- `demo/`: made-up bots for the browser and the tests

## License

[MIT](LICENSE). The font is [Galmuri](https://github.com/quiple/galmuri) by Lee Minseo, under the [SIL Open Font License 1.1](panel/art/Galmuri-LICENSE.txt).
