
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
    getTaxRemaining,
    saveTaxRecord,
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
            return InteractionHelper.safeEditReply(interaction, {
                embeds: [
                    createEmbed({
                        title: 'No Outstanding Taxes',
                        description: 'You currently have no taxes to pay.',
                        color: 'error'
                    })
                ]
            });
        }

        const remainingTax = getTaxRemaining(tax);

        if (remainingTax <= 0) {
            const restrictionEnd = tax.dueAt + tax.restrictionDurationMs;

            if (Date.now() >= restrictionEnd) {
                await deleteTaxRecord(client, guildId, userId);
            }

            return InteractionHelper.safeEditReply(interaction, {
                embeds: [
                    createEmbed({
                        title: 'Tax Already Paid',
                        description:
                            Date.now() < restrictionEnd
                                ? 'Your tax has already been paid. Your existing restriction will remain until its scheduled expiry.'
                                : 'Your tax has already been paid.',
                        color: 'success'
                    })
                ]
            });
        }

        const userData = await getEconomyData(client, guildId, userId);

        const wallet = Number(userData.wallet);
        const bank = Number(userData.bank);

        if (
            !Number.isSafeInteger(wallet) ||
            !Number.isSafeInteger(bank) ||
            wallet < 0 ||
            bank < 0
        ) {
            throw new Error('Invalid economy data.');
        }

        const totalBalance = wallet + bank;

        if (totalBalance <= 0) {
            return InteractionHelper.safeEditReply(interaction, {
                embeds: [
                    createEmbed({
                        title: 'No Money Available',
                        description:
                            `You still owe **$${remainingTax.toLocaleString()}**, but you currently have no money available to pay.`,
                        color: 'error'
                    })
                ]
            });
        }

        const paymentAmount = Math.min(totalBalance, remainingTax);

        const walletDeduction = Math.min(wallet, paymentAmount);
        const bankDeduction = paymentAmount - walletDeduction;

        const originalData = { ...userData };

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

        const newRemaining = remainingTax - paymentAmount;

        try {
            if (newRemaining > 0) {
                await saveTaxRecord(client, guildId, userId, {
                    ...tax,
                    paidAmount: (Number(tax.paidAmount) || 0) + paymentAmount,
                    remainingAmount: newRemaining
                });
            } else {
                const restrictionEnd = tax.dueAt + tax.restrictionDurationMs;

                if (Date.now() < restrictionEnd && Date.now() >= tax.dueAt) {
                    // Keep the record so the restriction remains active.
                    await saveTaxRecord(client, guildId, userId, {
                        ...tax,
                        paidAmount: tax.amount,
                        remainingAmount: 0,
                        paidAt: Date.now()
                    });
                } else {
                    await deleteTaxRecord(client, guildId, userId);
                }
            }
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
            newRemaining > 0 ? 'Partial Tax Payment' : 'Tax Payment Successful',
            newRemaining > 0
                ? `Your payment was received, ${interaction.user}. You still have some tax debt remaining.`
                : `Your taxes have been paid in full, ${interaction.user}.`
        ).addFields(
            {
                name: 'Amount Paid',
                value: `$${paymentAmount.toLocaleString()}`,
                inline: true
            },
            {
                name: 'Remaining Debt',
                value: `$${newRemaining.toLocaleString()}`,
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
