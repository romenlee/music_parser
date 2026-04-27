const { MongoClient } = require('mongodb');

let client = null;
let isConnectedClient = false;
module.exports = async function() {
    if(isConnectedClient) console.error(`🌼 MONGO DB | CONNECTED (cache)`);
    if(isConnectedClient) return client;
    client = new MongoClient(process.env.MONGODB_URI);
    try {
        await client.connect();
        console.log(`🌼 MONGO DB | CONNECTED`);
        isConnectedClient = true;
    } catch (e) {
        console.error(`🌼 MONGO DB | ERROR: \n ${e}`);
    }

    return client;
}
