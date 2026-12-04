
const express = require('express');
const computerRoutes = require('../../src/routes/computerRoutes');
const errorHandler = require('../../src/middleware/errorHandler');

const app = express();
app.disable('x-powered-by');
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/computers', computerRoutes);

app.use(errorHandler);

module.exports = app;
