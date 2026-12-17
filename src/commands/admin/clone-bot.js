const {
    SlashCommandBuilder,
    ContainerBuilder,
    TextDisplayBuilder,
    SeparatorBuilder,
    SeparatorSpacingSize,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    PermissionFlagsBits,
    MessageFlags
} = require('discord.js');
const {
    MAX_CLONES,
    activeClones,
    getClonesByGuild,
    saveClones,
    loadClones,
    imageUrlToDataUri,
    syncCloneProfile
} = require('../../utils/cloneManager');

const MAX_IMAGE_SIZE = 4 * 1024 * 1024; // 4 MB

function getBotDisplayName(bot) {
    return bot?.nickname || bot?.username || 'Cloned Bot';
}

function formatStatusBadge(bot) {
    if (!activeClones.has(bot.id)) return '🔴 Offline (Disconnected)';
    const statusLabels = {
        online: '🟢 Online',
        idle: '🌙 Idle',
        dnd: '⛔ Do Not Disturb',
        invisible: '👻 Invisible (Tampak Offline)'
    };
    return statusLabels[bot.status] || '🟢 Online';
}

function formatActivityDisplay(bot) {
    if (!bot.activityType || bot.activityType === 'None' || bot.activityType === 'Kosong') {
        return '_Kosong (Tanpa Status)_';
    }
    if (bot.activityType === 'Streaming') {
        return `Streaming **${bot.activityText}** ([Twitch](${bot.twitchUrl}))`;
    }
    return `${bot.activityType}: **${bot.activityText}**`;
}

function formatDeployedCommandsDisplay(bot) {
    if (!Array.isArray(bot.deployedCommands)) {
        return '_Semua Perintah Aktif (Default)_';
    }
    if (bot.deployedCommands.length === 0) {
        return '_Tidak ada perintah dipilih (0)_';
    }
    return bot.deployedCommands.map((name) => `\`/${name}\``).join(', ');
}

function formatBotItem(bot, idx, isInGuild) {
    const statusBadge = isInGuild
        ? formatStatusBadge(bot)
        : activeClones.has(bot.id)
        ? '🟡 Online (Belum di Server Ini)'
        : '🔴 Offline (Tidak Aktif)';

    const avatarStatus = bot.avatarDataUri
        ? 'Uploaded File'
        : bot.avatarUrl
        ? `[Link](${bot.avatarUrl})`
        : 'Default';
    const bannerStatus = bot.bannerDataUri
        ? 'Uploaded File'
        : bot.bannerUrl
        ? `[Link](${bot.bannerUrl})`
        : 'Default';

    return (
        `**${idx + 1}. ${getBotDisplayName(bot)}** (${statusBadge})\n` +
        `• **Bio:** ${bot.bio || '-'}\n` +
        `• **Activity:** ${formatActivityDisplay(bot)}\n` +
        `• **Commands Aktif:** ${formatDeployedCommandsDisplay(bot)}\n` +
        `• **Avatar:** ${avatarStatus} | **Banner:** ${bannerStatus} | **Accent:** \`${bot.accentColor || '#7CECAB'}\``
    );
}

function buildCloneSetupComponents(guildId = null, guildName = 'Server Ini') {
    const clones = getClonesByGuild(guildId);
    const count = clones.length;

    const activeBots = [];
    const inactiveBots = [];

    for (const bot of clones) {
        const clientInstance = activeClones.get(bot.id);
        const isOnlineAndInGuild = Boolean(
            clientInstance && (!guildId || clientInstance.guilds.cache.has(guildId))
        );
        if (isOnlineAndInGuild) {
            activeBots.push(bot);
        } else {
            inactiveBots.push(bot);
        }
    }

    const activeSectionText =
        activeBots.length === 0
            ? '_Tidak ada bot kloningan yang aktif di server ini._'
            : activeBots.map((bot, idx) => formatBotItem(bot, idx, true)).join('\n\n');

    const inactiveSectionText =
        inactiveBots.length === 0
            ? '_Tidak ada bot yang nonaktif._'
            : inactiveBots.map((bot, idx) => formatBotItem(bot, idx, false)).join('\n\n');

    const container = new ContainerBuilder()
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `## 🤖 NativeAuto — Multi-Bot Clone Manager\n` +
                `Kelola bot kloningan khusus untuk server **${guildName}** (terpisah dari server lain).\n` +
                `**Kapasitas Server Ini:** \`${count} / ${MAX_CLONES} Bot\` • **Aktif:** \`${activeBots.length}\` • **Tidak Aktif:** \`${inactiveBots.length}\``
            )
        )
        .addSeparatorComponents(
            new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `### 🟢 Server Aktif (Bot Online di Server Ini)\n${activeSectionText}`
            )
        )
        .addSeparatorComponents(
            new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
        )
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
                `### 🔴 Tidak Aktif / Luar Server (Offline atau Belum Diundang)\n${inactiveSectionText}`
            )
        )
        .addSeparatorComponents(
            new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
        )
        .addActionRowComponents(
            new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('clone_guide')
                    .setLabel('Panduan')
                    .setEmoji('📖')
                    .setStyle(ButtonStyle.Secondary),
                new ButtonBuilder()
                    .setCustomId('clone_create_app')
                    .setLabel('Create a App')
                    .setEmoji('➕')
                    .setStyle(ButtonStyle.Success)
                    .setDisabled(count >= MAX_CLONES),
                new ButtonBuilder()
                    .setCustomId('clone_edit_bot')
                    .setLabel('Edit Bot')
                    .setEmoji('✏️')
                    .setStyle(ButtonStyle.Primary)
                    .setDisabled(count === 0),
                new ButtonBuilder()
                    .setCustomId('clone_deploy_cmd')
                    .setLabel('Deploy Commands')
                    .setEmoji('🚀')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(count === 0),
                new ButtonBuilder()
                    .setCustomId('clone_refresh_panel')
                    .setLabel('Refresh')
                    .setEmoji('🔄')
                    .setStyle(ButtonStyle.Secondary)
            )
        )
        .addActionRowComponents(
            new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('clone_delete_bot')
                    .setLabel('Delete a Bot')
                    .setEmoji('🗑️')
                    .setStyle(ButtonStyle.Danger)
                    .setDisabled(count === 0)
            )
        );

    return [container];
}

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('clone-bot')
        .setDescription('Kelola kloningan bot NativeAuto khusus untuk server ini (Maksimal 3 Bot)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addSubcommand((sub) =>
            sub
                .setName('setup')
                .setDescription('Buka panel kontainer untuk membuat, mengedit, deploy command, atau menghapus bot kloningan')
        )
        .addSubcommand((sub) =>
            sub
                .setName('set')
                .setDescription('Pilih bot kloningan dan ubah Avatar, Banner, atau Bio secara langsung')
                .addStringOption((opt) =>
                    opt
                        .setName('bot')
                        .setDescription('Pilih bot kloningan di server ini yang ingin diubah')
                        .setRequired(true)
                        .setAutocomplete(true)
                )
                .addAttachmentOption((opt) =>
                    opt
                        .setName('avatar')
                        .setDescription('Unggah file gambar Avatar (PNG/JPG/WEBP/GIF, maks. 4 MB)')
                        .setRequired(false)
                )
                .addAttachmentOption((opt) =>
                    opt
                        .setName('banner')
                        .setDescription('Unggah file gambar Banner (PNG/JPG/WEBP/GIF, maks. 4 MB)')
                        .setRequired(false)
                )
                .addStringOption((opt) =>
                    opt
                        .setName('bio')
                        .setDescription('Ubah Bio / About Me bot (maks. 400 karakter, ketik "-" untuk menghapus)')
                        .setMaxLength(400)
                        .setRequired(false)
                )
        ),

    buildCloneSetupComponents,

    async autocomplete(interaction) {
        const focused = interaction.options.getFocused().toLowerCase();
        const clones = getClonesByGuild(interaction.guildId);
        const filtered = clones
            .filter((b) => getBotDisplayName(b).toLowerCase().includes(focused))
            .map((b) => {
                const actLabel =
                    !b.activityType || b.activityType === 'None' || b.activityType === 'Kosong'
                        ? 'Kosong'
                        : `${b.activityType}: ${b.activityText}`;
                return {
                    name: `${getBotDisplayName(b)} (${actLabel})`.slice(0, 100),
                    value: b.id
                };
            });
        await interaction.respond(filtered);
    },

    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({
                content: '❌ Perintah `/clone-bot` hanya dapat digunakan di dalam server Discord.',
                flags: MessageFlags.Ephemeral
            });
        }

        const sub = interaction.options.getSubcommand();

        if (sub === 'setup') {
            return interaction.reply({
                components: buildCloneSetupComponents(interaction.guildId, interaction.guild.name),
                flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
            });
        }

        if (sub === 'set') {
            await interaction.deferReply({ flags: MessageFlags.Ephemeral });

            const botId = interaction.options.getString('bot');
            const avatarAttachment = interaction.options.getAttachment('avatar');
            const bannerAttachment = interaction.options.getAttachment('banner');
            const rawBio = interaction.options.getString('bio');

            if (!avatarAttachment && !bannerAttachment && rawBio === null) {
                return interaction.editReply({
                    content: '⚠️ Harap isi minimal satu opsi (**Avatar**, **Banner**, atau **Bio**).'
                });
            }

            const allClones = loadClones();
            const targetIndex = allClones.findIndex((b) => b.id === botId && b.guildId === interaction.guildId);
            if (targetIndex === -1) {
                return interaction.editReply({
                    content: '❌ Bot kloningan tidak ditemukan di server ini.'
                });
            }

            try {
                if (avatarAttachment) {
                    if (!avatarAttachment.contentType?.startsWith('image/')) {
                        return interaction.editReply({ content: '❌ File **Avatar** harus berupa gambar yang valid.' });
                    }
                    if (avatarAttachment.size > MAX_IMAGE_SIZE) {
                        return interaction.editReply({ content: '❌ Ukuran file **Avatar** maksimal **4 MB**.' });
                    }
                    allClones[targetIndex].avatarDataUri = await imageUrlToDataUri(avatarAttachment.url);
                    allClones[targetIndex].avatarUrl = avatarAttachment.url;
                }

                if (bannerAttachment) {
                    if (!bannerAttachment.contentType?.startsWith('image/')) {
                        return interaction.editReply({ content: '❌ File **Banner** harus berupa gambar yang valid.' });
                    }
                    if (bannerAttachment.size > MAX_IMAGE_SIZE) {
                        return interaction.editReply({ content: '❌ Ukuran file **Banner** maksimal **4 MB**.' });
                    }
                    allClones[targetIndex].bannerDataUri = await imageUrlToDataUri(bannerAttachment.url);
                    allClones[targetIndex].bannerUrl = bannerAttachment.url;
                }

                if (rawBio !== null) {
                    allClones[targetIndex].bio = rawBio === '-' ? '' : rawBio;
                }

                saveClones(allClones);

                const activeClient = activeClones.get(botId);
                if (activeClient) {
                    await syncCloneProfile(activeClient, allClones[targetIndex], interaction.guildId);
                }

                return interaction.editReply({
                    content: `✅ Profil & Bio **${getBotDisplayName(allClones[targetIndex])}** berhasil diperbarui dan disinkronkan ke Discord!`
                });
            } catch (err) {
                return interaction.editReply({
                    content: `❌ Gagal memperbarui profil bot: ${err.message}`
                });
            }
        }
    }
};