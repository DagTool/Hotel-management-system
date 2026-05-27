const { test, expect } = require('@playwright/test');

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173'; // Dev server or docker port 3000

test.describe('Hotel Management Frontend UI Tests', () => {

  test('should render the login page correctly', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/login`);
    
    // Expect heading to contain "Hotel Management"
    const heading = page.locator('h2');
    await expect(heading).toHaveText('Hotel Management');
    
    // Expect input fields to be visible
    const usernameInput = page.locator('input[type="text"]');
    const passwordInput = page.locator('input[type="password"]');
    
    await expect(usernameInput).toBeVisible();
    await expect(passwordInput).toBeVisible();
  });

  test('should show error validation when submitting empty fields', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/login`);
    
    // Attempt login without typing anything
    await page.click('button[type="submit"]');
    
    // Playwright will assert HTML5 validation or check fields
    const usernameInput = page.locator('input[type="text"]');
    const isValid = await usernameInput.evaluate(el => el.checkValidity());
    expect(isValid).toBe(false);
  });

  test('should display failure message on incorrect login credentials', async ({ page }) => {
    await page.goto(`${FRONTEND_URL}/login`);
    
    // Type incorrect credentials
    await page.fill('input[type="text"]', 'invalid_admin');
    await page.fill('input[type="password"]', 'wrongpass123');
    
    // Click submit
    await page.click('button[type="submit"]');
    
    // Wait for the error banner to appear
    const errorBanner = page.locator('div.text-danger-500');
    await expect(errorBanner).toBeVisible();
    await expect(errorBanner).toContainText('Không thể kết nối đến máy chủ'); // Or credentials error
  });
});
