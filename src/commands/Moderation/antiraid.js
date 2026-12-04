
import {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
} from 'discord.js';

import {
  getAntiRaid,
  saveAntiRaid,
} from '../../utils/antiraid.js';

export default {
  data: new SlashCommandBuilder()
    .setName('antiraid')
    .setDescription('Manage the server anti-raid system.')

    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Configure the anti-raid alert channel.')
        .addChannelOption(option =>
          option.setName('channel')
            .setDescription('Channel where raid alerts will be sent.')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
    )

    .addSubcommand(sub =>
      sub.setName('enable')
        .setDescription('Enable anti-raid detection.')
    )

    .addSubcommand(sub =>
      sub.setName('disable')
        .setDescription('Disable anti-raid detection.')
    )

    .addSubcommand(sub =>
      sub.setName('status')
        .setDescription('View anti-raid configuration.')
    ),

  async execute(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: 'You need Administrator permissions to use this command.',
        ephemeral: true,
      });
    }

    const config = getAntiRaid(interaction.guildId);
    const action = interaction.options.getSubcommand();

    if (action === 'setup') {
      const channel = interaction.options.getChannel('channel');

      config.logChannelId = channel.id;

      saveAntiRaid(interaction.guildId, config);

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('Anti-Raid Configured')
            .setDescription('The raid alert channel has been configured.')
            .addFields({
              name: 'Alert Channel',
              value: `<#${channel.id}>`,
            })
            .setTimestamp(),
        ],
        ephemeral: true,
      });
    }

    if (action === 'enable') {
      if (!config.logChannelId) {
        return interaction.reply({
          content: 'Configure the alert channel first using `/antiraid setup`.',
          ephemeral: true,
        });
      }

      config.enabled = true;
      saveAntiRaid(interaction.guildId, config);

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('Anti-Raid Enabled')
            .setDescription('The server is now monitoring incoming joins.')
            .addFields(
              { name: 'Join Threshold', value: '10 members', inline: true },
              { name: 'Time Window', value: '60 seconds', inline: true },
            )
            .setTimestamp(),
        ],
        ephemeral: true,
      });
    }

    if (action === 'disable') {
      config.enabled = false;
      saveAntiRaid(interaction.guildId, config);

      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle('Anti-Raid Disabled')
            .setDescription('Raid detection has been disabled.')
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
            .setTitle('Anti-Raid Status')
            .addFields(
              {
                name: 'Status',
                value: config.enabled ? 'Enabled' : 'Disabled',
                inline: true,
              },
              {
                name: 'Join Threshold',
                value: `${config.threshold} joins`,
                inline: true,
              },
              {
                name: 'Time Window',
                value: `${config.interval} seconds`,
                inline: true,
              },
              {
                name: 'Alert Channel',
                value: config.logChannelId
                  ? `<#${config.logChannelId}>`
                  : 'Not configured',
              },
            )
            .setTimestamp(),
        ],
        ephemeral: true,
      });
    }
  },
};
