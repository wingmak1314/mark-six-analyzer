import type { ReactNode } from 'react';
import {
  BarChart3, Star, Link2, CalendarDays, ClipboardList, Calculator,
  Target, Trophy, Gift, Coins, Award, TrendingUp, Dices, Receipt, Disc,
} from 'lucide-react';

const LEGACY_EMOJI_ICONS: Record<string, ReactNode> = {
  '📊': <BarChart3 size={16} />,
  '⭐': <Star size={16} />,
  '🔗': <Link2 size={16} />,
  '📅': <CalendarDays size={16} />,
  '📋': <ClipboardList size={16} />,
  '🧮': <Calculator size={16} />,
  '🎯': <Target size={16} />,
  '🏆': <Trophy size={16} />,
  '🎁': <Gift size={16} />,
  '💰': <Coins size={16} />,
  '🥈': <Award size={16} />,
  '📈': <TrendingUp size={16} />,
  '🎲': <Dices size={16} />,
  '🧾': <Receipt size={16} />,
  '🌀': <Disc size={16} />,
};

// Strip leading emoji/pictograph from title when an explicit icon badge is rendered,
// preventing duplicated icons like "🏆 🏆 金多寶歷史".
function cleanTitle(title: string, hasIcon: boolean): string {
  if (!hasIcon) return title;
  return title.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '');
}

function resolveIcon(icon: ReactNode): ReactNode {
  if (typeof icon === 'string' && LEGACY_EMOJI_ICONS[icon]) {
    return LEGACY_EMOJI_ICONS[icon];
  }
  return icon;
}

export function Card({ title, icon, action, children }: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  const showIcon = icon !== undefined && icon !== null && icon !== '';
  return (
    <section className="card">
      <div className="card-head">
        <div className="card-head-left">
          {showIcon && <span className="card-icon" aria-hidden="true">{resolveIcon(icon)}</span>}
          <h2>{cleanTitle(title, showIcon)}</h2>
        </div>
        {action && <div className="card-head-action">{action}</div>}
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}
