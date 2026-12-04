
import { Events, EmbedBuilder } from 'discord.js';
import {
  getHoneypot,
  addSoftBan,
} from '../utils/honeypot.js';

export default {
  name: Events.MessageCreate,

  async execute(message) {
    if (!message.guild || message.author.bot) return;

    const config = getHoneypot(message.guild.id);

    if (
      !config.enabled ||
      message.channel.id !== config.channelId
    ) return;

    const count = addSoftBan(message.guild.id, message.author.id);

    // Remove the triggering message if possible.
    await message.delete().catch(() => {});

    // Remove the member from the server (rejoin is possible).
    await message.member.kick('Triggered honeypot').catch(() => {});

    const logChannel = await message.guild.channels
      .fetch(config.logChannelId)
      .catch(() => null);

    if (!logChannel?.isTextBased()) return;

    const roles = message.member.roles.cache
      .filter(role => role.id !== message.guild.id)
      .map(role => role.name)
      .join(', ') || 'No roles';

    const embed = new EmbedBuilder()
      .setColor(0xe74c3c)
      .setTitle('Honeypot Triggered')
      .addFields(
        { name: 'User', value: `${message.author.tag}`, inline: true },
        { name: 'User ID', value: message.author.id, inline: true },
        { name: 'Roles', value: roles.slice(0, 1024) },
        { name: 'Date', value: new Date().toUTCString() },
        { name: 'Reason', value: 'Triggered honeypot' },
        { name: 'Soft bans:', value: String(count), inline: true },
      )
      .setThumbnail(message.author.displayAvatarURL())
      .setTimestamp();

    await logChannel.send({ embeds: [embed] }).catch(() => {});
  },
};
