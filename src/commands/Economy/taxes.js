
import { SlashCommandBuilder } from 'discord.js';

import { createEmbed } from '../../utils/embeds.js';
import { withErrorHandling } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

import {
    parseTaxDuration,
    getTaxRecord,
    saveTaxRecord,
    isTaxExempt
} from '../../utils/taxes.js';

import {
    getEconomyData,
    setEconomyData
} from '../../utils/economy.js';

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
            option
                .setName('user')
                .setDescription('User receiving the tax')
                .setRequired(true)
        )
        .addIntegerOption(option =>
            option
                .setName('amount')
                .setDescription('Total tax amount')
                .setMinValue(1)
                .setRequired(true)
        )
        .addStringOption(option =>
            option
                .setName('time')
                .setDescription('Restriction duration: 5s, 30m, 72h, 2d, 1y')
                .setRequired(true)
        ),

    execute: withErrorHandling(async (interaction, config, client) => {
        const deferred = await InteractionHelper.safeDefer(interaction);
        if (!deferred) return;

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

        if (await isTaxExempt(client, interaction.guildId, target.id)) {
            return InteractionHelper.safeEditReply(
                interaction,
                'This user is permanently exempt from taxes.'
            );
        }

        const restrictionDurationMs = parseTaxDuration(time);

        if (!restrictionDurationMs) {
            return InteractionHelper.safeEditReply(
                interaction,
                'Invalid time. Use a positive number followed by s, m, h, d, or y. Examples: 5s, 30m, 72h, 2d, 1y.'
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
                'This user already has a tax record. Use /disable taxes to remove it first.'
            );
        }

        const userData = await getEconomyData(
            client,
            interaction.guildId,
            target.id
        );

        const wallet = Number(userData.wallet);
        const bank = Number(userData.bank);

        if (
            !Number.isSafeInteger(wallet) ||
            !Number.isSafeInteger(bank) ||
            wallet < 0 ||
            bank < 0
        ) {
            throw new Error('Invalid economy data for this user.');
        }

        const now = Date.now();
        const dueAt = now + PAYMENT_DEADLINE;

        // Collect from wallet first, then bank.
        const collectedAmount = Math.min(wallet + bank, amount);
        const remainingAmount = amount - collectedAmount;

        const walletDeduction = Math.min(wallet, collectedAmount);
        const bankDeduction = collectedAmount - walletDeduction;

        const originalData = { ...userData };

        userData.wallet = wallet - walletDeduction;
        userData.bank = bank - bankDeduction;

        const saved = await setEconomyData(
            client,
            interaction.guildId,
            target.id,
            userData
        );

        if (!saved) {
            throw new Error('Could not collect the tax from the user.');
        }

        if (remainingAmount > 0) {
            try {
                await saveTaxRecord(
                    client,
                    interaction.guildId,
                    target.id,
                    {
                        userId: target.id,
                        amount,
                        paidAmount: collectedAmount,
                        remainingAmount,
                        createdAt: now,
                        dueAt,
                        restrictionDurationMs,
                        assignedBy: interaction.user.id
                    }
                );
            } catch (error) {
                await setEconomyData(
                    client,
                    interaction.guildId,
                    target.id,
                    originalData
                );

                throw error;
            }
        }

        const embed = createEmbed({
            title: 'Tax Notice',
            description:
                remainingAmount > 0
                    ? `${target}, a tax of **$${amount.toLocaleString()}** has been issued.\n\n` +
                      `**$${collectedAmount.toLocaleString()}** was collected immediately. You have 24 hours to pay the remaining **$${remainingAmount.toLocaleString()}**.\n\n` +
                      `Failure to pay the remaining amount will result in a restriction lasting **${time}**.`
                    : `${target}, your tax of **$${amount.toLocaleString()}** has been paid in full through your available funds. No restriction will be applied.`,
            color: remainingAmount > 0 ? 'error' : 'success',
            fields: [
                {
                    name: 'Total Tax',
                    value: `$${amount.toLocaleString()}`,
                    inline: true
                },
                {
                    name: 'Collected Immediately',
                    value: `$${collectedAmount.toLocaleString()}`,
                    inline: true
                },
                {
                    name: 'Remaining Debt',
                    value: `$${remainingAmount.toLocaleString()}`,
                    inline: true
                },
                ...(remainingAmount > 0
                    ? [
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
                    ]
                    : [])
            ]
        });

        await interaction.channel.send({
            content: target.toString(),
            embeds: [embed],
            allowedMentions: {
                users: [target.id]
            }
        });

        return InteractionHelper.safeEditReply(
            interaction,
            remainingAmount > 0
                ? `Tax issued to ${target.username}. Collected $${collectedAmount.toLocaleString()}; $${remainingAmount.toLocaleString()} remains unpaid.`
                : `Tax issued to ${target.username} and paid in full immediately.`
        );
    }, { command: 'taxes' })
};
