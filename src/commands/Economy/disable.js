
import { SlashCommandBuilder } from 'discord.js';

import { successEmbed, createEmbed } from '../../utils/embeds.js';
import { withErrorHandling } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

import {
    getTaxRecord,
    deleteTaxRecord,
    isTaxExempt,
    addTaxExemption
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
                .setDescription('Permanently exempt a user from taxes.')
                .addUserOption(option =>
                    option
                        .setName('user')
                        .setDescription('User to exempt from taxes.')
                        .setRequired(true)
                )
        ),

    execute: withErrorHandling(async (interaction, config, client) => {
        const deferred = await InteractionHelper.safeDefer(interaction);
        if (!deferred) return;

        // Authorization check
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

        if (target.bot) {
            return InteractionHelper.safeEditReply(
                interaction,
                'You cannot exempt a bot from taxes.'
            );
        }

        if (await isTaxExempt(client, interaction.guildId, target.id)) {
            return InteractionHelper.safeEditReply(
                interaction,
                'This user is already permanently exempt from taxes.'
            );
        }

        // Check for an existing tax
        const existingTax = await getTaxRecord(
            client,
            interaction.guildId,
            target.id
        );

        // Remove outstanding tax record
        if (existingTax) {
            await deleteTaxRecord(
                client,
                interaction.guildId,
                target.id
            );
        }

        // Permanently exempt the user
        await addTaxExemption(
            client,
            interaction.guildId,
            target.id
        );

        const embed = successEmbed(
            'Tax Exemption Applied',
            `${target} has been permanently exempted from the tax system.`
        );

        embed.addFields(
            {
                name: 'Outstanding Tax',
                value: existingTax ? 'Removed' : 'None',
                inline: true
            },
            {
                name: 'Tax Status',
                value: 'Permanently Exempt',
                inline: true
            }
        );

        return InteractionHelper.safeEditReply(interaction, {
            embeds: [embed]
        });
    }, { command: 'disable' })
};
