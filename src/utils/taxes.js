const TAX_KEY = (guildId) => `taxes:${guildId}`;

export function parseTaxDuration(input) {
    const match = String(input).trim().match(/^([1-9]\d*)(s|m|h|y)$/i);
    if (!match) return null;

    const multipliers = {
        s: 1000,
        m: 60000,
        h: 3600000,
        y: 31536000000
    };

    const duration = Number(match[1]) * multipliers[match[2].toLowerCase()];

    return Number.isSafeInteger(duration) ? duration : null;
}

export function formatTaxDuration(ms) {
    const units = [
        ['y', 31536000000],
        ['d', 86400000],
        ['h', 3600000],
        ['m', 60000],
        ['s', 1000]
    ];

    let remaining = Math.max(0, ms);
    const result = [];

    for (const [name, size] of units) {
        const amount = Math.floor(remaining / size);

        if (amount > 0) {
            result.push(`${amount}${name}`);
            remaining %= size;
        }
    }

    return result.length ? result.join(' ') : '0s';
}

export async function getTaxRecords(client, guildId) {
    return (await client.db.get(TAX_KEY(guildId), {})) || {};
}

export async function getTaxRecord(client, guildId, userId) {
    const records = await getTaxRecords(client, guildId);
    return records[userId] || null;
}

export async function saveTaxRecord(client, guildId, userId, record) {
    const records = await getTaxRecords(client, guildId);
    records[userId] = record;
    await client.db.set(TAX_KEY(guildId), records);
}

export async function deleteTaxRecord(client, guildId, userId) {
    const records = await getTaxRecords(client, guildId);
    delete records[userId];
    await client.db.set(TAX_KEY(guildId), records);
}

export async function getTaxRestriction(client, guildId, userId) {
    const record = await getTaxRecord(client, guildId, userId);
    if (!record) return null;

    const now = Date.now();

    if (now < record.dueAt) return null;

    const expiresAt = record.dueAt + record.restrictionDurationMs;

    if (now >= expiresAt) return null;

    return {
        record,
        expiresAt,
        remainingMs: expiresAt - now
    };
}
