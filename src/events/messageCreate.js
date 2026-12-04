
import {
  getCountingGameConfig,
  saveCountingGameConfig,
  isValidCountingMessage,
  recordCorrectCount,
} from '../services/countingGameService.js';

// Keep the rest of your original imports here:
// leveling, XP, prefix commands, rate limiter, guild config,
// abuse protection, embeds, command access, and logger.

export default {
  name: 'messageCreate',

  async execute(message, client) {
    if (message.author.bot || !message.guild) return;

    logger.debug(`Message received from ${message.author.tag}`);

    const countingProcessed = await handleCountingGame(message, client);

    if (countingProcessed) return;

    await handlePrefixCommand(message, client);
    await handleLeveling(message, client);
  },
};

async function handleCountingGame(message, client) {
  try {
    const config = await getCountingGameConfig(client, message.guild.id);

    if (
      !config.enabled ||
      !config.channelId ||
      message.channel.id !== config.channelId
    ) {
      return false;
    }

    const content = message.content.trim();
    const validCount = isValidCountingMessage(content, config);
    const repeatedPlayer = message.author.id === config.lastUserId;

    // Incorrect number or same player counting twice
    if (!validCount || repeatedPlayer) {
      const ruinedAt = config.nextNumber;

      await saveCountingGameConfig(client, message.guild.id, {
        ...config,
        nextNumber: 1,
        lastUserId: null,
        currentStreak: 0,
      });

      await message.react('❌').catch(error => {
        logger.warn('Could not add incorrect counting reaction:', error);
      });

      await message.channel.send({
        content: `<@${message.author.id}> RUINED IT AT **${ruinedAt}**, restart to **1**.`,
        allowedMentions: {
          users: [message.author.id],
        },
      }).catch(error => {
        logger.warn('Could not send counting failure message:', error);
      });

      return true;
    }

    // Correct count
    await recordCorrectCount(
      client,
      message.guild.id,
      message.author.id
    );

    await message.react('✅').catch(error => {
      logger.warn('Could not add correct counting reaction:', error);
    });

    return true;
  } catch (error) {
    logger.error('Error handling counting game:', error);
    return false;
  }
}
