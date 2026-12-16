const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
require('dotenv').config();

// Anti-Crash Global (agar bot utama & kloningan tidak ikut mati jika ada error tak terduga)
process.on('unhandledRejection', (reason) => {
    console.error('⚠️ [Unhandled Rejection]:', reason);
});

process.on('uncaughtException', (err) => {
    console.error('⚠️ [Uncaught Exception]:', err);
});

const { loadEvents } = require('./src/handlers/eventHandler');
const { loadCommands } = require('./src/handlers/commandHandler');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.DirectMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMembers
    ],
    partials: [
        Partials.Channel
    ]
});

client.commands = new Collection();
client.cooldowns = new Collection();

(async () => {
    await loadEvents(client);
    await loadCommands(client);
    await client.login(process.env.DISCORD_TOKEN);
})();