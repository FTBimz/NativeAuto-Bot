<div align="center">

  <!-- Ganti URL gambar di bawah ini dengan link direct logo NativeAuto -->
  <img src="https://github.com/user-attachments/assets/8d5497fd-5190-4775-b3a0-99007b62f186" alt="NativeAuto Logo" width="140" height="140" />

  <h1>NativeAuto Bot</h1>

  <p>
    A fast, lightweight, and automated multi-purpose Discord bot built purely with Node.js and Discord.js v14 — designed for effortless server automation, moderation, welcome systems, custom triggers, and essential utility commands.
  </p>

  <!-- Version & Action Badges -->
  <p>
    <img src="https://img.shields.io/badge/Version-v1.9.5-5865F2?style=flat&logo=github&logoColor=white" height="28" alt="Bot Version" />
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

- **Server Automation:** Automated welcome/farewell messages, auto-role assignment on member join, and scheduled or event-driven server actions.
- **Moderation:** Clean and responsive moderation tools including `/ban`, `/unban`, `/kick`, `/mute`, `/unmute`, `/warn`, and `/purge` with structured logging.
- **Custom Triggers & Auto-Responder:** Instant keyword-based auto-replies and customizable server reaction triggers.
- **Utilities & Information:** Server statistics, member info, role details, avatar lookup, announcements, and custom embed builders.
- **Lightweight Architecture:** Pure JavaScript runtime with zero compilation overhead, optimized for low-memory hosting environments.

---

## Project Structure

```text
NativeAuto-Bot/
├── data/
│   └── settings.json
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
