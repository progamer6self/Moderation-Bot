import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import { withErrorHandling } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

import {
    getEconomyData,
    setEconomyData
} from '../../utils/economy.js';

import {
    getTaxRecord,
    deleteTaxRecord
} from '../../utils/taxes.js';

export default {
    data: new SlashCommandBuilder()
        .setName('paytaxes')
        .setDescription('Pay your outstanding taxes.'),

    execute: withErrorHandling(async (interaction, config, client) => {
        await InteractionHelper.safeDefer(interaction);

        const guildId = interaction.guildId;
        const userId = interaction.user.id;

        if (!guildId) {
            return InteractionHelper.safeEditReply(
                interaction,
                'This command can only be used in a server.'
            );
        }

        const tax = await getTaxRecord(client, guildId, userId);

        if (!tax) {
            const embed = new EmbedBuilder()
                .setColor(0xE74C3C)
                .setTitle('No Outstanding Taxes')
                .setDescription('You currently have no taxes to pay.');

            return InteractionHelper.safeEditReply(interaction, {
                embeds: [embed]
            });
        }

        const userData = await getEconomyData(client, guildId, userId);

        const wallet = Number(userData.wallet);
        const bank = Number(userData.bank);
        const totalBalance = wallet + bank;

        if (
            !Number.isFinite(wallet) ||
            !Number.isFinite(bank) ||
            wallet < 0 ||
            bank < 0
        ) {
            throw new Error('Invalid economy balance data.');
        }

        if (totalBalance < tax.amount) {
            const embed = new EmbedBuilder()
                .setColor(0xE74C3C)
                .setTitle('Tax Payment Rejected')
                .setDescription(
                    'You do not have enough money to pay your taxes.'
                )
                .addFields(
                    {
                        name: 'Tax Amount',
                        value: `$${tax.amount.toLocaleString()}`,
                        inline: true
                    },
                    {
                        name: 'Your Balance',
                        value: `$${totalBalance.toLocaleString()}`,
                        inline: true
                    },
                    {
                        name: 'Missing Amount',
                        value: `$${(tax.amount - totalBalance).toLocaleString()}`,
                        inline: true
                    }
                )
                .setFooter({
                    text: 'No money was deducted. Your tax remains outstanding.'
                })
                .setTimestamp();

            return InteractionHelper.safeEditReply(interaction, {
                embeds: [embed]
            });
        }

        const originalData = { ...userData };

        const walletDeduction = Math.min(wallet, tax.amount);
        const bankDeduction = tax.amount - walletDeduction;

        userData.wallet = wallet - walletDeduction;
        userData.bank = bank - bankDeduction;

        const saved = await setEconomyData(
            client,
            guildId,
            userId,
            userData
        );

        if (!saved) {
            throw new Error('Failed to update the economy balance.');
        }

        try {
            await deleteTaxRecord(client, guildId, userId);
        } catch (error) {
            await setEconomyData(
                client,
                guildId,
                userId,
                originalData
            );

            throw error;
        }

        const embed = new EmbedBuilder()
            .setColor(0x2ECC71)
            .setTitle('Tax Payment Successful')
            .setDescription(
                `Your taxes have been successfully paid, ${interaction.user}.`
            )
            .addFields(
                {
                    name: 'Amount Paid',
                    value: `$${tax.amount.toLocaleString()}`,
                    inline: true
                },
                {
                    name: 'Wallet Remaining',
                    value: `$${userData.wallet.toLocaleString()}`,
                    inline: true
                },
                {
                    name: 'Bank Remaining',
                    value: `$${userData.bank.toLocaleString()}`,
                    inline: true
                }
            )
            .setFooter({ text: 'Tax System' })
            .setTimestamp();

        return InteractionHelper.safeEditReply(interaction, {
            embeds: [embed]
        });
    }, { command: 'paytaxes' })
};
