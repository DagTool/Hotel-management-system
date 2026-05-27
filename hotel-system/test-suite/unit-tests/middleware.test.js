const { errorHandler, notFound } = require('../../services/auth-service/src/middlewares/errorHandler');

describe('Middleware Unit Tests', () => {
  let mockRequest;
  let mockResponse;
  let nextFunction;

  beforeEach(() => {
    mockRequest = {};
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    nextFunction = jest.fn();
  });

  test('notFound middleware should return 404 status and error message', () => {
    mockRequest.originalUrl = '/api/nonexistent-route';
    
    notFound(mockRequest, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(404);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: 'Route /api/nonexistent-route not found'
    });
  });

  test('errorHandler middleware should default to 500 status and message', () => {
    const error = new Error('Database connection failed');
    
    // Silence console.error in tests
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});

    errorHandler(error, mockRequest, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(500);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: 'Database connection failed'
    });

    spy.mockRestore();
  });

  test('errorHandler middleware should respect custom error status code', () => {
    const error = new Error('Unauthorized Access');
    error.statusCode = 401;

    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});

    errorHandler(error, mockRequest, mockResponse, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: 'Unauthorized Access'
    });

    spy.mockRestore();
  });
});
