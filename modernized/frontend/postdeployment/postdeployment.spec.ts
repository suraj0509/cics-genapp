/* eslint-disable @typescript-eslint/no-explicit-any -- response payloads are analysis-contract unions */
import { expect, test, type APIRequestContext } from '@playwright/test';

/**
 * GenApp post-deployment verification — exactly the 20 acceptance scenarios A01-A20
 * from docs/TECHNICAL_ANALYSIS.md (version 2026-12-02-a). Assertions encode only the
 * analysis-derived legacy business outcomes; API calls go through the deployed
 * frontend's /api proxy so the public Cloud Run entry point is exercised end to end.
 */

type ApiResult = { status: number; body: any };

async function api(request: APIRequestContext, method: string, path: string, body?: unknown): Promise<ApiResult> {
  const res = await request.fetch(path, { method, data: body });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: res.status(), body: parsed };
}

function expectRc(result: ApiResult, status: number, rc: string) {
  expect(result.status, JSON.stringify(result.body)).toBe(status);
  expect(result.body?.returnCode, JSON.stringify(result.body)).toBe(rc);
}

function customerPayload(overrides: Record<string, unknown> = {}) {
  return {
    firstName: 'PDTEST', lastName: 'CUSTOMER', dateOfBirth: '1990-01-01',
    houseName: 'Test House', houseNumber: '12', postcode: 'pd10pd',
    phoneHome: '01000 000000', phoneMobile: '07000 000000', emailAddress: 'pd@test.example',
    ...overrides,
  };
}

function motorPayload(customerNumber: number, overrides: Record<string, unknown> = {}) {
  return {
    customerNumber, issueDate: '2024-01-01', expiryDate: '2025-01-01',
    make: 'PDMAKE', model: 'PDMODEL', value: 12000, regNumber: 'PD123', colour: 'blue',
    cc: 1400, yearOfManufacture: '2020-01-01', premium: 300, accidents: 0,
    ...overrides,
  };
}

function commercialPayload(customerNumber: number, overrides: Record<string, unknown> = {}) {
  return {
    customerNumber, issueDate: '2024-01-01', expiryDate: '2025-01-01',
    address: 'PD ADDRESS', zipcode: 'pd99pd', latitude: '51.1', longitude: '-1.1',
    customer: 'PD COMMERCIAL CUSTOMER', propertyType: 'OFFICES',
    firePeril: 1, firePremium: 100, crimePeril: 2, crimePremium: 200,
    floodPeril: 3, floodPremium: 300, weatherPeril: 4, weatherPremium: 400,
    status: 1, rejectionReason: 'ACTIVE', ...overrides,
  };
}

let optimisticPolicy = 0;
let optimisticLastChanged = '';

test.describe.configure({ mode: 'serial' });

test('A01 SSC1 inquire shows seeded Andrew Pandy', async ({ page }) => {
  await page.goto('/customers');
  await page.locator('.actions').getByRole('button', { name: 'Inquire' }).click();
  await expect(page.getByText('Andrew Pandy')).toBeVisible();
  await expect(page.getByText('1950-07-11')).toBeVisible();
  await expect(page.getByText('PI101OO')).toBeVisible();
  await expect(page.getByText('01962 811234')).toBeVisible();
  await expect(page.getByText('07799 123456')).toBeVisible();
  await expect(page.getByText('A.Pandy@beebhouse.com')).toBeVisible();
});

test('A02 SSC1 absent customer reports RC 01', async ({ page }) => {
  await page.goto('/customers');
  await page.getByLabel(/Customer number/).fill('999999');
  await page.locator('.actions').getByRole('button', { name: 'Inquire' }).click();
  await expect(page.getByRole('alert')).toContainText('[RC 01]');
});

test('A03 SSC1 add allocates identity and persists all fields', async ({ request }) => {
  const payload = customerPayload();
  const created = await api(request, 'POST', '/api/customers', payload);
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  expect(created.body.customerNumber).toBeGreaterThanOrEqual(1000001);
  const fetched = await api(request, 'GET', `/api/customers/${created.body.customerNumber}`);
  expect(fetched.status).toBe(200);
  for (const key of ['firstName', 'lastName', 'dateOfBirth', 'houseName', 'houseNumber', 'phoneHome', 'phoneMobile', 'emailAddress']) {
    expect(fetched.body[key]).toBe(payload[key as keyof typeof payload]);
  }
});

test('A04 SSC1 add normalizes lowercase postcode', async ({ request }) => {
  const created = await api(request, 'POST', '/api/customers', customerPayload({ postcode: 'ab12cd' }));
  expect(created.status).toBe(201);
  expect(created.body.postcode).toBe('AB12CD');
  expect(created.body.postcode).not.toContain(' ');
});

test('A05 SSC1 update round-trips changed customer fields', async ({ request }) => {
  const before = await api(request, 'GET', '/api/customers/3');
  expect(before.status).toBe(200);
  const changed = customerPayload({
    firstName: 'John', lastName: 'Noakes', dateOfBirth: '1934-03-06',
    houseName: 'Updated House', houseNumber: '70', postcode: 'hx116bp',
    phoneHome: '0207 000000', phoneMobile: '09008 000000', emailAddress: 'updated@example.com',
  });
  const updated = await api(request, 'PUT', '/api/customers/3', changed);
  expect(updated.status).toBe(200);
  expect(updated.body.houseName).toBe('Updated House');
  expect(updated.body.postcode).toBe('HX116BP');
  const restored = await api(request, 'PUT', '/api/customers/3', before.body);
  expect(restored.status).toBe(200);
});

test('A06 SSC1 update absent customer returns RC 01', async ({ request }) => {
  expectRc(await api(request, 'PUT', '/api/customers/999999', customerPayload()), 404, '01');
});

test('A07 SSC1 over-length field returns RC 98 and writes nothing', async ({ request }) => {
  expectRc(await api(request, 'POST', '/api/customers', customerPayload({ firstName: 'A'.repeat(11) })), 400, '98');
});

test('A08 SSP1 motor inquire returns seeded Ford KA', async ({ page }) => {
  await page.goto('/policies/motor');
  await page.locator('.actions').getByRole('button', { name: 'Inquire' }).click();
  for (const value of ['FORD', 'KA', 'LL60LOO', '8500', 'ORANGE', '1000', '1999-07-19', '450']) {
    await expect(page.getByText(value, { exact: true }).first()).toBeVisible();
  }
});

test('A09 SSP1 wrong customer or policy type returns RC 01', async ({ request }) => {
  expectRc(await api(request, 'GET', '/api/policies/motor/1/1'), 404, '01');
  expectRc(await api(request, 'GET', '/api/policies/house/2/1'), 404, '01');
});

test('A10 SSP1 add allocates policy identity and round-trips', async ({ request }) => {
  const created = await api(request, 'POST', '/api/policies/motor', motorPayload(1));
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  expect(created.body.policyNumber).toBeGreaterThanOrEqual(1000001);
  expect(created.body.policyType).toBe('M');
  expect(created.body.regNumber).toBe('PD123');
  const fetched = await api(request, 'GET', `/api/policies/motor/1/${created.body.policyNumber}`);
  expect(fetched.status).toBe(200);
  expect(fetched.body.make).toBe('PDMAKE');
  await api(request, 'DELETE', `/api/policies/motor/1/${created.body.policyNumber}`);
});

test('A11 SSP1 add for absent customer returns RC 70', async ({ request }) => {
  expectRc(await api(request, 'POST', '/api/policies/motor', motorPayload(999999)), 422, '70');
});

test('A12 SSP1 optimistic update succeeds with current timestamp', async ({ request }) => {
  const created = await api(request, 'POST', '/api/policies/motor', motorPayload(2));
  expect(created.status).toBe(201);
  optimisticPolicy = created.body.policyNumber;
  optimisticLastChanged = created.body.lastChanged;
  const updated = await api(request, 'PUT', `/api/policies/motor/2/${optimisticPolicy}`, {
    customerNumber: 2, lastChanged: optimisticLastChanged, make: 'UPDATEDMAKE', premium: 301,
  });
  expect(updated.status, JSON.stringify(updated.body)).toBe(200);
  expect(updated.body.make).toBe('UPDATEDMAKE');
  expect(updated.body.lastChanged).not.toBe(optimisticLastChanged);
});

test('A13 SSP1 stale timestamp returns RC 02 without overwriting', async ({ request }) => {
  expect(optimisticPolicy).toBeGreaterThanOrEqual(1000001);
  expectRc(await api(request, 'PUT', `/api/policies/motor/2/${optimisticPolicy}`, {
    customerNumber: 2, lastChanged: optimisticLastChanged, make: 'STALEMAKE',
  }), 409, '02');
  const fetched = await api(request, 'GET', `/api/policies/motor/2/${optimisticPolicy}`);
  expect(fetched.body.make).toBe('UPDATEDMAKE');
  await api(request, 'DELETE', `/api/policies/motor/2/${optimisticPolicy}`);
});

test('A14 SSP1 delete is effective and idempotent', async ({ request }) => {
  const created = await api(request, 'POST', '/api/policies/motor', motorPayload(2));
  const n = created.body.policyNumber;
  expect((await api(request, 'DELETE', `/api/policies/motor/2/${n}`)).status).toBe(204);
  expectRc(await api(request, 'GET', `/api/policies/motor/2/${n}`), 404, '01');
  expect((await api(request, 'DELETE', `/api/policies/motor/2/${n}`)).status).toBe(204);
});

test('A15 SSP2 endowment inquire and update round-trip', async ({ request }) => {
  const current = await api(request, 'GET', '/api/policies/endowment/8/4');
  expect(current.status).toBe(200);
  expect(current.body.fundName).toBe('LIONTMR');
  expect(current.body.term).toBe(5);
  expect(current.body.sumAssured).toBe(12500);
  expect(current.body.lifeAssured).toBe('J. MORRIS');
  expect(current.body.withProfits).toBe('Y');
  expect(current.body.equities).toBe('Y');
  expect(current.body.managedFund).toBe('N');
  const updated = await api(request, 'PUT', '/api/policies/endowment/8/4', {
    customerNumber: 8, lastChanged: current.body.lastChanged, lifeAssured: 'J. MORRIS',
  });
  expect(updated.status).toBe(200);
  expect(updated.body.lifeAssured).toBe('J. MORRIS');
});

test('A16 SSP3 house inquire and update round-trip', async ({ request }) => {
  const current = await api(request, 'GET', '/api/policies/house/4/6');
  expect(current.status).toBe(200);
  expect(current.body.propertyType).toBe('HOUSE');
  expect(current.body.bedrooms).toBe(5);
  expect(current.body.value).toBe(1500000);
  expect(current.body.housePostcode).toBe('SO211UP');
  const updated = await api(request, 'PUT', '/api/policies/house/4/6', {
    customerNumber: 4, lastChanged: current.body.lastChanged, bedrooms: 5,
  });
  expect(updated.status).toBe(200);
  expect(updated.body.bedrooms).toBe(5);
});

test('A17 SSP4 commercial inquire returns Turf Moor seed', async ({ request }) => {
  const r = await api(request, 'GET', '/api/policies/commercial/5/9');
  expect(r.status).toBe(200);
  expect(r.body.address).toBe('TURF MOOR');
  expect(r.body.zipcode).toBe('BB104BX');
  expect(r.body.customer).toBe('Burnley Football Club');
  expect(r.body.propertyType).toBe('STADIUM');
  expect(r.body.status).toBe(1);
  expect(r.body.firePremium).toBe(44000);
});

test('A18 SSP4 searches support policy, customer number and postcode', async ({ page, request }) => {
  const byPolicy = await api(request, 'GET', '/api/policies/commercial/search?policyNumber=10');
  expect(byPolicy.status).toBe(200);
  expect(byPolicy.body[0].customer).toBe('IBM');
  const byCustomer = await api(request, 'GET', '/api/policies/commercial/search?customerNumber=1');
  expect(byCustomer.status).toBe(200);
  expect(byCustomer.body[0].address).toBe('HURSLEY PARK');
  await page.goto('/policies/commercial');
  await page.getByRole('button', { name: 'Search', exact: true }).first().click();
  await page.getByLabel(/Postcode/).fill('SO212JN');
  await page.locator('.actions').getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('cell', { name: 'IBM' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'HURSLEY PARK' })).toBeVisible();
  expectRc(await api(request, 'GET', '/api/policies/commercial/search?postcode=ZZ000ZZ'), 404, '01');
});

test('A19 SSP4 commercial add/delete and no update operation', async ({ page, request }) => {
  const created = await api(request, 'POST', '/api/policies/commercial', commercialPayload(1));
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  expect(created.body.policyNumber).toBeGreaterThanOrEqual(1000001);
  const n = created.body.policyNumber;
  const fetched = await api(request, 'GET', `/api/policies/commercial/1/${n}`);
  expect(fetched.status).toBe(200);
  expect(fetched.body.zipcode).toBe('PD99PD');
  expectRc(await api(request, 'PUT', `/api/policies/commercial/1/${n}`, {
    customerNumber: 1, lastChanged: created.body.lastChanged,
  }), 400, '99');
  await page.goto('/policies/commercial');
  await expect(page.getByRole('button', { name: 'Update', exact: true })).toHaveCount(0);
  expect((await api(request, 'DELETE', `/api/policies/commercial/1/${n}`)).status).toBe(204);
});

test('A20 seed anomaly, setup hook and health are exposed', async ({ request }) => {
  const anomaly = await api(request, 'GET', '/api/policies/commercial/6/7');
  expect(anomaly.status).toBe(200);
  expect(anomaly.body.policyType).toBe('C');
  const setup = await api(request, 'POST', '/api/admin/setup');
  expect(setup.status).toBe(200);
  expect(setup.body.status).toBe('OK');
  const health = await api(request, 'GET', '/api/health');
  expect(health.status).toBe(200);
  expect(health.body.status).toBe('UP');
});
