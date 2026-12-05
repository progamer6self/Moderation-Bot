
import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

const responses = [
    { text: 'It is certain.', type: 'positive' },
    { text: 'Without a doubt.', type: 'positive' },
    { text: 'Yes, definitely.', type: 'positive' },
    { text: 'You can count on it.', type: 'positive' },
    { text: 'Most likely.', type: 'positive' },
    { text: 'Outlook good.', type: 'positive' },
    { text: 'Signs point to yes.', type: 'positive' },
    { text: 'Yes.', type: 'positive' },
    { text: 'Reply hazy, try again.', type: 'neutral' },
    { text: 'Ask again later.', type: 'neutral' },
    { text: 'Better not tell you now.', type: 'neutral' },
    { text: 'Cannot predict right now.', type: 'neutral' },
    { text: 'Concentrate and ask again.', type: 'neutral' },
    { text: 'Do not count on it.', type: 'negative' },
    { text: 'My reply is no.', type: 'negative' },
    { text: 'My sources say no.', type: 'negative' },
    { text: 'Outlook not so good.', type: 'negative' },
    { text: 'Very doubtful.', type: 'negative' },
    { text: 'Unlikely.', type: 'negative' },
    { text: 'Definitely not.', type: 'negative' }
];

const colors = {
    positive: 0x2ECC71,
    neutral: 0xF1C40F,
    negative: 0xE74C3C
};

export default {
    data: new SlashCommandBuilder()
        .setName('8ball')
        .setDescription('Ask the Magic 8-Ball a question.')
        .setDefaultMemberPermissions(null)
        .setDMPermission(false)
        .addStringOption(option =>
            option
                .setName('question')
                .setDescription('Your question for the Magic 8-Ball')
                .setRequired(true)
                .setMaxLength(500)
        ),

    async execute(interaction) {
        try {
            await interaction.deferReply();

            const question = interaction.options.getString('question', true);
            const response = responses[
                Math.floor(Math.random() * responses.length)
            ];

            const embed = new EmbedBuilder()
                .setColor(colors[response.type])
                .setTitle('🎱 Magic 8-Ball')
                .addFields(
                    {
                        name: 'Your Question',
                        value: question
                    },
                    {
                        name: 'The 8-Ball Says',
                        value: `**${response.text}**`
                    }
                )
                .setFooter({
                    text: `Asked by ${interaction.user.username}`
                })
                .setTimestamp();

            await interaction.editReply({
                embeds: [embed]
            });

        } catch (error) {
            console.error('8ball command error:', error);

            const errorMessage = {
                content: 'Something went wrong while using the 8-Ball.'
            };

            if (interaction.deferred || interaction.replied) {
                await interaction.followUp(errorMessage).catch(() => {});
            } else {
                await interaction.reply({
                    ...errorMessage,
                    ephemeral: true
                }).catch(() => {});
            }
        }
    }
};
