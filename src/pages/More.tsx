import { PageHead } from '../components/ui';

const LINKS = [
  ['#/recettes', '📖', 'Recettes', 'Vos recettes, à la bonne quantité'],
  ['#/depenses', '💶', 'Dépenses', 'Budget du mois et « qui doit quoi »'],
  ['#/famille', '👨‍👩‍👧', 'Famille et réglages', 'Membres, invitation, sauvegarde'],
] as const;

export default function More() {
  return (
    <div>
      <PageHead title="Plus" />
      <div className="card">
        <ul className="list">
          {LINKS.map(([href, ico, title, sub]) => (
            <li key={href}>
              <a className="row tap" href={href} style={{ textDecoration: 'none', color: 'inherit' }}>
                <span style={{ fontSize: '1.5rem' }}>{ico}</span>
                <div className="grow">
                  <div className="title">{title}</div>
                  <div className="sub">{sub}</div>
                </div>
                <span className="muted">›</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
