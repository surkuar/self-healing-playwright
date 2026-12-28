import { solveCaptcha } from '../src/captcha';
import { API, expect, test } from '../src/fixtures';

const P = (url: RegExp, method = 'POST') => ({ url, method });
Object.assign(API, {
  'logs in': P(/rest\/user\/login/),
  'rejects a wrong password': P(/rest\/user\/login/),
  'registers a customer': P(/api\/Users/),
  'sends customer feedback': P(/api\/Feedbacks/),
  'files a complaint': P(/api\/Complaints/),
  'saves an address': P(/api\/Addresss/),
  'changes the password': P(/rest\/user\/change-password/, 'GET'),
  'adds a product to the basket': P(/api\/BasketItems/),
  'increases the quantity': P(/api\/BasketItems\/\d+/, 'PUT'),
  'removes an item': P(/api\/BasketItems\/\d+/, 'DELETE'),
  'chooses a delivery speed': P(/api\/Deliverys\/\d+/, 'GET'),
  'saves a payment card': P(/api\/Cards/),
  'rejects an invalid coupon': P(/rest\/basket\/\d+\/coupon/, 'PUT'),
});

test('logs in', async ({ app, page }) => {
  await app.newUser(); const { email, password } = app.user; app.user = undefined as any;
  await app.open('login');
  await (await app.el('email')).fill(email);
  await (await app.el('password')).fill(password);
  await (await app.el('loginButton')).click();
  await page.waitForURL(/search/);
  await (await app.el('accountMenu')).click();
  await expect(await app.el('profileEntry')).toContainText(email);
});

test('rejects a wrong password', async ({ app }) => {
  await app.newUser(); const { email } = app.user; app.user = undefined as any;
  await app.open('login');
  await (await app.el('email')).fill(email);
  await (await app.el('password')).fill('wrong-password');
  await (await app.el('loginButton')).click();
  await expect(await app.el('loginError')).toContainText('Invalid email or password.');
});

test('registers a customer', async ({ app, page }) => {
  await app.open('register');
  await (await app.el('regEmail')).fill(`r${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`);
  await (await app.el('regPassword')).fill('Passw0rd!');
  await (await app.el('regRepeat')).fill('Passw0rd!');
  await (await app.el('regQuestion')).click();
  await (await app.el('regQuestionOption')).click();
  await (await app.el('regAnswer')).fill('Smith');
  await (await app.el('regButton')).click();
  await page.waitForURL(/login/);
  await expect(await app.el('loginHeading')).toHaveText('Login');
});

test('sends customer feedback', async ({ app, page }) => {
  await app.newUser();
  await app.open('contact');
  await (await app.el('fbComment')).fill('Great juice');
  await (await app.el('fbRating')).press('ArrowRight');
  const sum = await page.locator('#captcha').innerText();
  await (await app.el('fbCaptcha')).fill(String(solveCaptcha(sum)));
  await (await app.el('fbSubmit')).click();
  await expect(await app.el('snack')).toContainText('Thank you for your feedback');
});

test('files a complaint', async ({ app }) => {
  await app.newUser();
  await app.open('complain');
  await (await app.el('cpMessage')).fill('The bottle was broken');
  await (await app.el('cpSubmit')).click();
  await expect(await app.el('cpConfirmation')).toContainText('Customer support will get in touch with you soon');
});

test('saves an address', async ({ app, page }) => {
  await app.newUser();
  await app.open('address/saved');
  await page.goto('/#/address/create');
  await (await app.el('adCountry')).fill('Norway');
  await (await app.el('adName')).fill('Pat Tester');
  await (await app.el('adMobile')).fill('5551234567');
  await (await app.el('adZip')).fill('12345');
  await (await app.el('adAddress')).fill('1 Main Street');
  await (await app.el('adCity')).fill('Oslo');
  await (await app.el('adState')).fill('Viken');
  await (await app.el('adSubmit')).click();
  await page.waitForURL(/address\/saved/);
  await expect(await app.el('adSavedName')).toHaveText('Pat Tester');
  await expect(await app.el('adSavedCountry')).toHaveText('Norway');
});

test('changes the password', async ({ app }) => {
  await app.newUser();
  await app.open('privacy-security/change-password');
  await (await app.el('pwCurrent')).fill(app.user.password);
  await (await app.el('pwNew')).fill('N3wPassw0rd!');
  await (await app.el('pwRepeat')).fill('N3wPassw0rd!');
  await (await app.el('pwChange')).click();
  await expect(await app.el('pwConfirmation')).toContainText('Your password was successfully changed');
});

test('adds a product to the basket', async ({ app }) => {
  await app.newUser();
  await app.open('search?q=banana');
  await (await app.el('addToBasket')).click();
  await expect(await app.el('basketCount')).toHaveText('1');
});

test('increases the quantity', async ({ app }) => {
  await app.newUser();
  await app.api('post', '/api/BasketItems', { ProductId: 6, BasketId: app.user.bid, quantity: 2 });
  await app.open('basket');
  await (await app.el('bkPlus')).click();
  await expect(await app.el('bkQuantity')).toHaveText('3');
  await expect(await app.el('bkTotal')).toContainText('5.97');
});

test('removes an item', async ({ app }) => {
  await app.newUser();
  await app.api('post', '/api/BasketItems', { ProductId: 6, BasketId: app.user.bid, quantity: 2 });
  await app.open('basket');
  await (await app.el('bkRemove')).click();
  await expect(await app.el('bkTotal')).toContainText(/Total Price: 0(\.00)?¤/);
});

test('chooses a delivery speed', async ({ app, page }) => {
  await app.newUser();
  const a = await app.api('post', '/api/Addresss', { country: 'Norway', fullName: 'Pat', mobileNum: 5551234567, zipCode: '1', streetAddress: 'x', city: 'Oslo', state: '' });
  await app.open('delivery-method', { addressId: String(a.id) });
  await (await app.el('dlOneDay')).check({ force: true });
  await (await app.el('dlContinue')).click();
  await page.waitForURL(/payment/);
  await expect(await app.el('payHeading')).toHaveText('My Payment Options');
});

test('saves a payment card', async ({ app }) => {
  await app.newUser();
  await app.open('saved-payment-methods');
  await (await app.el('cdPanel')).click();
  await (await app.el('cdName')).fill('Pat Tester');
  await (await app.el('cdNumber')).fill('4111111111111234');
  await (await app.el('cdMonth')).selectOption('7');
  await (await app.el('cdYear')).selectOption('2085');
  await (await app.el('cdSubmit')).click();
  await expect(await app.el('cdSavedNumber')).toHaveText('************1234');
});

test('rejects an invalid coupon', async ({ app }) => {
  await app.newUser();
  await app.open('payment/shop');
  await (await app.el('cnPanel')).click();
  await (await app.el('cnInput')).fill('XXXXXXXXXX');
  await (await app.el('cnApply')).click();
  await expect(await app.el('cnError')).toContainText('Invalid coupon');
});
