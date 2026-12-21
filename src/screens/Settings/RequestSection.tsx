'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, MessageSquare } from 'lucide-react';
import { motion } from 'motion/react';
import { AREAS, emptyRequest, keepPreviewRequest, requestProblems, sendFeatureRequest, sentLabel, STATUS_LABEL, TEXT_MAX, TITLE_MAX, useFeatureRequests, type RequestDraft } from '@/src/entities/FeatureRequest';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { reveal, revealFrom } from '@/src/shared/motion/tokens';
import { Button, Checkbox, PressLink } from '@/src/shared/ui';
import styles from './Request.module.css';

/** Request a feature (build brief D3): what it is, how it should work, how
 *  it is done today, where in Dredda, and whether we may write back. */
export function RequestSection() {
  const router = useRouter();
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const [d, setD] = useState<RequestDraft>(emptyRequest);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problems = requestProblems(d);
  const set = (patch: Partial<RequestDraft>) => setD((x) => ({ ...x, ...patch }));

  const send = async () => {
    if (problems.title || problems.wish) return setTried(true);
    setBusy(true);
    setError(null);
    try {
      if (preview) keepPreviewRequest(d, new Date());
      else if (user) await sendFeatureRequest(user.uid, d);
      else throw new Error('Sign in again to send this.');
      router.push(`/settings/feature-requests?sent=1${preview ? '&preview' : ''}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'It did not send. Try again.');
      setBusy(false);
    }
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label className={styles.field}>
        <span className={styles.label}>Name it</span>
        <input className={styles.input} value={d.title} maxLength={TITLE_MAX} placeholder="Split a bill with friends" onChange={(e) => set({ title: e.target.value })} aria-invalid={tried && Boolean(problems.title)} />
        {tried && problems.title && <span className={styles.problem}>{problems.title}</span>}
      </label>
      <label className={styles.field}>
        <span className={styles.label}>How you wish it would work</span>
        <textarea className={styles.textarea} rows={3} value={d.wish} maxLength={TEXT_MAX} onChange={(e) => set({ wish: e.target.value })} aria-invalid={tried && Boolean(problems.wish)} />
        {tried && problems.wish && <span className={styles.problem}>{problems.wish}</span>}
      </label>
      <label className={styles.field}>
        <span className={styles.label}>How you do it today</span>
        <textarea className={styles.textarea} rows={3} value={d.today} maxLength={TEXT_MAX} onChange={(e) => set({ today: e.target.value })} />
      </label>
      <div className={styles.field} role="group" aria-labelledby="request-area">
        <span className={styles.label} id="request-area">
          Where in Dredda? (optional)
        </span>
        <div className={styles.chips}>
          {AREAS.map((a) => (
            <button key={a} type="button" aria-pressed={d.area === a} className={`${styles.chip} ${d.area === a ? styles.chipOn : ''}`} onClick={() => set({ area: d.area === a ? null : a })}>
              {a}
            </button>
          ))}
        </div>
      </div>
      <Checkbox checked={d.mayContact} onChange={(mayContact) => set({ mayContact })} label="You can email me about this request" hideLabel={false} />
      {error && (
        <p className={styles.problem} role="alert">
          {error}
        </p>
      )}
      <div className={styles.foot}>
        <Button type="submit" loading={busy} block={false}>
          Send request
        </Button>
        <PressLink href={`/settings/feature-requests${preview ? '?preview' : ''}`} className={styles.link}>
          Your requests
        </PressLink>
      </div>
    </form>
  );
}

/** Your requests: what was asked for, and where it is now. */
export function RequestsSection() {
  const params = useSearchParams();
  const { loading, rows } = useFeatureRequests();
  const [now] = useState(() => new Date());
  const sent = params.get('sent') === '1';
  if (loading) return <p className={styles.muted}>Loading your requests.</p>;
  return (
    <div className={styles.list}>
      {rows.length === 0 && <p className={styles.muted}>Nothing asked for yet.</p>}
      <ul className={styles.rows}>
        {rows.map((r) => (
          <li key={r.id} className={styles.row}>
            <span className={styles.rowIcon} aria-hidden>
              <MessageSquare size={18} />
            </span>
            <span className={styles.rowText}>
              <span className={styles.rowTitle}>{r.title}</span>
              <span className={styles.muted}>{sentLabel(r.createdAt, now)}</span>
            </span>
            <span className={`${styles.status} ${styles[r.status]}`}>{STATUS_LABEL[r.status]}</span>
          </li>
        ))}
      </ul>
      {sent && (
        <motion.p className={styles.thanks} role="status" initial={revealFrom} animate={{ opacity: 1, y: 0, transition: reveal }}>
          <Check size={18} aria-hidden />
          Thanks. We got your request.
        </motion.p>
      )}
    </div>
  );
}
