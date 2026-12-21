import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { addDays, today, slots } from '../../src/rules.js'

test('guest orders survive a failed gateway start and recover through protected cookies', async ({
  browser,
  baseURL,
}) => {
  const admin = await browser.newContext({ baseURL })
  const guest = await browser.newContext({ baseURL })
  const other = await browser.newContext({ baseURL })
  try {
    const login = await admin.request.post('/api/Auth/login', {
      data: {
        email: 'admin@integration.test',
        password: 'IntegrationOnly123!',
      },
    })
    expect(login.status()).toBe(200)
    const name = `Return flow ${Date.now()}`
    expect(
      (
        await admin.request.post('/api/website/products', {
          data: {
            name,
            description: 'Checkout return fixture',
            category: 'Cakes',
            price: 450,
            size: '20 cm',
            servings: '12',
            image: '',
            active: true,
          },
        })
      ).status(),
    ).toBe(204)
    const catalogue = await (await guest.request.get('/api/website')).json()
    const product = catalogue.products.find((p) => p.name === name)
    let date = addDays(today(), 14)
    while (!slots(date).length) date = addDays(date, 1)
    const payload = {
      submissionId: randomUUID(),
      name: 'Return Guest',
      phone: '0821234567',
      email: 'return@example.test',
      date,
      time: '10:00',
      instructions: 'Saved before checkout',
      items: [{ id: product.id, quantity: 1 }],
    }
    const response = await guest.request.post('/api/website/orders', {
      data: payload,
    })
    expect(response.status(), await response.text()).toBe(200)
    const saved = await response.json()
    let cookie = (await guest.cookies()).find(
      (c) => c.name === `ksk_pay_${saved.id}`,
    )
    expect(cookie.httpOnly).toBe(true)
    expect(cookie.sameSite).toBe('Lax')
    expect(cookie.path).toBe('/api/stitch')
    expect(cookie.value).not.toContain(saved.trackingCode)
    const recovery = await (
      await guest.request.get(`/api/stitch/return-context?orderId=${saved.id}`)
    ).json()
    expect(recovery.choices).toHaveLength(1)
    expect(recovery.choices[0].paymentPath).toContain(`/return`)
    expect(recovery.choices[0].orderPath).toBe(`track/${saved.trackingCode}`)
    expect(
      (await (await other.request.get('/api/stitch/return-context')).json())
        .choices,
    ).toHaveLength(0)
    expect(
      (await guest.request.get(`/api/stitch/orders/${saved.id}`)).status(),
    ).toBe(404)
    const owned = await guest.request.get(`/api/stitch/orders/${saved.id}`, {
      headers: { 'X-Tracking-Code': saved.trackingCode },
    })
    expect(owned.status()).toBe(200)
    expect((await owned.json()).total).toBe(450)
    await guest.clearCookies()
    // No gateway secrets are loaded by this disposable test server.
    const failed = await guest.request.post(
      `/api/stitch/orders/${saved.id}/checkout`,
      { headers: { 'X-Tracking-Code': saved.trackingCode } },
    )
    expect(failed.status(), await failed.text()).toBe(503)
    cookie = (await guest.cookies()).find(
      (c) => c.name === `ksk_pay_${saved.id}`,
    )
    expect(cookie?.httpOnly).toBe(true)
    expect(
      (await (await guest.request.get('/api/stitch/return-context')).json())
        .choices,
    ).toHaveLength(1)
    // Repeating an order submission after a lost response never creates another order.
    const replay = await guest.request.post('/api/website/orders', {
      data: payload,
    })
    const retried = await replay.json()
    expect(retried.id).toBe(saved.id)
    const records = await (await admin.request.get('/api/website')).json()
    expect(records.orders.filter((o) => o.id === saved.id)).toHaveLength(1)
    expect(records.orders.find((o) => o.id === saved.id).paid).toBe(0)
    await guest.addCookies([{ ...cookie, value: 'tampered' }])
    expect(
      (await (await guest.request.get('/api/stitch/return-context')).json())
        .choices,
    ).toHaveLength(0)
  } finally {
    await admin.close()
    await guest.close()
    await other.close()
  }
})
