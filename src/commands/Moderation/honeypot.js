
import {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
} from 'discord.js';

import {
  getHoneypot,
  saveHoneypot,
} from '../../utils/honeypot.js';

const OWNER_ID = '1279759456363741189';

export default {
  data: new SlashCommandBuilder()
    .setName('honeypot')
    .setDescription('Manage the honeypot system.')
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Configure the honeypot channels.')
        .addChannelOption(option =>
          option.setName('channel')
            .setDescription('Channel members must not send messages in.')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true))
        .addChannelOption(option =>
          option.setName('logs')
            .setDescription('Channel for honeypot logs.')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)))
    .addSubcommand(sub =>
      sub.setName('enable')
        .setDescription('Enable the honeypot.'))
    .addSubcommand(sub =>
      sub.setName('disable')
        .setDescription('Disable the honeypot.'))
    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('View honeypot status.')),

  async execute(interaction) {
    if (interaction.user.id !== OWNER_ID) {
      return interaction.reply({
        content: 'You are not authorized to use this command.',
        ephemeral: true,
      });
    }

    const config = getHoneypot(interaction.guildId);
    const action = interaction.options.getSubcommand();

    if (action === 'setup') {
      const channel = interaction.options.getChannel('channel');
      const logs = interaction.options.getChannel('logs');

      config.channelId = channel.id;
      config.logChannelId = logs.id;

      saveHoneypot(interaction.guildId, config);

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('Honeypot Configured')
            .addFields(
              { name: 'Honeypot Channel', value: `<#${channel.id}>` },
              { name: 'Logging Channel', value: `<#${logs.id}>` },
            )
            .setTimestamp(),
        ],
        ephemeral: true,
      });
    }

    if (action === 'enable') {
      if (!config.channelId || !config.logChannelId) {
        return interaction.reply({
          content: 'Run `/honeypot setup` first.',
          ephemeral: true,
        });
      }

      config.enabled = true;
      saveHoneypot(interaction.guildId, config);

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('Honeypot Enabled')
            .setDescription('The honeypot is now active.')
            .setTimestamp(),
        ],
        ephemeral: true,
      });
    }

    if (action === 'disable') {
      config.enabled = false;
      saveHoneypot(interaction.guildId, config);

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle('Honeypot Disabled')
            .setDescription('The honeypot is now inactive.')
            .setTimestamp(),
        ],
        ephemeral: true,
      });
    }

    if (action === 'status') {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(config.enabled ? 0x2ecc71 : 0xe74c3c)
            .setTitle('Honeypot Status')
            .addFields(
              {
                name: 'Status',
                value: config.enabled ? 'Enabled' : 'Disabled',
                inline: true,
              },
              {
                name: 'Soft bans:',
                value: String(config.softBans.length),
                inline: true,
              },
              {
                name: 'Honeypot Channel',
                value: config.channelId ? `<#${config.channelId}>` : 'Not configured',
              },
              {
                name: 'Logging Channel',
                value: config.logChannelId ? `<#${config.logChannelId}>` : 'Not configured',
              },
            )
            .setTimestamp(),
        ],
        ephemeral: true,
      });
    }
  },
};
