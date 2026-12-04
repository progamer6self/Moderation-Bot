
import { Events, EmbedBuilder } from 'discord.js';
import {
    getHoneypot,
    addSoftBan
} from '../utils/honeypot.js';

const OWNER_ID = '1279759456363741189';

export default {
    name: Events.MessageCreate,

    async execute(message) {
        try {
            // Ignore bots and messages outside servers.
            if (!message.guild || message.author.bot) return;

            // OWNER EXEMPTION: Must happen before every Honeypot check.
            if (message.author.id === OWNER_ID) return;

            const config = getHoneypot(message.guild.id);

            if (!config || !config.enabled) return;
            if (!config.channelId) return;
            if (message.channel.id !== config.channelId) return;

            // Check whether this user has already triggered the Honeypot.
            const softBans = config.softBans || [];

            const alreadyTriggered = softBans.some(entry => {
                if (typeof entry === 'string') {
                    return entry === message.author.id;
                }

                return entry?.userId === message.author.id ||
                    entry?.id === message.author.id;
            });

            if (alreadyTriggered) return;

            const member = await message.guild.members
                .fetch(message.author.id)
                .catch(() => null);

            if (!member) return;

            // Record the user before moderation.
            addSoftBan(message.guild.id, message.author.id);

            // Delete the Honeypot message.
            await message.delete().catch(() => null);

            // Kick, never ban.
            await member.kick('Triggered honeypot').catch(error => {
                console.error('Honeypot kick failed:', error);
            });

            // Find logging channel.
            const logChannel = config.logChannelId
                ? await message.guild.channels
                    .fetch(config.logChannelId)
                    .catch(() => null)
                : null;

            if (!logChannel?.isTextBased()) return;

            const roles = member.roles.cache
                .filter(role => role.id !== message.guild.id)
                .map(role => role.name)
                .join(', ') || 'No roles';

            const updatedConfig = getHoneypot(message.guild.id);

            const embed = new EmbedBuilder()
                .setColor(0xE74C3C)
                .setTitle('HONEYPOT TRIGGERED')
                .setDescription(
                    `A user has triggered the Honeypot channel.\n\n` +
                    `**User:** <@${member.id}>`
                )
                .addFields(
                    {
                        name: 'User ID',
                        value: member.id,
                        inline: true
                    },
                    {
                        name: 'Roles',
                        value: roles.slice(0, 1024),
                        inline: false
                    },
                    {
                        name: 'Date',
                        value: `<t:${Math.floor(Date.now() / 1000)}:F>`,
                        inline: false
                    },
                    {
                        name: 'Reason',
                        value: 'Triggered honeypot',
                        inline: false
                    },
                    {
                        name: 'Action',
                        value: 'Kicked (not banned)',
                        inline: false
                    },
                    {
                        name: 'Soft bans:',
                        value: String(updatedConfig.softBans?.length ?? 0),
                        inline: true
                    }
                )
                .setFooter({
                    text: 'Honeypot Security Logging'
                })
                .setTimestamp();

            await logChannel.send({
                embeds: [embed],
                allowedMentions: {
                    users: [member.id]
                }
            });

        } catch (error) {
            console.error('Honeypot event error:', error);
        }
    }
};
