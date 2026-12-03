const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const config = require('../../config.json');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('edit')
        .setDescription('Edit pesan teks yang dikirim oleh NativeAuto menggunakan ID Pesan')
        .addStringOption(option =>
            option.setName('id_pesan')
                .setDescription('ID Pesan milik bot di channel ini')
                .setRequired(true)
        )
        .addStringOption(option =>
            option.setName('pesan')
                .setDescription('Isi teks baru untuk pesan tersebut')
                .setRequired(true)
        ),

    async execute(interaction) {
        await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

        const messageId = interaction.options.getString('id_pesan').trim();
        const newContent = interaction.options.getString('pesan');

        try {
            const targetMessage = await interaction.channel.messages.fetch(messageId);

            // Pastikan pesan benar-benar dikirim oleh NativeAuto
            if (targetMessage.author.id !== interaction.client.user.id) {
                const errorEmbed = new EmbedBuilder()
                    .setColor(config.errorColor)
                    .setDescription(`${config.emojis.error} **Gagal mengedit pesan**: Saya hanya dapat mengedit pesan yang dikirim oleh NativeAuto.`);
                return await interaction.editReply({ embeds: [errorEmbed] });
            }

            // Tolak jika pesan berisi embed, tombol interaktif, atau lampiran media (seperti /announcement, /giveaway, /ticket)
            if (targetMessage.embeds.length > 0 || targetMessage.components.length > 0 || targetMessage.attachments.size > 0) {
                const rejectEmbed = new EmbedBuilder()
                    .setColor(config.errorColor)
                    .setDescription(`${config.emojis.error} **Gagal mengedit pesan**: Embed sistem, pengumuman, dan panel interaktif tidak dapat diedit menggunakan \`/edit\`.`);
                return await interaction.editReply({ embeds: [rejectEmbed] });
            }

            await targetMessage.edit({
                content: newContent,
                allowedMentions: { parse: [] }
            });

            const successEmbed = new EmbedBuilder()
                .setColor(config.successColor)
                .setDescription(`${config.emojis.success} **Pesan berhasil diperbarui di ${interaction.channel}.**`);

            await interaction.editReply({ embeds: [successEmbed] });
        } catch (error) {
            console.error('Edit Error:', error.message);
            const catchEmbed = new EmbedBuilder()
                .setColor(config.errorColor)
                .setDescription(`${config.emojis.error} **Gagal mengedit pesan**: Pesan tidak ditemukan di channel ini atau ID Pesan tidak valid.`);

            await interaction.editReply({ embeds: [catchEmbed] });
        }
    }
};