const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const config = require('../../config.json');

module.exports = {
    cooldown: 60, // 1 menit
    data: new SlashCommandBuilder()
        .setName('announcement')
        .setDescription('Kirim atau edit pengumuman resmi di server')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        // Subcommand 1: /announcement send
        .addSubcommand(subcommand =>
            subcommand.setName('send')
                .setDescription('Kirim pengumuman baru ke channel tertentu')
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel tujuan pengumuman')
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('pesan')
                        .setDescription('Isi pesan pengumuman Anda')
                        .setRequired(true))
                .addRoleOption(option =>
                    option.setName('mention_role')
                        .setDescription('Role yang akan diping (opsional, termasuk @everyone)'))
                .addAttachmentOption(option => option.setName('attachment_1').setDescription('File 1 (Gambar/Video)'))
                .addAttachmentOption(option => option.setName('attachment_2').setDescription('File 2 (Gambar/Video)'))
                .addAttachmentOption(option => option.setName('attachment_3').setDescription('File 3 (Gambar/Video)'))
                .addAttachmentOption(option => option.setName('attachment_4').setDescription('File 4 (Gambar/Video)'))
                .addAttachmentOption(option => option.setName('attachment_5').setDescription('File 5 (Gambar/Video)'))
        )
        // Subcommand 2: /announcement edit
        .addSubcommand(subcommand =>
            subcommand.setName('edit')
                .setDescription('Edit pengumuman yang sudah terkirim menggunakan ID Pesan')
                .addStringOption(option =>
                    option.setName('id_pesan')
                        .setDescription('ID Pesan pengumuman yang ingin diedit')
                        .setRequired(true))
                .addStringOption(option =>
                    option.setName('pesan')
                        .setDescription('Isi pesan pengumuman yang baru')
                        .setRequired(true))
                .addChannelOption(option =>
                    option.setName('channel')
                        .setDescription('Channel lokasi pengumuman (kosongkan jika di channel ini)')
                        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                        .setRequired(false))
                .addRoleOption(option =>
                    option.setName('mention_role')
                        .setDescription('Role yang akan diping (opsional, termasuk @everyone)')
                        .setRequired(false))
        ),

    async execute(interaction) {
        // 1. PANGGIL deferReply() DI BARIS PERTAMA (Mencegah timeout 3 detik API Discord)
        await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

        // 2. Pengecekan Izin Administrator
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
            const denyEmbed = new EmbedBuilder()
                .setColor(config.errorColor)
                .setDescription(`${config.emojis.error} Akses Ditolak! Perintah ini khusus Administrator.`);
            return interaction.editReply({ embeds: [denyEmbed] });
        }

        const subcommand = interaction.options.getSubcommand();
        const pesan = interaction.options.getString('pesan');
        const role = interaction.options.getRole('mention_role');

        // 3. Penanganan khusus tag @everyone vs Role biasa
        let pingText = '';
        if (role) {
            if (role.id === interaction.guild.id || role.name === '@everyone') {
                pingText = '@everyone';
            } else {
                pingText = `${role}`;
            }
        }

        // Susun teks pengumuman murni (Tag + Pesan)
        const finalContent = pingText ? `${pingText}\n\n${pesan}` : pesan;

        if (subcommand === 'send') {
            const channel = interaction.options.getChannel('channel');

            // Kumpulkan semua file lampiran
            const files = [];
            for (let i = 1; i <= 5; i++) {
                const attachment = interaction.options.getAttachment(`attachment_${i}`);
                if (attachment) files.push(attachment.url);
            }

            try {
                await channel.send({
                    content: finalContent,
                    files: files,
                    allowedMentions: {
                        parse: ['everyone', 'roles', 'users']
                    }
                });

                const successEmbed = new EmbedBuilder()
                    .setColor(config.successColor)
                    .setDescription(`${config.emojis.success} Pengumuman berhasil dikirim ke ${channel}!`);

                await interaction.editReply({ embeds: [successEmbed] });
            } catch (error) {
                console.error('Announcement Send Error:', error);
                const errorEmbed = new EmbedBuilder()
                    .setColor(config.errorColor)
                    .setDescription(`${config.emojis.error} Gagal mengirim pengumuman. Pastikan bot memiliki izin mengirim pesan dan melampirkan file di channel ${channel}.`);

                await interaction.editReply({ embeds: [errorEmbed] });
            }
        } else if (subcommand === 'edit') {
            const messageId = interaction.options.getString('id_pesan').trim();
            const targetChannel = interaction.options.getChannel('channel') || interaction.channel;

            try {
                const targetMessage = await targetChannel.messages.fetch(messageId);

                if (targetMessage.author.id !== interaction.client.user.id) {
                    const wrongAuthorEmbed = new EmbedBuilder()
                        .setColor(config.errorColor)
                        .setDescription(`${config.emojis.error} **Gagal mengedit**: Saya hanya dapat mengedit pengumuman yang dikirim oleh NativeAuto.`);
                    return interaction.editReply({ embeds: [wrongAuthorEmbed] });
                }

                // Edit teks pengumuman tanpa menghapus lampiran media yang sudah ada
                await targetMessage.edit({
                    content: finalContent,
                    allowedMentions: {
                        parse: ['everyone', 'roles', 'users']
                    }
                });

                const successEmbed = new EmbedBuilder()
                    .setColor(config.successColor)
                    .setDescription(`${config.emojis.success} Pengumuman berhasil diperbarui di ${targetChannel}!`);

                await interaction.editReply({ embeds: [successEmbed] });
            } catch (error) {
                console.error('Announcement Edit Error:', error);
                const errorEmbed = new EmbedBuilder()
                    .setColor(config.errorColor)
                    .setDescription(`${config.emojis.error} **Gagal mengedit pengumuman**: Pesan tidak ditemukan di ${targetChannel} atau ID Pesan tidak valid.`);

                await interaction.editReply({ embeds: [errorEmbed] });
            }
        }
    }
};