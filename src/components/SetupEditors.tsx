// Spaces and people editors. Used by the M1 pass-the-phone setup and (M2) the organizer page.
import { useRef, useState } from 'react'
import { compressPhoto } from '../lib/photo.ts'
import { MAX_SPACES, newId, type TripParty, type TripSpace } from '../lib/trip.ts'
import { Button, Card, SpacePhoto, Switch, TextField } from './ui.tsx'

export function SpacesEditor({ spaces, onChange }: { spaces: TripSpace[]; onChange: (s: TripSpace[]) => void }) {
  const update = (id: string, patch: Partial<TripSpace>) => onChange(spaces.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  const add = (name = '', note = '') => onChange([...spaces, { id: newId(), name, note, capacity: 1 }])
  const full = spaces.length >= MAX_SPACES
  return (
    <div className="flex flex-col gap-3">
      {spaces.length > 0 && <BulkPhotos key={spaces.map((s) => s.id).join()} spaces={spaces} onChange={onChange} />}
      {spaces.map((s, i) => (
        <SpaceRow
          key={s.id}
          space={s}
          index={i}
          onChange={(patch) => update(s.id, patch)}
          onRemove={() => onChange(spaces.filter((x) => x.id !== s.id))}
        />
      ))}
      <Button variant="secondary" onClick={() => add()} disabled={full} block>
        + Add a space
      </Button>
      <div className="flex items-center justify-center gap-1 text-[15px] text-ink-soft">
        Quick add:
        <Button variant="ghost" onClick={() => add('Couch', 'Living room')} disabled={full} className="px-3 text-[16px]">
          + Couch
        </Button>
        <Button variant="ghost" onClick={() => add('Air mattress', '')} disabled={full} className="px-3 text-[16px]">
          + Air mattress
        </Button>
      </div>
    </div>
  )
}

/** Pick several photos at once; they go to the spaces without a photo, in order. */
function BulkPhotos({ spaces, onChange }: { spaces: TripSpace[]; onChange: (s: TripSpace[]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const latest = useRef(spaces)
  latest.current = spaces
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const empty = spaces.filter((s) => !s.photo)

  return (
    <div className="flex flex-col gap-1.5">
      <Button
        variant="secondary"
        block
        disabled={busy || empty.length === 0}
        onClick={() => fileRef.current?.click()}
      >
        {busy ? msg : empty.length === 0 ? 'Every space has a photo' : `Add room photos (pick up to ${empty.length})`}
      </Button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="bulk-photos"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length === 0) return
          const targets = latest.current.filter((s) => !s.photo).map((s) => s.id)
          const use = files.slice(0, targets.length)
          setBusy(true)
          const photos: Record<string, string> = {}
          let failed = 0
          for (let i = 0; i < use.length; i++) {
            setMsg(`Adding photo ${i + 1} of ${use.length}…`)
            try {
              photos[targets[i]] = await compressPhoto(use[i])
            } catch {
              failed++
            }
          }
          onChange(latest.current.map((s) => (photos[s.id] ? { ...s, photo: photos[s.id] } : s)))
          const added = Object.keys(photos).length
          const extra = files.length - use.length
          setMsg(
            [
              `Added ${added} photo${added === 1 ? '' : 's'} in order.`,
              extra > 0 && `${extra} extra skipped — every space already has one.`,
              failed > 0 && `${failed} couldn’t be used.`,
            ]
              .filter(Boolean)
              .join(' '),
          )
          setBusy(false)
        }}
      />
      <p className="text-[14px] leading-snug text-ink-soft">
        {!busy && msg ? msg + ' ' : ''}Tip: in the Airbnb app, save each bedroom’s photo from the photo tour, then pick them here in bedroom order.
      </p>
    </div>
  )
}

function SpaceRow({
  space,
  index,
  onChange,
  onRemove,
}: {
  space: TripSpace
  index: number
  onChange: (p: Partial<TripSpace>) => void
  onRemove: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="relative h-[92px] w-[92px] shrink-0 overflow-hidden rounded-2xl ring-1 ring-sand-300"
          aria-label={space.photo ? 'Change photo' : 'Add photo'}
        >
          <SpacePhoto src={space.photo} name={space.name} className="h-full w-full" />
          <span className="absolute inset-x-0 bottom-0 bg-ink/55 py-0.5 text-center text-[12px] font-semibold text-white">
            {busy ? 'Shrinking…' : space.photo ? 'Change' : '+ Photo'}
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            setBusy(true)
            setErr('')
            try {
              onChange({ photo: await compressPhoto(f) })
            } catch (x) {
              setErr(x instanceof Error ? x.message : 'Could not use that photo.')
            } finally {
              setBusy(false)
            }
          }}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <TextField label={`Space ${index + 1} name`} hideLabel value={space.name} onChange={(v) => onChange({ name: v })} placeholder={`Space ${index + 1} name`} />
          <TextField label="Note" hideLabel value={space.note} onChange={(v) => onChange({ note: v })} placeholder="Note (optional)" />
        </div>
      </div>
      {err && <p className="text-[14px] text-rust">{err}</p>}
      <div className="flex items-center justify-between">
        <Switch checked={space.capacity === 2} onChange={(v) => onChange({ capacity: v ? 2 : 1 })} label="Fits a couple" />
        <div className="flex">
          {space.photo && (
            <Button variant="ghost" onClick={() => onChange({ photo: undefined })} className="px-3 text-[15px]">
              Remove photo
            </Button>
          )}
          <Button variant="ghost" onClick={onRemove} className="px-3 text-[15px] text-rust">
            Delete
          </Button>
        </div>
      </div>
    </Card>
  )
}

export function PeopleEditor({ parties, onChange }: { parties: TripParty[]; onChange: (p: TripParty[]) => void }) {
  const update = (id: string, patch: Partial<TripParty>) => onChange(parties.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  return (
    <div className="flex flex-col gap-3">
      {parties.map((p, i) => (
        <Card key={p.id} className="flex flex-col gap-2">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <TextField label={`Person ${i + 1}`} hideLabel value={p.displayName} onChange={(v) => update(p.id, { displayName: v })} placeholder={`Person ${i + 1} name`} />
            </div>
            <Button variant="ghost" onClick={() => onChange(parties.filter((x) => x.id !== p.id))} className="px-3 text-[15px] text-rust" aria-label={`Remove ${p.displayName || 'person'}`}>
              Delete
            </Button>
          </div>
          <Switch
            checked={p.size === 2}
            onChange={(v) => update(p.id, v ? { size: 2 } : { size: 1, partnerName: undefined })}
            label="Couple (bids together)"
          />
          {p.size === 2 && (
            <TextField label="Partner's name" hideLabel value={p.partnerName ?? ''} onChange={(v) => update(p.id, { partnerName: v })} placeholder="Partner's name" />
          )}
        </Card>
      ))}
      <Button variant="secondary" onClick={() => onChange([...parties, { id: newId(), displayName: '', size: 1 }])} disabled={parties.length >= MAX_SPACES}>
        + Add a person
      </Button>
    </div>
  )
}
