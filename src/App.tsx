import { FormEvent, useEffect, useMemo, useState } from 'react'
import { EventCountdown, SafeRideMessage } from './EventHub'
import { supabase } from './supabase'

type Rsvp = 'coming' | 'maybe' | 'declined'
type Page = 'jam' | 'rsvp' | 'edit' | 'coming' | 'feast' | 'ideas'
type Guest = {
  id: string
  guest_name: string
  plus_one_name: string | null
  party_size: number
  is_host: boolean
  rsvp_status: Rsvp
  food_category: string | null
  bringing_item: string | null
  frosting_description: string | null
}
type Contribution = {
  id: string
  guest_entry_id: string
  category: string
  item_name: string
  frosting_description: string | null
}
type ContributionDraft = {
  key: string
  id: string | null
  category: string
  item_name: string
  frosting_description: string
}
type SavedSummary = {
  guestName: string
  plusOneName: string
  partySize: number
  rsvpStatus: Rsvp
  category: string
  itemName: string
  frostedName: string
}

const PARTY_CODE = 'Frosty26'
const RSVP_CLOSED = true
const FOOD_GROUPS = ['Appetizer', 'Main', 'Side', 'Dessert', 'Other'] as const
const FOOD_LABELS: Record<(typeof FOOD_GROUPS)[number], string> = {
  Appetizer: 'Appetizers',
  Main: 'Mains',
  Side: 'Sides',
  Dessert: 'Desserts',
  Other: 'Other',
}
const navItems: { id: Page; label: string }[] = [
  { id: 'jam', label: 'The Jam' },
  { id: 'rsvp', label: 'Full House' },
  { id: 'edit', label: 'Edit My RSVP' },
  { id: 'coming', label: "Who's Coming" },
  { id: 'feast', label: 'The Frosted Feast' },
  { id: 'ideas', label: 'Frosty Ideas' },
]

function isFoodGroup(value: string): value is (typeof FOOD_GROUPS)[number] {
  return FOOD_GROUPS.includes(value as (typeof FOOD_GROUPS)[number])
}

export default function App() {
  const [unlocked, setUnlocked] = useState(() => {
    try { return localStorage.getItem('frosted-jam-unlocked') === 'yes' } catch { return false }
  })
  const [page, setPage] = useState<Page>('jam')
  const [code, setCode] = useState('')
  const [gateError, setGateError] = useState('')
  const [guests, setGuests] = useState<Guest[]>([])
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [partyLoading, setPartyLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [name, setName] = useState('')
  const [plusOne, setPlusOne] = useState('')
  const [rsvp, setRsvp] = useState<Rsvp>('coming')
  const [category, setCategory] = useState('')
  const [bringing, setBringing] = useState('')
  const [frostedName, setFrostedName] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [savedSummary, setSavedSummary] = useState<SavedSummary | null>(null)
  const [editingGuestId, setEditingGuestId] = useState<string | null>(null)
  const [hostContributionDrafts, setHostContributionDrafts] = useState<ContributionDraft[]>([])
  const [hostContributionMessage, setHostContributionMessage] = useState('')
  const [hostContributionError, setHostContributionError] = useState('')
  const [savingContributionKey, setSavingContributionKey] = useState<string | null>(null)

  const coming = useMemo(() => guests.filter(g => g.rsvp_status === 'coming').reduce((sum, g) => sum + g.party_size, 0), [guests])
  const maybe = useMemo(() => guests.filter(g => g.rsvp_status === 'maybe').reduce((sum, g) => sum + g.party_size, 0), [guests])
  const guestById = useMemo(() => new Map(guests.map(g => [g.id, g])), [guests])
  const editableGuests = useMemo(() => guests.filter(g => g.rsvp_status !== 'declined').sort((a, b) => a.guest_name.localeCompare(b.guest_name)), [guests])
  const editingGuest = useMemo(() => guests.find(g => g.id === editingGuestId) || null, [guests, editingGuestId])
  const editingIsHost = Boolean(editingGuest?.is_host)

  const feastContributions = useMemo(() => {
    const merged = [...contributions]
    const guestsWithContribution = new Set(contributions.map(c => c.guest_entry_id))

    for (const guest of guests) {
      if (guestsWithContribution.has(guest.id)) continue
      if (!guest.bringing_item || !guest.food_category || !isFoodGroup(guest.food_category)) continue
      merged.push({
        id: `guest-backup-${guest.id}`,
        guest_entry_id: guest.id,
        category: guest.food_category,
        item_name: guest.bringing_item,
        frosting_description: guest.frosting_description,
      })
    }

    return merged
  }, [contributions, guests])

  async function loadParty() {
    setPartyLoading(true)
    setLoadError('')
    const [{ data: guestData, error: guestError }, { data: foodData, error: foodError }] = await Promise.all([
      supabase.from('guest_entries').select('id,guest_name,plus_one_name,party_size,is_host,rsvp_status,food_category,bringing_item,frosting_description').order('is_host', { ascending: false }).order('created_at'),
      supabase.from('contributions').select('id,guest_entry_id,category,item_name,frosting_description').order('created_at'),
    ])

    if (guestData) setGuests(guestData as Guest[])
    if (foodData) setContributions(foodData as Contribution[])
    if (guestError || foodError) setLoadError('We could not refresh all of the party information. Please try again in a moment.')
    setPartyLoading(false)
  }

  useEffect(() => {
    if (unlocked) loadParty()
  }, [unlocked])

  function clearRsvpForm() {
    setName('')
    setPlusOne('')
    setRsvp('coming')
    setCategory('')
    setBringing('')
    setFrostedName('')
    setEditingGuestId(null)
    setReviewing(false)
    setSavedSummary(null)
    setSaveError('')
    setHostContributionDrafts([])
    setHostContributionMessage('')
    setHostContributionError('')
    setSavingContributionKey(null)
  }

  function go(next: Page) {
    setPage(next)
    setSavedSummary(null)
    setReviewing(false)
    setSaveError('')
    if (next === 'rsvp' || next === 'edit') clearRsvpForm()
    if (next === 'coming' || next === 'feast' || next === 'edit') loadParty()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function enter(e: FormEvent) {
    e.preventDefault()
    if (code.trim().toLowerCase() !== PARTY_CODE.toLowerCase()) {
      setGateError('That code is still frozen. Try again.')
      return
    }
    try { localStorage.setItem('frosted-jam-unlocked', 'yes') } catch { /* Private browsing may restrict storage. */ }
    setGateError('')
    setUnlocked(true)
  }

  function contributionDraftsForGuest(guestId: string) {
    return contributions
      .filter(c => c.guest_entry_id === guestId)
      .map(c => ({
        key: c.id,
        id: c.id,
        category: c.category,
        item_name: c.item_name,
        frosting_description: c.frosting_description || '',
      }))
  }

  function chooseRsvpToEdit(guestId: string) {
    if (!guestId) {
      clearRsvpForm()
      return
    }

    const guest = guests.find(g => g.id === guestId)
    if (!guest) {
      clearRsvpForm()
      setSaveError('We could not find that RSVP. Please refresh and try again.')
      return
    }
    if (guest.rsvp_status === 'declined') {
      clearRsvpForm()
      setSaveError("That RSVP is locked—Frosty has frozen the guest list.")
      return
    }

    setEditingGuestId(guest.id)
    setName(guest.guest_name)
    setPlusOne(guest.plus_one_name || '')
    setRsvp(guest.rsvp_status)
    setCategory(guest.is_host ? '' : guest.food_category && isFoodGroup(guest.food_category) ? guest.food_category : '')
    setBringing(guest.is_host ? '' : guest.bringing_item || '')
    setFrostedName(guest.is_host ? '' : guest.frosting_description || '')
    setHostContributionDrafts(guest.is_host ? contributionDraftsForGuest(guest.id) : [])
    setHostContributionMessage('')
    setHostContributionError('')
    setReviewing(false)
    setSavedSummary(null)
    setSaveError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function updateHostContributionDraft(index: number, patch: Partial<ContributionDraft>) {
    setHostContributionDrafts(current => current.map((draft, i) => i === index ? { ...draft, ...patch } : draft))
    setHostContributionMessage('')
    setHostContributionError('')
  }

  function addHostContribution() {
    setHostContributionDrafts(current => [...current, {
      key: `new-${Date.now()}`,
      id: null,
      category: '',
      item_name: '',
      frosting_description: '',
    }])
    setHostContributionMessage('')
    setHostContributionError('')
  }

  async function saveHostContribution(index: number) {
    const draft = hostContributionDrafts[index]
    if (!draft || !editingGuestId || !editingIsHost) return

    const cleanItem = draft.item_name.trim()
    const cleanFrosted = draft.frosting_description.trim()
    if (!isFoodGroup(draft.category)) {
      setHostContributionError('Choose a category for this contribution.')
      return
    }
    if (!cleanItem) {
      setHostContributionError('Add the real food name before saving this contribution.')
      return
    }
    if (cleanItem.length > 200) {
      setHostContributionError('Please keep the food name to 200 characters or fewer.')
      return
    }
    if (cleanFrosted.length > 120) {
      setHostContributionError('Please keep the Frosted Jam name to 120 characters or fewer.')
      return
    }

    setHostContributionError('')
    setHostContributionMessage('')
    setSavingContributionKey(draft.key)

    const { data, error } = await supabase.rpc('save_party_contribution', {
      p_contribution_id: draft.id,
      p_guest_entry_id: editingGuestId,
      p_category: draft.category,
      p_item_name: cleanItem,
      p_frosted_name: cleanFrosted || null,
    })

    if (error || !data?.length) {
      setHostContributionError('We could not save that contribution. Nothing was changed.')
      setSavingContributionKey(null)
      return
    }

    const saved = data[0] as Contribution
    setHostContributionDrafts(current => current.map((item, i) => i === index ? {
      key: saved.id,
      id: saved.id,
      category: saved.category,
      item_name: saved.item_name,
      frosting_description: saved.frosting_description || '',
    } : item))
    setHostContributionMessage(`Saved ${saved.item_name}.`)
    setSavingContributionKey(null)
    await loadParty()
  }

  async function deleteHostContribution(index: number) {
    const draft = hostContributionDrafts[index]
    if (!draft || !editingGuestId || !editingIsHost) return

    if (!draft.id) {
      setHostContributionDrafts(current => current.filter((_, i) => i !== index))
      setHostContributionMessage('Unsaved contribution removed.')
      setHostContributionError('')
      return
    }

    const itemLabel = draft.item_name.trim() || 'this contribution'
    if (!window.confirm(`Delete ${itemLabel}? This will remove it from the Frosted Feast.`)) return

    setHostContributionError('')
    setHostContributionMessage('')
    setSavingContributionKey(draft.key)

    const { data, error } = await supabase.rpc('delete_party_contribution', {
      p_contribution_id: draft.id,
      p_guest_entry_id: editingGuestId,
    })

    if (error || data !== true) {
      setHostContributionError('We could not delete that contribution. Nothing was changed.')
      setSavingContributionKey(null)
      return
    }

    setHostContributionDrafts(current => current.filter((_, i) => i !== index))
    setHostContributionMessage(`${itemLabel} was removed.`)
    setSavingContributionKey(null)
    await loadParty()
  }

  function validateRsvp() {
    const cleanName = name.trim()
    const cleanPlusOne = plusOne.trim()
    const cleanFood = bringing.trim()
    const cleanFrostedName = frostedName.trim()

    if (!cleanName) return 'Please add your name.'
    if (cleanName.length > 80) return 'Please keep your name to 80 characters or fewer.'
    if (cleanPlusOne.length > 80) return 'Please keep your guest name to 80 characters or fewer.'
    if (RSVP_CLOSED && !editingGuestId) return "We're a full house—new RSVPs are closed."
    const originalPlusOne = editingGuest?.plus_one_name?.trim() || ''
    if (RSVP_CLOSED && cleanPlusOne && cleanPlusOne.toLowerCase() !== originalPlusOne.toLowerCase()) return "We're a full house—no new guest names can be added."

    if (rsvp !== 'declined' && !editingIsHost) {
      if (category && !isFoodGroup(category)) return 'Please choose a valid food category.'
      if (cleanFood && !category) return "You told us what you're bringing - just choose which food category it belongs in."
      if (category && !cleanFood) return "You've chosen a food category - now tell us what you're bringing, or clear the category if you're deciding later."
      if (cleanFood.length > 200) return 'Please keep the food name to 200 characters or fewer.'
      if (cleanFrostedName && !cleanFood) return 'Add the real food name first, then give it a Frosted Jam name if you want.'
      if (cleanFrostedName.length > 120) return 'Please keep the Frosted Jam name to 120 characters or fewer.'
    }

    return ''
  }

  function reviewRsvp(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const error = validateRsvp()
    if (error) {
      setSaveError(error)
      return
    }
    setSaveError('')
    setReviewing(true)
    setSavedSummary(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function editRsvpForm() {
    if (saving) return
    setReviewing(false)
    setSaveError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveConfirmedRsvp() {
    if (saving) return
    const validationError = validateRsvp()
    if (validationError) {
      setSaveError(validationError)
      setReviewing(false)
      return
    }

    const cleanName = name.trim()
    const cleanPlusOne = plusOne.trim()
    const cleanFood = editingIsHost || rsvp === 'declined' ? '' : bringing.trim()
    const cleanFrostedName = editingIsHost || rsvp === 'declined' ? '' : frostedName.trim()
    const cleanCategory = editingIsHost || rsvp === 'declined' ? '' : category
    const partySize = cleanPlusOne ? 2 : 1

    setSaveError('')
    setSaving(true)

    const { data, error } = await supabase.rpc('save_party_rsvp', {
      p_guest_id: editingGuestId,
      p_guest_name: cleanName,
      p_plus_one_name: cleanPlusOne || null,
      p_rsvp_status: rsvp,
      p_category: cleanCategory || null,
      p_item_name: cleanFood || null,
      p_frosted_name: cleanFrostedName || null,
    })

    if (error || !data?.length) {
      setSaveError('Nothing was changed. We could not save your RSVP, so please try again.')
      setSaving(false)
      return
    }

    setSavedSummary({
      guestName: cleanName,
      plusOneName: cleanPlusOne,
      partySize,
      rsvpStatus: rsvp,
      category: cleanCategory,
      itemName: cleanFood,
      frostedName: cleanFrostedName,
    })
    setSaving(false)
    setReviewing(false)
    setEditingGuestId(null)
    setName('')
    setPlusOne('')
    setRsvp('coming')
    setCategory('')
    setBringing('')
    setFrostedName('')
    setHostContributionDrafts([])
    setHostContributionMessage('')
    setHostContributionError('')
    await loadParty()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const rsvpFields = <form onSubmit={reviewRsvp} className="rsvp-form">
    <div className="two"><label>Your name<input value={name} onChange={e => setName(e.target.value)} required maxLength={80} autoComplete="name" /></label><label>Coming with someone?<input value={plusOne} onChange={e => setPlusOne(e.target.value)} placeholder={RSVP_CLOSED && !editingGuest?.plus_one_name ? 'Guest list is full' : 'Optional'} disabled={RSVP_CLOSED && !editingGuest?.plus_one_name} maxLength={80} />{RSVP_CLOSED && !editingGuest?.plus_one_name && <small>No new guest names while we’re full.</small>}</label></div>
    <fieldset><legend>Are you coming?</legend><div className="choices"><button type="button" className={rsvp === 'coming' ? 'active' : ''} onClick={() => setRsvp('coming')}>Absolutely</button><button type="button" className={rsvp === 'maybe' ? 'active' : ''} onClick={() => setRsvp('maybe')}>Maybe</button><button type="button" className={rsvp === 'declined' ? 'active' : ''} onClick={() => setRsvp('declined')}>Can't Make It</button></div></fieldset>
    {rsvp !== 'declined' && !editingIsHost && <div className="food-fields">
      <div className="two"><label>What kind of contribution?<select value={category} onChange={e => setCategory(e.target.value)}><option value="">Choose if you know</option>{FOOD_GROUPS.map(group => <option key={group}>{group}</option>)}</select></label><label>What are you actually bringing?<input value={bringing} onChange={e => setBringing(e.target.value)} placeholder="e.g. Spinach Dip" maxLength={200} /></label></div>
      <label>Frosted Jam name <small>Optional</small><input value={frostedName} onChange={e => setFrostedName(e.target.value)} placeholder="e.g. Snowdrift Spinach Dip" maxLength={120} /><span className="field-help">Keep the real food name above. This is just the fun party name.</span></label>
    </div>}
    {editingIsHost && <p className="review-note">Your food is managed separately below so you can keep, change, add or delete multiple contributions.</p>}
    {rsvp === 'declined' && editingGuestId && !editingIsHost && <p className="review-note">Changing this RSVP to Can't Make It will also remove its food from the Frosted Feast.</p>}
    {saveError && <p className="error" role="alert">{saveError}</p>}
    <button className="primary" disabled={saving}>{saving ? 'Please wait...' : editingGuestId ? 'Review My Changes' : 'Review My RSVP'}</button>
  </form>

  const hostContributionEditor = editingIsHost && editingGuestId ? <section className="host-contribution-editor" aria-labelledby="host-contributions-title">
    <div className="host-contribution-heading">
      <p className="kicker">Your Contributions</p>
      <h3 id="host-contributions-title">What Nancy & Rick Are Bringing</h3>
      <p>Everything already on the Frosted Feast is listed here. Change the category, real food name or Frosted Jam name, add another item, or remove anything you are no longer bringing.</p>
    </div>

    {hostContributionMessage && <p className="host-contribution-message" role="status">{hostContributionMessage}</p>}
    {hostContributionError && <p className="error host-contribution-error" role="alert">{hostContributionError}</p>}

    {hostContributionDrafts.length ? <div className="host-contribution-list">
      {hostContributionDrafts.map((draft, index) => <article className="host-contribution-card" key={draft.key}>
        <div className="host-contribution-number">Contribution {index + 1}</div>
        <div className="two">
          <label>Category
            <select value={draft.category} onChange={e => updateHostContributionDraft(index, { category: e.target.value })}>
              <option value="">Choose a category</option>
              {FOOD_GROUPS.map(group => <option key={group}>{group}</option>)}
            </select>
          </label>
          <label>What are you actually bringing?
            <input value={draft.item_name} onChange={e => updateHostContributionDraft(index, { item_name: e.target.value })} maxLength={200} placeholder="e.g. Chicken Meatballs" />
          </label>
        </div>
        <label>Frosted Jam name <small>Optional</small>
          <input value={draft.frosting_description} onChange={e => updateHostContributionDraft(index, { frosting_description: e.target.value })} maxLength={120} placeholder="e.g. Frosted Blueberry Kiss" />
          <span className="field-help">This is the fun name that gets the spotlight on the Frosted Feast.</span>
        </label>
        <div className="host-contribution-actions">
          <button type="button" className="primary" disabled={savingContributionKey === draft.key} onClick={() => saveHostContribution(index)}>{savingContributionKey === draft.key ? 'Saving...' : draft.id ? 'Save Changes' : 'Add to Frosted Feast'}</button>
          <button type="button" className="danger-button" disabled={savingContributionKey === draft.key} onClick={() => deleteHostContribution(index)}>{draft.id ? 'Delete Contribution' : 'Remove'}</button>
        </div>
      </article>)}
    </div> : <p className="host-contribution-empty">Nothing is listed yet. Add the first contribution whenever you are ready.</p>}

    <button type="button" className="secondary host-add-contribution" onClick={addHostContribution}>+ Add Another Contribution</button>
  </section> : null

  const reviewPanel = <>
    <div className="page-heading"><p className="kicker">One Quick Check</p><h2>Before We Save It...</h2><p>Make sure this is exactly what you meant to send us.</p></div>
    <section className="rsvp-review">
      <div className="review-line"><span>Guest{plusOne.trim() ? 's' : ''}</span><b>{name.trim()}{plusOne.trim() ? ` & ${plusOne.trim()}` : ''}</b></div>
      <div className="review-line"><span>RSVP</span><b>{rsvp === 'coming' ? 'Coming' : rsvp === 'maybe' ? 'Maybe' : "Can't Make It"}</b></div>
      {!editingIsHost && rsvp !== 'declined' && bringing.trim() && <>
        <div className="review-line"><span>Category</span><b>{category}</b></div>
        <div className="review-line"><span>You're bringing</span><b>{bringing.trim()}</b></div>
        {frostedName.trim() && <div className="review-line frosted"><span>Frosted Jam name</span><b>{frostedName.trim()}</b></div>}
        {!frostedName.trim() && <div className="frost-name-nudge">
          <b>Want to frost up the name?</b>
          <p>Totally optional. Keep the real food name above, and add a fun Frosted Jam name just for the spirit of the party.</p>
          <p className="nudge-words">Try words like Snowdrift · Blizzard · Frostbite · Arctic · Polar · Icicle</p>
          <button type="button" className="secondary" onClick={editRsvpForm}>Add a Frosted Jam Name</button>
        </div>}
      </>}
      {!editingIsHost && rsvp !== 'declined' && !bringing.trim() && <p className="review-note">No food choice yet - that's completely fine. You can decide later.</p>}
      {editingIsHost && <p className="review-note">This saves the RSVP only. Your existing contributions stay exactly as they are and can be managed separately on the edit screen.</p>}
      {saveError && <p className="error" role="alert">{saveError}</p>}
      <div className="review-actions"><button type="button" className="secondary" onClick={editRsvpForm} disabled={saving}>Make a Change</button><button type="button" className="primary" onClick={saveConfirmedRsvp} disabled={saving}>{saving ? 'Saving...' : editingGuestId ? 'Looks Good - Update This RSVP' : 'Looks Good - Save My RSVP'}</button></div>
    </section>
  </>

  if (!unlocked) {
    return <main className="gate">
      <section className="invite-card">
        <p className="kicker">Karaoke Jam</p>
        <h1><span>BABY,</span><em>it's cold</em><strong>INSIDE</strong></h1>
        <div className="script">A Frosted Jam</div>
        <p className="date">Saturday · December 12, 2026 · 6:00 PM</p>
        <p className="tagline">Our hearts are warm, our friendships sparkle, and our voices are snow joke.</p>
        <p className="hosts">Hosted by Nancy & Rick</p>
        <form onSubmit={enter} className="code-form">
          <label>Party code</label>
          <div className="code-row"><input value={code} onChange={e => setCode(e.target.value)} placeholder="Party code" /><button>Come On In</button></div>
          {gateError && <p className="error" role="alert">{gateError}</p>}
        </form>
      </section>
    </main>
  }

  return <main className="app-shell">
    <header className="site-header">
      <button className="brand" onClick={() => go('jam')}>
        <span>A Frosted Jam</span>
        <small>December 12, 2026 · 6:00 PM</small>
      </button>
      <div className="attendance"><b>The Guest List Is Frozen!</b></div>
    </header>

    <nav className="nav" aria-label="Party pages">
      {navItems.map(item => <button key={item.id} className={page === item.id ? 'active' : ''} onClick={() => go(item.id)}>{item.label}</button>)}
    </nav>

    {page === 'jam' && <section className="event-hub">
      <section className="event-hero">
        <div className="event-hero-copy">
          <p className="kicker">The 2nd Annual Frosty Jam</p>
          <h2>Baby, it's almost time!</h2>
          <p className="event-date">Saturday, December 12 · 6:00 PM · Nancy & Rick's</p>
          <EventCountdown />
          <p className="event-intro">Karaoke, music, frosty friends, fabulous food and a few surprises along the way. Get ready to Frost Yourself!</p>
          {!partyLoading && !loadError && <p className="event-attendance">Frosty packed the place—our guest list is full!</p>}
        </div>
        <div className="event-mascot">
          <img src="/Frosty%20Character.png" alt="Jammy, our Frosty Jam mascot" />
        </div>
      </section>

      <section className="event-feast" aria-labelledby="event-feast-title">
        <div>
          <p className="kicker">The Frosted Feast</p>
          <h3 id="event-feast-title">Is your food prize-worthy?</h3>
          <p>Take a peek at what everyone is bringing. Give your dish a clever Frosty name or a frosted presentation — or both! There's a People's Choice prize up for grabs.</p>
        </div>
        <div className="event-feast-actions">
          <button type="button" className="primary big" onClick={() => go('feast')}>Explore the Frosted Feast</button>
          <button type="button" className="secondary big" onClick={() => go('edit')}>Update My Frosty Name</button>
          <button type="button" className="secondary" onClick={() => go('coming')}>See Who's Coming</button>
        </div>
      </section>

      <section className="event-entertainment" aria-labelledby="event-entertainment-title">
        <p className="kicker">What's in store?</p>
        <h3 id="event-entertainment-title">A little music. A little mischief. A lot of fun.</h3>
        <div className="event-feature-grid">
          <article><span className="event-symbol" aria-hidden="true">♫</span><h4>Karaoke &amp; Music</h4><p>Sing a little. Sing a lot. Don't sing at all. It's all about having fun.</p></article>
          <article><span className="event-symbol" aria-hidden="true">✦</span><h4>Frosty Games &amp; Prizes</h4><p>A few hilarious challenges, a little friendly competition and prizes along the way. Just enough organized fun to keep the laughter going.</p></article>
          <article><span className="event-symbol" aria-hidden="true">❄</span><h4>The 12 Days of Gourmet</h4><p>Twelve gourmet surprises are waiting to find their new homes. A little luck, a little trading, a little mystery!</p></article>
        </div>
      </section>

      <section className="event-awards" aria-labelledby="event-awards-title">
        <p className="kicker">People's Choice Awards</p>
        <h3 id="event-awards-title">Two chances at Frosty Jam glory</h3>
        <div className="event-award-grid">
          <article><h4>Best Frosted Food</h4><p>Get creative with your food, its name or its presentation. Your fellow Frosty friends will choose the winner.</p><button type="button" className="secondary" onClick={() => go('edit')}>Frost Up My Food</button></article>
          <article><h4>Best Frosted Person</h4><p>A little sparkle or full-blown frosty fabulousness — you decide. Dressing up is entirely optional.</p><button type="button" className="secondary" onClick={() => go('ideas')}>Explore Frosty Ideas</button></article>
        </div>
      </section>

      <SafeRideMessage />
      <section className="event-rsvp-reminder">
        <p>We're a full house! New RSVPs are closed. Already on the list? You can still update your RSVP.</p>
        <button type="button" className="secondary" onClick={() => go('rsvp')}>Full House</button>
        <button type="button" className="secondary" onClick={() => go('edit')}>Edit My RSVP</button>
      </section>
    </section>}

    {page === 'rsvp' && <section className="content-page narrow">
      {savedSummary ? <>
        <div className="page-heading"><p className="kicker">RSVP Saved</p><h2>{savedSummary.rsvpStatus === 'declined' ? "We've Got It" : "You're All Set"}</h2><p>Here is exactly what we saved.</p></div>
        <section className="rsvp-success" aria-live="polite">
          <div className="review-line"><span>Guest{savedSummary.partySize > 1 ? 's' : ''}</span><b>{savedSummary.guestName}{savedSummary.plusOneName ? ` & ${savedSummary.plusOneName}` : ''}</b></div>
          <div className="review-line"><span>RSVP</span><b>{savedSummary.rsvpStatus === 'coming' ? 'Coming' : savedSummary.rsvpStatus === 'maybe' ? 'Maybe' : "Can't Make It"}</b></div>
          {savedSummary.itemName && <>
            <div className="review-line"><span>Category</span><b>{savedSummary.category}</b></div>
            <div className="review-line"><span>You're bringing</span><b>{savedSummary.itemName}</b></div>
            {savedSummary.frostedName && <div className="review-line frosted"><span>Frosted Jam name</span><b>{savedSummary.frostedName}</b></div>}
          </>}
          {!savedSummary.itemName && savedSummary.rsvpStatus !== 'declined' && <p className="review-note">No food choice yet - that's completely fine.</p>}
          <div className="review-actions"><button className="primary" type="button" onClick={() => go('edit')}>Edit My RSVP</button><button className="secondary" type="button" onClick={() => go('coming')}>See Who's Coming</button></div>
        </section>
      </> : RSVP_CLOSED ? <>
        <div className="page-heading"><p className="kicker">FULL HOUSE</p><h2>Frosty packed the place!</h2><p>Our guest list is closed. If your name is already on it, you can still update your RSVP.</p></div>
        <section className="rsvp-success">
          <p className="review-note">No new names or plus-ones—we've hit maximum merriment.</p>
          <div className="review-actions"><button className="primary" type="button" onClick={() => go('edit')}>Edit My RSVP</button></div>
        </section>
      </> : reviewing ? reviewPanel : <>
        <div className="page-heading"><p className="kicker">RSVP</p><h2>Tell Us If You're Coming</h2><p>Let us know who's coming and, if you know already, what you're bringing.</p></div>
        {rsvpFields}
      </>}
      {savedSummary && <SafeRideMessage compact />}
    </section>}

    {page === 'edit' && <section className="content-page narrow">
      {savedSummary ? <>
        <div className="page-heading"><p className="kicker">RSVP Updated</p><h2>Changes Saved</h2><p>Here is exactly what we saved.</p></div>
        <section className="rsvp-success" aria-live="polite">
          <div className="review-line"><span>Guest{savedSummary.partySize > 1 ? 's' : ''}</span><b>{savedSummary.guestName}{savedSummary.plusOneName ? ` & ${savedSummary.plusOneName}` : ''}</b></div>
          <div className="review-line"><span>RSVP</span><b>{savedSummary.rsvpStatus === 'coming' ? 'Coming' : savedSummary.rsvpStatus === 'maybe' ? 'Maybe' : "Can't Make It"}</b></div>
          {savedSummary.itemName && <>
            <div className="review-line"><span>Category</span><b>{savedSummary.category}</b></div>
            <div className="review-line"><span>You're bringing</span><b>{savedSummary.itemName}</b></div>
            {savedSummary.frostedName && <div className="review-line frosted"><span>Frosted Jam name</span><b>{savedSummary.frostedName}</b></div>}
          </>}
          {!savedSummary.itemName && savedSummary.rsvpStatus !== 'declined' && <p className="review-note">No food choice yet - that's completely fine.</p>}
          <div className="review-actions"><button className="primary" type="button" onClick={clearRsvpForm}>Edit Another RSVP</button><button className="secondary" type="button" onClick={() => go('coming')}>See Who's Coming</button></div>
        </section>
      </> : reviewing ? reviewPanel : editingGuestId ? <>
        <div className="page-heading"><p className="kicker">Edit My RSVP</p><h2>{name}</h2><p>{editingIsHost ? 'Change your RSVP here, then manage every food contribution below.' : 'Change anything you need — whether you\'re coming, your guest, your food or your Frosted Jam name.'}</p></div>
        <div className="review-actions" style={{ justifyContent: 'flex-start', marginTop: 0, marginBottom: 22 }}><button type="button" className="secondary" onClick={clearRsvpForm}>Choose Someone Else</button></div>
        {rsvpFields}
        {hostContributionEditor}
      </> : <>
        <div className="page-heading"><p className="kicker">Edit My RSVP</p><h2>Who Are You?</h2><p>Choose your name to update your RSVP. If you marked Can't Make It, your RSVP is locked.</p></div>
        {loadError && <p className="error" role="alert">{loadError}</p>}
        {partyLoading ? <p className="loading">Loading the guest list…</p> : <section className="edit-picker">
          <label>Your name
            <select value="" onChange={e => chooseRsvpToEdit(e.target.value)}>
              <option value="">Choose your name</option>
              {editableGuests.map(g => <option key={g.id} value={g.id}>{g.guest_name}{g.is_host ? ' · Host' : ''}{g.plus_one_name ? ` & ${g.plus_one_name}` : ''}</option>)}
            </select>
          </label>
        </section>}
      </>}
      {savedSummary && <SafeRideMessage compact />}
    </section>}

    {page === 'coming' && <section className="content-page">
      <div className="page-heading"><p className="kicker">The Guest List</p><h2>Who's Coming</h2><p>Frosty packed the place. Here's the full guest list.</p></div>
      {loadError && <p className="error" role="alert">{loadError}</p>}
      {partyLoading ? <p className="loading">Loading the party…</p> : <>
        <div className="people-list">
        {guests.filter(g => g.rsvp_status !== 'declined').map(g => <article key={g.id} className={g.is_host ? 'person host-person' : 'person'}>
          <div className="avatar-mark">{g.is_host ? '❄' : g.guest_name.charAt(0).toUpperCase()}</div>
          <div><h3>{g.guest_name}{g.plus_one_name ? ` & ${g.plus_one_name}` : ''}</h3><p>{g.is_host ? 'Hosts' : g.rsvp_status === 'coming' ? 'Coming' : 'Maybe'}</p></div>
        </article>)}
        </div>
        {!loadError && guests.some(g => g.rsvp_status === 'declined') && <section className="guest-declined-section" aria-labelledby="guest-declined-title">
          <h3 id="guest-declined-title">We'll Miss You!</h3>
          <p>These Frosty friends can't make it this time.</p>
          <div className="people-list">
            {guests.filter(g => g.rsvp_status === 'declined').map(g => <article key={g.id} className="person guest-declined-person">
              <div className="avatar-mark" aria-hidden="true">{g.guest_name.charAt(0).toUpperCase()}</div>
              <div><h3>{g.guest_name}{g.plus_one_name ? ` & ${g.plus_one_name}` : ''}</h3><p>Can't make it this time</p></div>
            </article>)}
          </div>
        </section>}
      </>}
    </section>}

    {page === 'feast' && <section className="content-page">
      <div className="page-heading"><p className="kicker">What Everyone's Bringing</p><h2>The Frosted Feast</h2><p>A quick look at the table so we can see the delicious plan taking shape.</p></div>
      {loadError && <p className="error" role="alert">{loadError}</p>}
      {partyLoading ? <p className="loading">Checking the feast…</p> : <div className="feast-list">
        {FOOD_GROUPS.map(group => {
          const items = feastContributions.filter(c => c.category === group)
          if (!items.length) return null
          return <section key={group} className="feast-group"><h3>{FOOD_LABELS[group]}</h3>{items.map(item => {
            const person = guestById.get(item.guest_entry_id)
            return <article className="feast-row" key={item.id}><div>{item.frosting_description ? <><h4>{item.frosting_description}</h4><p className="real-food-name">{item.item_name}</p></> : <h4>{item.item_name}</h4>}</div><span>{person?.guest_name || 'Guest'}{person?.is_host ? ' · Hosts' : ''}</span></article>
          })}</section>
        })}
      </div>}
    </section>}

    {page === 'ideas' && <section className="content-page">
      <div className="page-heading"><p className="kicker">Need Inspiration?</p><h2>Frosty Ideas</h2><p>Borrow the mood, not the menu. These are just sparks to get you thinking.</p></div>
      <div className="idea-grid">
        <article><div className="idea-symbol">❄</div><h3>Frost the Food — or Just the Name</h3><p>You can add a snowy topping, icy-blue accent, winter garnish or frosty presentation if you feel like it. Or keep the food completely normal and just give it a Frosted Jam name.</p></article>
        <article><div className="idea-symbol">✦</div><h3>Frosty Name Ideas</h3><div className="name-list"><span>Frostbite Wings</span><span>Snowdrift Dip</span><span>Black Ice Brownies</span><span>Northern Lights Punch</span><span>Snowbank Cheesecake</span><span>Arctic Garden</span></div></article>
        <article><div className="idea-symbol">✧</div><h3>Frost Yourself—If You Want</h3><p>A little silver, icy blue, snowflake jewellery, a wild winter hat, full frosty drama—or absolutely nothing extra.</p></article>
      </div>
    </section>}
  </main>
}