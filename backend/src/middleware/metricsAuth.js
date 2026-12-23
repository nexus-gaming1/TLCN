const metricsAuth = (req, res, next) => {
    const token = process.env.PROMETHEUS_TOKEN;

    if (!token) {
        return res.status(503).json({
            message: 'Metrics authentication is not configured'
        });
    }

    const authorization = req.headers.authorization;

    if (authorization !== `Bearer ${token}`) {
        return res.status(401).json({
            message: 'Unauthorized'
        });
    }

    next();
};

module.exports = metricsAuth;