
import { SlashCommandBuilder } from 'discord.js';

import { createEmbed } from '../../utils/embeds.js';
import {
    getEconomyData,
    getMaxBankCapacity
} from '../../utils/economy.js';

import {
    getTaxRecord
} from '../../utils/taxes.js';

import {
    withErrorHandling,
    createError,
    ErrorTypes
} from '../../utils/errorHandler.js';

import { logger } from '../../utils/logger.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

export default {
    data: new SlashCommandBuilder()
        .setName('balance')
        .setDescription("Check your or someone else's balance")
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('User to check balance for')
                .setRequired(false)
        ),

    execute: withErrorHandling(async (interaction, config, client) => {
        const deferred = await InteractionHelper.safeDefer(interaction);
        if (!deferred) return;

        const userOption = interaction.options.getUser('user');
        const targetUser = userOption || interaction.user;
        const guildId = interaction.guildId;

        logger.info(
            `[ECONOMY] Balance check - targetUser: ${targetUser.id}, guildId: ${guildId}`
        );

        if (targetUser.bot) {
            throw createError(
                'Bot user queried for balance',
                ErrorTypes.VALIDATION,
                "Bots don't have an economy balance."
            );
        }

        if (!guildId) {
            throw createError(
                'Balance checked outside a server',
                ErrorTypes.VALIDATION,
                'This command can only be used in a server.'
            );
        }

        const userData = await getEconomyData(
            client,
            guildId,
            targetUser.id
        );

        if (!userData) {
            throw createError(
                'Failed to load economy data',
                ErrorTypes.DATABASE,
                'Failed to load economy data. Please try again later.',
                { userId: targetUser.id, guildId }
            );
        }

        const taxRecord = await getTaxRecord(
            client,
            guildId,
            targetUser.id
        );

        const maxBank = getMaxBankCapacity(userData);

        const wallet = Number(userData.wallet) || 0;
        const bank = Number(userData.bank) || 0;

        let taxDebt = 0;

        if (taxRecord) {
            const remaining = taxRecord.remainingAmount ??
                (Number(taxRecord.amount) - Number(taxRecord.paidAmount || 0));

            taxDebt = Math.max(0, Number(remaining) || 0);
        }

        const totalFunds = wallet + bank;
        const netBalance = totalFunds - taxDebt;

        const embed = createEmbed({
            title: `${targetUser.username}'s Balance`,
            description: `Here is the current financial status for ${targetUser.username}.`
        })
            .addFields(
                {
                    name: '💵 Cash',
                    value: `$${wallet.toLocaleString()}`,
                    inline: true
                },
                {
                    name: '🏦 Bank',
                    value: `$${bank.toLocaleString()} / $${maxBank.toLocaleString()}`,
                    inline: true
                },
                {
                    name: '💰 Available Funds',
                    value: `$${totalFunds.toLocaleString()}`,
                    inline: true
                },
                {
                    name: '📄 Outstanding Tax Debt',
                    value: `$${taxDebt.toLocaleString()}`,
                    inline: true
                },
                {
                    name: '📊 Net Balance',
                    value: `**${netBalance < 0 ? '-' : ''}$${Math.abs(netBalance).toLocaleString()}**`,
                    inline: true
                }
            )
            .setFooter({
                text: `Requested by ${interaction.user.tag}`,
                iconURL: interaction.user.displayAvatarURL()
            });

        logger.info('[ECONOMY] Balance retrieved', {
            userId: targetUser.id,
            wallet,
            bank,
            taxDebt,
            netBalance
        });

        return InteractionHelper.safeEditReply(interaction, {
            embeds: [embed]
        });
    }, { command: 'balance' })
};
