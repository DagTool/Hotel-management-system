// Pre-set environment variables before requiring the utility
process.env.JWT_SECRET = 'super_secret_test_key_for_jwt_unit_testing';
process.env.JWT_EXPIRES_IN = '1m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '1d';

const { generateAccessToken, generateRefreshToken, verifyToken } = require('../../services/auth-service/src/utils/jwt');

describe('JWT Utility Unit Tests', () => {
  const payload = {
    userId: '12345',
    role: 'admin',
    branchId: 'abc-def-ghi'
  };

  test('generateAccessToken should generate a valid JWT token string', () => {
    const token = generateAccessToken(payload);
    expect(typeof token).toBe('string');
    expect(token.split('.').length).toBe(3); // JWT structure: header.payload.signature
  });

  test('generateRefreshToken should generate a valid JWT token string', () => {
    const token = generateRefreshToken(payload);
    expect(typeof token).toBe('string');
    expect(token.split('.').length).toBe(3);
  });

  test('verifyToken should successfully decode and verify a valid token', () => {
    const token = generateAccessToken(payload);
    const decoded = verifyToken(token);
    
    expect(decoded).toBeDefined();
    expect(decoded.userId).toBe(payload.userId);
    expect(decoded.role).toBe(payload.role);
    expect(decoded.branchId).toBe(payload.branchId);
  });

  test('verifyToken should throw an error when token is invalid', () => {
    const invalidToken = 'this.is.aninvalidtoken';
    expect(() => {
      verifyToken(invalidToken);
    }).toThrow();
  });
});
