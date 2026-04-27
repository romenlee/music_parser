require('dotenv').config();
const cors = require('cors');
const express = require('express');
const connectMongoDB = require('./utils/mongoDB/MongoDB.connect');
const findRoute = require('./routes/find.route');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(async function (req, res, next) {
    if (!global.MONGO_CLIENT) {
        global.MONGO_CLIENT = await connectMongoDB();
        global.MONGO_DB = await global.MONGO_CLIENT.db('instaGQL-database');
        let parserCollection = await global.MONGO_DB.collection('parser');
        if (!parserCollection) await global.MONGO_DB.createCollection('parser');
        global.MONGO_COLLECTION_PARSER = await global.MONGO_DB.collection('parser');
    }
    next();
});

app.get('/find/:group/:album', findRoute);

app.listen(process.env.PORT || 3001, function () {
    console.log(`SERVER app listening on port ${process.env.PORT || 3001}!`);
});
