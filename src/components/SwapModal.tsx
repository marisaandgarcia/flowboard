import type { CardData, Project } from '../types'
import { Button } from '../ui'
import Modal from './Modal'

interface Props {
  incoming: CardData
  today: CardData[]
  projectById: Map<string, Project>
  onSwap: (outgoingId: string) => void
  onClose: () => void
}

/** Today holds three. Picking a task to step out makes room without losing it (it goes back to Up next). */
export default function SwapModal({ incoming, today, onSwap, onClose }: Props) {
  return (
    <Modal title="Today is full" onClose={onClose}>
      <p>
        To make room for <strong>{incoming.title}</strong>, which one steps out? It goes back to Up next.
      </p>
      <div className="swap-list">
        {today.map((c) => (
          <Button key={c.id} onClick={() => onSwap(c.id)}>
            Swap out “{c.title}”
          </Button>
        ))}
      </div>
      <div className="modal-actions">
        <Button variant="ghost" onClick={onClose}>
          Never mind
        </Button>
      </div>
    </Modal>
  )
}
