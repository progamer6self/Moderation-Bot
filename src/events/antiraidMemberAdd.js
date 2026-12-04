
import { Events, EmbedBuilder } from 'discord.js';
import { getAntiRaid } from '../utils/antiraid.js';

const JOIN_WINDOW_MS = 60 * 1000;
const JOIN_THRESHOLD = 10;

const recentJoins = new Map();
const alertedGuilds = new Set();

export default {
  name: Events.GuildMemberAdd,

  async execute(member) {
    try {
      const config = getAntiRaid(member.guild.id);

      if (!config.enabled || !config.logChannelId) return;

      const now = Date.now();
      const guildId = member.guild.id;

      let joins = recentJoins.get(guildId) || [];

      // Keep only joins from the last 60 seconds.
      joins = joins.filter(
        timestamp => now - timestamp < JOIN_WINDOW_MS
      );

      joins.push(now);
      recentJoins.set(guildId, joins);

      // Reset alert state once the join count drops below threshold.
      if (joins.length < JOIN_THRESHOLD) {
        alertedGuilds.delete(guildId);
        return;
      }

      // Send only one alert during the same raid window.
      if (alertedGuilds.has(guildId)) return;

      alertedGuilds.add(guildId);

      const logChannel = await member.guild.channels
        .fetch(config.logChannelId)
        .catch(() => null);

      if (!logChannel?.isTextBased()) return;

      const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('Potential Raid Detected')
        .setDescription(
          'A high number of members joined the server within a short period.'
        )
        .addFields(
          {
            name: 'Recent Joins',
            value: `${joins.length} members`,
            inline: true,
          },
          {
            name: 'Time Window',
            value: '60 seconds',
            inline: true,
          },
          {
            name: 'Latest Member',
            value: `${member.user.tag}\n${member.id}`,
          },
          {
            name: 'Action',
            value: 'Raid alert sent. No automatic punishment was applied.',
          },
        )
        .setTimestamp();

      await logChannel.send({
        embeds: [embed],
        allowedMentions: { parse: [] },
      });

    } catch (error) {
      console.error('Anti-raid event error:', error);
    }
  },
};
