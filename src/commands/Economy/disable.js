
import { SlashCommandBuilder } from 'discord.js';

import { successEmbed, createEmbed } from '../../utils/embeds.js';
import { withErrorHandling } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

import {
    getTaxRecord,
    deleteTaxRecord
} from '../../utils/taxes.js';

const AUTHORIZED_USERS = [
    '1279759456363741189',
    '1510346083773972572'
];

export default {
    data: new SlashCommandBuilder()
        .setName('disable')
        .setDescription('Disable a feature for a user.')
        .addSubcommand(subcommand =>
            subcommand
                .setName('taxes')
                .setDescription('Remove a user’s current tax.')
                .addUserOption(option =>
                    option
                        .setName('user')
                        .setDescription('User whose tax will be removed.')
                        .setRequired(true)
                )
        ),

    execute: withErrorHandling(async (interaction, config, client) => {
        const deferred = await InteractionHelper.safeDefer(interaction);
        if (!deferred) return;

        if (!AUTHORIZED_USERS.includes(interaction.user.id)) {
            const embed = createEmbed({
                title: 'Access Denied',
                description: 'You are not authorized to use this command.',
                color: 'error'
            });

            return InteractionHelper.safeEditReply(interaction, {
                embeds: [embed]
            });
        }

        if (!interaction.guildId) {
            return InteractionHelper.safeEditReply(
                interaction,
                'This command can only be used in a server.'
            );
        }

        const target = interaction.options.getUser('user');

        const existingTax = await getTaxRecord(
            client,
            interaction.guildId,
            target.id
        );

        if (!existingTax) {
            return InteractionHelper.safeEditReply(
                interaction,
                `${target.username} does not have an outstanding tax.`
            );
        }

        await deleteTaxRecord(
            client,
            interaction.guildId,
            target.id
        );

        const embed = successEmbed(
            'Tax Removed',
            `The outstanding tax for ${target} has been successfully removed.`
        );

        embed.addFields({
            name: 'Removed Tax',
            value: `$${existingTax.amount.toLocaleString()}`,
            inline: true
        });

        return InteractionHelper.safeEditReply(interaction, {
            embeds: [embed]
        });
    }, { command: 'disable' })
};
