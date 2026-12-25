const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');

const TABLE_NAME = process.env.CACHE_TABLE_NAME || 'parser_cache';
const REGION = process.env.AWS_REGION || 'eu-central-1';
const CACHE_TTL_SECONDS = 24 * 60 * 60; // cached parser results live 1 day

const dynamoClient = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(dynamoClient);

const buildCacheKey = (source, group, album) => `${source}|${group}|${album}`;
const nowInSeconds = () => Math.floor(Date.now() / 1000);

// DynamoDB TTL deletes expired items lazily (can take up to ~48 h),
// so expiry is also checked on read. Items without expiresAt (written before TTL) count as expired.
const isExpired = (item) => !item.expiresAt || item.expiresAt <= nowInSeconds();

async function getCachedResource(source, group, album) {
    const result = await docClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: { pk: buildCacheKey(source, group, album) },
    }));
    if (!result.Item || isExpired(result.Item)) return null;
    return result.Item;
}

async function putCachedResource(resource, group, album) {
    if (!resource.link) return;
    try {
        await docClient.send(new PutCommand({
            TableName: TABLE_NAME,
            Item: {
                ...resource,
                pk: buildCacheKey(resource.source, group, album),
                expiresAt: nowInSeconds() + CACHE_TTL_SECONDS,
            },
            // write only if there is no item yet, or the existing one has expired
            ConditionExpression: 'attribute_not_exists(pk) OR attribute_not_exists(expiresAt) OR expiresAt <= :now',
            ExpressionAttributeValues: { ':now': nowInSeconds() },
        }));
        console.log(`🌼 DYNAMODB | SAVED: [${resource.source} | ${group} | ${album}]`);
    } catch (e) {
        if (e.name !== 'ConditionalCheckFailedException') throw e;
    }
}

async function getConfig(key) {
    const result = await docClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: { pk: `_config|${key}` },
    }));
    return result.Item || null;
}

async function putConfig(key, data) {
    await docClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: { pk: `_config|${key}`, ...data },
    }));
}

module.exports = { getCachedResource, putCachedResource, getConfig, putConfig };
