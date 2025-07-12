/**
 * XRTech Mart - Jest Test Configuration
 * Configuration for unit and integration testing
 */

module.exports = {
    // Test environment
    testEnvironment: 'node',

    // Test file patterns
    testMatch: [
        '**/__tests__/**/*.js',
        '**/?(*.)+(spec|test).js'
    ],

    // Files to ignore
    testPathIgnorePatterns: [
        '/node_modules/',
        '/coverage/',
        '/dist/',
        '/build/'
    ],

    // Coverage configuration
    collectCoverage: true,
    collectCoverageFrom: [
        '**/*.js',
        '!node_modules/**',
        '!coverage/**',
        '!jest.config.js',
        '!setup.js',
        '!**/tests/**',
        '!**/__tests__/**',
        '!public/**',
        '!views/**'
    ],

    // Coverage thresholds
    coverageThreshold: {
        global: {
            branches: 70,
            functions: 70,
            lines: 70,
            statements: 70
        }
    },

    // Coverage reporters
    coverageReporters: [
        'text',
        'text-summary',
        'html',
        'lcov',
        'json'
    ],

    // Coverage directory
    coverageDirectory: 'coverage',

    // Setup files
    setupFilesAfterEnv: [
        '<rootDir>/tests/setup.js'
    ],

    // Module paths
    modulePaths: [
        '<rootDir>'
    ],

    // Global variables
    globals: {
        'process.env': {
            NODE_ENV: 'test'
        }
    },

    // Test timeout
    testTimeout: 30000,

    // Verbose output
    verbose: true,

    // Clear mocks between tests
    clearMocks: true,

    // Restore mocks after each test
    restoreMocks: true,

    // Transform files
    transform: {
        '^.+\\.js$': 'babel-jest'
    },

    // Module file extensions
    moduleFileExtensions: [
        'js',
        'json',
        'node'
    ],

    // Test result processor
    testResultsProcessor: 'jest-sonar-reporter',

    // Watch plugins
    watchPlugins: [
        'jest-watch-typeahead/filename',
        'jest-watch-typeahead/testname'
    ],

    // Notify of test results
    notify: true,
    notifyMode: 'failure-change',

    // Error handling
    errorOnDeprecated: true,

    // Detect open handles
    detectOpenHandles: true,

    // Force exit
    forceExit: true,

    // Custom reporters
    reporters: [
        'default',
        ['jest-junit', {
            outputDirectory: 'coverage',
            outputName: 'junit.xml'
        }]
    ]
};