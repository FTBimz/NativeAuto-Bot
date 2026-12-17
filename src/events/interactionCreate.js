const {
    Collection,
    EmbedBuilder,
    MessageFlags,
    ChannelType,
    PermissionFlagsBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');
const config = require('../config.json');
const {
    MAX_CLONES,
    activeClones,
    loadClones,
    saveClones,
    getClonesByGuild,
    getAvailableCommandsList,
    startCloneInstance,
    stopCloneInstance,
    syncCloneProfile,
    deployCommandsToClone
} = require('../utils/cloneManager');

function isAdmin(interaction) {
    return interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;
}

function rejectNoAdmin(interaction) {
    return interaction.reply({
        content: `${config.emojis.error} Hanya **Administrator** server yang dapat mengakses pengaturan ini.`,
        flags: MessageFlags.Ephemeral
    });
}

function getMainClient(client) {
    return client.mainClient || client;
}

function getDisplayName(botData) {
    return botData?.nickname || botData?.username || 'Cloned Bot';
}

// Normalisasi daftar command terpilih dari session memori
function resolveSelectedCommands(sessionData, availableCommands) {
    if (!sessionData || sessionData.selectAll) {
        return ['__ALL__'];
    }
    const validNames = new Set(availableCommands.map((c) => c.name));
    const combined = new Set([
        ...(sessionData.page1 || []),
        ...(sessionData.page2 || [])
    ]);
    return [...combined].filter((name) => validNames.has(name));
}

// Membuat ActionRow berisi 1 atau 2 dropdown (maks 25 opsi/menu) + tombol hijau Save & Continue
function buildCommandSelectorComponents(prefix, sessionKey, availableCommands, sessionData) {
    const isAll = !sessionData || sessionData.selectAll === true;
    const p1Set = new Set(sessionData?.page1 || []);
    const p2Set = new Set(sessionData?.page2 || []);

    const page1Cmds = availableCommands.slice(0, 24);
    const page2Cmds = availableCommands.slice(24, 49);

    const page1Options = [
        new StringSelectMenuOptionBuilder()
            .setLabel('✅ Select All Commands (Deploy Semua Perintah)')
            .setDescription('Otomatis mendeploy seluruh slash command bot utama')
            .setValue('__ALL__')
            .setDefault(isAll),
        ...page1Cmds.map((cmd) =>
            new StringSelectMenuOptionBuilder()
                .setLabel(`/${cmd.name}`)
                .setDescription(cmd.description.slice(0, 100))
                .setValue(cmd.name)
                .setDefault(!isAll && p1Set.has(cmd.name))
        )
    ];

    const menu1 = new StringSelectMenuBuilder()
        .setCustomId(`${prefix}_p1:${sessionKey}`)
        .setPlaceholder('Pilih perintah (Page 1)...')
        .setMinValues(0)
        .setMaxValues(page1Options.length)
        .addOptions(page1Options);

    const rows = [new ActionRowBuilder().addComponents(menu1)];

    if (page2Cmds.length > 0) {
        const page2Options = page2Cmds.map((cmd) =>
            new StringSelectMenuOptionBuilder()
                .setLabel(`/${cmd.name}`)
                .setDescription(cmd.description.slice(0, 100))
                .setValue(cmd.name)
                .setDefault(!isAll && p2Set.has(cmd.name))
        );

        const menu2 = new StringSelectMenuBuilder()
            .setCustomId(`${prefix}_p2:${sessionKey}`)
            .setPlaceholder('Perintah tambahan (Page 2)...')
            .setMinValues(0)
            .setMaxValues(page2Options.length)
            .addOptions(page2Options);

        rows.push(new ActionRowBuilder().addComponents(menu2));
    }

    const saveBtn = new ButtonBuilder()
        .setCustomId(`${prefix}_save:${sessionKey}`)
        .setLabel('Save & Continue')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Success);

    rows.push(new ActionRowBuilder().addComponents(saveBtn));
    return rows;
}

// Helper update state pilihan menu Page 1 / Page 2 di memori
function updateCommandSelectionSession(session, isPage2, values) {
    if (!isPage2) {
        const hadAll = session.selectAll;
        const hasAllNow = values.includes('__ALL__');
        const pickedCommands = values.filter((v) => v !== '__ALL__');

        if (!hadAll && hasAllNow) {
            session.selectAll = true;
            session.page1 = [];
            session.page2 = [];
        } else {
            session.selectAll = false;
            session.page1 = pickedCommands;
        }
    } else {
        session.selectAll = false;
        session.page2 = values.filter((v) => v !== '__ALL__');
    }
}

function initSessionFromStored(storedCommands, availableCommands) {
    if (!Array.isArray(storedCommands) || storedCommands.includes('__ALL__')) {
        return { selectAll: true, page1: [], page2: [] };
    }
    const p1Names = new Set(availableCommands.slice(0, 24).map((c) => c.name));
    const p2Names = new Set(availableCommands.slice(24, 49).map((c) => c.name));
    return {
        selectAll: false,
        page1: storedCommands.filter((n) => p1Names.has(n)),
        page2: storedCommands.filter((n) => p2Names.has(n))
    };
}

async function handleInteraction(interaction, client) {
    const activeEmbedColor = client.cloneConfig?.accentColor || config.embedColor;

    // ==========================================
    // 0. PENANGANAN AUTOCOMPLETE (/clone-bot set)
    // ==========================================
    if (interaction.isAutocomplete()) {
        const command = client.commands.get(interaction.commandName);
        if (command?.autocomplete) {
            await command.autocomplete(interaction).catch(() => {});
        }
        return;
    }

    // ==========================================
    // 1. PENANGANAN KLIK TOMBOL (BUTTON INTERACTION)
    // ==========================================
    if (interaction.isButton()) {
        const id = interaction.customId;

        // --- TOMBOL CLONE-BOT: PANDUAN ---
        if (id === 'clone_guide') {
            const guideEmbed = new EmbedBuilder()
                .setColor(activeEmbedColor)
                .setTitle('📖 Panduan Penggunaan Multi-Bot Clone Manager')
                .setDescription(
                    'Ikuti langkah-langkah berikut untuk membuat dan mengelola bot kloningan di server ini:'
                )
                .addFields(
                    {
                        name: '1️⃣ Siapkan Bot di Discord Developer Portal',
                        value:
                            '• Buka [Discord Developer Portal](https://discord.com/developers/applications) lalu klik **New Application**.\n' +
                            '• Masuk ke tab **Bot**, aktifkan **Privileged Gateway Intents** (*Presence Intent*, *Server Members Intent*, dan *Message Content Intent*).\n' +
                            '• Klik **Reset Token** dan salin token bot tersebut.\n' +
                            '• Undang bot ke server ini lewat **OAuth2 → URL Generator** (centang `bot` & `applications.commands` dengan izin `Administrator`).'
                    },
                    {
                        name: '2️⃣ Buat & Pilih Perintah Bot (➕ Create a App)',
                        value:
                            '• Tekan tombol **Create a App** pada panel `/clone-bot setup`.\n' +
                            '• Pilih **Status Indikator** dan jenis **Status Activity**.\n' +
                            '• Pilih **✅ Select All Commands** atau centang perintah tertentu, lalu klik tombol **✅ Save & Continue** untuk mengisi Token, Nickname (opsional), & Profil.'
                    },
                    {
                        name: '3️⃣ Edit Pilihan Deploy Commands (🚀 Deploy Commands)',
                        value:
                            '• Tekan tombol **🚀 Deploy Commands** kapan saja jika ingin mengubah daftar perintah pada bot kloningan.\n' +
                            '• Sesuaikan centang perintah lalu tekan **✅ Save & Continue** untuk langsung menerapkannya.'
                    },
                    {
                        name: '4️⃣ Edit Profil, Refresh, & Set Avatar/Banner',
                        value:
                            '• **✏️ Edit Bot:** Ubah indikator, aktivitas, nickname (opsional), bio, warna embed, maupun daftar perintah sekaligus.\n' +
                            '• **🔄 Refresh:** Menyegarkan status aktif/tidak aktif bot di server ini, menyambungkan ulang bot yang terputus, dan menerapkan ulang profil.\n' +
                            '• **`/clone-bot set`:** Unggah file **Avatar** atau **Banner** langsung dari perangkat.'
                    }
                )
                .setFooter({ text: `Setiap server memiliki daftar dan kapasitas bot masing-masing (Maks. ${MAX_CLONES} Bot/Server).` });

            return interaction.reply({
                embeds: [guideEmbed],
                flags: MessageFlags.Ephemeral
            });
        }

        // --- TOMBOL CLONE-BOT: REFRESH PANEL ---
        if (id === 'clone_refresh_panel') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            await interaction.deferUpdate();

            const guildClones = getClonesByGuild(interaction.guildId);
            const mainClient = getMainClient(client);

            for (const botData of guildClones) {
                const activeClient = activeClones.get(botData.id);
                if (activeClient && activeClient.isReady()) {
                    await syncCloneProfile(activeClient, botData, interaction.guildId).catch(() => {});
                } else {
                    await startCloneInstance(botData, mainClient, interaction.guildId).catch(() => {});
                }
            }

            const cloneCmd = client.commands.get('clone-bot');
            if (cloneCmd?.buildCloneSetupComponents) {
                return interaction.editReply({
                    components: cloneCmd.buildCloneSetupComponents(interaction.guildId, interaction.guild.name),
                    flags: MessageFlags.IsComponentsV2
                });
            }
            return;
        }

        // --- TOMBOL CLONE-BOT: DEPLOY COMMANDS ---
        if (id === 'clone_deploy_cmd') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const clones = getClonesByGuild(interaction.guildId);
            if (clones.length === 0) {
                return interaction.reply({
                    content: `${config.emojis.error} Belum ada bot kloningan di server ini.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            const select = new StringSelectMenuBuilder()
                .setCustomId('clone_select_deploy_bot')
                .setPlaceholder('Pilih bot yang ingin diatur Deploy Commands-nya...')
                .addOptions(
                    clones.map((b) => {
                        const totalActive =
                            !Array.isArray(b.deployedCommands) || b.deployedCommands.includes('__ALL__')
                                ? 'Semua perintah aktif'
                                : `${b.deployedCommands.length} perintah dipilih`;
                        return new StringSelectMenuOptionBuilder()
                            .setLabel(getDisplayName(b).slice(0, 100))
                            .setDescription(totalActive)
                            .setValue(b.id)
                            .setEmoji('🚀');
                    })
                );

            return interaction.reply({
                content: '🚀 Pilih **Bot Kloningan** di server ini untuk memilih/mengedit perintah yang akan di-Deploy:',
                components: [new ActionRowBuilder().addComponents(select)],
                flags: MessageFlags.Ephemeral
            });
        }

        // --- TOMBOL CLONE-BOT: CREATE A APP (Langkah 1/4: Pilih Status Indikator) ---
        if (id === 'clone_create_app') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const clones = getClonesByGuild(interaction.guildId);
            if (clones.length >= MAX_CLONES) {
                return interaction.reply({
                    content: `${config.emojis.error} Batas maksimal di server ini tercapai (**${MAX_CLONES}/${MAX_CLONES} Bot**). Hapus salah satu bot terlebih dahulu.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            const statusSelect = new StringSelectMenuBuilder()
                .setCustomId('clone_select_create_status')
                .setPlaceholder('Pilih Status Indikator bot...')
                .addOptions(
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Online')
                        .setDescription('Indikator lingkaran hijau aktif')
                        .setValue('online')
                        .setEmoji('🟢'),
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Idle')
                        .setDescription('Indikator bulan sabit kuning (Diam/AFK)')
                        .setValue('idle')
                        .setEmoji('🌙'),
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Do Not Disturb')
                        .setDescription('Indikator merah jangan ganggu')
                        .setValue('dnd')
                        .setEmoji('⛔'),
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Invisible (Tampak Offline)')
                        .setDescription('Tampak abu-abu offline tapi bot tetap aktif merespons')
                        .setValue('invisible')
                        .setEmoji('👻')
                );

            return interaction.reply({
                content: '🔘 **Langkah 1/4:** Pilih **Status Indikator** untuk bot kloningan baru:',
                components: [new ActionRowBuilder().addComponents(statusSelect)],
                flags: MessageFlags.Ephemeral
            });
        }

        // --- TOMBOL CLONE-BOT: EDIT BOT ---
        if (id === 'clone_edit_bot') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const clones = getClonesByGuild(interaction.guildId);
            if (clones.length === 0) {
                return interaction.reply({
                    content: `${config.emojis.error} Belum ada bot kloningan di server ini untuk diedit.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            const select = new StringSelectMenuBuilder()
                .setCustomId('clone_select_edit_target')
                .setPlaceholder('Pilih bot yang ingin diedit...')
                .addOptions(
                    clones.map((b) => {
                        const actDesc =
                            !b.activityType || b.activityType === 'None' || b.activityType === 'Kosong'
                                ? 'Activity: Kosong'
                                : `${b.activityType}: ${b.activityText}`;
                        return new StringSelectMenuOptionBuilder()
                            .setLabel(getDisplayName(b).slice(0, 100))
                            .setDescription(actDesc.slice(0, 100))
                            .setValue(b.id);
                    })
                );

            return interaction.reply({
                content: '✏️ Pilih **Bot Kloningan** yang ingin diubah Indikator, Activity, Pilihan Commands, atau Profilnya:',
                components: [new ActionRowBuilder().addComponents(select)],
                flags: MessageFlags.Ephemeral
            });
        }

        // --- TOMBOL CLONE-BOT: DELETE A BOT ---
        if (id === 'clone_delete_bot') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const clones = getClonesByGuild(interaction.guildId);
            if (clones.length === 0) {
                return interaction.reply({
                    content: `${config.emojis.error} Tidak ada bot kloningan di server ini yang bisa dihapus.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            const select = new StringSelectMenuBuilder()
                .setCustomId('clone_select_delete_target')
                .setPlaceholder('Pilih 1 bot dari kontainer untuk dihapus...')
                .setMinValues(1)
                .setMaxValues(1)
                .addOptions(
                    clones.map((b) => {
                        const actDesc =
                            !b.activityType || b.activityType === 'None' || b.activityType === 'Kosong'
                                ? 'Activity: Kosong'
                                : `Activity: ${b.activityType} - ${b.activityText}`;
                        return new StringSelectMenuOptionBuilder()
                            .setLabel(getDisplayName(b).slice(0, 100))
                            .setDescription(actDesc.slice(0, 100))
                            .setValue(b.id)
                            .setEmoji('🗑️');
                    })
                );

            return interaction.reply({
                content: '🗑️ Pilih **1 Bot** yang ingin dihapus dari server ini:',
                components: [new ActionRowBuilder().addComponents(select)],
                flags: MessageFlags.Ephemeral
            });
        }

        // --- TOMBOL SAVE & CONTINUE (CREATE STEP 3 -> MODAL STEP 4) ---
        if (id.startsWith('clone_cmd_create_save:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const [, chosenStatus, chosenActivity] = id.split(':');
            const mainClient = getMainClient(client);
            const availableCommands = getAvailableCommandsList(mainClient);
            const session = client.pendingCloneSetup?.get(interaction.user.id);
            const finalSelection = resolveSelectedCommands(session, availableCommands);

            if (!client.pendingCloneSetupFinal) client.pendingCloneSetupFinal = new Map();
            client.pendingCloneSetupFinal.set(interaction.user.id, finalSelection);

            const modalTitle =
                chosenActivity === 'None' ? 'Create Bot (Tanpa Status)' : `Create Bot (${chosenActivity})`;

            const modal = new ModalBuilder()
                .setCustomId(`modal_clone_create:${chosenStatus}:${chosenActivity}`)
                .setTitle(modalTitle);

            const tokenInput = new TextInputBuilder()
                .setCustomId('clone_token')
                .setLabel('Bot Token (dari Developer Portal)')
                .setPlaceholder('Masukkan token bot kedua...')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);

            const nameInput = new TextInputBuilder()
                .setCustomId('clone_nickname')
                .setLabel('Nickname Bot (Opsional, maks 32 karakter)')
                .setPlaceholder('Kosongkan untuk memakai username Developer Portal')
                .setMaxLength(32)
                .setStyle(TextInputStyle.Short)
                .setRequired(false);

            const bioInput = new TextInputBuilder()
                .setCustomId('clone_bio')
                .setLabel('Bio / About Me Bot (Maks. 400 karakter)')
                .setPlaceholder('Deskripsi singkat bot (otomatis tersinkron ke profil & Portal)...')
                .setMaxLength(400)
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(false);

            const colorInput = new TextInputBuilder()
                .setCustomId('clone_accent_color')
                .setLabel('Custom Accent Color (Hex, e.g. #7CECAB)')
                .setPlaceholder('#7CECAB')
                .setValue('#7CECAB')
                .setMaxLength(7)
                .setStyle(TextInputStyle.Short)
                .setRequired(false);

            if (chosenActivity === 'None') {
                modal.addComponents(
                    new ActionRowBuilder().addComponents(tokenInput),
                    new ActionRowBuilder().addComponents(nameInput),
                    new ActionRowBuilder().addComponents(bioInput),
                    new ActionRowBuilder().addComponents(colorInput)
                );
            } else if (chosenActivity === 'Streaming') {
                const activityTextInput = new TextInputBuilder()
                    .setCustomId('clone_activity_text')
                    .setLabel('Nama Aktivitas (Streaming)')
                    .setPlaceholder('Contoh: Live Coding')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);

                const twitchInput = new TextInputBuilder()
                    .setCustomId('clone_twitch_url')
                    .setLabel('Twitch URL (WAJIB untuk Streaming)')
                    .setPlaceholder('https://www.twitch.tv/username')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(tokenInput),
                    new ActionRowBuilder().addComponents(nameInput),
                    new ActionRowBuilder().addComponents(activityTextInput),
                    new ActionRowBuilder().addComponents(twitchInput),
                    new ActionRowBuilder().addComponents(colorInput)
                );
            } else {
                const activityTextInput = new TextInputBuilder()
                    .setCustomId('clone_activity_text')
                    .setLabel(`Nama Aktivitas (${chosenActivity})`)
                    .setPlaceholder('Contoh: Managing Server')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(tokenInput),
                    new ActionRowBuilder().addComponents(nameInput),
                    new ActionRowBuilder().addComponents(bioInput),
                    new ActionRowBuilder().addComponents(activityTextInput),
                    new ActionRowBuilder().addComponents(colorInput)
                );
            }

            return interaction.showModal(modal);
        }

        // --- TOMBOL SAVE & CONTINUE (EDIT STEP 3 -> MODAL STEP 4) ---
        if (id.startsWith('clone_cmd_edit_save:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const [, botId, chosenStatus, chosenActivity] = id.split(':');
            const mainClient = getMainClient(client);
            const availableCommands = getAvailableCommandsList(mainClient);
            const session = client.pendingCloneEdit?.get(interaction.user.id);
            const finalSelection = resolveSelectedCommands(session, availableCommands);

            if (!client.pendingCloneEditFinal) client.pendingCloneEditFinal = new Map();
            client.pendingCloneEditFinal.set(interaction.user.id, finalSelection);

            const clones = getClonesByGuild(interaction.guildId);
            const target = clones.find((b) => b.id === botId);
            if (!target) {
                return interaction.reply({
                    content: `${config.emojis.error} Bot tidak ditemukan di server ini.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            const modal = new ModalBuilder()
                .setCustomId(`modal_clone_edit:${botId}:${chosenStatus}:${chosenActivity}`)
                .setTitle(`Edit ${getDisplayName(target)}`.slice(0, 45));

            const nameInput = new TextInputBuilder()
                .setCustomId('edit_nickname')
                .setLabel('Nickname Bot Baru (Opsional, maks 32)')
                .setPlaceholder('Kosongkan untuk memakai username Developer Portal')
                .setValue(target.nickname || '')
                .setMaxLength(32)
                .setStyle(TextInputStyle.Short)
                .setRequired(false);

            const bioInput = new TextInputBuilder()
                .setCustomId('edit_bio')
                .setLabel('Bio / About Me Bot (Kosongkan untuk hapus)')
                .setValue(target.bio || '')
                .setMaxLength(400)
                .setStyle(TextInputStyle.Paragraph)
                .setRequired(false);

            const colorInput = new TextInputBuilder()
                .setCustomId('edit_accent_color')
                .setLabel('Custom Accent Color (Hex)')
                .setValue(target.accentColor || '#7CECAB')
                .setMaxLength(7)
                .setStyle(TextInputStyle.Short)
                .setRequired(false);

            if (chosenActivity === 'None') {
                modal.addComponents(
                    new ActionRowBuilder().addComponents(nameInput),
                    new ActionRowBuilder().addComponents(bioInput),
                    new ActionRowBuilder().addComponents(colorInput)
                );
            } else if (chosenActivity === 'Streaming') {
                const activityTextInput = new TextInputBuilder()
                    .setCustomId('edit_activity_text')
                    .setLabel('Nama Aktivitas (Streaming)')
                    .setValue(target.activityText || '')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);

                const twitchInput = new TextInputBuilder()
                    .setCustomId('edit_twitch_url')
                    .setLabel('Twitch URL (WAJIB untuk Streaming)')
                    .setValue(target.twitchUrl || '')
                    .setPlaceholder('https://www.twitch.tv/username')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(nameInput),
                    new ActionRowBuilder().addComponents(activityTextInput),
                    new ActionRowBuilder().addComponents(twitchInput),
                    new ActionRowBuilder().addComponents(bioInput),
                    new ActionRowBuilder().addComponents(colorInput)
                );
            } else {
                const activityTextInput = new TextInputBuilder()
                    .setCustomId('edit_activity_text')
                    .setLabel(`Nama Aktivitas (${chosenActivity})`)
                    .setValue(target.activityText || '')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(nameInput),
                    new ActionRowBuilder().addComponents(bioInput),
                    new ActionRowBuilder().addComponents(activityTextInput),
                    new ActionRowBuilder().addComponents(colorInput)
                );
            }

            return interaction.showModal(modal);
        }

        // --- TOMBOL SAVE & CONTINUE (DEPLOY COMMANDS MANDIRI) ---
        if (id.startsWith('clone_cmd_deploy_save:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const [, botId] = id.split(':');
            await interaction.deferUpdate();

            const allClones = loadClones();
            const idx = allClones.findIndex((b) => b.id === botId && b.guildId === interaction.guildId);
            if (idx === -1) {
                return interaction.editReply({
                    content: `${config.emojis.error} Bot tidak ditemukan di server ini.`,
                    components: []
                });
            }

            const mainClient = getMainClient(client);
            const allAvailable = getAvailableCommandsList(mainClient);
            const session = client.pendingCloneDeploy?.get(interaction.user.id);
            const finalSelection = resolveSelectedCommands(session, allAvailable);
            client.pendingCloneDeploy?.delete(interaction.user.id);

            allClones[idx].deployedCommands = finalSelection;
            saveClones(allClones);

            const displayName = getDisplayName(allClones[idx]);
            const isAllSelected = finalSelection.includes('__ALL__');
            const statusSummary = isAllSelected
                ? `• **✅ Select All Commands** (${allAvailable.length} perintah aktif)`
                : finalSelection.length === 0
                    ? '• *Tidak ada perintah yang dipilih*'
                    : finalSelection.map((name) => `• \`/${name}\` **(Dipilih)**`).join('\n');

            const activeClient = activeClones.get(botId);
            if (!activeClient || !activeClient.user) {
                return interaction.editReply({
                    content:
                        `⚠️ Pilihan command disimpan untuk **${displayName}**, namun bot sedang offline. Tekan **🔄 Refresh** untuk menyalakannya.\n\n` +
                        `${statusSummary}`,
                    components: []
                });
            }

            activeClient.cloneConfig = allClones[idx];
            const result = await deployCommandsToClone(
                allClones[idx],
                activeClient.user.id,
                mainClient,
                interaction.guildId
            );

            if (!result.success) {
                return interaction.editReply({
                    content: `${config.emojis.error} Gagal menerapkan deploy commands untuk **${displayName}**: \`${result.error}\``,
                    components: []
                });
            }

            return interaction.editReply({
                content:
                    `${config.emojis.success} **Deploy Commands Berhasil Diterapkan untuk ${displayName}!**\n\n` +
                    `${statusSummary}`,
                components: []
            });
        }

        // --- TOMBOL BAWAAN NATIVEAUTO: Buka Tiket ---
        if (id === 'open_ticket') {
            await interaction.deferReply({ flags: MessageFlags.Ephemeral });

            const ticketChannelName = `ticket-${interaction.user.username.toLowerCase()}`;

            const existingChannel = interaction.guild.channels.cache.find((c) => c.name === ticketChannelName);
            if (existingChannel) {
                return interaction.editReply({
                    content: `${config.emojis.error} Anda sudah memiliki tiket yang aktif di ${existingChannel}!`
                });
            }

            try {
                let categoryId = interaction.channel.parentId;

                if (!categoryId) {
                    let category = interaction.guild.channels.cache.find(
                        (c) =>
                            c.type === ChannelType.GuildCategory &&
                            (c.name.toUpperCase().includes('TIKET') || c.name.toUpperCase().includes('TICKET'))
                    );

                    if (!category) {
                        category = await interaction.guild.channels.create({
                            name: '🎫 TIKET',
                            type: ChannelType.GuildCategory
                        });
                    }
                    categoryId = category.id;
                }

                const ticketChannel = await interaction.guild.channels.create({
                    name: ticketChannelName,
                    type: ChannelType.GuildText,
                    parent: categoryId,
                    permissionOverwrites: [
                        {
                            id: interaction.guild.id,
                            deny: [PermissionFlagsBits.ViewChannel]
                        },
                        {
                            id: interaction.user.id,
                            allow: [
                                PermissionFlagsBits.ViewChannel,
                                PermissionFlagsBits.SendMessages,
                                PermissionFlagsBits.AttachFiles,
                                PermissionFlagsBits.ReadMessageHistory
                            ]
                        },
                        {
                            id: client.user.id,
                            allow: [
                                PermissionFlagsBits.ViewChannel,
                                PermissionFlagsBits.SendMessages,
                                PermissionFlagsBits.ManageChannels
                            ]
                        }
                    ]
                });

                const welcomeTicketEmbed = new EmbedBuilder()
                    .setTitle(`<:ticket:1566300238828929094> Tiket Dukungan - ${interaction.user.tag}`)
                    .setDescription('Halo! Selamat datang di tiket bantuan Anda.\nSilakan jelaskan masalah atau pertanyaan Anda di sini. Tim staff akan segera membalas.')
                    .setColor(activeEmbedColor)
                    .setTimestamp();

                const ticketButtons = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('close_ticket')
                        .setLabel('Tutup Tiket')
                        .setEmoji('🔒')
                        .setStyle(ButtonStyle.Secondary),
                    new ButtonBuilder()
                        .setCustomId('delete_ticket')
                        .setLabel('Hapus Tiket')
                        .setEmoji('🗑️')
                        .setStyle(ButtonStyle.Danger)
                );

                await ticketChannel.send({
                    content: `<@${interaction.user.id}>`,
                    embeds: [welcomeTicketEmbed],
                    components: [ticketButtons]
                });

                return interaction.editReply({
                    content: `${config.emojis.success} Tiket Anda berhasil dibuat: ${ticketChannel}`
                });
            } catch (err) {
                console.error('Error saat membuat channel tiket:', err);
                return interaction.editReply({
                    content: `${config.emojis.error} Gagal membuat channel tiket. Pastikan bot memiliki izin **Manage Channels**.`
                });
            }
        }

        // --- TOMBOL BAWAAN NATIVEAUTO: Tutup Tiket ---
        if (id === 'close_ticket') {
            await interaction.deferReply();

            await interaction.channel.permissionOverwrites.edit(interaction.guild.id, {
                SendMessages: false
            });

            const closeEmbed = new EmbedBuilder()
                .setColor(config.errorColor)
                .setDescription('🔒 **Tiket ini telah ditutup.** Gunakan tombol hapus di bawah untuk menghapus channel ini.');

            return interaction.editReply({ embeds: [closeEmbed] });
        }

        // --- TOMBOL BAWAAN NATIVEAUTO: Hapus Tiket ---
        if (id === 'delete_ticket') {
            await interaction.reply({ content: '🗑️ Channel tiket ini akan dihapus dalam 5 detik...' });
            setTimeout(() => {
                interaction.channel.delete().catch(() => {});
            }, 5000);
            return;
        }

        return;
    }

    // ==========================================
    // 1.5 PENANGANAN SELECT MENU (CLONE-BOT)
    // ==========================================
    if (interaction.isStringSelectMenu()) {
        const id = interaction.customId;

        // --- DEPLOY COMMANDS MANDIRI: Pilih Bot -> Tampilkan Checklist + Save & Continue ---
        if (id === 'clone_select_deploy_bot') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);
            const botId = interaction.values[0];

            const clones = getClonesByGuild(interaction.guildId);
            const target = clones.find((b) => b.id === botId);
            if (!target) {
                return interaction.update({
                    content: `${config.emojis.error} Bot tidak ditemukan di server ini.`,
                    components: []
                });
            }

            const mainClient = getMainClient(client);
            const availableCommands = getAvailableCommandsList(mainClient);
            if (availableCommands.length === 0) {
                return interaction.update({
                    content: `${config.emojis.error} Tidak ada daftar slash command yang tersedia untuk di-deploy.`,
                    components: []
                });
            }

            if (!client.pendingCloneDeploy) client.pendingCloneDeploy = new Map();
            const session = initSessionFromStored(target.deployedCommands, availableCommands);
            client.pendingCloneDeploy.set(interaction.user.id, session);

            const components = buildCommandSelectorComponents(
                'clone_cmd_deploy',
                botId,
                availableCommands,
                session
            );

            return interaction.update({
                content:
                    `🚀 **Pilih Slash Commands untuk ${getDisplayName(target)} (${availableCommands.length} total perintah):**\n` +
                    `• Biarkan **✅ Select All Commands** tercentang untuk semua perintah, atau pilih perintah tertentu lalu klik **✅ Save & Continue**.`,
                components
            });
        }

        // --- DEPLOY COMMANDS MANDIRI: Update Pilihan Page 1 / Page 2 ---
        if (id.startsWith('clone_cmd_deploy_p1:') || id.startsWith('clone_cmd_deploy_p2:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);
            const isPage2 = id.startsWith('clone_cmd_deploy_p2:');
            const botId = id.split(':')[1];

            const mainClient = getMainClient(client);
            const availableCommands = getAvailableCommandsList(mainClient);

            if (!client.pendingCloneDeploy) client.pendingCloneDeploy = new Map();
            const session =
                client.pendingCloneDeploy.get(interaction.user.id) ||
                { selectAll: true, page1: [], page2: [] };

            updateCommandSelectionSession(session, isPage2, interaction.values);
            client.pendingCloneDeploy.set(interaction.user.id, session);

            const components = buildCommandSelectorComponents(
                'clone_cmd_deploy',
                botId,
                availableCommands,
                session
            );

            return interaction.update({ components });
        }

        // Langkah 2/4 Create: Pilih Status Indikator -> Pilih Jenis Activity
        if (id === 'clone_select_create_status') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const chosenStatus = interaction.values[0];
            const select = new StringSelectMenuBuilder()
                .setCustomId(`clone_select_create_activity:${chosenStatus}`)
                .setPlaceholder('Pilih jenis Status Activity...')
                .addOptions(
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Kosong (Tanpa Status)')
                        .setDescription('Tidak menampilkan Rich Presence maupun Custom Status')
                        .setValue('None')
                        .setEmoji('🚫'),
                    new StringSelectMenuOptionBuilder().setLabel('Playing').setValue('Playing').setEmoji('🎮'),
                    new StringSelectMenuOptionBuilder().setLabel('Listening').setValue('Listening').setEmoji('🎧'),
                    new StringSelectMenuOptionBuilder().setLabel('Watching').setValue('Watching').setEmoji('👀'),
                    new StringSelectMenuOptionBuilder().setLabel('Streaming (Twitch Link Required)').setValue('Streaming').setEmoji('🟣'),
                    new StringSelectMenuOptionBuilder().setLabel('Custom Status').setValue('Custom').setEmoji('💬')
                );

            return interaction.update({
                content: '🎭 **Langkah 2/4:** Pilih jenis **Status Activity** untuk bot kloningan baru:',
                components: [new ActionRowBuilder().addComponents(select)]
            });
        }

        // Langkah 3/4 Create: Pilih Activity -> Tampilkan Checklist + Save & Continue
        if (id.startsWith('clone_select_create_activity:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const chosenStatus = id.split(':')[1];
            const chosenActivity = interaction.values[0];
            const mainClient = getMainClient(client);
            const availableCommands = getAvailableCommandsList(mainClient);

            if (!client.pendingCloneSetup) client.pendingCloneSetup = new Map();
            const session = { selectAll: true, page1: [], page2: [] };
            client.pendingCloneSetup.set(interaction.user.id, session);

            const components = buildCommandSelectorComponents(
                'clone_cmd_create',
                `${chosenStatus}:${chosenActivity}`,
                availableCommands,
                session
            );

            return interaction.update({
                content:
                    `🚀 **Langkah 3/4:** Pilih **Slash Commands** yang ingin di-Deploy (${availableCommands.length} total perintah):\n` +
                    '• Biarkan **✅ Select All Commands** tercentang untuk semua perintah, atau pilih perintah tertentu lalu klik **✅ Save & Continue**.',
                components
            });
        }

        // Langkah 3/4 Create: Update Pilihan Page 1 / Page 2
        if (id.startsWith('clone_cmd_create_p1:') || id.startsWith('clone_cmd_create_p2:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);
            const isPage2 = id.startsWith('clone_cmd_create_p2:');
            const [, chosenStatus, chosenActivity] = id.split(':');

            const mainClient = getMainClient(client);
            const availableCommands = getAvailableCommandsList(mainClient);

            if (!client.pendingCloneSetup) client.pendingCloneSetup = new Map();
            const session =
                client.pendingCloneSetup.get(interaction.user.id) ||
                { selectAll: true, page1: [], page2: [] };

            updateCommandSelectionSession(session, isPage2, interaction.values);
            client.pendingCloneSetup.set(interaction.user.id, session);

            const components = buildCommandSelectorComponents(
                'clone_cmd_create',
                `${chosenStatus}:${chosenActivity}`,
                availableCommands,
                session
            );

            return interaction.update({ components });
        }

        // Edit Langkah 1/4: Pilih target bot -> Pilih Status Indikator baru
        if (id === 'clone_select_edit_target') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);
            const botId = interaction.values[0];

            const statusSelect = new StringSelectMenuBuilder()
                .setCustomId(`clone_select_edit_status:${botId}`)
                .setPlaceholder('Pilih Status Indikator baru...')
                .addOptions(
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Online')
                        .setDescription('Indikator lingkaran hijau aktif')
                        .setValue('online')
                        .setEmoji('🟢'),
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Idle')
                        .setDescription('Indikator bulan sabit kuning')
                        .setValue('idle')
                        .setEmoji('🌙'),
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Do Not Disturb')
                        .setDescription('Indikator merah jangan ganggu')
                        .setValue('dnd')
                        .setEmoji('⛔'),
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Invisible (Tampak Offline)')
                        .setDescription('Tampak offline tapi tetap aktif merespons')
                        .setValue('invisible')
                        .setEmoji('👻')
                );

            return interaction.update({
                content: '🔘 **Langkah 1/4 Edit:** Pilih **Status Indikator** baru untuk bot ini:',
                components: [new ActionRowBuilder().addComponents(statusSelect)]
            });
        }

        // Edit Langkah 2/4: Setelah pilih Status Indikator -> Pilih jenis Activity baru
        if (id.startsWith('clone_select_edit_status:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);
            const [, botId] = id.split(':');
            const chosenStatus = interaction.values[0];

            const select = new StringSelectMenuBuilder()
                .setCustomId(`clone_select_edit_activity:${botId}:${chosenStatus}`)
                .setPlaceholder('Pilih jenis Status Activity baru...')
                .addOptions(
                    new StringSelectMenuOptionBuilder()
                        .setLabel('Kosong (Tanpa Status)')
                        .setDescription('Hapus Rich Presence maupun Custom Status')
                        .setValue('None')
                        .setEmoji('🚫'),
                    new StringSelectMenuOptionBuilder().setLabel('Playing').setValue('Playing').setEmoji('🎮'),
                    new StringSelectMenuOptionBuilder().setLabel('Listening').setValue('Listening').setEmoji('🎧'),
                    new StringSelectMenuOptionBuilder().setLabel('Watching').setValue('Watching').setEmoji('👀'),
                    new StringSelectMenuOptionBuilder().setLabel('Streaming (Twitch Link Required)').setValue('Streaming').setEmoji('🟣'),
                    new StringSelectMenuOptionBuilder().setLabel('Custom Status').setValue('Custom').setEmoji('💬')
                );

            return interaction.update({
                content: '🎭 **Langkah 2/4 Edit:** Pilih jenis **Status Activity** baru untuk bot ini:',
                components: [new ActionRowBuilder().addComponents(select)]
            });
        }

        // Edit Langkah 3/4: Setelah pilih Activity -> Edit Checklist + Save & Continue
        if (id.startsWith('clone_select_edit_activity:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);
            const [, botId, chosenStatus] = id.split(':');
            const chosenActivity = interaction.values[0];

            const clones = getClonesByGuild(interaction.guildId);
            const target = clones.find((b) => b.id === botId);
            if (!target) {
                return interaction.update({
                    content: `${config.emojis.error} Bot tidak ditemukan di server ini.`,
                    components: []
                });
            }

            const mainClient = getMainClient(client);
            const availableCommands = getAvailableCommandsList(mainClient);

            if (!client.pendingCloneEdit) client.pendingCloneEdit = new Map();
            const session = initSessionFromStored(target.deployedCommands, availableCommands);
            client.pendingCloneEdit.set(interaction.user.id, session);

            const components = buildCommandSelectorComponents(
                'clone_cmd_edit',
                `${botId}:${chosenStatus}:${chosenActivity}`,
                availableCommands,
                session
            );

            return interaction.update({
                content:
                    `🚀 **Langkah 3/4 Edit:** Sesuaikan **Slash Commands** untuk **${getDisplayName(target)}** (${availableCommands.length} total perintah):\n` +
                    '• Pilihan sebelumnya sudah otomatis tercentang. Ubah centang jika perlu, lalu klik **✅ Save & Continue**.',
                components
            });
        }

        // Edit Langkah 3/4: Update Pilihan Page 1 / Page 2
        if (id.startsWith('clone_cmd_edit_p1:') || id.startsWith('clone_cmd_edit_p2:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);
            const isPage2 = id.startsWith('clone_cmd_edit_p2:');
            const [, botId, chosenStatus, chosenActivity] = id.split(':');

            const mainClient = getMainClient(client);
            const availableCommands = getAvailableCommandsList(mainClient);

            if (!client.pendingCloneEdit) client.pendingCloneEdit = new Map();
            const session =
                client.pendingCloneEdit.get(interaction.user.id) ||
                { selectAll: true, page1: [], page2: [] };

            updateCommandSelectionSession(session, isPage2, interaction.values);
            client.pendingCloneEdit.set(interaction.user.id, session);

            const components = buildCommandSelectorComponents(
                'clone_cmd_edit',
                `${botId}:${chosenStatus}:${chosenActivity}`,
                availableCommands,
                session
            );

            return interaction.update({ components });
        }

        // Hapus 1 Bot terpilih dari server ini
        if (id === 'clone_select_delete_target') {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const targetId = interaction.values[0];
            const allClones = loadClones();
            const targetBot = allClones.find((b) => b.id === targetId && b.guildId === interaction.guildId);

            if (!targetBot) {
                return interaction.reply({
                    content: `${config.emojis.error} Bot tidak ditemukan di server ini.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            await stopCloneInstance(targetId);
            const updatedAll = allClones.filter((b) => b.id !== targetId);
            saveClones(updatedAll);

            const remainingInGuild = updatedAll.filter((b) => b.guildId === interaction.guildId).length;

            return interaction.update({
                content: `🗑️ Bot **${getDisplayName(targetBot)}** berhasil dihapus dan dimatikan. (Sisa di server ini: \`${remainingInGuild}/${MAX_CLONES} Bot\`)`,
                components: []
            });
        }

        return;
    }

    // ==========================================
    // 2. PENANGANAN MODAL SUBMIT
    // ==========================================
    if (interaction.isModalSubmit()) {
        // --- MODAL CLONE-BOT: CREATE ---
        if (interaction.customId.startsWith('modal_clone_create:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const [, chosenStatus, chosenActivity] = interaction.customId.split(':');
            const selectedCommands = client.pendingCloneSetupFinal?.get(interaction.user.id);
            client.pendingCloneSetupFinal?.delete(interaction.user.id);
            client.pendingCloneSetup?.delete(interaction.user.id);

            const token = interaction.fields.getTextInputValue('clone_token').trim();
            const nickname = interaction.fields.getTextInputValue('clone_nickname').trim() || null;
            let accentColor = interaction.fields.getTextInputValue('clone_accent_color').trim() || '#7CECAB';
            if (!accentColor.startsWith('#')) accentColor = `#${accentColor}`;

            if (!/^#[0-9A-Fa-f]{6}$/.test(accentColor)) {
                return interaction.reply({
                    content: `${config.emojis.error} Format warna aksen tidak valid. Gunakan kode Hex seperti \`#7CECAB\`.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            let activityText = '';
            let twitchUrl = '';
            let bio = '';

            if (chosenActivity === 'None') {
                bio = interaction.fields.getTextInputValue('clone_bio').trim();
            } else if (chosenActivity === 'Streaming') {
                activityText = interaction.fields.getTextInputValue('clone_activity_text').trim();
                twitchUrl = interaction.fields.getTextInputValue('clone_twitch_url').trim();
                const isTwitch = /^https?:\/\/(www\.)?twitch\.tv\/[a-zA-Z0-9_]{2,25}\/?$/i.test(twitchUrl);
                if (!isTwitch) {
                    return interaction.reply({
                        content: `${config.emojis.error} Opsi **Streaming** wajib menyertakan link Twitch yang valid (\`https://www.twitch.tv/username\`).`,
                        flags: MessageFlags.Ephemeral
                    });
                }
            } else {
                activityText = interaction.fields.getTextInputValue('clone_activity_text').trim();
                bio = interaction.fields.getTextInputValue('clone_bio').trim();
            }

            const guildClones = getClonesByGuild(interaction.guildId);
            if (guildClones.length >= MAX_CLONES) {
                return interaction.reply({
                    content: `${config.emojis.error} Maksimal hanya **${MAX_CLONES} Bot** yang diizinkan di server ini.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            await interaction.deferReply({ flags: MessageFlags.Ephemeral });

            const mainClient = getMainClient(client);
            const finalCommands = Array.isArray(selectedCommands) ? selectedCommands : ['__ALL__'];

            const newBot = {
                id: `clone_${Date.now()}`,
                guildId: interaction.guildId,
                token,
                nickname,
                username: '',
                bio,
                status: chosenStatus || 'online',
                activityType: chosenActivity,
                activityText,
                twitchUrl,
                deployedCommands: finalCommands,
                accentColor: accentColor.toUpperCase(),
                avatarUrl: '',
                bannerUrl: ''
            };

            try {
                const cloneClient = await startCloneInstance(newBot, mainClient, interaction.guildId);
                newBot.username = cloneClient?.user?.username || '';

                const allClones = loadClones();
                allClones.push(newBot);
                saveClones(allClones);

                const statusTextMap = {
                    online: '🟢 Online',
                    idle: '🌙 Idle',
                    dnd: '⛔ Do Not Disturb',
                    invisible: '👻 Invisible (Tampak Offline)'
                };

                const activitySummary =
                    chosenActivity === 'None'
                        ? '_Kosong (Tanpa Status)_'
                        : `${newBot.activityType} — \`${newBot.activityText}\``;

                const cmdSummary = finalCommands.includes('__ALL__')
                    ? '**✅ Semua Perintah Aktif**'
                    : finalCommands.length === 0
                        ? '_Tidak ada perintah dipilih_'
                        : finalCommands.map((c) => `\`/${c}\``).join(', ');

                const displayNick = newBot.nickname
                    ? newBot.nickname
                    : `${newBot.username || 'Default Username'} *(Default)*`;

                return interaction.editReply({
                    content:
                        `${config.emojis.success} **Bot Kloningan Berhasil Dibuat & Aktif!**\n` +
                        `• **Nickname:** ${displayNick}\n` +
                        `• **Indikator:** ${statusTextMap[newBot.status] || '🟢 Online'}\n` +
                        `• **Commands Di-Deploy:** ${cmdSummary}\n` +
                        `• **Bio:** ${newBot.bio || '-'}\n` +
                        `• **Activity:** ${activitySummary}\n` +
                        `• **Accent Color:** \`${newBot.accentColor}\`\n` +
                        `• Tekan tombol **🔄 Refresh** di panel utama untuk memperbarui tampilan kontainer.`
                });
            } catch (err) {
                return interaction.editReply({
                    content: `${config.emojis.error} **Gagal login bot kloningan:** Pastikan Token valid dan Privileged Gateway Intents aktif.\nDetail: \`${err.message}\``
                });
            }
        }

        // --- MODAL CLONE-BOT: EDIT ---
        if (interaction.customId.startsWith('modal_clone_edit:')) {
            if (!isAdmin(interaction)) return rejectNoAdmin(interaction);

            const [, botId, chosenStatus, chosenActivity] = interaction.customId.split(':');
            const selectedCommands = client.pendingCloneEditFinal?.get(interaction.user.id);
            client.pendingCloneEditFinal?.delete(interaction.user.id);
            client.pendingCloneEdit?.delete(interaction.user.id);

            const nickname = interaction.fields.getTextInputValue('edit_nickname').trim() || null;
            const bio = interaction.fields.getTextInputValue('edit_bio').trim();
            let accentColor = interaction.fields.getTextInputValue('edit_accent_color').trim() || '#7CECAB';
            if (!accentColor.startsWith('#')) accentColor = `#${accentColor}`;

            if (!/^#[0-9A-Fa-f]{6}$/.test(accentColor)) {
                return interaction.reply({
                    content: `${config.emojis.error} Format warna aksen tidak valid (contoh: \`#7CECAB\`).`,
                    flags: MessageFlags.Ephemeral
                });
            }

            let activityText = '';
            let twitchUrl = '';

            if (chosenActivity !== 'None') {
                activityText = interaction.fields.getTextInputValue('edit_activity_text').trim();
            }

            if (chosenActivity === 'Streaming') {
                twitchUrl = interaction.fields.getTextInputValue('edit_twitch_url').trim();
                const isTwitch = /^https?:\/\/(www\.)?twitch\.tv\/[a-zA-Z0-9_]{2,25}\/?$/i.test(twitchUrl);
                if (!isTwitch) {
                    return interaction.reply({
                        content: `${config.emojis.error} Opsi **Streaming** wajib menyertakan link Twitch yang valid.`,
                        flags: MessageFlags.Ephemeral
                    });
                }
            }

            const allClones = loadClones();
            const idx = allClones.findIndex((b) => b.id === botId && b.guildId === interaction.guildId);
            if (idx === -1) {
                return interaction.reply({
                    content: `${config.emojis.error} Bot tidak ditemukan di server ini.`,
                    flags: MessageFlags.Ephemeral
                });
            }

            await interaction.deferReply({ flags: MessageFlags.Ephemeral });

            const updatedCommands = Array.isArray(selectedCommands)
                ? selectedCommands
                : allClones[idx].deployedCommands;

            const activeClient = activeClones.get(botId);
            const mainClient = getMainClient(client);

            allClones[idx] = {
                ...allClones[idx],
                nickname,
                username: activeClient?.user?.username || allClones[idx].username || '',
                bio,
                status: chosenStatus || 'online',
                activityType: chosenActivity,
                activityText,
                twitchUrl,
                deployedCommands: updatedCommands,
                accentColor: accentColor.toUpperCase()
            };
            saveClones(allClones);

            if (activeClient && activeClient.user) {
                activeClient.cloneConfig = allClones[idx];
                await syncCloneProfile(activeClient, allClones[idx], interaction.guildId);
                await deployCommandsToClone(
                    allClones[idx],
                    activeClient.user.id,
                    mainClient,
                    interaction.guildId
                );
            } else {
                await startCloneInstance(allClones[idx], mainClient, interaction.guildId).catch(() => {});
            }

            const displayName = getDisplayName(allClones[idx]);

            return interaction.editReply({
                content: `${config.emojis.success} Profil, Indikator, Activity, dan pilihan **Deploy Commands** untuk **${displayName}** berhasil diperbarui & diterapkan! Tekan **🔄 Refresh** di panel untuk melihat pembaruan.`
            });
        }

        // --- MODAL BAWAAN NATIVEAUTO: Announcement ---
        if (interaction.customId.startsWith('announce_modal_')) {
            try {
                const data = interaction.customId.split('_');
                const channelId = data[2];
                const roleId = data[3];

                const channel = await client.channels.fetch(channelId);
                const title = interaction.fields.getTextInputValue('announce_title') || 'Pengumuman Server';
                const content = interaction.fields.getTextInputValue('announce_content');

                const files = client.tempFiles?.get(interaction.user.id) || [];
                client.tempFiles?.delete(interaction.user.id);

                const announceEmbed = new EmbedBuilder()
                    .setTitle(`${config.emojis.announcement} ${title}`)
                    .setDescription(content)
                    .setColor(activeEmbedColor)
                    .setFooter({ text: `Dikirim oleh ${interaction.user.tag}`, iconURL: interaction.user.displayAvatarURL() })
                    .setTimestamp();

                if (files.length > 0) announceEmbed.setImage(files[0]);

                let pingContent = '';
                if (roleId !== 'none') pingContent = `<@&${roleId}>`;

                await channel.send({
                    content: pingContent || null,
                    embeds: [announceEmbed],
                    files: files,
                    allowedMentions: { parse: ['roles', 'everyone'] }
                });

                const successEmbed = new EmbedBuilder()
                    .setColor(config.successColor)
                    .setDescription(`${config.emojis.success} Pengumuman berhasil dikirim ke ${channel}!`);

                return await interaction.reply({ embeds: [successEmbed], flags: MessageFlags.Ephemeral });
            } catch (error) {
                console.error('Error pada modal:', error);
                return;
            }
        }
        return;
    }

    // ==========================================
    // 3. PENANGANAN SLASH COMMAND
    // ==========================================
    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    const { cooldowns } = client;
    if (!cooldowns.has(command.data.name)) {
        cooldowns.set(command.data.name, new Collection());
    }

    const now = Date.now();
    const timestamps = cooldowns.get(command.data.name);
    const cooldownAmount = (command.cooldown || 3) * 1000;

    if (timestamps.has(interaction.user.id)) {
        const expirationTime = timestamps.get(interaction.user.id) + cooldownAmount;
        if (now < expirationTime) {
            const expiredTimestamp = Math.round(expirationTime / 1000);
            const cooldownEmbed = new EmbedBuilder()
                .setColor(config.errorColor)
                .setDescription(`${config.emojis.error} Harap tunggu! Anda dapat menggunakan perintah ini lagi pada <t:${expiredTimestamp}:R>.`);
            return interaction.reply({ embeds: [cooldownEmbed], flags: MessageFlags.Ephemeral }).catch(() => {});
        }
    }

    timestamps.set(interaction.user.id, now);
    setTimeout(() => timestamps.delete(interaction.user.id), cooldownAmount);

    try {
        await command.execute(interaction, client);
    } catch (error) {
        console.error(`Error saat menjalankan /${interaction.commandName}:`, error);

        const errorEmbed = new EmbedBuilder()
            .setColor(config.errorColor)
            .setDescription(`${config.emojis.error} Terjadi kesalahan saat menjalankan perintah ini.`);

        try {
            if (interaction.replied || interaction.deferred) {
                await interaction.followUp({ embeds: [errorEmbed], flags: MessageFlags.Ephemeral });
            } else {
                await interaction.reply({ embeds: [errorEmbed], flags: MessageFlags.Ephemeral });
            }
        } catch (fallbackError) {
            console.error('Gagal mengirimkan pesan error.');
        }
    }
}

module.exports = {
    name: 'interactionCreate',
    handleInteraction,
    async execute(interaction, client) {
        await handleInteraction(interaction, client);
    }
};