import { useId, useMemo, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useI18n } from '../../i18n'
import './catalog-select.css'

type Props = {
  options: readonly string[]
  value: string
  onChange: (value: string) => void
  placeholder: string
  required?: boolean
}

export function CatalogSelect({ options, value, onChange, placeholder, required = true }: Props) {
  const { t } = useI18n()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const [query, setQuery] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const filteredOptions = useMemo(() => {
    const search = query?.trim().toLocaleLowerCase()
    return search ? options.filter((option) => option.toLocaleLowerCase().includes(search)) : options
  }, [options, query])

  function openMenu() {
    const bounds = inputRef.current?.getBoundingClientRect()
    if (bounds) {
      let scrollParent = inputRef.current?.parentElement ?? null
      while (scrollParent && scrollParent !== document.body) {
        const overflowY = window.getComputedStyle(scrollParent).overflowY
        if (['auto', 'scroll', 'hidden', 'clip'].includes(overflowY)) break
        scrollParent = scrollParent.parentElement
      }
      const clipBounds = scrollParent && scrollParent !== document.body ? scrollParent.getBoundingClientRect() : null
      const roomBelow = (clipBounds?.bottom ?? window.innerHeight) - bounds.bottom
      const roomAbove = bounds.top - (clipBounds?.top ?? 0)
      setOpenUpward(roomBelow < 250 && roomAbove > roomBelow)
    }
    setOpen(true)
    setQuery(null)
    setActiveIndex(options.indexOf(value))
  }

  function selectOption(option: string) {
    onChange(option)
    setQuery(null)
    setOpen(false)
    inputRef.current?.setCustomValidity('')
    inputRef.current?.focus()
  }

  function toggleMenu() {
    if (open) {
      setOpen(false)
      setQuery(null)
      inputRef.current?.setCustomValidity('')
    } else {
      inputRef.current?.focus()
    }
  }

  function moveActiveOption(index: number) {
    setActiveIndex(index)
    window.requestAnimationFrame(() => {
      document.getElementById(`${listId}-option-${index}`)?.scrollIntoView({ block: 'nearest' })
    })
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextQuery = event.currentTarget.value
    setQuery(nextQuery)
    setOpen(true)
    setActiveIndex(0)
    onChange('')
    event.currentTarget.setCustomValidity(nextQuery ? t('Choisissez une valeur proposée dans la liste.') : '')
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        openMenu()
        setActiveIndex(0)
      } else if (filteredOptions.length) {
        moveActiveOption((activeIndex + 1) % filteredOptions.length)
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openMenu()
      } else if (filteredOptions.length) {
        moveActiveOption(activeIndex < 0 ? filteredOptions.length - 1 : (activeIndex - 1 + filteredOptions.length) % filteredOptions.length)
      }
    } else if (event.key === 'Enter' && open && filteredOptions.length) {
      event.preventDefault()
      selectOption(filteredOptions[activeIndex] ?? filteredOptions[0])
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      setQuery(null)
      inputRef.current?.setCustomValidity('')
    }
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    if (event.relatedTarget instanceof Node && rootRef.current?.contains(event.relatedTarget)) return
    setOpen(false)
    setQuery(null)
    if (!value) event.currentTarget.setCustomValidity('')
  }

  return (
    <div ref={rootRef} className={`catalog-select${open ? ' is-open' : ''}`}>
      <div className="catalog-select-control">
        <Search size={16} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-required={required}
          aria-controls={listId}
          aria-activedescendant={open && filteredOptions[activeIndex] ? `${listId}-option-${activeIndex}` : undefined}
          autoComplete="off"
          required={required}
          value={query ?? value}
          placeholder={placeholder}
          onFocus={(event) => {
            if (!open) openMenu()
            if (value) event.currentTarget.select()
          }}
          onClick={() => { if (!open) openMenu() }}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
        />
        <button type="button" className={`catalog-select-toggle${open ? ' is-open' : ''}`} tabIndex={-1} aria-label={t(open ? 'Fermer les options' : 'Ouvrir les options')} aria-expanded={open} aria-controls={listId} onMouseDown={(event) => event.preventDefault()} onClick={toggleMenu}>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div id={listId} className={`catalog-select-menu${openUpward ? ' open-upward' : ''}`} role="listbox">
          {filteredOptions.length ? filteredOptions.map((option, index) => (
            <button
              id={`${listId}-option-${index}`}
              key={option}
              type="button"
              role="option"
              aria-selected={value === option}
              tabIndex={-1}
              className={`catalog-select-option${activeIndex === index ? ' is-active' : ''}${value === option ? ' is-selected' : ''}`}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectOption(option)}
            >
              <span>{option}</span>
              {value === option && <Check size={15} aria-hidden="true" />}
            </button>
          )) : <p className="catalog-select-empty" role="status">{t('Aucune option trouvée.')}</p>}
        </div>
      )}
    </div>
  )
}
