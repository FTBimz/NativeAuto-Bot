<div align="center">

  <!-- Ganti URL gambar di bawah ini dengan link direct logo NativeAuto -->
  <img src="https://github.com/user-attachments/assets/50e582b3-de68-4fe1-aafb-58968893750d" alt="NativeAuto Logo" width="140" height="140" />

  <h1>NativeAuto Bot</h1>

  <p>
    A fast, lightweight, and automated multi-purpose Discord bot built purely with Node.js and Discord.js v14 — designed for effortless server automation, moderation, welcome systems, custom triggers, and essential utility commands.
  </p>

  <!-- Version & Action Badges -->
  <p>
    <img src="https://img.shields.io/badge/Version-v2.1.5-5865F2?style=flat&logo=github&logoColor=white" height="28" alt="Bot Version" />
    <img src="https://img.shields.io/badge/Discord.js-v14-5865F2?style=flat&logo=discord&logoColor=white" height="28" alt="Discord.js v14" />
    <img src="https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?style=flat&logo=javascript&logoColor=black" height="28" alt="JavaScript" />
  </p>

  <p>
    <!-- Ganti YOUR_NATIVEAUTO_BOT_ID dengan Client ID / Bot ID NativeAuto di Top.gg -->
    <a href="https://top.gg/bot/1564178723010379776/vote" target="_blank"><img src="https://img.shields.io/badge/Vote_on-Top.gg-FF3366?style=flat&logo=discord&logoColor=white" height="28" alt="Vote on Top.gg" /></a>
    <a href="https://discord.gg/AwYnSzUE9P" target="_blank"><img src="https://img.shields.io/badge/Support-Discord_Server-5865F2?style=flat&logo=discord&logoColor=white" height="28" alt="Join Discord Server" /></a>
    <a href="https://www.paypal.com/paypalme/bimamauluta" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-00457C?style=flat&logo=paypal&logoColor=white" height="28" alt="Support via PayPal" /></a>
  </p>

</div>

---

## Features

- **Multi-Bot Clone Manager (`/clone-bot`):** Host and manage up to 3 independent cloned bot instances per server from a single setup panel, complete with live status indicators (`online`, `idle`, `dnd`, `invisible`), custom activity states, bio sync, custom embed colors, avatar/banner uploads (`/clone-bot set`), and an interactive slash command selector (`Save & Continue`).
- **Support Ticket System:** Create interactive ticket panels with `/ticket setup` and customize existing panels via Message ID using `/ticket settings`.
- **Search, Maps & Media:** Search the web directly via `/google`, look up places on Google Maps with `/maps`, search and watch videos via `/youtube`, translate text with `/translate`, and check global forecasts using `/weather`.
- **Giveaway Management:** Full giveaway lifecycle control including `/giveaway start`, `/giveaway edit`, `/giveaway end`, `/giveaway reroll`, and `/giveaway list` (supporting 3 to 10 winners).
- **Server Announcements & Messaging:** Broadcast and update announcements using `/announcement send` and `/announcement edit`, or send and modify bot messages via `/send` and `/edit`.
- **Voice Channel Controls:** Manage bot voice presence effortlessly with `/vc run` and `/vc leave`.
- **Fun, Math & Bot Info:** Built-in simple and scientific `/calculator`, `/8ball`, `/dice`, plus `/help`, `/about`, and `/ping` latency diagnostics.

---

## Project Structure

```
NativeAuto-Bot/
├── data/
│   └── tickets.json
├── src/
│   ├── commands/
│   ├── events/
│   └── utils/
├── .env
├── deploy-commands.js
├── index.js
├── package-lock.json
└── package.json
```

---

## Prerequisites

- Node.js version `18.0.0` or higher (recommended `v20+`)
- npm (Node Package Manager)
- A Discord Bot Token from the [Discord Developer Portal](https://discord.com/developers/applications)

---

## Installation and Setup

1. Clone the repository or upload the project files to your hosting server:
   ```
   git clone https://github.com/FTBimz/NativeAuto-Bot.git
   cd NativeAuto-Bot
   ```
2. Install dependencies:
   ```
   npm install
   ```
3. Create a `.env` file in the root directory and configure your credentials:
   ```
   TOKEN=your_discord_bot_token_here
   CLIENT_ID=your_client_id_here
   ```
4. Deploy slash commands:
   ```
   node deploy-commands.js
   ```
5. Start the bot:
   ```
   node index.js
   ```

---

## License

This project is open-source and available under the MIT License.
