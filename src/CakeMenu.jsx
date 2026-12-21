import { useState } from 'react'
import { AsyncForm, Action } from './Forms'
import { Field } from './Customer'
import { money } from './data'

export function CakeChoices({ menu, inspiration }) {
  const [size, setSize] = useState(inspiration?.size || '')
  const initialFlavour = inspiration?.flavour || ''
  const initialGroup = menu.elevatedFlavours.includes(initialFlavour)
    ? 'elevatedFlavours'
    : 'classicFlavours'
  const [flavour, setFlavour] = useState(initialFlavour)
  const [group, setGroup] = useState(initialGroup)
  const chosen = menu.sizes.find((option) => option.name === size)
  return (
    <>
      <label className="field">
        <span>
          Cake size{' '}
          <span className="required-mark" aria-hidden="true">
            *
          </span>
        </span>
        <select
          name="size"
          aria-label="Cake size"
          required
          value={size}
          onChange={(event) => setSize(event.target.value)}
        >
          <option value="">Choose size</option>
          {inspiration?.size &&
            !menu.sizes.some((option) => option.name === inspiration.size) && (
              <option>{inspiration.size}</option>
            )}
          {menu.sizes.map((option) => (
            <option key={option.name} value={option.name}>
              {option.name}
              {option.startingPrice != null
                ? ` · From ${money(option.startingPrice)}`
                : ''}
            </option>
          ))}
        </select>
      </label>
      {chosen && (
        <p className="muted" role="status">
          {[chosen.servings, chosen.note].filter(Boolean).join(' · ')}
        </p>
      )}
      <p className="soft-note">{menu.pricingNote}</p>
      <p className="muted">
        Flavour is optional. Choose one classic or elevated flavour, or discuss
        it with the bakery when requesting your quote.
      </p>
      <input type="hidden" name="flavour" value={flavour} />
      {[
        ['classicFlavours', 'Classic flavours'],
        ['elevatedFlavours', 'Elevated flavours'],
      ].map(([key, label]) => (
        <div key={key}>
          <label className="field">
            <span>{label}</span>
            <select
              aria-label={label}
              value={group === key ? flavour : ''}
              onChange={(event) => {
                setGroup(key)
                setFlavour(event.target.value)
              }}
              aria-describedby={
                key === 'elevatedFlavours' ? 'elevated-flavour-note' : undefined
              }
            >
              <option value="">No preference</option>
              {initialGroup === key &&
                initialFlavour &&
                !menu[key].includes(initialFlavour) && (
                  <option>{initialFlavour}</option>
                )}
              {menu[key].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          {key === 'elevatedFlavours' && (
            <p id="elevated-flavour-note" className="muted">
              {menu.elevatedNote}
            </p>
          )}
        </div>
      ))}
    </>
  )
}

export function CakeMenuManager({ initialMenu, act, notify, refresh }) {
  const [menu, setMenu] = useState(() => structuredClone(initialMenu))
  const [classic, setClassic] = useState(menu.classicFlavours.join('\n'))
  const [elevated, setElevated] = useState(menu.elevatedFlavours.join('\n'))
  const set = (key, value) =>
    setMenu((current) => ({ ...current, [key]: value }))
  function updateSize(index, key, value) {
    setMenu((current) => ({
      ...current,
      sizes: current.sizes.map((size, i) =>
        i === index ? { ...size, [key]: value } : size,
      ),
    }))
  }
  function lines(text) {
    const values = text.trim()
      ? text
          .trim()
          .split('\n')
          .map((value) => value.trim())
      : []
    if (
      values.length > 50 ||
      values.some((value) => !value || value.length > 100)
    )
      throw new Error(
        'Use one flavour per line, up to 100 characters each, with no blank lines and no more than fifty flavours per group.',
      )
    return values
  }
  async function reload() {
    const latest = (await refresh()).cakeMenu
    setMenu(structuredClone(latest))
    setClassic(latest.classicFlavours.join('\n'))
    setElevated(latest.elevatedFlavours.join('\n'))
  }
  return (
    <AsyncForm
      onSubmit={async () => {
        if (!menu.sizes.length) throw new Error('Add at least one cake size.')
        const classicFlavours = lines(classic),
          elevatedFlavours = lines(elevated)
        const names = [...classicFlavours, ...elevatedFlavours].map((name) =>
          name.toLowerCase(),
        )
        if (new Set(names).size !== names.length)
          throw new Error(
            'Each flavour must appear only once, in either classic or elevated flavours.',
          )
        const sizeNames = menu.sizes.map((size) =>
          size.name.trim().toLowerCase(),
        )
        if (new Set(sizeNames).size !== sizeNames.length)
          throw new Error('Cake size names must be unique.')
        const saved = await act(
          'cake-menu',
          {
            ...menu,
            classicFlavours,
            elevatedFlavours,
            sizes: menu.sizes.map((size) => ({
              ...size,
              name: size.name.trim(),
              startingPrice:
                size.startingPrice == null || size.startingPrice === ''
                  ? null
                  : Number(size.startingPrice),
            })),
          },
          'PUT',
        )
        setMenu(saved)
        setClassic(saved.classicFlavours.join('\n'))
        setElevated(saved.elevatedFlavours.join('\n'))
        notify(
          'Cake form settings saved. Customers will see your updated menu.',
        )
      }}
    >
      <h2>Cake form settings</h2>
      <p>
        Edit the choices shown on the custom cake form. Changes apply to new
        selections; existing requests retain their original details. Flavours
        are optional and filling is included in the flavour description.
      </p>
      {initialMenu.revision !== menu.revision && (
        <p className="soft-note" role="status">
          The menu changed in another session. Reload the latest version before
          saving.
        </p>
      )}
      <Action className="text-button" onClick={reload}>
        Reload latest menu (discard unsaved edits)
      </Action>
      <h3>Cake sizes and starting prices</h3>
      <p className="muted">
        Add up to fifty sizes. Prices and serving guides are optional. Use the
        note for heart-shape availability or other details.
      </p>
      {menu.sizes.map((size, index) => (
        <section className="cake-menu-size panel" key={index}>
          <h4>Size {index + 1}</h4>
          <div className="form-row">
            <Field
              label={`Cake size ${index + 1}`}
              value={size.name}
              onChange={(event) =>
                updateSize(index, 'name', event.target.value)
              }
              maxLength={50}
              required
            />
            <Field
              label={`Starting price ${index + 1} (R)`}
              type="number"
              min="0.01"
              max="99999999.99"
              step="0.01"
              value={size.startingPrice ?? ''}
              onChange={(event) =>
                updateSize(index, 'startingPrice', event.target.value)
              }
            />
          </div>
          <Field
            label={`Serving guide ${index + 1}`}
            value={size.servings}
            maxLength={100}
            onChange={(event) =>
              updateSize(index, 'servings', event.target.value)
            }
          />
          <Field
            label={`Size note ${index + 1}`}
            value={size.note}
            maxLength={200}
            onChange={(event) => updateSize(index, 'note', event.target.value)}
          />
          <button
            type="button"
            className="text-button"
            aria-label={`Remove size ${index + 1}`}
            onClick={() =>
              set(
                'sizes',
                menu.sizes.filter((_, i) => i !== index),
              )
            }
          >
            Remove size
          </button>
        </section>
      ))}
      <button
        type="button"
        className="button outline"
        disabled={menu.sizes.length >= 50}
        onClick={() =>
          set('sizes', [
            ...menu.sizes,
            { name: '', startingPrice: null, servings: '', note: '' },
          ])
        }
      >
        Add cake size
      </button>
      <h3>Flavours</h3>
      <p className="muted">
        Use one complete flavour and filling combination per line. Edit a line
        to rename it, add a line to add a flavour, or delete a line to remove
        it. Leave a group blank to offer no choices in that group.
      </p>
      <label className="field">
        <span>Classic flavours</span>
        <textarea
          aria-label="Classic flavours"
          rows={6}
          maxLength={6000}
          value={classic}
          onChange={(event) => setClassic(event.target.value)}
        />
      </label>
      <label className="field">
        <span>Elevated flavours</span>
        <textarea
          aria-label="Elevated flavours"
          rows={8}
          maxLength={6000}
          value={elevated}
          onChange={(event) => setElevated(event.target.value)}
        />
      </label>
      <label className="field">
        <span>Elevated flavour note</span>
        <textarea
          aria-label="Elevated flavour note"
          required
          maxLength={500}
          value={menu.elevatedNote}
          onChange={(event) => set('elevatedNote', event.target.value)}
        />
      </label>
      <label className="field">
        <span>Starting price note</span>
        <textarea
          aria-label="Starting price note"
          required
          maxLength={1000}
          value={menu.pricingNote}
          onChange={(event) => set('pricingNote', event.target.value)}
        />
      </label>
      <button className="button primary">Save cake form settings</button>
    </AsyncForm>
  )
}
