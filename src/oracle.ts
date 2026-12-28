import type { Purpose } from './healing/types';
/**
 * Hand-checked "true" locator for every element the tests touch, valid in every release.
 * Used ONLY to record the brittle baseline locators, to score heals (right element or not),
 * to remove elements for the injected defects, and as the reference run. Healers never see it.
 */
const field = (label: string, tag = 'input') => `mat-form-field:has(mat-label:text-is("${label}")) ${tag}`;
export const ORACLE: Record<string, { sel: string; purpose: Purpose }> = {
  // login
  email: { sel: '#email', purpose: 'action' },
  password: { sel: '#password', purpose: 'action' },
  loginButton: { sel: '#loginButton', purpose: 'action' },
  accountMenu: { sel: '#navbarAccount', purpose: 'action' },
  profileEntry: { sel: 'button[aria-label="Go to user profile"]', purpose: 'assert' },
  loginError: { sel: 'app-login .error:not([hidden])', purpose: 'assert' },
  // register
  regEmail: { sel: '#emailControl', purpose: 'action' },
  regPassword: { sel: '#passwordControl', purpose: 'action' },
  regRepeat: { sel: '#repeatPasswordControl', purpose: 'action' },
  regQuestion: { sel: 'app-register mat-select', purpose: 'action' },
  regQuestionOption: { sel: 'mat-option:has-text("maiden name")', purpose: 'action' },
  regAnswer: { sel: '#securityAnswerControl', purpose: 'action' },
  regButton: { sel: '#registerButton', purpose: 'action' },
  loginHeading: { sel: 'app-login h1', purpose: 'assert' },
  // customer feedback
  fbComment: { sel: '#comment', purpose: 'action' },
  fbRating: { sel: 'app-contact mat-slider input, app-contact mat-slider:not(:has(input))', purpose: 'action' },
  fbCaptcha: { sel: '#captchaControl', purpose: 'action' },
  fbSubmit: { sel: 'app-contact #submitButton', purpose: 'action' },
  snack: { sel: 'simple-snack-bar :is(.mat-simple-snack-bar-content, .mat-mdc-snack-bar-label)', purpose: 'assert' },
  // complaint
  cpMessage: { sel: '#complaintMessage', purpose: 'action' },
  cpSubmit: { sel: 'app-complaint #submitButton', purpose: 'action' },
  cpConfirmation: { sel: 'app-complaint .confirmation', purpose: 'assert' },
  // address
  adCountry: { sel: 'app-address-create ' + field('Country'), purpose: 'action' },
  adName: { sel: 'app-address-create ' + field('Name'), purpose: 'action' },
  adMobile: { sel: 'app-address-create ' + field('Mobile Number'), purpose: 'action' },
  adZip: { sel: 'app-address-create ' + field('ZIP Code'), purpose: 'action' },
  adAddress: { sel: 'app-address-create #address', purpose: 'action' },
  adCity: { sel: 'app-address-create ' + field('City'), purpose: 'action' },
  adState: { sel: 'app-address-create ' + field('State'), purpose: 'action' },
  adSubmit: { sel: 'app-address-create #submitButton', purpose: 'action' },
  adSavedName: { sel: 'app-saved-address :is(mat-cell,td).mat-column-Name', purpose: 'assert' },
  adSavedCountry: { sel: 'app-saved-address :is(mat-cell,td).mat-column-Country', purpose: 'assert' },
  // password
  pwCurrent: { sel: '#currentPassword', purpose: 'action' },
  pwNew: { sel: '#newPassword', purpose: 'action' },
  pwRepeat: { sel: '#newPasswordRepeat', purpose: 'action' },
  pwChange: { sel: '#changeButton', purpose: 'action' },
  pwConfirmation: { sel: 'app-change-password .confirmation', purpose: 'assert' },
  // catalogue and basket
  addToBasket: { sel: 'app-search-result button.btn-basket', purpose: 'action' },
  basketCount: { sel: 'button[aria-label="Show the shopping cart"] .fa-layers-counter', purpose: 'assert' },
  bkPlus: { sel: 'app-basket :is(mat-cell,td).mat-column-quantity button >> nth=1', purpose: 'action' },
  bkQuantity: { sel: 'app-basket :is(mat-cell,td).mat-column-quantity span:text-matches("^\\\\s*\\\\d+\\\\s*$")', purpose: 'assert' },
  bkTotal: { sel: '#price', purpose: 'assert' },
  bkRemove: { sel: 'app-basket :is(mat-cell,td).mat-column-remove button', purpose: 'action' },
  // delivery
  dlOneDay: { sel: 'app-delivery-method :is(mat-row,tr):has-text("One Day Delivery") input[type=radio]', purpose: 'action' },
  dlContinue: { sel: 'app-delivery-method button.nextButton', purpose: 'action' },
  payHeading: { sel: 'app-payment-method h1', purpose: 'assert' },
  // saved card
  cdPanel: { sel: 'app-payment-method mat-expansion-panel-header', purpose: 'action' },
  cdName: { sel: 'app-payment-method ' + field('Name'), purpose: 'action' },
  cdNumber: { sel: 'app-payment-method ' + field('Card Number'), purpose: 'action' },
  cdMonth: { sel: 'app-payment-method ' + field('Expiry Month', 'select'), purpose: 'action' },
  cdYear: { sel: 'app-payment-method ' + field('Expiry Year', 'select'), purpose: 'action' },
  cdSubmit: { sel: 'app-payment-method #submitButton', purpose: 'action' },
  cdSavedNumber: { sel: 'app-payment-method :is(mat-cell,td).mat-column-Number', purpose: 'assert' },
  // coupon
  cnPanel: { sel: 'app-payment mat-expansion-panel-header:has-text("Add a coupon")', purpose: 'action' },
  cnInput: { sel: '#coupon', purpose: 'action' },
  cnApply: { sel: '#applyCouponButton', purpose: 'action' },
  cnError: { sel: 'app-payment div.error', purpose: 'assert' },
};
