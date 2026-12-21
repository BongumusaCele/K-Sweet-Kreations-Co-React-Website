import { useState } from 'react'
import { useWebsite } from './useWebsite'
import { assetUrl } from './assets'
import { money } from './data'
import { AsyncForm } from './Forms'
import { Empty, Field } from './Customer'
import Dialog from './Dialog'

export function InspirationGallery({ onSimilar }) {
  const { store } = useWebsite()
  const [selected, setSelected] = useState(null)
  const cakes = store.inspirations.filter((cake) => cake.published)
  return (
    <>
      <p className="eyebrow">REAL CAKES. SWEET INSPIRATION.</p>
      <h1>Cake inspiration</h1>
      <p className="muted">
        Explore custom cakes made for previous celebrations. Prices shown are
        what customers paid for the original cake. Your cake will be quoted
        based on its size, flavour and design.
      </p>
      {!cakes.length && (
        <Empty
          title="Our next creations are on their way"
          text="The bakery will share selected finished cakes here soon."
        />
      )}
      <div className="product-grid inspiration-grid">
        {cakes.map((cake) => (
          <article className="product-card" key={cake.id}>
            <button
              className="product-image"
              onClick={() => setSelected(cake)}
              aria-label={`View ${cake.title}`}
            >
              <img
                src={assetUrl(cake.images[0])}
                alt={cake.title}
                loading="lazy"
              />
              <span className="tag">Previously made</span>
            </button>
            <div className="product-body">
              <h2 className="product-name">{cake.title}</h2>
              <p>
                {cake.size} · {cake.servings} servings · {cake.flavour}
              </p>
              <p className="inspiration-price">
                Previously ordered for <strong>{money(cake.pricePaid)}</strong>
              </p>
              <button
                className="button outline"
                onClick={() => setSelected(cake)}
              >
                View details
              </button>
            </div>
          </article>
        ))}
      </div>
      {selected && (
        <Dialog
          labelledBy="inspiration-title"
          onClose={() => setSelected(null)}
        >
          <h2 id="inspiration-title">{selected.title}</h2>
          <div className="inspiration-photos">
            {selected.images.map((image, i) => (
              <img
                key={image}
                src={assetUrl(image)}
                alt={`${selected.title}, photograph ${i + 1}`}
              />
            ))}
          </div>
          <p>{selected.description}</p>
          <dl className="inspiration-details">
            {['Size', 'Servings', 'Flavour', 'Filling'].map((label) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{selected[label.toLowerCase()]}</dd>
              </div>
            ))}
          </dl>
          <p>
            Previously ordered for <strong>{money(selected.pricePaid)}</strong>
          </p>
          <p className="muted">
            This is the original price, not a quote for a new order. Change the
            flavour, size or design to make it yours.
          </p>
          <button
            className="button dark"
            onClick={() => {
              setSelected(null)
              onSimilar(selected)
            }}
          >
            Request a similar cake
          </button>
        </Dialog>
      )}
    </>
  )
}

export function InspirationManager() {
  const { store, act } = useWebsite()
  const [editing, setEditing] = useState(null)
  const [source, setSource] = useState('')
  const eligible = store.orders.filter(
    (o) => o.type === 'Custom' && o.status === 'Collected' && o.paid >= o.total,
  )
  const available = eligible.filter(
    (o) => !store.inspirations.some((c) => c.orderId === o.id),
  )
  const order = eligible.find((o) => o.id === Number(source))
  const request = store.requests.find((r) => r.id === order?.requestId)
  return (
    <section className="panel">
      <h2>Cake inspiration</h2>
      <p>
        Share selected collected, fully paid custom orders. Review every public
        description and confirm permission to publish photographs. Customer
        contact details and private order notes are never copied.
      </p>
      <button
        className="button dark"
        onClick={() => {
          setEditing({})
          setSource('')
        }}
        disabled={!available.length}
      >
        Add a finished cake
      </button>
      {!available.length && (
        <p>No unpublished completed custom orders are available.</p>
      )}
      {store.inspirations.map((cake) => (
        <article className="enquiry-row" key={cake.id}>
          <div className="page-heading">
            <strong>{cake.title}</strong>
            <span>{cake.published ? 'Published' : 'Hidden'}</span>
          </div>
          <p>Previously paid: {money(cake.pricePaid)}</p>
          <button
            className="button outline"
            onClick={() => {
              setEditing(cake)
              setSource(String(cake.orderId))
            }}
          >
            Edit inspiration
          </button>
        </article>
      ))}
      {editing && (
        <Dialog
          labelledBy="inspiration-editor-title"
          onClose={() => setEditing(null)}
        >
          <AsyncForm
            key={`${editing.id || 'new'}-${source}`}
            onSubmit={async (_, form) => {
              if (
                form.elements.published.checked &&
                !form.elements.publicationApproved.checked
              ) {
                throw new Error(
                  'Confirm permission to publish these photographs before publishing this cake.',
                )
              }
              const data = new FormData(form)
              data.set(
                'published',
                form.elements.published.checked ? 'true' : 'false',
              )
              data.set(
                'publicationApproved',
                form.elements.publicationApproved.checked ? 'true' : 'false',
              )
              if (!data.get('files')?.size) data.delete('files')
              await act(
                editing.id ? `inspirations/${editing.id}` : 'inspirations',
                data,
                editing.id ? 'PUT' : 'POST',
              )
              setEditing(null)
            }}
          >
            <h2 id="inspiration-editor-title">
              {editing.id ? 'Edit cake inspiration' : 'Share a finished cake'}
            </h2>
            <label className="field">
              <span>Completed custom order</span>
              <select
                name="orderId"
                value={source}
                required
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="">Choose an order</option>
                {(editing.id
                  ? eligible.filter((o) => o.id === editing.orderId)
                  : available
                ).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.reference} · {money(o.total)}
                  </option>
                ))}
              </select>
            </label>
            {order && (
              <p>
                Original price: {money(order.total)}. Set automatically from the
                fully paid order.
              </p>
            )}
            <Field
              label="Cake title"
              name="title"
              defaultValue={editing.title}
              required
              maxLength={150}
            />
            <label className="field">
              <span>Public design description</span>
              <textarea
                name="description"
                defaultValue={editing.description}
                required
                maxLength={1000}
              />
            </label>
            <Field
              label="Size"
              name="size"
              defaultValue={editing.size || request?.size}
              required
              maxLength={50}
            />
            <Field
              label="Servings"
              name="servings"
              defaultValue={editing.servings}
              required
              maxLength={100}
            />
            <Field
              label="Flavour"
              name="flavour"
              defaultValue={editing.flavour || request?.flavour}
              required
              maxLength={100}
            />
            <Field
              label="Filling"
              name="filling"
              defaultValue={editing.filling || request?.filling}
              required
              maxLength={100}
            />
            {!!editing.images?.length && (
              <div className="inspiration-photos">
                {editing.images.map((image) => (
                  <img key={image} src={assetUrl(image)} alt={editing.title} />
                ))}
              </div>
            )}
            <Field
              label="Finished cake photographs (up to 5, JPG/PNG/WebP, 2 MB each)"
              name="files"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              required={!editing.id}
            />
            {editing.id && (
              <p>
                New photographs replace the current set. Leave empty to keep
                them.
              </p>
            )}
            <label className="checkbox">
              <input
                name="publicationApproved"
                type="checkbox"
                defaultChecked={editing.publicationApproved}
              />
              I confirm permission to publish these photographs and have checked
              that the public details contain no private customer information.
            </label>
            <label className="checkbox">
              <input
                name="published"
                type="checkbox"
                defaultChecked={editing.published}
              />
              Publish in Cake Inspiration
            </label>
            <button className="button dark">Save inspiration</button>
          </AsyncForm>
        </Dialog>
      )}
    </section>
  )
}
