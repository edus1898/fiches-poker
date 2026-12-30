import type { CashPlayer } from './types';

export interface PlayerBalance {
  playerId: string;
  name: string;
  totalBuyIn: number;
  unpaidBuyIn: number;
  cashOut: number;
  hasCashOut: boolean;
  net: number;
}

export interface SettlementTransfer {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
  key: string;
}

export interface CashSummary {
  balances: PlayerBalance[];
  totalBuyIn: number;
  totalCashOut: number;
  discrepancy: number; // totalCashOut - totalBuyIn (0 means exact balance)
  countedPlayers: number;
  allCounted: boolean;
  transfers: SettlementTransfer[];
}

export function getPlayerTotalBuyIn(player: CashPlayer): number {
  return Math.round(player.buyIns.reduce((s, b) => s + b.amount, 0) * 100) / 100;
}

/**
 * Greedy min-cashflow algorithm: finds the minimal set of peer-to-peer transfers
 * so every creditor is paid and every debtor settles to 0.
 */
export function calculateMinimumTransfers(
  balances: Array<{ playerId: string; name: string; net: number }>,
): SettlementTransfer[] {
  const round2 = (v: number) => Math.round(v * 100) / 100;

  const debtors = balances
    .filter((b) => b.net < -0.009)
    .map((b) => ({ playerId: b.playerId, name: b.name, amount: Math.abs(b.net) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = balances
    .filter((b) => b.net > 0.009)
    .map((b) => ({ playerId: b.playerId, name: b.name, amount: b.net }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const pay = round2(Math.min(debtor.amount, creditor.amount));

    if (pay >= 0.01) {
      transfers.push({
        fromId: debtor.playerId,
        fromName: debtor.name,
        toId: creditor.playerId,
        toName: creditor.name,
        amount: pay,
        key: `${debtor.playerId}->${creditor.playerId}`,
      });
    }

    debtor.amount = round2(debtor.amount - pay);
    creditor.amount = round2(creditor.amount - pay);

    if (debtor.amount < 0.01) i++;
    if (creditor.amount < 0.01) j++;
  }

  return transfers;
}

export function computeCashSummary(players: CashPlayer[]): CashSummary {
  const round2 = (v: number) => Math.round(v * 100) / 100;

  const balances: PlayerBalance[] = players.map((p) => {
    const totalBuyIn = getPlayerTotalBuyIn(p);
    const unpaidBuyIn = round2(
      p.buyIns.filter((b) => !b.paid).reduce((s, b) => s + b.amount, 0),
    );
    const hasCashOut = typeof p.cashOut === 'number' && !Number.isNaN(p.cashOut);
    const cashOut = hasCashOut ? round2(p.cashOut!) : 0;
    return {
      playerId: p.id,
      name: p.name,
      totalBuyIn,
      unpaidBuyIn,
      cashOut,
      hasCashOut,
      net: round2(cashOut - totalBuyIn),
    };
  });

  const totalBuyIn = round2(balances.reduce((s, b) => s + b.totalBuyIn, 0));
  const totalCashOut = round2(balances.reduce((s, b) => s + b.cashOut, 0));
  const countedPlayers = balances.filter((b) => b.hasCashOut).length;
  const allCounted = players.length > 0 && countedPlayers === players.length;
  const discrepancy = round2(totalCashOut - totalBuyIn);

  const transfers = calculateMinimumTransfers(balances.filter((b) => b.hasCashOut || Math.abs(b.net) > 0.009));

  return {
    balances,
    totalBuyIn,
    totalCashOut,
    discrepancy,
    countedPlayers,
    allCounted,
    transfers,
  };
}
