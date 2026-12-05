import { Button } from '../ui'
import Modal from './Modal'
import './ShortcutsModal.css'

interface Props {
  enabled: boolean
  onToggle: (enabled: boolean) => void
  onClose: () => void
}

const SINGLE_KEY: [string, string][] = [
  ['N', 'Jump to the quick-add box'],
  ['/', 'Jump to search'],
  ['?', 'Open this list'],
  ['T', 'Send the focused card to Today'],
  ['D', 'Mark the focused card done'],
]

const ALWAYS: [string, string][] = [
  ['Enter', 'Open the focused card'],
  ['Ctrl or ⌘ + Z', 'Undo the last move or delete, while its message is showing'],
  ['Esc', 'Close a dialog, or clear the search box'],
]

/**
 * Lists the shortcuts and lets people turn the single-key ones off, so they can't be triggered by accident
 * (for example by speech-recognition or switch users). Ctrl/⌘ shortcuts and Enter/Esc stay on.
 */
export default function ShortcutsModal({ enabled, onToggle, onClose }: Props) {
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
      <label className="shortcuts-toggle">
        <input type="checkbox" checked={enabled} onChange={(e) => onToggle(e.target.checked)} />
        <span>Single-key shortcuts</span>
      </label>
      <p className="field-hint">
        Turn these off if letters you type outside a text box should never do anything.
      </p>

      <h3 className="shortcuts-head">Single-key{enabled ? '' : ' (off)'}</h3>
      <dl className={`shortcuts-list${enabled ? '' : ' shortcuts-list--off'}`}>
        {SINGLE_KEY.map(([key, what]) => (
          <div key={key}>
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>

      <h3 className="shortcuts-head">Always on</h3>
      <dl className="shortcuts-list">
        {ALWAYS.map(([key, what]) => (
          <div key={key}>
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>

      <div className="modal-actions">
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  )
}
