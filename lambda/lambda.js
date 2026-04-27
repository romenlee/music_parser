const findAlbum = require('./routes/find.route');

exports.handler = async function (event) {
    try {
        const group = decodeURIComponent(event.pathParameters?.group || '').toLowerCase().trim();
        const album = decodeURIComponent(event.pathParameters?.album || '').toLowerCase().trim();

        if (!group || !album) {
            return {
                statusCode: 400,
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ error: 'group and album are required' }),
            };
        }

        const queryParams = event.queryStringParameters || {};
        const requestedSources = queryParams.q
            ? queryParams.q.toLowerCase().split(',')
            : [];
        const callback = queryParams.callback;

        const results = await findAlbum({ group, album, requestedSources, callback });

        return {
            statusCode: 200,
            headers: {
                'Content-Type': 'application/json',
                'Access-Control-Allow-Origin': '*',
            },
            body: JSON.stringify(results),
        };
    } catch (e) {
        console.error('🛑 HANDLER ERROR:', e);
        return {
            statusCode: 500,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ error: e.message }),
        };
    }
};
