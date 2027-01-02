import fs from 'fs';
import path from 'path';

import {
  buildSharedPaymentFormRoute,
  parseSharedPaymentText,
  parseSharePaymentDeepLink,
} from '../paymentSharing';

describe('paymentSharing domain', () => {
  it('stays pure with zero React or Expo imports', () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, '../paymentSharing.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/from\s+['"](?:react|react-native|expo[^'"]*)['"]/);
  });

  it('parses a UPI payment confirmation with amount, merchant note, date, and identifiable category', () => {
    const parsed = parseSharedPaymentText({
      text: 'Paid ₹450.50 to Swiggy on 19/12/2026 via UPI Ref 987654321098',
    });

    expect(parsed).toEqual({
      type: 'expense',
      amount: 450.5,
      date: '2026-12-19',
      note: 'Swiggy',
      category: 'Food',
    });
    expect(JSON.stringify(parsed)).not.toContain('987654321098');
  });

  it('parses a card payment confirmation with masked card stripping and Transport category', () => {
    const parsed = parseSharedPaymentText({
      subject: 'Card Alert',
      text: 'Spent INR 1,240 on HDFC Credit Card XX4321 at Uber India on 18-Dec-2026. Avl bal Rs 50,000.',
    });

    expect(parsed).toEqual({
      type: 'expense',
      amount: 1240,
      date: '2026-12-18',
      note: 'Uber India',
      category: 'Transport',
    });
    expect(JSON.stringify(parsed)).not.toContain('4321');
    expect(JSON.stringify(parsed)).not.toContain('50,000');
  });

  it('parses a credit/refund confirmation as income', () => {
    const parsed = parseSharedPaymentText({
      text: 'Received ₹2,500.00 from Acme Consulting towards Freelance invoice on 2026-12-15',
    });

    expect(parsed).toEqual({
      type: 'income',
      amount: 2500,
      date: '2026-12-15',
      note: 'Acme Consulting',
      category: 'Freelance',
    });
  });

  it('handles partial payment text without amount or identifiable category without failing', () => {
    const parsed = parseSharedPaymentText({
      text: 'Payment to Local Hardware Store',
    });

    expect(parsed).toEqual({
      type: 'expense',
      note: 'Local Hardware Store',
    });
  });

  it('ignores OTP, CVV, MPIN, and empty shares', () => {
    expect(parseSharedPaymentText({ text: '   ' })).toBeNull();
    expect(parseSharedPaymentText({ text: 'Your OTP for ₹500 is 482910. Do not share.' })).toBeNull();
    expect(parseSharedPaymentText({ text: 'Never share your MPIN or CVV with anyone.' })).toBeNull();
  });

  it('builds a transaction-form route with only available prefill params', () => {
    const route = buildSharedPaymentFormRoute({
      type: 'expense',
      amount: 450.5,
      date: '2026-12-19',
      note: 'Swiggy',
      category: 'Food',
    });
    expect(route).toBe(
      '/transaction-form?type=expense&amount=450.5&date=2026-12-19&note=Swiggy&category=Food',
    );

    const partialRoute = buildSharedPaymentFormRoute({
      type: 'expense',
      note: 'Corner Shop',
    });
    expect(partialRoute).toBe('/transaction-form?type=expense&note=Corner%20Shop');
  });

  it('preserves local file/content receipt image URIs for image-only and image-plus-text shares while rejecting remote URIs (P35-D-R2)', () => {
    const imageOnly = parseSharedPaymentText({
      text: '',
      imageOnly: true,
      imageUri: 'file:///data/user/0/com.begawo.WealthWise/cache/shared-receipts/receipt-1.jpg',
    });
    expect(imageOnly).toEqual({
      type: 'expense',
      imageOnly: true,
      imageUri: 'file:///data/user/0/com.begawo.WealthWise/cache/shared-receipts/receipt-1.jpg',
    });
    expect(buildSharedPaymentFormRoute(imageOnly!)).toContain('shareImageOnly=1');
    expect(buildSharedPaymentFormRoute(imageOnly!)).toContain(
      'shareImageUri=file%3A%2F%2F%2Fdata%2Fuser%2F0%2Fcom.begawo.WealthWise%2Fcache%2Fshared-receipts%2Freceipt-1.jpg',
    );

    const imagePlusText = parseSharedPaymentText({
      text: 'Paid ₹640 to Zomato on 2027-01-02 via UPI',
      imageUri: 'file:///cache/receipt-2.png',
    });
    expect(imagePlusText).toEqual({
      type: 'expense',
      amount: 640,
      date: '2027-01-02',
      note: 'Zomato',
      category: 'Food',
      imageUri: 'file:///cache/receipt-2.png',
    });

    const remoteRejected = parseSharedPaymentText({
      text: '',
      imageOnly: true,
      imageUri: 'https://example.com/receipt.png',
    });
    expect(remoteRejected).toEqual({
      type: 'expense',
      imageOnly: true,
      imageError: true,
    });
    expect(buildSharedPaymentFormRoute(remoteRejected!)).toBe(
      '/transaction-form?type=expense&shareImageOnly=1&shareImageError=1',
    );

    const contentScheme = parseSharedPaymentText({
      text: '   ',
      imageUri: 'content://media/external/images/media/42',
    });
    expect(contentScheme).toEqual({
      type: 'expense',
      imageOnly: true,
      imageUri: 'content://media/external/images/media/42',
    });

    const unrecognizedWithImageError = parseSharedPaymentText({
      text: 'OTP',
      imageUri: 'file:///cache/receipt-3.jpg',
    });
    expect(unrecognizedWithImageError).toBeNull();

    const imagePlusError = parseSharedPaymentText({
      text: 'Paid ₹200 to Uber',
      imageError: true,
    });
    expect(imagePlusError).toEqual({
      type: 'expense',
      amount: 200,
      note: 'Uber',
      category: 'Transport',
      imageError: true,
    });
  });

  it('parses wealthwise://share-payment deep links', () => {
    expect(
      parseSharePaymentDeepLink('wealthwise://share-payment?text=Paid%20Rs%20300%20to%20Metro'),
    ).toBe('Paid Rs 300 to Metro');
    expect(parseSharePaymentDeepLink('wealthwise://transaction-form?type=expense')).toBeNull();
    expect(parseSharePaymentDeepLink('wealthwise://share-payment?text=   ')).toBeNull();
    expect(parseSharePaymentDeepLink('   ')).toBeNull();
    expect(parseSharePaymentDeepLink('not a valid url')).toBeNull();
    expect(parseSharePaymentDeepLink('https://example.com/share-payment?text=hi')).toBeNull();
  });

  it('handles combined debit/credit UPI text, invalid dates, and unparseable snippets', () => {
    const upi = parseSharedPaymentText({
      subject: 'Paid ₹150',
      text: 'Paid ₹150 to vendor@upi credited to beneficiary on 31/02/2026',
    });
    expect(upi).toEqual({
      type: 'expense',
      amount: 150,
      note: 'vendor@upi',
    });

    const invalidIso = parseSharedPaymentText({
      text: 'Paid ₹99 to Cafe on 2026-02-30',
    });
    expect(invalidIso).toEqual({
      type: 'expense',
      amount: 99,
      note: 'Cafe',
      category: 'Food',
    });

    expect(parseSharedPaymentText({ text: 'https://example.com' })).toBeNull();
  });

  it('parses ungrouped 4+ digit amounts like ₹1200 without truncating to ₹120 and handles imageOnly shares', () => {
    expect(parseSharedPaymentText({ text: 'Paid ₹1200 to Swiggy on 2026-12-19' })).toEqual({
      type: 'expense',
      amount: 1200,
      date: '2026-12-19',
      note: 'Swiggy',
      category: 'Food',
    });
    expect(parseSharedPaymentText({ text: 'Debited Rs 1500.50 at Uber' })).toMatchObject({
      type: 'expense',
      amount: 1500.5,
      category: 'Transport',
    });
    expect(parseSharedPaymentText({ text: '', imageOnly: true })).toEqual({
      type: 'expense',
      imageOnly: true,
    });
    expect(buildSharedPaymentFormRoute({ type: 'expense', imageOnly: true })).toBe(
      '/transaction-form?type=expense&shareImageOnly=1',
    );
  });

  it('configures Android ACTION_SEND for both text/* and image/* in withSharePaymentIntent', () => {
    const pluginSource = fs.readFileSync(
      path.resolve(__dirname, '../../../plugins/withSharePaymentIntent.js'),
      'utf8',
    );
    expect(pluginSource).toContain("android:mimeType': 'text/*'");
    expect(pluginSource).toContain("android:mimeType': 'image/*'");
    expect(pluginSource).toContain('getCharSequenceExtra(Intent.EXTRA_TEXT)');
    expect(pluginSource).toContain('imageOnly');
  });
});
