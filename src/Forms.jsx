import { useRef, useState } from 'react'
import { validateImage } from './rules'

export function AsyncForm({
  children,
  onSubmit,
  className = 'panel form',
  ...props
}) {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <form
      {...props}
      className={className}
      noValidate
      onInput={(event) => {
        const field = event.target
        if (field.setCustomValidity) field.setCustomValidity('')
        field.removeAttribute('aria-invalid')
        const confirmation =
          event.currentTarget.elements.namedItem('confirmPassword')
        confirmation?.setCustomValidity('')
        setError('')
      }}
      onChange={(event) => {
        event.target.setCustomValidity?.('')
        event.target.removeAttribute('aria-invalid')
      }}
      onSubmit={async (event) => {
        event.preventDefault()
        if (lock.current) return
        const form = event.currentTarget
        const controls = [...form.querySelectorAll('input,select,textarea')]
        for (const field of controls) {
          if (!field.willValidate) continue
          field.setCustomValidity('')
          field.removeAttribute('aria-invalid')
          const password =
            field.hasAttribute('data-password-field') ||
            field.type === 'password'
          if (
            field.required &&
            !password &&
            !['file', 'checkbox', 'radio'].includes(field.type) &&
            !field.value.trim()
          ) {
            field.setCustomValidity('Please complete all required fields.')
          } else if (
            !password &&
            field.value.trim() &&
            field.minLength > 0 &&
            field.value.trim().length < field.minLength
          ) {
            field.setCustomValidity(
              `Enter at least ${field.minLength} characters, excluding surrounding spaces.`,
            )
          }
          if (field.type === 'file' && field.files.length) {
            const files = [...field.files]
            const problem =
              files.length > (field.multiple ? 5 : 1)
                ? 'Choose no more than five photographs.'
                : files.map(validateImage).find(Boolean)
            if (problem) field.setCustomValidity(problem)
          }
          if (
            field.name === 'confirmPassword' &&
            field.value !== form.elements.namedItem('password')?.value
          ) {
            field.setCustomValidity('Passwords must match.')
          }
        }
        const invalid = controls.find(
          (field) => field.willValidate && !field.validity.valid,
        )
        if (invalid) {
          invalid.setAttribute('aria-invalid', 'true')
          const label =
            invalid.getAttribute('aria-label') ||
            invalid.labels?.[0]?.textContent.trim().replace(/\s*\*\s*/g, ' ') ||
            'This field'
          setError(`${label}: ${invalid.validationMessage}`)
          invalid.focus()
          return
        }
        lock.current = true
        setBusy(true)
        setError('')
        try {
          await onSubmit(Object.fromEntries(new FormData(form)), form)
        } catch (e) {
          setError(
            e.message ||
              'The request could not be completed. Please try again.',
          )
        } finally {
          lock.current = false
          setBusy(false)
        }
      }}
    >
      <p className="form-required-note">
        <span aria-hidden="true">*</span> Required fields. Other fields are
        optional.
      </p>
      <fieldset disabled={busy} aria-busy={busy}>
        {children}
      </fieldset>
      {busy && <p role="status">Saving…</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
export function Action({ children, onClick, ...props }) {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <>
      <button
        type="button"
        {...props}
        disabled={props.disabled || busy}
        aria-busy={busy}
        onClick={async () => {
          if (lock.current) return
          lock.current = true
          setBusy(true)
          setError('')
          try {
            await onClick()
          } catch (e) {
            setError(e.message)
          } finally {
            lock.current = false
            setBusy(false)
          }
        }}
      >
        {busy ? 'Please wait…' : children}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
