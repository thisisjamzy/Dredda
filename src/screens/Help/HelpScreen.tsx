'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronDown, Mail, Search, X } from 'lucide-react';
import { PageHead } from '@/src/widgets/PageHeader';
import { answerOpen } from '@/src/shared/motion/tokens';
import { PressLink } from '@/src/shared/ui';
import { HELP_TOPICS, searchHelp, type HelpQuestion } from './helpTopics';
import styles from './Help.module.css';

/** Help: questions in topics, with a search over every answer. There is no
 *  design for this page; it follows the landing page's questions. */
export function HelpScreen() {
  const [words, setWords] = useState('');
  const [open, setOpen] = useState<string[]>([]);
  const found = searchHelp(HELP_TOPICS, words);
  const searching = words.trim().length > 0;
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  return (
    <div className={`container ${styles.page}`}>
      <PageHead main title="Help" back="/home" backLabel="Back to Home" />
      <p className={styles.lead}>Answers to common questions about Dredda.</p>

      <div className={styles.search} role="search">
        <Search size={18} aria-hidden className={styles.searchIcon} />
        <input className={styles.searchInput} type="search" placeholder="Search help" aria-label="Search help" value={words} onChange={(e) => setWords(e.target.value)} />
        {searching && (
          <button type="button" className={styles.clear} aria-label="Clear the search" onClick={() => setWords('')}>
            <X size={16} aria-hidden />
          </button>
        )}
      </div>

      {searching ? (
        <section aria-label="Search results" className={styles.topic}>
          <p className={styles.count} aria-live="polite">
            {found.length ? `${found.length} ${found.length === 1 ? 'answer' : 'answers'}` : 'Nothing matches that. Try other words, or contact us below.'}
          </p>
          {found.length > 0 && (
            <ul className={styles.list}>
              {found.map(({ topic, item }) => (
                <Question key={item.id} item={item} topic={topic.title} isOpen={open.includes(item.id)} onToggle={() => toggle(item.id)} />
              ))}
            </ul>
          )}
        </section>
      ) : (
        <div className={styles.topics}>
          {HELP_TOPICS.map((t) => (
            <section key={t.id} aria-labelledby={`help-${t.id}`} className={styles.topic}>
              <h2 id={`help-${t.id}`} className={styles.h2}>
                {t.title}
              </h2>
              <ul className={styles.list}>
                {t.items.map((item) => (
                  <Question key={item.id} item={item} isOpen={open.includes(item.id)} onToggle={() => toggle(item.id)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <aside className={styles.contact} aria-labelledby="help-contact">
        <span className={styles.contactIcon} aria-hidden>
          <Mail size={20} />
        </span>
        <div className={styles.contactText}>
          <h2 id="help-contact" className={styles.h2}>
            Still need help?
          </h2>
          <p className={styles.muted}>Tell us what happened and we will get back to you.</p>
        </div>
        <PressLink href="/contact" className={styles.contactLink}>
          Contact us
        </PressLink>
      </aside>
    </div>
  );
}

function Question({ item, topic, isOpen, onToggle }: { item: HelpQuestion; topic?: string; isOpen: boolean; onToggle: () => void }) {
  return (
    <li className={styles.item}>
      <h3 className={styles.h3}>
        <button type="button" id={`q-${item.id}`} className={styles.question} aria-expanded={isOpen} aria-controls={`a-${item.id}`} onClick={onToggle}>
          <span className={styles.qText}>
            {topic && <span className={styles.topicTag}>{topic}</span>}
            {item.q}
          </span>
          <motion.span className={styles.chevron} animate={{ rotate: isOpen ? 180 : 0 }} transition={answerOpen} aria-hidden>
            <ChevronDown size={18} />
          </motion.span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div id={`a-${item.id}`} role="region" aria-labelledby={`q-${item.id}`} className={styles.answer} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={answerOpen}>
            <div className={styles.answerBody}>
              <p>{item.a}</p>
              {item.link && (
                <PressLink href={item.link.href} className={styles.answerLink}>
                  {item.link.label} <ArrowRight size={16} aria-hidden />
                </PressLink>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
