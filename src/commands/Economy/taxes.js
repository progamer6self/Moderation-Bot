import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import { withErrorHandling } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

import {
    parseTaxDuration,
    getTaxRecord,
    saveTaxRecord
} from '../../utils/taxes.js';

const AUTHORIZED_USERS = [
    '1279759456363741189',
    '1510346083773972572'
];

const PAYMENT_DEADLINE = 24 * 60 * 60 * 1000;

export default {
    data: new SlashCommandBuilder()
        .setName('taxes')
        .setDescription('Issue a tax notice to a user.')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('User receiving the tax')
                .setRequired(true)
        )
        .addIntegerOption(option =>
            option.setName('amount')
                .setDescription('Tax amount')
                .setMinValue(1)
                .setRequired(true)
        )
        .addStringOption(option =>
            option.setName('time')
                .setDescription('Restriction duration, e.g. 30m, 72h, 2y')
                .setRequired(true)
        ),

    execute: withErrorHandling(async (interaction, config, client) => {
        await InteractionHelper.safeDefer(interaction);

        if (!AUTHORIZED_USERS.includes(interaction.user.id)) {
            return InteractionHelper.safeEditReply(
                interaction,
                'You are not authorized to use this command.'
            );
        }

        if (!interaction.guildId) {
            return InteractionHelper.safeEditReply(
                interaction,
                'This command can only be used in a server.'
            );
        }

        const target = interaction.options.getUser('user');
        const amount = interaction.options.getInteger('amount');
        const time = interaction.options.getString('time');

        if (target.bot || target.id === interaction.user.id) {
            return InteractionHelper.safeEditReply(
                interaction,
                'You cannot issue taxes to yourself or a bot.'
            );
        }

        const restrictionDurationMs = parseTaxDuration(time);

        if (!restrictionDurationMs) {
            return InteractionHelper.safeEditReply(
                interaction,
                'Invalid time. Use a positive number followed by s, m, h, or y. Examples: `5s`, `30m`, `72h`, `2y`.'
            );
        }

        const existingTax = await getTaxRecord(
            client,
            interaction.guildId,
            target.id
        );

        if (existingTax) {
            return InteractionHelper.safeEditReply(
                interaction,
                'This user already has an outstanding tax.'
            );
        }

        const now = Date.now();
        const dueAt = now + PAYMENT_DEADLINE;

        await saveTaxRecord(client, interaction.guildId, target.id, {
            userId: target.id,
            amount,
            createdAt: now,
            dueAt,
            restrictionDurationMs,
            assignedBy: interaction.user.id
        });

        const embed = new EmbedBuilder()
            .setColor(0xE74C3C)
            .setTitle('Tax Notice')
            .setDescription(
                `${target}, you have **1 day** to pay your taxes of **$${amount.toLocaleString()}**.\n\n` +
                `Failure to pay will result in a restriction for **${time}**.`
            )
            .addFields(
                {
                    name: 'Tax Amount',
                    value: `$${amount.toLocaleString()}`,
                    inline: true
                },
                {
                    name: 'Payment Deadline',
                    value: `<t:${Math.floor(dueAt / 1000)}:R>`,
                    inline: true
                },
                {
                    name: 'Restriction Duration',
                    value: time,
                    inline: true
                }
            )
            .setFooter({ text: 'Issued by the Tax System' })
            .setTimestamp();

        await interaction.channel.send({
            content: target.toString(),
            embeds: [embed],
            allowedMentions: { users: [target.id] }
        });

        return InteractionHelper.safeEditReply(
            interaction,
            `Tax notice successfully issued to ${target.tag || target.username}.`
        );
    }, { command: 'taxes' })
};
