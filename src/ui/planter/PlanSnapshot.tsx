import React from 'react';
import { Card } from '../Card';
import { fmtCountsInline, fmtDay } from '../format';
import { Body, InfoRow, Muted, Section } from '../Section';
import type { SavedPlan } from './history';

/** Archive is deliberately read-only. Opening it never changes the active block or sends a receipt. */
export function PlanSnapshot({ plan }: { plan: SavedPlan }) {
  const { name, version } = plan;
  const p = version.content;
  return (
    <>
      <Section title={name}>
        <Muted>{fmtDay(p.day)}, {p.day.slice(0, 4)} · v{version.version} · {version.author}</Muted>
        {version.message && <Body>{version.message}</Body>}
        {p.notes && <Body>{p.notes}</Body>}
      </Section>
      {p.hazards.map(h => <Card key={h.id} tone="warning" title="Hazard"><Body>{h.note}</Body></Card>)}
      {p.planters.length > 0 && <Section title="Assignments">
        <Card>{p.planters.map(person => {
          const assignments = p.assignments.filter(a => a.planterId === person.id).map(a => [
            p.pieces.find(piece => piece.id === a.pieceId)?.name,
            p.caches.find(cache => cache.id === a.cacheId)?.name,
          ].filter(Boolean).join(' · ')).filter(Boolean);
          return <InfoRow key={person.id} label={person.name} value={assignments.join(', ') || 'Unassigned'} />;
        })}</Card>
      </Section>}
      {p.pieces.length > 0 && <Section title="Pieces">
        {p.pieces.map(piece => <Card key={piece.id} title={piece.name}>
          {piece.notes && <Body>{piece.notes}</Body>}
          {piece.prescription?.species?.length ? <Muted>{piece.prescription.species.join(', ')}</Muted> : null}
          {piece.prescription?.densityPerHa ? <Muted>{piece.prescription.densityPerHa} trees/ha</Muted> : null}
          {piece.prescription?.spacingM ? <Muted>{piece.prescription.spacingM} m spacing</Muted> : null}
        </Card>)}
      </Section>}
      {p.caches.length > 0 && <Section title="Caches">
        {p.caches.map(c => <Card key={c.id} title={c.name}>
          <Body>{fmtCountsInline(c.trees)}</Body>
          {c.notes && <Muted>{c.notes}</Muted>}
        </Card>)}
      </Section>}
    </>
  );
}
