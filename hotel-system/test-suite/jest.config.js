module.exports = {
  testEnvironment: 'node',
  testMatch: [
    '**/unit-tests/**/*.test.js',
    '**/integration-tests/**/*.test.js'
  ],
  verbose: true,
  forceExit: true,
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true
};
