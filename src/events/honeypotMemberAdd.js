
import { Events, EmbedBuilder } from 'discord.js';
import {
  getHoneypot,
  removeSoftBan,
} from '../utils/honeypot.js';

export default {
  name: Events.GuildMemberAdd,

  async execute(member) {
    const config = getHoneypot(member.guild.id);

    if (!config.softBans.includes(member.id)) return;

    const remaining = removeSoftBan(member.guild.id, member.id);

    const logChannel = await member.guild.channels
      .fetch(config.logChannelId)
      .catch(() => null);

    if (!logChannel?.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle('Honeypot User Rejoined')
      .setDescription(`${member.user.tag} rejoined the server.`)
      .addFields({
        name: 'Soft bans:',
        value: String(remaining),
      })
      .setTimestamp();

    await logChannel.send({ embeds: [embed] }).catch(() => {});
  },
};
