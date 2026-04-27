const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');

const TABLE_NAME = process.env.CACHE_TABLE_NAME || 'parser_cache';
const REGION = process.env.AWS_REGION || 'eu-central-1';

const dynamoClient = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(dynamoClient);

const buildCacheKey = (source, group, album) => `${source}|${group}|${album}`;

async function getCachedResource(source, group, album) {
    const result = await docClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: { pk: buildCacheKey(source, group, album) },
    }));
    return result.Item || null;
}

async function putCachedResource(resource, group, album) {
    if (!resource.link) return;
    try {
        await docClient.send(new PutCommand({
            TableName: TABLE_NAME,
            Item: { ...resource, pk: buildCacheKey(resource.source, group, album) },
            ConditionExpression: 'attribute_not_exists(pk)',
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
