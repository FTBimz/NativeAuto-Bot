const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const axios = require('axios');
const config = require('../../config.json');

const GAS_TRANSLATE_URL = 'https://script.google.com/macros/s/AKfycbzatTAhbNX3q7WHyb-x39zka-jUku-PoCPWnzhda85HPk_LSQR-r2rCjLDG9XZZZ4W_Eg/exec';

module.exports = {
    cooldown: 10,
    data: new SlashCommandBuilder()
        .setName('translate')
        .setDescription('Terjemahkan teks secara langsung di Discord')
        .addStringOption(option =>
            option.setName('teks')
                .setDescription('Teks yang ingin diterjemahkan')
                .setRequired(true)
        )
        .addStringOption(option =>
            option.setName('ke_bahasa')
                .setDescription('Bahasa tujuan (Default: Indonesia)')
                .setRequired(false)
                .addChoices(
                    { name: 'Indonesia (ID)', value: 'id' },
                    { name: 'Inggris (EN)', value: 'en' },
                    { name: 'Jepang (JA)', value: 'ja' },
                    { name: 'Korea (KO)', value: 'ko' },
                    { name: 'Mandarin (ZH)', value: 'zh-CN' },
                    { name: 'Arab (AR)', value: 'ar' },
                    { name: 'Prancis (FR)', value: 'fr' },
                    { name: 'Jerman (DE)', value: 'de' },
                    { name: 'Spanyol (ES)', value: 'es' },
                    { name: 'Rusia (RU)', value: 'ru' },
                    { name: 'Italia (IT)', value: 'it' },
                    { name: 'Portugis (PT)', value: 'pt' },
                    { name: 'Belanda (NL)', value: 'nl' },
                    { name: 'Turki (TR)', value: 'tr' },
                    { name: 'Vietnam (VI)', value: 'vi' },
                    { name: 'Thailand (TH)', value: 'th' },
                    { name: 'Hindi (HI)', value: 'hi' },
                    { name: 'Filipina (TL)', value: 'tl' },
                    { name: 'Melayu (MS)', value: 'ms' },
                    { name: 'Polandia (PL)', value: 'pl' },
                    { name: 'Swedia (SV)', value: 'sv' },
                    { name: 'Yunani (EL)', value: 'el' },
                    { name: 'Ukraina (UK)', value: 'uk' },
                    { name: 'Rumania (RO)', value: 'ro' },
                    { name: 'Latin (LA)', value: 'la' }
                )
        ),

    async execute(interaction, client) {
        await interaction.deferReply();

        const teks = interaction.options.getString('teks');
        const targetLang = interaction.options.getString('ke_bahasa') || 'id';
        const embedColor = client?.cloneConfig?.accentColor || config.embedColor;

        let translatedText = null;
        let detectedLang = 'AUTO';

        // 1. Jalur Utama: Google Apps Script Bridge (100% Anti-429 di bot-hosting.net)
        if (GAS_TRANSLATE_URL && GAS_TRANSLATE_URL.endsWith('/exec')) {
            try {
                const res = await axios.get(GAS_TRANSLATE_URL, {
                    params: { text: teks, target: targetLang },
                    maxRedirects: 5,
                    headers: {
                        'User-Agent': 'Mozilla/5.0'
                    },
                    timeout: 12000
                });
                if (res.data?.translatedText) {
                    translatedText = res.data.translatedText;
                    detectedLang = res.data.detectedLang || 'AUTO';
                }
            } catch (gasErr) {
                console.error('[Translate GAS Error]:', gasErr.response?.status || gasErr.message);
            }
        }

        // 2. Jalur Cadangan: Google Translate GTX langsung
        if (!translatedText) {
            try {
                const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(teks)}`;
                const response = await axios.get(url, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
                    },
                    timeout: 6000
                });
                if (response.data?.[0]) {
                    translatedText = response.data[0].map(item => item[0]).join('');
                    detectedLang = (response.data[2] || 'AUTO').toUpperCase();
                }
            } catch (err) {
                console.error('[Translate Fallback Error]:', err.response?.status || err.message);
            }
        }

        if (!translatedText) {
            const errEmbed = new EmbedBuilder()
                .setColor(config.errorColor)
                .setDescription(`${config.emojis.error} Server penerjemah sedang sibuk. Silakan coba lagi nanti.`);
            return interaction.editReply({ embeds: [errEmbed] });
        }

        const embed = new EmbedBuilder()
            .setColor(embedColor)
            .setTitle('<:translate:1582651850849652756> Translate')
            .setDescription(
                `**${detectedLang}:**\n${teks}\n\n` +
                `**${targetLang.toUpperCase()}:**\n${translatedText}`
            )
            .setTimestamp();

        await interaction.editReply({ embeds: [embed] });
    }
};