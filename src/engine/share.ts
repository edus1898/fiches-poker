import { calculatePayouts, computePrizePool, suggestPayoutPercentages } from './payouts';
import { computeCashSummary } from './settlement';
import type { CashGameState, Currency, TournamentState } from './types';

export function formatMoney(amount: number, currency: Currency): string {
  const abs = Math.abs(amount);
  const formatted = Number.isInteger(abs)
    ? abs.toLocaleString('it-IT')
    : abs.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = amount < 0 ? '-' : '';
  if (currency === 'CHF') return `${sign}${formatted} CHF`;
  return `${sign}${formatted}${currency}`;
}

export function buildTournamentWhatsAppSummary(
  t: TournamentState,
  currency: Currency,
  roundingStep: number,
): string {
  const pool = computePrizePool(t.config, t.players);
  const percentages =
    t.config.customPayoutPercentages.length > 0
      ? t.config.customPayoutPercentages
      : suggestPayoutPercentages(pool.totalEntries, t.config.payoutPlacesOverride);
  const payouts = calculatePayouts(pool.netPrizePool, percentages, roundingStep);

  const lines: string[] = [];
  lines.push(`🃏 *${t.config.title}*`);
  lines.push(
    `👥 ${pool.totalBuyIns} giocatori · ${pool.totalEntries} ingressi${pool.totalAddons > 0 ? ` · ${pool.totalAddons} add-on` : ''}`,
  );
  lines.push(`💰 Montepremi: *${formatMoney(pool.netPrizePool, currency)}*`);
  if (pool.bountyPool > 0) {
    lines.push(`🎯 Pool taglie: ${formatMoney(pool.bountyPool, currency)}`);
  }
  lines.push('');

  const ranked = [...t.players]
    .filter((p) => p.finishPlace !== undefined || p.status === 'active')
    .sort((a, b) => {
      if (a.status === 'active' && b.status !== 'active') return -1;
      if (a.status !== 'active' && b.status === 'active') return 1;
      return (a.finishPlace ?? 999) - (b.finishPlace ?? 999);
    });

  lines.push('🏆 *Classifica & Premi*');
  const medal = (p?: number) => (p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : `${p}.`);
  ranked.forEach((p) => {
    const place = p.finishPlace;
    const payout = place ? payouts.find((x) => x.place === place)?.amount ?? 0 : 0;
    const bountyExtra = p.bountyValueWon > 0 ? ` + ${formatMoney(p.bountyValueWon, currency)} 🎯` : '';
    const statusText = p.status === 'active' ? 'In gioco' : medal(place);
    const payoutText = payout > 0 ? ` — *${formatMoney(payout, currency)}*` : '';
    lines.push(`${statusText} ${p.name}${payoutText}${bountyExtra}`);
  });

  lines.push('');
  lines.push('_Tracciato con Fiches_');
  return lines.join('\n');
}

export function buildCashWhatsAppSummary(c: CashGameState, currency: Currency): string {
  const summary = computeCashSummary(c.players);
  const lines: string[] = [];
  lines.push(`💵 *${c.title}* (${c.blindsLabel})`);
  lines.push(`Pot totale: *${formatMoney(summary.totalBuyIn, currency)}*`);
  if (Math.abs(summary.discrepancy) > 0.01) {
    lines.push(`⚠️ Differenza fiches: ${summary.discrepancy > 0 ? '+' : ''}${formatMoney(summary.discrepancy, currency)}`);
  }
  lines.push('');
  lines.push('📊 *Risultati*');
  [...summary.balances]
    .sort((a, b) => b.net - a.net)
    .forEach((b) => {
      const sign = b.net > 0 ? '+' : '';
      lines.push(
        `${b.net >= 0 ? '🟢' : '🔴'} ${b.name}: *${sign}${formatMoney(b.net, currency)}* (in ${formatMoney(b.totalBuyIn, currency)} → out ${formatMoney(b.cashOut, currency)})`,
      );
    });

  if (summary.transfers.length > 0) {
    lines.push('');
    lines.push('💸 *Chi paga chi (trasferimenti minimi)*');
    summary.transfers.forEach((tr) => {
      const done = c.settledTransferKeys.includes(tr.key) ? ' ✅' : '';
      lines.push(`• ${tr.fromName} → ${tr.toName}: *${formatMoney(tr.amount, currency)}*${done}`);
    });
  }

  lines.push('');
  lines.push('_Tracciato con Fiches_');
  return lines.join('\n');
}
