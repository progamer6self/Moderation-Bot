
import { SlashCommandBuilder } from 'discord.js';

import {
    createEmbed,
    successEmbed
} from '../../utils/embeds.js';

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
        const deferred = await InteractionHelper.safeDefer(interaction);
        if (!deferred) return;

        if (!interaction.guildId) {
            return InteractionHelper.safeEditReply(
                interaction,
                'This command can only be used in a server.'
            );
        }

        const guildId = interaction.guildId;
        const userId = interaction.user.id;

        const tax = await getTaxRecord(client, guildId, userId);

        if (!tax) {
            const embed = createEmbed({
                title: 'No Outstanding Taxes',
                description: 'You currently have no taxes to pay.',
                color: 'error'
            });

            return InteractionHelper.safeEditReply(interaction, {
                embeds: [embed]
            });
        }

        const userData = await getEconomyData(client, guildId, userId);

        if (!userData) {
            throw new Error('Could not load your economy data.');
        }

        const wallet = Number(userData.wallet);
        const bank = Number(userData.bank);

        if (
            !Number.isFinite(wallet) ||
            !Number.isFinite(bank) ||
            wallet < 0 ||
            bank < 0 ||
            !Number.isSafeInteger(tax.amount) ||
            tax.amount <= 0
        ) {
            throw new Error('Invalid economy or tax data.');
        }

        const totalBalance = wallet + bank;

        if (totalBalance < tax.amount) {
            const embed = createEmbed({
                title: 'Tax Payment Rejected',
                description: 'You do not have enough money to pay your taxes.',
                color: 'error',
                fields: [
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
                ]
            });

            return InteractionHelper.safeEditReply(interaction, {
                embeds: [embed]
            });
        }

        const originalData = { ...userData };

        // Deduct from wallet first, then bank.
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
            throw new Error('Could not update your economy balance.');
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

        const embed = successEmbed(
            'Tax Payment Successful',
            `Your taxes have been successfully paid, ${interaction.user}.`
        ).addFields(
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
        );

        return InteractionHelper.safeEditReply(interaction, {
            embeds: [embed]
        });
    }, { command: 'paytaxes' })
};
