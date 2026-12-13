const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const config = require('../../config.json');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('delete')
        .setDescription('Hapus pesan secara manual menggunakan ID Pesan atau Link Pesan')
        .addStringOption(option =>
            option.setName('id_pesan')
                .setDescription('ID Pesan atau Link Pesan di channel ini')
                .setRequired(true)
        ),

    async execute(interaction) {
        await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

        const rawInput = interaction.options.getString('id_pesan').trim();
        // Mendukung input ID Pesan langsung maupun full Message Link
        const messageId = rawInput.includes('/') ? rawInput.split('/').pop() : rawInput;

        try {
            const channel = interaction.channel ?? await interaction.client.channels.fetch(interaction.channelId);
            const targetMessage = await channel.messages.fetch(messageId);

            const isBotMessage = targetMessage.author.id === interaction.client.user.id;

            // Di DM pribadi, bot hanya bisa menghapus pesan miliknya sendiri
            if (!interaction.guild && !isBotMessage) {
                const dmErrorEmbed = new EmbedBuilder()
                    .setColor(config.errorColor)
                    .setDescription(`${config.emojis.error} **Gagal menghapus pesan**: Di dalam pesan pribadi (DM), saya hanya dapat menghapus pesan yang dikirim oleh NativeAuto.`);
                return await interaction.editReply({ embeds: [dmErrorEmbed] });
            }

            // Di dalam server, jika bukan pesan milik bot, cek izin ManageMessages
            if (interaction.guild && !isBotMessage) {
                const userHasPerm = interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages);
                const botHasPerm = interaction.guild.members.me?.permissionsIn(channel).has(PermissionFlagsBits.ManageMessages);

                if (!userHasPerm || !botHasPerm) {
                    const permErrorEmbed = new EmbedBuilder()
                        .setColor(config.errorColor)
                        .setDescription(`${config.emojis.error} **Gagal menghapus pesan**: Kamu dan bot memerlukan izin **Kelola Pesan (Manage Messages)** untuk menghapus pesan milik pengguna lain.`);
                    return await interaction.editReply({ embeds: [permErrorEmbed] });
                }
            }

            await targetMessage.delete();

            const locationText = interaction.guild ? `di ${channel}` : 'di pesan pribadi ini';
            const successEmbed = new EmbedBuilder()
                .setColor(config.successColor)
                .setDescription(`${config.emojis.success} **Pesan berhasil dihapus ${locationText}.**`);

            await interaction.editReply({ embeds: [successEmbed] });
        } catch (error) {
            console.error('Delete Error:', error.message);
            const catchEmbed = new EmbedBuilder()
                .setColor(config.errorColor)
                .setDescription(`${config.emojis.error} **Gagal menghapus pesan**: Pesan tidak ditemukan di channel ini, ID Pesan tidak valid, atau izin tidak mencukupi.`);

            await interaction.editReply({ embeds: [catchEmbed] });
        }
    }
};