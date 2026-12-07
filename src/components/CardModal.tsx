import { useState } from 'react'
import type { FormEvent } from 'react'
import { EFFORTS, ENERGIES, STATUS_LABELS } from '../types'
import type { CardData, CardPatch, Effort, Energy, Project, Status } from '../types'
import { fileToBlob } from '../imageUtils'
import { removeImages, uploadImage } from '../supabase'
import { Button, EffortTag, Emoji, FormField } from '../ui'
import Modal from './Modal'
import SignedImage from './SignedImage'

interface Props {
  card: CardData
  projects: Project[]
  onSave: (patch: CardPatch) => void
  onDelete: () => void
  onClose: () => void
  /** Today already holds its maximum, so this card can't be moved in. */
  todayFull: boolean
  /** Guests can't upload images (the database enforces this too). */
  canUpload?: boolean
}

const WHERE: Status[] = ['today', 'next', 'ideas', 'someday', 'done']

export default function CardModal({ card, projects, onSave, onDelete, onClose, todayFull, canUpload = true }: Props) {
  const [title, setTitle] = useState(card.title)
  const [status, setStatus] = useState<Status>(card.status)
  const [projectId, setProjectId] = useState(card.projectId ?? '')
  const [energy, setEnergy] = useState<Energy | null>(card.energy)
  const [effort, setEffort] = useState<Effort | null>(card.effort)
  const [dueDate, setDueDate] = useState(card.dueDate)
  const [description, setDescription] = useState(card.description)
  const [images, setImages] = useState<string[]>(card.images)
  const [imageError, setImageError] = useState('')
  const [uploading, setUploading] = useState(0)
  const [uploaded, setUploaded] = useState<string[]>([]) // uploaded this session
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const dirty =
    title !== card.title ||
    status !== card.status ||
    projectId !== (card.projectId ?? '') ||
    energy !== card.energy ||
    effort !== card.effort ||
    dueDate !== card.dueDate ||
    description.trim() !== card.description ||
    images.join('|') !== card.images.join('|')

  const handleFiles = async (files: FileList | null) => {
    if (!files) return
    setImageError('')
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'))
    if (list.length < files.length) setImageError('Some files were skipped (not images).')
    setUploading((n) => n + list.length)
    await Promise.all(
      list.map(async (f) => {
        try {
          const path = await uploadImage(await fileToBlob(f))
          setImages((prev) => [...prev, path])
          setUploaded((prev) => [...prev, path])
        } catch {
          setImageError('An image failed to upload. Please try again.')
        } finally {
          setUploading((n) => n - 1)
        }
      }),
    )
  }

  // Discard images uploaded in this session that never got saved.
  const cancel = () => {
    void removeImages(uploaded)
    onClose()
  }

  // Escape, a click outside, or Cancel: ask first if there is something to lose.
  const requestClose = () => {
    if (confirmDiscard) setConfirmDiscard(false)
    else if (dirty || uploading > 0) setConfirmDiscard(true)
    else cancel()
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const t = title.trim()
    if (!t || uploading > 0) return
    void removeImages(card.images.filter((p) => !images.includes(p)))
    onSave({
      title: t,
      status,
      projectId: projectId || null,
      energy,
      effort,
      dueDate,
      description: description.trim(),
      images,
    })
  }

  return (
    <Modal title={card.status === 'ideas' ? 'Idea' : 'Task'} onClose={requestClose} onSubmit={handleSubmit}>
      <FormField label="Title">
        <input name="title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} required autoFocus />
      </FormField>

      <fieldset>
        <legend>Where it lives</legend>
        <div className="choice-row">
          {WHERE.map((s) => {
            const blocked = s === 'today' && todayFull && card.status !== 'today'
            return (
              <button
                key={s}
                type="button"
                className="choice"
                aria-pressed={status === s}
                disabled={blocked}
                title={blocked ? 'Today is full. Finish or move one out first.' : undefined}
                onClick={() => setStatus(s)}
              >
                {STATUS_LABELS[s]}
              </button>
            )
          })}
        </div>
      </fieldset>

      <FormField label="Lane">
        <select name="lane" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">No lane</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>

      <fieldset>
        <legend>Energy it takes</legend>
        <div className="choice-row">
          {ENERGIES.map((en) => (
            <button
              key={en.id}
              type="button"
              className="choice"
              aria-pressed={energy === en.id}
              onClick={() => setEnergy(energy === en.id ? null : en.id)}
            >
              <Emoji>{en.icon} </Emoji>
              {en.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="effort-picker">
        <legend>How big is it?</legend>
        <div className="effort-options">
          {EFFORTS.map((e) => (
            <EffortTag
              key={e.id}
              size={e.id}
              label={e.id}
              title={e.label}
              selected={effort === e.id}
              onClick={() => setEffort(effort === e.id ? null : e.id)}
            />
          ))}
        </div>
        {effort && <p className="field-hint">{EFFORTS.find((e) => e.id === effort)?.label}</p>}
      </fieldset>

      <FormField label="Due date (only if it's real)">
        <input name="dueDate" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </FormField>

      <FormField label="Notes">
        <textarea
          name="description"
          rows={3}
          maxLength={5000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Anything future-you will want to know"
        />
      </FormField>

      <FormField label="Images" as="div">
        {!canUpload && <p className="field-hint">Image upload is turned off in the demo.</p>}
        {canUpload && (
        <input
          type="file"
          accept="image/*"
          multiple
          aria-label="Upload images"
          onChange={(e) => {
            void handleFiles(e.target.files)
            e.target.value = ''
          }}
        />
        )}
        {uploading > 0 && <p>Uploading…</p>}
        {imageError && (
          <p className="error" role="alert">
            {imageError}
          </p>
        )}
        {images.length > 0 && (
          <div className="thumbs">
            {images.map((src, i) => (
              <div className="thumb" key={src}>
                <SignedImage path={src} alt={`Attachment ${i + 1} of ${card.title}`} />
                <Button
                  size="small"
                  aria-label={`Remove image ${i + 1}`}
                  onClick={() => setImages((prev) => prev.filter((p) => p !== src))}
                >
                  ×
                </Button>
              </div>
            ))}
          </div>
        )}
      </FormField>

      {confirmDiscard ? (
        <div className="discard-bar">
          <p>Discard your changes?</p>
          <Button onClick={() => setConfirmDiscard(false)}>Keep editing</Button>
          <Button variant="danger" onClick={cancel}>
            Discard
          </Button>
        </div>
      ) : (
        <div className="modal-actions">
          <Button
            variant="danger"
            className="spacer"
            onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
          >
            {confirmDelete ? 'Really delete?' : 'Delete'}
          </Button>
          <Button onClick={requestClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={uploading > 0}>
            Save
          </Button>
        </div>
      )}
    </Modal>
  )
}
