
const TAX_KEY = (guildId) => `guild:${guildId}:taxes`;
const EXEMPT_KEY = (guildId) => `guild:${guildId}:tax-exemptions`;

export function parseTaxDuration(input) {
    const match = String(input).trim().match(/^([1-9]\d*)(s|m|h|d|y)$/i);

    if (!match) return null;

    const multipliers = {
        s: 1000,
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000,
        y: 365 * 24 * 60 * 60 * 1000
    };

    const duration = Number(match[1]) * multipliers[match[2].toLowerCase()];

    return Number.isSafeInteger(duration) ? duration : null;
}

export function formatTaxDuration(ms) {
    const units = [
        ['y', 365 * 86400000],
        ['d', 86400000],
        ['h', 3600000],
        ['m', 60000],
        ['s', 1000]
    ];

    let remaining = Math.max(0, ms);
    const result = [];

    for (const [unit, size] of units) {
        const amount = Math.floor(remaining / size);

        if (amount > 0) {
            result.push(`${amount}${unit}`);
            remaining %= size;
        }
    }

    return result.join(' ') || '0s';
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

export async function isTaxExempt(client, guildId, userId) {
    const exemptions = (await client.db.get(EXEMPT_KEY(guildId), {})) || {};
    return Boolean(exemptions[userId]);
}

export async function addTaxExemption(client, guildId, userId) {
    const exemptions = (await client.db.get(EXEMPT_KEY(guildId), {})) || {};

    exemptions[userId] = {
        exemptedAt: Date.now()
    };

    await client.db.set(EXEMPT_KEY(guildId), exemptions);
}

export function getTaxRemaining(record) {
    if (!record) return 0;

    if (Number.isSafeInteger(record.remainingAmount)) {
        return Math.max(0, record.remainingAmount);
    }

    const paidAmount = Number(record.paidAmount) || 0;
    return Math.max(0, Number(record.amount) - paidAmount);
}

export async function getTaxRestriction(client, guildId, userId) {
    const record = await getTaxRecord(client, guildId, userId);

    if (!record || Date.now() < record.dueAt) return null;

    const expiresAt = record.dueAt + record.restrictionDurationMs;
    const remainingMs = expiresAt - Date.now();

    if (remainingMs <= 0) return null;

    return {
        record,
        expiresAt,
        remainingMs
    };
}
