# Blinkton, a pixel-art alley for your Orca bots

**English** | [한국어](README.ko.md)

Every bot in your [Orca](https://www.onorca.dev) gets a window in the side panel. The light is on while it works, it knocks on the glass when it waits for you, and it leaves a note when it is done. Put the notes away and a town grows.

| Alley | Notes | Mail | Town |
|---|---|---|---|
| ![Bots in houses, team by team](images/alley.en.png) | ![Who waits, and what is done](images/notes.en.png) | ![Requests on their way](images/mail.en.png) | ![What grew from the notes](images/town.en.png) |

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

## The five tabs

- **Alley**: who works, waits and rests. Bots that ask each other a lot end up in one house; press the sign on its roof to see why, or to change it. A cup on the sill means the light has been on for 30 minutes or more. With more than six bots there is a search.
- **Notes**: who has waited for you the longest, and what is done. **Next** takes you from door to door.
- **Mail**: which request or answer is on its way, and who asks whom most.
- **Town**: what your notes built, what comes next, and a small daily paper made of numbers.
- **Setup**: language, looks, nicknames, teams and the sky.

## What it reads

| What | How it is used |
|---|---|
| Names of your bots and workspaces, and whether an agent works, waits or is done | Shown as they are. Names are never translated or changed. Orca's list of agents also holds chat titles and tasks. They arrive with it and are not used. |
| `SOUL.md` in a bot's own folder, or else its `CLAUDE.md` or `AGENTS.md` | Once, when the bot is new, to choose a look. It searches for words about a job and a mood, then drops the text. It reads at most the first 32 KB, and only in `.orca/bots` of your own user folder on this computer. A bot folder that is a link to another place is not read. If there is no file yet, it looks again for five minutes while the panel is open. |
| The last 200 messages between your bots | The `orca` command prints them whole, with titles and texts. Blinkton keeps sender, receiver, kind and time, and drops the rest at once. |

An agent in a project gets a window when it first works. Its look comes from the workspace name and the kind of agent, and no file of the project is opened. If your Orca has no bots at all, agents that are already done get a window too.

A look stays as it is when `SOUL.md` changes. **Remake from SOUL**, on the bot's page under Setup, reads it again.

## What it saves

One file on your computer, in Orca's own storage for plugins: names, Orca's ids of workspaces, agents and chat panes (an id may contain the path of a folder), looks, nicknames, teams, notes (when something ended and how), who asked whom how often and when they last did, daily counts for the last 14 days, and your choice of language and sky. Titles and texts of messages, and the text of `SOUL.md`, are never saved, logged or shown.

Nothing leaves your computer. There is no network request, no account, no tracking and no model call.

## Why it needs Full access

Only the `orca` command knows who writes to whom, and Orca lets a plugin run a command only with Full access. Be clear about what that means: a plugin with Full access can do anything you can do on your computer. Orca does not hold it back, so you have to trust the code. It is short, has no dependencies and is not minified.

What Blinkton does with it:

- runs `orca orchestration inbox` and `orca agent list`, which only read
- runs `orca bot chats open` when you press a bot or a note
- reads the three guide files named above, in the folders of your bots

It also asks for four permissions: agent status, reading workspaces, changing workspaces (used only to bring a workspace to the front: for an agent that is not a bot, or when a bot's chat is not known or doesn't open) and its own storage.

All of it is in [`worker/`](worker), about 170 lines.

## Known limits

- A request without an answer stays on screen for three hours, then its line goes away.
- Orca hands over the last 200 messages. While you cannot see the panel, Blinkton reads them at most once an hour (one or two `orca` commands), so on a very busy day some older messages are not counted.
- Words in `SOUL.md` are understood in English and Korean. In any other language the look comes from the name.
- It was made and tried on Windows. macOS and Linux are covered by tests of paths and commands only; nobody has run it there yet.
- Work that ends while the panel is closed becomes a note the next time you open it, but only in a chat that Blinkton already knew before and that Orca still lists. However often that chat ended, you get one note, for the last time, and it does not say whether the work succeeded. A chat that began and ended while the panel was closed gets no note.
- A note opens the exact chat. If Orca can no longer tell which chat it was, the bot's workspace opens instead.

## Remove

```
orca plugin uninstall electronicguy97.blinkton
```

This deletes your town too: looks, nicknames, teams, notes and everything that was built. To keep a copy, first copy the folder `plugins-data/electronicguy97.blinkton` out of Orca's folder:

- Windows: `%APPDATA%\orca`
- macOS: `~/Library/Application Support/orca`
- Linux: `~/.config/orca`

## Work on it

```
node tests/serve.mjs    # the panel with made-up bots, in a browser
node tests/run.mjs      # all tests, on Windows with Chrome or Edge and Node.js 22 or later
```

- `worker/`: the part with Full access
- `panel/village.mjs`: the rules: who lives here, what they do, which notes there are
- `panel/pages/`: the tabs
- `panel/words.mjs`: every text on the screen, in both languages
- `panel/art/`: the pictures, drawn by code
- `demo/`: made-up bots for the browser and the tests

## License

[MIT](LICENSE). The font is [Galmuri](https://github.com/quiple/galmuri) by Lee Minseo, under the [SIL Open Font License 1.1](panel/art/Galmuri-LICENSE.txt).
