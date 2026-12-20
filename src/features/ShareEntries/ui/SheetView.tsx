import type { Sheet } from '../model/sheet';
import styles from './ShareEntries.module.css';

/** A sheet on screen: the preview inside the dialog and the printed page. */
export function SheetView({ sheet }: { sheet: Sheet }) {
  return (
    <article className={styles.paper}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/dredda-logo-colour.svg" alt="Dredda" className={styles.paperLogo} />
      {sheet.kind === 'receipt' ? (
        <>
          <p className={styles.paperTitle}>{sheet.title}</p>
          <p className={styles.paperAmount}>{sheet.amount}</p>
          <dl className={styles.paperFields}>
            {sheet.fields.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.paperFoot}>{sheet.footer}</p>
        </>
      ) : sheet.kind === 'budget' ? (
        <>
          <p className={styles.paperTitle}>{sheet.title}</p>
          <p className={styles.paperSub}>{sheet.lead ? `${sheet.lead}. ${sheet.subtitle}` : sheet.subtitle}</p>
          <dl className={`${styles.paperFigures} ${styles.onPaper}`}>
            {sheet.figures.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
          {sheet.sections.map((s) => (
            <table key={s.title} className={styles.budgetTable}>
              <thead>
                <tr>
                  <th scope="col">{s.title}</th>
                  {s.columns.map((c, i) => (
                    <th key={i} scope="col" className={i !== (sheet.previewColumn ?? 0) ? styles.onPaper : undefined}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.rows.map((r, n) => (
                  <tr key={n} className={r.item ? styles.budgetItem : undefined}>
                    <td>{r.name}</td>
                    {r.values.map((v, i) => (
                      <td key={i} className={i !== (sheet.previewColumn ?? 0) ? styles.onPaper : undefined}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>{s.totalLabel ?? 'Total'}</td>
                  {s.total.map((v, i) => (
                    <td key={i} className={i !== (sheet.previewColumn ?? 0) ? styles.onPaper : undefined}>
                      {v}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          ))}
          {sheet.unplanned !== null && (
            <p className={styles.budgetLine}>
              <span>Spent without a plan</span>
              <span>{sheet.unplanned}</span>
            </p>
          )}
          {sheet.fields && (
            <dl className={styles.paperFields}>
              {sheet.fields.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className={styles.paperFoot}>{sheet.footer}</p>
        </>
      ) : (
        <>
          <p className={styles.paperTitle}>{sheet.title}</p>
          <p className={styles.paperSub}>{sheet.subtitle}</p>
          {sheet.figures.length > 0 && (
            <dl className={styles.paperFigures}>
              {sheet.figures.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <table className={styles.paperTable}>
            <tbody>
              {sheet.lines.map((l, i) => (
                <tr key={i}>
                  <td className={styles.muted}>{l.date}</td>
                  {sheet.options.time && <td className={styles.muted}>{l.time}</td>}
                  <td>{l.name}</td>
                  {sheet.options.basket && <td className={styles.muted}>{l.basket}</td>}
                  {sheet.options.wallet && <td className={styles.muted}>{l.wallet}</td>}
                  {sheet.options.notes && <td className={styles.muted}>{l.note}</td>}
                  <td className={styles.num}>{l.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {sheet.total && (
            <p className={styles.paperTotal}>
              <span>Total</span>
              <span>{sheet.total}</span>
            </p>
          )}
        </>
      )}
    </article>
  );
}
