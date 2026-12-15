/**
 * AddLiveSourceModal — pick what kind of source to add. The same picker
 * as Add trigger / Add step (same rows, same hover), fed by the server's
 * type registry (`GET /api/live-data/types`). One type today; still a
 * picker, so the next type drops straight in.
 */

import { Modal } from '../Modal/Modal';
import type { LiveSourceType } from '../../types';
import styles from '../TriggersScreen/AddTriggerModal.module.css';

interface Props {
  open: boolean;
  types: LiveSourceType[] | null;
  onClose: () => void;
  onPick: (type: LiveSourceType) => void;
}

export function AddLiveSourceModal({ open, types, onClose, onPick }: Props) {
  return (
    <Modal open={open} onClose={onClose} width={560} title="Add live source">
      <div className={styles.section}>
        {types === null && <div className={styles.empty}>Loading…</div>}
        {types !== null && types.length === 0 && <div className={styles.empty}>No source types are registered.</div>}
        {(types ?? []).map(t => (
          <button
            key={t.typeId}
            type="button"
            className={styles.item}
            title={t.purpose}
            onClick={() => { onPick(t); onClose(); }}
          >
            <span className={styles.icon} style={{ background: `${t.color}22`, color: t.color }}>{t.icon}</span>
            <span className={styles.text}>
              <span className={styles.name}>{t.displayName}</span>
              <span className={styles.desc}>{t.description}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
