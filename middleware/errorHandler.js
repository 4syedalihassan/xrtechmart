// middleware/errorHandler.js
// Comprehensive error handling middleware for the e-commerce system

const fs = require('fs').promises;
const path = require('path');

class ErrorHandler {
    constructor() {
        this.logDirectory = path.join(__dirname, '../logs');
        this.ensureLogDirectory();
    }

    async ensureLogDirectory() {
        try {
            await fs.access(this.logDirectory);
        } catch (error) {
            await fs.mkdir(this.logDirectory, { recursive: true });
        }
    }

    async logError(error, req, additionalInfo = {}) {
        const timestamp = new Date().toISOString();
        const logEntry = {
            timestamp,
            error: {
                message: error.message,
                stack: error.stack,
                name: error.name,
                code: error.code
            },
            request: {
                method: req?.method,
                url: req?.url,
                headers: req?.headers,
                body: req?.method === 'POST' ? req.body : undefined,
                user: req?.session?.user?.id,
                ip: req?.ip || req?.connection?.remoteAddress
            },
            additionalInfo,
            environment: process.env.NODE_ENV || 'development'
        };

        const logFileName = `error-${timestamp.split('T')[0]}.log`;
        const logFilePath = path.join(this.logDirectory, logFileName);

        try {
            await fs.appendFile(logFilePath, JSON.stringify(logEntry, null, 2) + '\n\n');
        } catch (logError) {
            console.error('Failed to write error log:', logError);
        }
    }

    // Database error handler
    handleDatabaseError(error, req, res, next) {
        console.error('Database Error:', error);

        this.logError(error, req, { type: 'database' });

        // Handle specific database errors
        if (error.code === '23505') { // Unique constraint violation
            return res.status(400).json({
                error: 'Duplicate entry. This item already exists.'
            });
        }

        if (error.code === '23503') { // Foreign key constraint violation
            return res.status(400).json({
                error: 'Cannot perform this action due to related data constraints.'
            });
        }

        if (error.code === '42P01') { // Undefined table
            return res.status(500).json({
                error: 'Database configuration error. Please contact support.'
            });
        }

        // Generic database error
        res.status(500).json({
            error: 'Database operation failed. Please try again later.'
        });
    }

    // Authentication error handler
    handleAuthError(error, req, res, next) {
        console.error('Authentication Error:', error);

        this.logError(error, req, { type: 'authentication' });

        if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
            return res.status(401).json({
                error: 'Authentication required',
                redirectTo: '/login'
            });
        }

        req.flash('error', 'Please log in to access this page');
        res.redirect('/login');
    }

    // Authorization error handler
    handleAuthorizationError(error, req, res, next) {
        console.error('Authorization Error:', error);

        this.logError(error, req, { type: 'authorization' });

        if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
            return res.status(403).json({
                error: 'Insufficient permissions'
            });
        }

        req.flash('error', 'You do not have permission to access this page');
        res.redirect('/');
    }

    // File upload error handler
    handleUploadError(error, req, res, next) {
        console.error('Upload Error:', error);

        this.logError(error, req, { type: 'upload' });

        let message = 'File upload failed';

        if (error.code === 'LIMIT_FILE_SIZE') {
            message = 'File too large. Maximum size is 10MB';
        } else if (error.code === 'LIMIT_FILE_COUNT') {
            message = 'Too many files. Maximum is 5 files';
        } else if (error.code === 'LIMIT_UNEXPECTED_FILE') {
            message = 'Invalid file field name';
        } else if (error.message.includes('Invalid file type')) {
            message = 'Invalid file type. Only images are allowed';
        }

        if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
            return res.status(400).json({ error: message });
        }

        req.flash('error', message);
        res.redirect('back');
    }

    // Payment error handler
    handlePaymentError(error, req, res, next) {
        console.error('Payment Error:', error);

        this.logError(error, req, { type: 'payment' });

        let message = 'Payment processing failed';

        if (error.type === 'StripeCardError') {
            message = error.message;
        } else if (error.type === 'StripeInvalidRequestError') {
            message = 'Invalid payment information';
        } else if (error.type === 'StripeConnectionError') {
            message = 'Payment service unavailable. Please try again later';
        }

        if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
            return res.status(400).json({ error: message });
        }

        req.flash('error', message);
        res.redirect('/checkout');
    }

    // Validation error handler
    handleValidationError(error, req, res, next) {
        console.error('Validation Error:', error);

        this.logError(error, req, { type: 'validation' });

        const errors = {};

        if (error.errors) {
            // Handle Joi validation errors
            error.errors.forEach(err => {
                errors[err.path[0]] = err.message;
            });
        } else if (error.details) {
            // Handle other validation libraries
            error.details.forEach(detail => {
                errors[detail.path[0]] = detail.message;
            });
        }

        if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
            return res.status(400).json({
                error: 'Validation failed',
                details: errors
            });
        }

        req.flash('error', 'Please check your input and try again');
        res.redirect('back');
    }

    // Rate limiting error handler
    handleRateLimitError(error, req, res, next) {
        console.error('Rate Limit Error:', error);

        this.logError(error, req, { type: 'rateLimit' });

        if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
            return res.status(429).json({
                error: 'Too many requests. Please try again later.'
            });
        }

        req.flash('error', 'Too many requests. Please wait before trying again');
        res.redirect('back');
    }

    // Generic error handler
    handleGenericError(error, req, res, next) {
        console.error('Generic Error:', error);

        this.logError(error, req, { type: 'generic' });

        // Don't expose internal errors in production
        const isDevelopment = process.env.NODE_ENV === 'development';
        const message = isDevelopment ? error.message : 'An unexpected error occurred';

        if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
            return res.status(500).json({
                error: message,
                ...(isDevelopment && { stack: error.stack })
            });
        }

        // Render error page
        res.status(500).render('error', {
            title: 'Server Error',
            error: {
                status: 500,
                message: message,
                stack: isDevelopment ? error.stack : null
            }
        });
    }

    // Main error handling middleware
    errorMiddleware() {
        return (error, req, res, next) => {
            // Log all errors
            console.error('Error caught by middleware:', error);

            // Handle specific error types
            if (error.name === 'ValidationError') {
                return this.handleValidationError(error, req, res, next);
            }

            if (error.name === 'UnauthorizedError' || error.status === 401) {
                return this.handleAuthError(error, req, res, next);
            }

            if (error.name === 'ForbiddenError' || error.status === 403) {
                return this.handleAuthorizationError(error, req, res, next);
            }

            if (error.code && error.code.startsWith('23')) { // PostgreSQL constraint errors
                return this.handleDatabaseError(error, req, res, next);
            }

            if (error.type && error.type.startsWith('Stripe')) {
                return this.handlePaymentError(error, req, res, next);
            }

            if (error.code && error.code.startsWith('LIMIT_')) {
                return this.handleUploadError(error, req, res, next);
            }

            if (error.status === 429) {
                return this.handleRateLimitError(error, req, res, next);
            }

            // Handle 404 errors
            if (error.status === 404) {
                if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
                    return res.status(404).json({
                        error: 'Resource not found'
                    });
                }

                return res.status(404).render('404', {
                    title: 'Page Not Found',
                    url: req.originalUrl
                });
            }

            // Default to generic error handler
            this.handleGenericError(error, req, res, next);
        };
    }

    // 404 handler middleware
    notFoundMiddleware() {
        return (req, res, next) => {
            if (req.xhr || req.headers.accept?.indexOf('json') > -1) {
                return res.status(404).json({
                    error: 'API endpoint not found'
                });
            }

            res.status(404).render('404', {
                title: 'Page Not Found',
                url: req.originalUrl
            });
        };
    }

    // Async error wrapper
    asyncHandler(fn) {
        return (req, res, next) => {
            Promise.resolve(fn(req, res, next)).catch(next);
        };
    }

    // Request logger middleware
    requestLogger() {
        return (req, res, next) => {
            const start = Date.now();

            res.on('finish', () => {
                const duration = Date.now() - start;
                const logData = {
                    method: req.method,
                    url: req.url,
                    status: res.statusCode,
                    duration: `${duration}ms`,
                    ip: req.ip || req.connection.remoteAddress,
                    userAgent: req.get('User-Agent'),
                    user: req.session?.user?.id || 'anonymous'
                };

                console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} ${res.statusCode} ${duration}ms`);

                // Log slow requests
                if (duration > 5000) {
                    this.logError(new Error('Slow request'), req, {
                        type: 'performance',
                        duration,
                        threshold: '5000ms'
                    });
                }
            });

            next();
        };
    }

    // Health check endpoint
    healthCheck() {
        return async (req, res) => {
            try {
                const health = {
                    status: 'healthy',
                    timestamp: new Date().toISOString(),
                    uptime: process.uptime(),
                    memory: process.memoryUsage(),
                    environment: process.env.NODE_ENV || 'development',
                    version: process.env.npm_package_version || '1.0.0'
                };

                // Check database connection
                try {
                    // Add your database health check here
                    health.database = 'connected';
                } catch (dbError) {
                    health.database = 'disconnected';
                    health.status = 'unhealthy';
                }

                const statusCode = health.status === 'healthy' ? 200 : 503;
                res.status(statusCode).json(health);
            } catch (error) {
                res.status(503).json({
                    status: 'unhealthy',
                    error: error.message
                });
            }
        };
    }

    // Get error logs (admin only)
    getErrorLogs() {
        return async (req, res) => {
            try {
                const files = await fs.readdir(this.logDirectory);
                const logFiles = files.filter(file => file.endsWith('.log'));

                if (req.query.file && logFiles.includes(req.query.file)) {
                    const logContent = await fs.readFile(
                        path.join(this.logDirectory, req.query.file),
                        'utf-8'
                    );

                    res.json({
                        filename: req.query.file,
                        content: logContent
                    });
                } else {
                    res.json({
                        files: logFiles.sort().reverse(),
                        totalFiles: logFiles.length
                    });
                }
            } catch (error) {
                res.status(500).json({
                    error: 'Failed to retrieve error logs'
                });
            }
        };
    }

    // Clear old logs
    clearOldLogs(daysToKeep = 30) {
        return async () => {
            try {
                const files = await fs.readdir(this.logDirectory);
                const cutoffDate = new Date();
                cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

                for (const file of files) {
                    if (file.endsWith('.log')) {
                        const filePath = path.join(this.logDirectory, file);
                        const stats = await fs.stat(filePath);

                        if (stats.mtime < cutoffDate) {
                            await fs.unlink(filePath);
                            console.log(`Deleted old log file: ${file}`);
                        }
                    }
                }
            } catch (error) {
                console.error('Error cleaning up old logs:', error);
            }
        };
    }
}

// Create singleton instance
const errorHandler = new ErrorHandler();

// Export middleware functions
module.exports = {
    errorMiddleware: errorHandler.errorMiddleware.bind(errorHandler),
    notFoundMiddleware: errorHandler.notFoundMiddleware.bind(errorHandler),
    asyncHandler: errorHandler.asyncHandler.bind(errorHandler),
    requestLogger: errorHandler.requestLogger.bind(errorHandler),
    healthCheck: errorHandler.healthCheck.bind(errorHandler),
    getErrorLogs: errorHandler.getErrorLogs.bind(errorHandler),
    clearOldLogs: errorHandler.clearOldLogs.bind(errorHandler)
};

// Auto-cleanup old logs daily
setInterval(errorHandler.clearOldLogs(30), 24 * 60 * 60 * 1000);