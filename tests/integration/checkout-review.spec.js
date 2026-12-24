import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { addDays, slots, today } from '../../src/rules.js'

test('changed reviewed price is rejected without saving; a confirmed retry keeps one order and original access', async ({
  playwright,
  baseURL,
}) => {
  const admin = await playwright.request.newContext({ baseURL })
  const guest = await playwright.request.newContext({ baseURL })
  try {
    expect(
      (
        await admin.post('/api/Auth/login', {
          data: {
            email: 'admin@integration.test',
            password: 'IntegrationOnly123!',
          },
        })
      ).status(),
    ).toBe(200)
    const created = await admin.post('/api/website/products', {
      data: {
        name: `Review test ${randomUUID()}`,
        description: 'Reviewed price test',
        category: 'Cakes',
        price: 250,
        size: '15 cm',
        servings: '8',
        image: '/images/chocolate.jpg',
        active: true,
      },
    })
    expect(created.status(), await created.text()).toBe(204)
    const list = await (await admin.get('/api/website')).json()
    const product = list.products.at(-1)
    let date = addDays(today(), 4)
    while (!slots(date).length) date = addDays(date, 1)
    const data = {
      submissionId: randomUUID(),
      name: 'Review Test',
      phone: '0821234567',
      email: 'review@integration.test',
      date,
      time: '10:00',
      instructions: '',
      items: [{ id: product.id, quantity: 1 }],
      expectedTotal: 249,
    }
    const refused = await guest.post('/api/website/orders', { data })
    expect(refused.status(), await refused.text()).toBe(409)
    expect(
      (await (await admin.get('/api/website')).json()).orders.filter(
        (order) => order.name === 'Review Test',
      ),
    ).toHaveLength(0)
    data.expectedTotal = 250
    const response = await guest.post('/api/website/orders', { data })
    expect(response.status(), await response.text()).toBe(200)
    const first = await response.json()
    const retried = await (
      await guest.post('/api/website/orders', { data })
    ).json()
    expect(retried.id).toBe(first.id)
    expect(retried.trackingCode).toMatch(/^link\./)
    for (const code of [first.trackingCode, retried.trackingCode]) {
      const access = await guest.get('/api/website/guest', {
        headers: { 'X-Tracking-Code': code },
      })
      expect(access.status(), await access.text()).toBe(200)
      expect((await access.json()).orders[0].total).toBe(250)
    }
    expect(
      (await (await admin.get('/api/website')).json()).orders.filter(
        (order) => order.name === 'Review Test',
      ),
    ).toHaveLength(1)
  } finally {
    await admin.dispose()
    await guest.dispose()
  }
})
