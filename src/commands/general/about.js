const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const config = require('../../config.json');
const { getEmojis } = require('../../utils/cloneManager');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('about')
        .setDescription('Tentang NativeAuto Bot'),

    async execute(interaction) {
        const emojis = getEmojis(interaction.client);
        const embedColor = interaction.client.cloneConfig?.accentColor || config.embedColor;
        const botName = interaction.client.cloneConfig?.nickname || 'NativeAuto';

        const embed = new EmbedBuilder()
            .setColor(embedColor)
            // Judul Kecil (Author)
            .setAuthor({ 
                name: botName, 
                iconURL: interaction.client.user.displayAvatarURL() 
            })
            // Judul Utama
            .setTitle('About')
            // Deskripsi Konten Utama
            .setDescription(
                `**NativeAuto - v2.1.5**\n` +
                `NativeAuto adalah bot Discord serbaguna berbasis Indonesia yang dirancang untuk membantu pengelolaan server, utilitas, sistem tiket, dan otomatisasi media.\n\n` +

                `**Sosial Media:**\n` +
                `${emojis.youtube} [PremierPro](https://www.youtube.com/channel/UCa1P_LAq4FA5OQOW1UFoZ7A)\n` +
                `${emojis.instagram} [@bimamauluta](https://www.instagram.com/bimamauluta?igsh=MW4yYnpyMTlhNnNjbw==)\n` +
                `${emojis.tiktok} [@premier_pro](https://www.tiktok.com/@premier_pro?_r=1&_t=ZS-97wXQhPNoRt)\n` +
                `${emojis.discord_animated} **Dukungan:** [Fusion Pro](https://discord.gg/AwYnSzUE9P)\n\n` +

                `**Dukung kami:**\n` +
                `${emojis.sociabuzz} [SociaBuzz](https://sociabuzz.com/bimame/tribe)\n` +
                `${emojis.saweria} [Saweria](https://saweria.co/bimame)\n` +
                `${emojis.paypal} [PayPal](https://www.paypal.com/paypalme/bimamauluta)\n\n` +

                `**Source:**\n` +
                `${emojis.github} [GitHub Repository](https://github.com/FTBimz/NativeAuto-Bot)\n\n` +

                `[Terms of Service](https://drive.google.com/file/d/1KsddlSnrmDW6sbIqoKChEWobLuoxZCC8/view?usp=drive_link) | [Privacy Policy](https://drive.google.com/file/d/1pUAHpJGQqQ6HwHjJecVg93T6e1st8s0-/view?usp=drive_link)`
            )
            // Footer Pesan
            .setFooter({ 
                text: 'Berbasis Node.js diatas Javascript diciptakan dari Indonesia 🇮🇩' 
            });

        await interaction.reply({ embeds: [embed] });
    }
};